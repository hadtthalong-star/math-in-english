-- RPCs. Error messages are codes translated in src/lib/errors.ts.

-- "3,5" "3.5" "7/2" "−2" -> numeric; null when not a number.
create function private.to_number(p text) returns numeric
language plpgsql immutable set search_path = '' as $$
declare s text := replace(replace(replace(coalesce(p, ''), ' ', ''), ',', '.'), '−', '-');
begin
  if s ~ '^[+-]?\d{1,15}(\.\d{1,15})?$' then return s::numeric; end if;
  if s ~ '^[+-]?\d{1,15}/\d{1,15}$' and split_part(s, '/', 2)::numeric <> 0 then
    return split_part(s, '/', 1)::numeric / split_part(s, '/', 2)::numeric;
  end if;
  return null;
end $$;

create function private.is_right(p_type public.question_type, p_response text, p_answer text) returns boolean
language sql immutable set search_path = '' as $$
  select case when p_type = 'numeric'
    then coalesce(abs(private.to_number(p_response) - private.to_number(p_answer)) < 0.000001, false)
    else coalesce(trim(p_response) = trim(p_answer), false) end
$$;

-- Grades whatever was saved, once.
create function private.finalize_attempt(p_attempt uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.attempts;
begin
  select * into a from public.attempts where id = p_attempt for update;
  if a.id is null or a.submitted_at is not null then return; end if;

  insert into public.attempt_answers (attempt_id, question_id)
  select a.id, question_id from public.test_questions where test_id = a.test_id
  on conflict do nothing;

  update public.attempt_answers aa
  set is_correct = private.is_right(q.type, aa.response, k.answer),
      points = case when private.is_right(q.type, aa.response, k.answer) then tq.points else 0 end
  from public.test_questions tq
  join public.questions q on q.id = tq.question_id
  join public.question_keys k on k.question_id = q.id
  where aa.attempt_id = a.id and tq.test_id = a.test_id and tq.question_id = aa.question_id;

  update public.attempts set
    submitted_at = least(now(), a.expires_at),
    score = (select coalesce(sum(points), 0) from public.attempt_answers where attempt_id = a.id),
    max_score = (select coalesce(sum(points), 0) from public.test_questions where test_id = a.test_id)
  where id = a.id;
end $$;

create function public.start_attempt(p_test uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t public.tests; open_id uuid; used int; new_id uuid;
begin
  select * into t from public.tests where id = p_test;
  if t.id is null or not t.published or not private.targets_me(t.grade, t.class_id) then
    raise exception 'NOT_ALLOWED';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || p_test::text, 0));

  perform private.finalize_attempt(id) from public.attempts
  where test_id = p_test and student_id = auth.uid() and submitted_at is null and expires_at <= now();
  select id into open_id from public.attempts
  where test_id = p_test and student_id = auth.uid() and submitted_at is null;
  if open_id is not null then return open_id; end if;

  if (t.opens_at is not null and now() < t.opens_at) or (t.closes_at is not null and now() >= t.closes_at) then
    raise exception 'TEST_CLOSED';
  end if;
  if not exists (select 1 from public.test_questions where test_id = p_test) then
    raise exception 'TEST_EMPTY';
  end if;
  select count(*) into used from public.attempts where test_id = p_test and student_id = auth.uid();
  if used >= t.max_attempts then raise exception 'NO_ATTEMPTS_LEFT'; end if;

  insert into public.attempts (test_id, student_id, expires_at)
  values (p_test, auth.uid(), least(now() + make_interval(mins => t.duration_minutes), t.closes_at))
  returning id into new_id;
  return new_id;
end $$;

create function public.save_answer(p_attempt uuid, p_question uuid, p_response text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.attempts;
begin
  -- Row lock: a save cannot slip in while the attempt is being graded.
  select * into a from public.attempts where id = p_attempt and student_id = auth.uid() for share;
  if a.id is null or private.my_role() is distinct from 'student'::public.user_role then
    raise exception 'NOT_ALLOWED';
  end if;
  if a.submitted_at is not null or now() > a.expires_at + interval '5 seconds' then
    raise exception 'TIME_UP';
  end if;
  if not exists (select 1 from public.test_questions where test_id = a.test_id and question_id = p_question) then
    raise exception 'NOT_ALLOWED';
  end if;
  insert into public.attempt_answers (attempt_id, question_id, response)
  values (p_attempt, p_question, left(coalesce(p_response, ''), 200))
  on conflict (attempt_id, question_id) do update set response = excluded.response;
end $$;

create function public.submit_attempt(p_attempt uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role() is null
     or not exists (select 1 from public.attempts where id = p_attempt and student_id = auth.uid()) then
    raise exception 'NOT_ALLOWED';
  end if;
  perform private.finalize_attempt(p_attempt);
end $$;

-- Correct answers. Students get rows only after submitting, if the teacher allows it,
-- and only once the test has closed (when it has a closing time).
create function public.attempt_review(p_attempt uuid)
returns table (question_id uuid, answer text, explanation_en text, explanation_vi text)
language sql stable security definer set search_path = '' as $$
  select k.question_id, k.answer, k.explanation_en, k.explanation_vi
  from public.attempts a
  join public.tests t on t.id = a.test_id
  join public.test_questions tq on tq.test_id = t.id
  join public.question_keys k on k.question_id = tq.question_id
  where a.id = p_attempt and private.sees_attempt(a.id)
    and (private.is_staff()
         or (a.submitted_at is not null and t.show_answers and (t.closes_at is null or now() >= t.closes_at)))
$$;

-- Closes attempts whose time ran out in an abandoned tab, so results are complete.
create function public.finalize_expired(p_test uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff() then raise exception 'NOT_ALLOWED'; end if;
  perform private.finalize_attempt(id) from public.attempts
  where test_id = p_test and submitted_at is null and expires_at <= now();
end $$;

create function public.join_class(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  if private.my_role() is distinct from 'student'::public.user_role then raise exception 'NOT_ALLOWED'; end if;
  select id into c from public.classes where join_code = upper(trim(p_code));
  if c is null then raise exception 'BAD_CODE'; end if;
  insert into public.enrollments (class_id, student_id) values (c, auth.uid()) on conflict do nothing;
  return c;
end $$;

create function public.submit_project(p_project uuid, p_content text, p_link text, p_file text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_submit(p_project) then raise exception 'NOT_ALLOWED'; end if;
  if trim(coalesce(p_content, '')) = '' and p_link is null and p_file is null then
    raise exception 'EMPTY_SUBMISSION';
  end if;
  if p_file is not null and not exists (
    select 1 from storage.objects where bucket_id = 'project-files' and name = p_file
      and name like p_project::text || '/' || auth.uid()::text || '/%') then
    raise exception 'NOT_ALLOWED';
  end if;
  insert into public.submissions (project_id, student_id, content, link_url, file_path)
  values (p_project, auth.uid(), coalesce(p_content, ''), p_link, p_file)
  on conflict (project_id, student_id) do update
    set content = excluded.content, link_url = excluded.link_url,
        file_path = excluded.file_path, submitted_at = now()
    where submissions.graded_at is null;
  if not found then raise exception 'NOT_ALLOWED'; end if;
end $$;

create function public.grade_submission(p_submission uuid, p_scores jsonb, p_feedback text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.submissions; r jsonb; total numeric;
begin
  select * into s from public.submissions where id = p_submission for update;
  if s.id is null or not (private.manages_project(s.project_id) or private.teaches_student(s.student_id)) then
    raise exception 'NOT_ALLOWED';
  end if;
  select rubric into r from public.projects where id = s.project_id;
  if jsonb_typeof(p_scores) is distinct from 'array' or jsonb_array_length(p_scores) <> jsonb_array_length(r) then
    raise exception 'BAD_SCORE';
  end if;
  if exists (select 1 from generate_series(0, jsonb_array_length(r) - 1) i
             where jsonb_typeof(p_scores -> i) <> 'number'
                or (p_scores ->> i)::numeric not between 0 and (r -> i ->> 'max')::numeric) then
    raise exception 'BAD_SCORE';
  end if;
  select sum(v::numeric) into total from jsonb_array_elements_text(p_scores) v;
  update public.submissions set rubric_scores = p_scores, score = total,
    feedback = nullif(trim(p_feedback), ''), graded_by = auth.uid(), graded_at = now()
  where id = p_submission;
end $$;

-- ---------- atomic saves; security invoker, so RLS decides ----------
create function public.save_lesson(p_id uuid, p jsonb, p_vocab jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare v_id uuid := p_id;
begin
  if v_id is null then
    insert into public.lessons (topic_id, title_en, title_vi, content_en, content_vi, video_url, position, published)
    values ((p ->> 'topic_id')::uuid, p ->> 'title_en', p ->> 'title_vi', p ->> 'content_en', p ->> 'content_vi',
            p ->> 'video_url', (p ->> 'position')::int, (p ->> 'published')::boolean)
    returning id into v_id;
  else
    update public.lessons set topic_id = (p ->> 'topic_id')::uuid, title_en = p ->> 'title_en',
      title_vi = p ->> 'title_vi', content_en = p ->> 'content_en', content_vi = p ->> 'content_vi',
      video_url = p ->> 'video_url', position = (p ->> 'position')::int,
      published = (p ->> 'published')::boolean, updated_at = now()
    where id = v_id;
    if not found then raise exception 'NOT_ALLOWED'; end if;
    delete from public.vocabulary where lesson_id = v_id;
  end if;
  insert into public.vocabulary (lesson_id, term_en, ipa, meaning_vi, example_en, position)
  select v_id, e ->> 'term_en', coalesce(e ->> 'ipa', ''), e ->> 'meaning_vi', coalesce(e ->> 'example_en', ''), n
  from jsonb_array_elements(p_vocab) with ordinality x(e, n);
  return v_id;
end $$;

create function public.save_question(p_id uuid, p jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare v_id uuid := p_id; v_type public.question_type := (p ->> 'type')::public.question_type;
  v_answer text := trim(p ->> 'answer'); v_options jsonb := coalesce(p -> 'options', '[]');
begin
  if (v_type = 'numeric' and private.to_number(v_answer) is null)
     or (v_type = 'truefalse' and v_answer not in ('true', 'false'))
     or (v_type = 'mcq' and (jsonb_array_length(v_options) < 2 or v_answer !~ '^\d$'
         or v_answer::int >= jsonb_array_length(v_options))) then
    raise exception 'BAD_ANSWER';
  end if;
  if v_id is null then
    insert into public.questions (topic_id, type, prompt_en, prompt_vi, options, difficulty)
    values ((p ->> 'topic_id')::uuid, v_type, p ->> 'prompt_en', p ->> 'prompt_vi', v_options, (p ->> 'difficulty')::int)
    returning id into v_id;
  else
    update public.questions set topic_id = (p ->> 'topic_id')::uuid, type = v_type, prompt_en = p ->> 'prompt_en',
      prompt_vi = p ->> 'prompt_vi', options = v_options, difficulty = (p ->> 'difficulty')::int
    where id = v_id;
    if not found then raise exception 'NOT_ALLOWED'; end if;
  end if;
  insert into public.question_keys (question_id, answer, explanation_en, explanation_vi)
  values (v_id, v_answer, coalesce(p ->> 'explanation_en', ''), coalesce(p ->> 'explanation_vi', ''))
  on conflict (question_id) do update set answer = excluded.answer,
    explanation_en = excluded.explanation_en, explanation_vi = excluded.explanation_vi;
  return v_id;
end $$;

-- p_questions: [{ "id": uuid, "points": number }] in order; null leaves the list untouched.
create function public.save_test(p_id uuid, p jsonb, p_questions jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare v_id uuid := p_id;
begin
  if (p ->> 'published')::boolean and (case when p_questions is null
        then not exists (select 1 from public.test_questions where test_id = v_id)
        else jsonb_array_length(p_questions) = 0 end) then
    raise exception 'TEST_EMPTY';
  end if;
  if v_id is null then
    insert into public.tests (title_en, title_vi, grade, class_id, duration_minutes, max_attempts,
                              show_answers, opens_at, closes_at, published)
    values (p ->> 'title_en', p ->> 'title_vi', (p ->> 'grade')::int, (p ->> 'class_id')::uuid,
            (p ->> 'duration_minutes')::int, (p ->> 'max_attempts')::int, (p ->> 'show_answers')::boolean,
            (p ->> 'opens_at')::timestamptz, (p ->> 'closes_at')::timestamptz, (p ->> 'published')::boolean)
    returning id into v_id;
  else
    update public.tests set title_en = p ->> 'title_en', title_vi = p ->> 'title_vi', grade = (p ->> 'grade')::int,
      class_id = (p ->> 'class_id')::uuid, duration_minutes = (p ->> 'duration_minutes')::int,
      max_attempts = (p ->> 'max_attempts')::int, show_answers = (p ->> 'show_answers')::boolean,
      opens_at = (p ->> 'opens_at')::timestamptz, closes_at = (p ->> 'closes_at')::timestamptz,
      published = (p ->> 'published')::boolean
    where id = v_id;
    if not found then raise exception 'NOT_ALLOWED'; end if;
  end if;
  if p_questions is not null then
    delete from public.test_questions where test_id = v_id;
    insert into public.test_questions (test_id, question_id, position, points)
    select v_id, (e ->> 'id')::uuid, n, (e ->> 'points')::numeric
    from jsonb_array_elements(p_questions) with ordinality x(e, n);
  end if;
  return v_id;
end $$;

-- ---------- reports ----------
create function public.class_report(p_class uuid)
returns table (student_id uuid, full_name text, email text, lessons_done bigint,
               tests_done bigint, test_avg numeric, projects_done bigint, project_avg numeric)
language sql stable security definer set search_path = '' as $$
  with best as (
    select a.student_id, a.test_id, max(a.score / nullif(a.max_score, 0)) r
    from public.attempts a where a.submitted_at is not null group by 1, 2)
  select p.id, p.full_name, p.email,
    (select count(*) from public.lesson_progress lp where lp.student_id = p.id),
    (select count(*) from best b where b.student_id = p.id),
    (select round(avg(b.r) * 10, 1) from best b where b.student_id = p.id),
    (select count(*) from public.submissions s where s.student_id = p.id),
    (select round(avg(s.score / (select sum((c ->> 'max')::numeric) from jsonb_array_elements(pr.rubric) c)) * 10, 1)
       from public.submissions s join public.projects pr on pr.id = s.project_id
       where s.student_id = p.id and s.graded_at is not null)
  from public.enrollments e join public.profiles p on p.id = e.student_id
  where e.class_id = p_class and private.teaches_class(p_class)
  order by p.full_name
$$;

create function public.test_question_stats(p_test uuid)
returns table (question_id uuid, correct bigint, total bigint)
language sql stable security definer set search_path = '' as $$
  select aa.question_id, count(*) filter (where aa.is_correct), count(*)
  from public.attempt_answers aa join public.attempts a on a.id = aa.attempt_id
  where a.test_id = p_test and a.submitted_at is not null and private.sees_attempt(a.id)
  group by 1
$$;

create function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  return jsonb_build_object(
    'students', (select count(*) from public.profiles where role = 'student'),
    'teachers', (select count(*) from public.profiles where role = 'teacher'),
    'locked', (select count(*) from public.profiles where not active),
    'classes', (select count(*) from public.classes),
    'lessons', (select count(*) from public.lessons where published),
    'questions', (select count(*) from public.questions),
    'tests', (select count(*) from public.tests where published),
    'projects', (select count(*) from public.projects where published),
    'ungraded', (select count(*) from public.submissions where graded_at is null),
    'by_grade', (select jsonb_agg(jsonb_build_object(
        'grade', g,
        'students', (select count(*) from public.profiles where role = 'student' and grade = g),
        'lessons_done', (select count(*) from public.lesson_progress lp
                         join public.profiles p on p.id = lp.student_id where p.grade = g),
        'attempts', (select count(*) from public.attempts a join public.tests t on t.id = a.test_id
                     where t.grade = g and a.submitted_at is not null),
        'test_avg', (select round(avg(a.score / nullif(a.max_score, 0)) * 10, 1) from public.attempts a
                     join public.tests t on t.id = a.test_id where t.grade = g and a.submitted_at is not null)
      ) order by g) from generate_series(6, 9) g));
end $$;

create function public.admin_update_user(p_user uuid, p_name text, p_role public.user_role, p_grade int, p_active boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if p_user = auth.uid() and (p_role <> 'admin' or not p_active) then raise exception 'SELF_DEMOTE'; end if;
  if p_role = 'student' and exists (select 1 from public.classes where teacher_id = p_user) then
    raise exception 'HAS_CLASSES';
  end if;
  update public.profiles set full_name = trim(p_name), role = p_role, grade = p_grade, active = p_active
  where id = p_user;
  if not found then raise exception 'NOT_ALLOWED'; end if;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on all functions in schema private from public;
grant execute on function private.to_number, private.is_right to authenticated;
