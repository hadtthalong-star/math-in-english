-- Test Center: five kinds of test, four skills, short and written answers marked by a teacher.
-- Mini Projects: the sections of the original project, groups, several files.

-- ---------- question types and skills ----------
drop function private.is_right(public.question_type, text, text);
alter table public.questions alter column type type text using type::text;
drop function public.save_question(uuid, jsonb);
drop type public.question_type;

alter table public.questions
  add constraint questions_type check (type in ('mcq', 'truefalse', 'numeric', 'text', 'open')),
  add column skill text not null default 'math' check (skill in ('word', 'sentence', 'paragraph', 'math')),
  add column unit text not null default '' check (length(unit) <= 40),
  add column lesson_id uuid references public.lessons on delete set null,
  -- Set when the question was taken from an approved section. source_label stays when the section is deleted.
  add column section_id uuid references public.material_sections on delete set null,
  add column source_key text,
  add column source_label text not null default '',
  add column search text generated always as (lower(prompt_en || ' ' || prompt_vi)) stored;
create index on public.questions (lesson_id);
create index on public.questions (section_id);
create unique index questions_source on public.questions (section_id, source_key) where source_key is not null;

-- A written answer may have no model answer.
alter table public.question_keys drop constraint question_keys_answer_check;

create function private.is_right(p_type text, p_response text, p_answer text) returns boolean
language sql immutable set search_path = '' as $$
  select case p_type
    when 'numeric' then coalesce(abs(private.to_number(p_response) - private.to_number(p_answer)) < 0.000001, false)
    else private.item_right(p_type, p_response, p_answer) end
$$;

-- ---------- tests ----------
alter table public.tests
  add column kind text not null default 'progress' check (kind in ('placement', 'lesson', 'chapter', 'progress', 'exit')),
  add column topic_id uuid references public.topics on delete set null,
  add column lesson_id uuid references public.lessons on delete set null;
create index on public.tests (topic_id);
create index on public.tests (lesson_id);

-- marked_at: every answer has its marks. Empty while written answers wait for the teacher.
alter table public.attempts add column marked_at timestamptz;
update public.attempts set marked_at = submitted_at where submitted_at is not null;

alter table public.attempt_answers drop constraint attempt_answers_response_check;
alter table public.attempt_answers
  add constraint attempt_answers_response_check check (length(response) <= 5000),
  -- Kept with the answer, so later changes to the question do not rewrite old results.
  add column skill text not null default 'math',
  add column max_points numeric(5,2),
  add column comment text not null default '' check (length(comment) <= 2000),
  add column marked_by uuid references public.profiles on delete set null;
update public.attempt_answers aa set max_points = tq.points
from public.attempts a join public.test_questions tq on tq.test_id = a.test_id
where a.id = aa.attempt_id and tq.question_id = aa.question_id and a.submitted_at is not null;
create index on public.attempts (test_id) where submitted_at is not null and marked_at is null;

create or replace function private.finalize_attempt(p_attempt uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.attempts;
begin
  select * into a from public.attempts where id = p_attempt for update;
  if a.id is null or a.submitted_at is not null then return; end if;

  insert into public.attempt_answers (attempt_id, question_id)
  select a.id, question_id from public.test_questions where test_id = a.test_id
  on conflict do nothing;

  update public.attempt_answers aa
  set is_correct = r.good, skill = r.skill, max_points = r.points,
      -- A written answer waits for the teacher, unless nothing was written.
      points = case when r.good then r.points when r.good is null and trim(aa.response) <> '' then null else 0 end
  from (select tq.question_id, tq.points, q.skill, private.is_right(q.type, x.response, k.answer) good
        from public.test_questions tq
        join public.questions q on q.id = tq.question_id
        join public.question_keys k on k.question_id = q.id
        join public.attempt_answers x on x.attempt_id = a.id and x.question_id = q.id
        where tq.test_id = a.test_id) r
  where aa.attempt_id = a.id and aa.question_id = r.question_id;

  update public.attempts set
    submitted_at = least(now(), a.expires_at),
    marked_at = case when not exists (select 1 from public.attempt_answers where attempt_id = a.id and points is null) then now() end,
    score = (select coalesce(sum(points), 0) from public.attempt_answers where attempt_id = a.id),
    max_score = (select coalesce(sum(points), 0) from public.test_questions where test_id = a.test_id)
  where id = a.id;
end $$;

create or replace function public.save_answer(p_attempt uuid, p_question uuid, p_response text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.attempts; v_type text;
begin
  -- Row lock: a save cannot slip in while the attempt is being graded.
  select * into a from public.attempts where id = p_attempt and student_id = auth.uid() for share;
  if a.id is null or private.my_role() is distinct from 'student'::public.user_role then
    raise exception 'NOT_ALLOWED';
  end if;
  if a.submitted_at is not null or now() > a.expires_at + interval '5 seconds' then
    raise exception 'TIME_UP';
  end if;
  select q.type into v_type from public.test_questions tq join public.questions q on q.id = tq.question_id
  where tq.test_id = a.test_id and tq.question_id = p_question;
  if v_type is null then raise exception 'NOT_ALLOWED'; end if;
  insert into public.attempt_answers (attempt_id, question_id, response)
  values (p_attempt, p_question, left(coalesce(p_response, ''), case v_type when 'open' then 5000 else 200 end))
  on conflict (attempt_id, question_id) do update set response = excluded.response;
end $$;

-- p_marks: [{ "question_id": uuid, "points": number, "comment": text }]. Written answers get their marks here;
-- a short answer may be corrected when its wording was right after all.
create function public.mark_attempt(p_attempt uuid, p_marks jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.attempts; n int;
begin
  select * into a from public.attempts where id = p_attempt for update;
  if a.id is null or not private.is_staff() or not (private.manages_test(a.test_id) or private.teaches_student(a.student_id)) then
    raise exception 'NOT_ALLOWED';
  end if;
  if a.submitted_at is null or jsonb_typeof(p_marks) is distinct from 'array' then raise exception 'NOT_ALLOWED'; end if;
  if exists (select 1 from jsonb_array_elements(p_marks) e
             left join public.attempt_answers aa on aa.attempt_id = a.id and aa.question_id = (e ->> 'question_id')::uuid
             left join public.questions q on q.id = aa.question_id
             where q.id is null or q.type not in ('open', 'text') or jsonb_typeof(e -> 'points') is distinct from 'number'
                or (e ->> 'points')::numeric not between 0 and aa.max_points) then
    raise exception 'BAD_SCORE';
  end if;
  update public.attempt_answers aa set points = (e ->> 'points')::numeric, comment = left(trim(coalesce(e ->> 'comment', '')), 2000),
    is_correct = case when q.type = 'text' then (e ->> 'points')::numeric = aa.max_points end, marked_by = auth.uid()
  from jsonb_array_elements(p_marks) e, public.questions q
  where aa.attempt_id = a.id and aa.question_id = (e ->> 'question_id')::uuid and q.id = aa.question_id;
  select count(*) into n from public.attempt_answers where attempt_id = a.id and points is null;
  update public.attempts set score = (select coalesce(sum(points), 0) from public.attempt_answers where attempt_id = a.id),
    marked_at = case when n = 0 then now() end
  where id = a.id;
end $$;

-- Points by skill, from the best marked attempt at each test. RLS decides whose results are counted.
create function public.skill_report(p_class uuid default null, p_student uuid default null, p_test uuid default null)
returns table (student_id uuid, skill text, points numeric, max_points numeric)
language sql stable set search_path = '' as $$
  with best as (
    select distinct on (a.student_id, a.test_id) a.id, a.student_id from public.attempts a
    where a.marked_at is not null and (p_student is null or a.student_id = p_student) and (p_test is null or a.test_id = p_test)
      and (p_class is null or a.student_id in (select e.student_id from public.enrollments e where e.class_id = p_class))
    order by a.student_id, a.test_id, a.score / nullif(a.max_score, 0) desc nulls last, a.submitted_at desc)
  select b.student_id, aa.skill, sum(aa.points), sum(aa.max_points)
  from best b join public.attempt_answers aa on aa.attempt_id = b.id group by 1, 2
$$;

create function public.save_question(p_id uuid, p jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare v_id uuid := p_id; v_type text := p ->> 'type'; v_answer text := trim(coalesce(p ->> 'answer', ''));
  v_options jsonb := coalesce(p -> 'options', '[]'); v_practice boolean := coalesce((p ->> 'practice')::boolean, false);
  v_skill text := coalesce(p ->> 'skill', 'math'); v_lesson uuid := (p ->> 'lesson_id')::uuid; v_topic uuid := (p ->> 'topic_id')::uuid;
begin
  if (v_type = 'numeric' and private.to_number(v_answer) is null)
     or (v_type = 'truefalse' and v_answer not in ('true', 'false'))
     or (v_type = 'text' and private.plain_text(v_answer) = '')
     or (v_type = 'mcq' and (jsonb_array_length(v_options) < 2 or v_answer !~ '^\d$'
         or v_answer::int >= jsonb_array_length(v_options))) then
    raise exception 'BAD_ANSWER';
  end if;
  -- Practice is marked at once, with nobody to read a written answer.
  if v_practice and v_type = 'open' then raise exception 'PRACTICE_OPEN'; end if;
  if v_lesson is not null and not exists (select 1 from public.lessons where id = v_lesson and topic_id = v_topic) then raise exception 'BAD_SCOPE'; end if;
  if v_id is null then
    insert into public.questions (topic_id, lesson_id, type, skill, unit, prompt_en, prompt_vi, options, difficulty, practice)
    values (v_topic, v_lesson, v_type, v_skill, coalesce(p ->> 'unit', ''), p ->> 'prompt_en', p ->> 'prompt_vi', v_options, (p ->> 'difficulty')::int, v_practice)
    returning id into v_id;
  else
    update public.questions set topic_id = v_topic, lesson_id = v_lesson, type = v_type, skill = v_skill, unit = coalesce(p ->> 'unit', ''), prompt_en = p ->> 'prompt_en',
      prompt_vi = p ->> 'prompt_vi', options = v_options, difficulty = (p ->> 'difficulty')::int, practice = v_practice
    where id = v_id;
    if not found then raise exception 'NOT_ALLOWED'; end if;
  end if;
  insert into public.question_keys (question_id, answer, explanation_en, explanation_vi)
  values (v_id, v_answer, coalesce(p ->> 'explanation_en', ''), coalesce(p ->> 'explanation_vi', ''))
  on conflict (question_id) do update set answer = excluded.answer,
    explanation_en = excluded.explanation_en, explanation_vi = excluded.explanation_vi;
  return v_id;
end $$;

-- Questions taken from published sections of one lesson. One already in the bank is left as it is.
create function public.add_source_questions(p_lesson uuid, p_label text, p_items jsonb) returns int
language plpgsql set search_path = '' as $$
declare e jsonb; v_id uuid; n int := 0; v_topic uuid;
begin
  if not private.is_staff() then raise exception 'NOT_ALLOWED'; end if;
  select topic_id into v_topic from public.lessons where id = p_lesson;
  if v_topic is null then raise exception 'NOT_ALLOWED'; end if;
  for e in select * from jsonb_array_elements(p_items) loop
    if not private.section_live((e ->> 'section_id')::uuid) then raise exception 'SOURCE_CLOSED'; end if;
    insert into public.questions (topic_id, lesson_id, type, skill, unit, prompt_en, options, section_id, source_key, source_label)
    values (v_topic, p_lesson, e ->> 'type', e ->> 'skill', coalesce(e ->> 'unit', ''), e ->> 'prompt', coalesce(e -> 'options', '[]'),
            (e ->> 'section_id')::uuid, e ->> 'key', left(p_label || ', ' || (e ->> 'label'), 300))
    on conflict (section_id, source_key) where source_key is not null do nothing returning id into v_id;
    if v_id is null then continue; end if;
    insert into public.question_keys (question_id, answer, explanation_en) values (v_id, coalesce(e ->> 'answer', ''), coalesce(e ->> 'explanation', ''));
    n := n + 1; v_id := null;
  end loop;
  return n;
end $$;

create or replace function public.save_test(p_id uuid, p jsonb, p_questions jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare v_id uuid := p_id; v_kind text := coalesce(p ->> 'kind', 'progress'); v_grade int := (p ->> 'grade')::int;
  v_topic uuid := (p ->> 'topic_id')::uuid; v_lesson uuid := (p ->> 'lesson_id')::uuid;
begin
  if v_lesson is not null then select topic_id into v_topic from public.lessons where id = v_lesson; end if;
  if (v_kind in ('lesson', 'exit') and v_lesson is null) or (v_kind = 'chapter' and v_topic is null)
     or (v_topic is not null and not exists (select 1 from public.topics where id = v_topic and grade = v_grade)) then
    raise exception 'BAD_SCOPE';
  end if;
  if (p ->> 'published')::boolean and (case when p_questions is null
        then not exists (select 1 from public.test_questions where test_id = v_id)
        else jsonb_array_length(p_questions) = 0 end) then
    raise exception 'TEST_EMPTY';
  end if;
  if v_id is null then
    insert into public.tests (title_en, title_vi, kind, topic_id, lesson_id, grade, class_id, duration_minutes, max_attempts,
                              show_answers, opens_at, closes_at, published)
    values (p ->> 'title_en', p ->> 'title_vi', v_kind, v_topic, v_lesson, v_grade, (p ->> 'class_id')::uuid,
            (p ->> 'duration_minutes')::int, (p ->> 'max_attempts')::int, (p ->> 'show_answers')::boolean,
            (p ->> 'opens_at')::timestamptz, (p ->> 'closes_at')::timestamptz, (p ->> 'published')::boolean)
    returning id into v_id;
  else
    update public.tests set title_en = p ->> 'title_en', title_vi = p ->> 'title_vi', kind = v_kind, topic_id = v_topic, lesson_id = v_lesson,
      grade = v_grade, class_id = (p ->> 'class_id')::uuid, duration_minutes = (p ->> 'duration_minutes')::int,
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
  -- A question taken from the source does not get round the approval of the original.
  if (p ->> 'published')::boolean and exists (
    select 1 from public.test_questions tq join public.questions q on q.id = tq.question_id
    where tq.test_id = v_id and q.source_label <> '' and not coalesce(private.section_live(q.section_id), false)) then
    raise exception 'SOURCE_CLOSED';
  end if;
  return v_id;
end $$;

-- ---------- projects ----------
alter table public.projects
  -- [{ "key", "title", "pieces": [{ "text" } | { "rows" }] }]: Overview, Project Goal, Required Contents, …
  add column parts jsonb not null default '[]' check (jsonb_typeof(parts) = 'array'),
  add column section_id uuid references public.material_sections on delete set null,
  add column source_label text not null default '',
  add column team boolean not null default false,
  add constraint projects_team check (not team or class_id is not null);
create index on public.projects (section_id);

create table public.project_groups (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  position int not null default 0,
  unique (id, project_id)
);
create index on public.project_groups (project_id);
create table public.project_members (
  project_id uuid not null,
  group_id uuid not null,
  student_id uuid not null references public.profiles on delete cascade,
  primary key (project_id, student_id),
  foreign key (group_id, project_id) references public.project_groups (id, project_id) on delete cascade
);
create index on public.project_members (group_id);
create index on public.project_members (student_id);

-- student_id of a group's work: the member who sent it last.
alter table public.submissions
  add column group_id uuid unique references public.project_groups on delete restrict,
  add column files jsonb not null default '[]' check (jsonb_typeof(files) = 'array' and jsonb_array_length(files) <= 5);
update public.submissions set files = jsonb_build_array(jsonb_build_object('path', file_path, 'name', regexp_replace(file_path, '^.*/', ''))) where file_path is not null;
alter table public.submissions drop column file_path, drop constraint submissions_project_id_student_id_key;
create unique index submissions_single on public.submissions (project_id, student_id) where group_id is null;
create index on public.submissions (project_id);

create function private.my_group(p_project uuid) returns uuid
language sql stable security definer set search_path = '' as
$$ select group_id from public.project_members where project_id = p_project and student_id = auth.uid() and private.my_role() = 'student' $$;
create function private.in_group(p_group uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select private.my_role() = 'student' and exists (select 1 from public.project_members where group_id = p_group and student_id = auth.uid()) $$;
create function private.team_file(p_name text) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.submissions s where s.project_id = private.path_uuid(p_name, 1) and s.group_id is not null
     and private.in_group(s.group_id) and s.files @> jsonb_build_array(jsonb_build_object('path', p_name))) $$;

create or replace function private.can_submit(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.projects p
     where p.id = p_project and p.published and private.targets_me(p.grade, p.class_id)
       and (not p.team or private.my_group(p.id) is not null)
       and not exists (select 1 from public.submissions s where s.project_id = p.id and s.graded_at is not null
         and case when p.team then s.group_id = private.my_group(p.id) else s.group_id is null and s.student_id = auth.uid() end)) $$;

alter table public.project_groups enable row level security;
alter table public.project_members enable row level security;
revoke all on public.project_groups, public.project_members from anon, authenticated;
grant select on public.project_groups, public.project_members to authenticated;
create policy read on public.project_groups for select to authenticated
  using (private.in_group(id) or private.manages_project(project_id)
         or exists (select 1 from public.projects p where p.id = project_id and private.teaches_class(p.class_id)));
create policy read on public.project_members for select to authenticated
  using ((student_id = auth.uid() and private.my_role() is not null) or private.manages_project(project_id) or private.teaches_student(student_id));

drop policy read on public.projects;
create policy read on public.projects for select to authenticated
  using (private.is_staff() or (published and private.targets_me(grade, class_id)) or private.my_group(id) is not null
         or exists (select 1 from public.submissions s where s.project_id = projects.id and s.student_id = auth.uid()));
drop policy read on public.submissions;
create policy read on public.submissions for select to authenticated
  using ((group_id is null and student_id = auth.uid() and private.my_role() is not null) or private.in_group(group_id)
         or private.manages_project(project_id) or private.teaches_student(student_id));
create policy project_files_team on storage.objects for select to authenticated
  using (bucket_id = 'project-files' and private.team_file(name));

-- Names of the student's own group, and nobody else's.
create function public.my_team(p_project uuid) returns table (group_name text, student_id uuid, full_name text)
language sql stable security definer set search_path = '' as
$$ select g.name, m.student_id, p.full_name from public.project_groups g join public.project_members m on m.group_id = g.id
   join public.profiles p on p.id = m.student_id where g.id = private.my_group(p_project) order by p.full_name $$;

-- p_groups: [{ "id": uuid or null, "name": text, "members": [uuid] }], the whole arrangement.
create function public.save_groups(p_project uuid, p_groups jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.projects; e jsonb; n bigint; v_id uuid; keep uuid[] := '{}';
begin
  select * into p from public.projects where id = p_project for update;
  if p.id is null or not private.manages_project(p_project) or not p.team or jsonb_typeof(p_groups) is distinct from 'array' then raise exception 'NOT_ALLOWED'; end if;
  if exists (select 1 from jsonb_array_elements(p_groups) g, jsonb_array_elements_text(g -> 'members') m
             where not exists (select 1 from public.enrollments where class_id = p.class_id and student_id = m::uuid)
               and not exists (select 1 from public.project_members where project_id = p_project and student_id = m::uuid))
     or exists (select 1 from jsonb_array_elements(p_groups) g, jsonb_array_elements_text(g -> 'members') m group by m having count(*) > 1) then
    raise exception 'NOT_ALLOWED';
  end if;
  -- Handed-in work keeps its group and authors; someone may still join until it is graded.
  if exists (select 1 from public.submissions s where s.project_id = p_project and s.group_id is not null and not exists (
       select 1 from jsonb_array_elements(p_groups) g where (g ->> 'id')::uuid = s.group_id
         and not exists (select 1 from public.project_members x where x.group_id = s.group_id and not (g -> 'members') ? x.student_id::text)
         and (s.graded_at is null or jsonb_array_length(g -> 'members') = (select count(*) from public.project_members x where x.group_id = s.group_id)))) then
    raise exception 'GROUP_IN_USE';
  end if;
  delete from public.project_members where project_id = p_project;
  for e, n in select * from jsonb_array_elements(p_groups) with ordinality loop
    v_id := null;
    update public.project_groups set name = trim(e ->> 'name'), position = n where id = (e ->> 'id')::uuid and project_id = p_project returning id into v_id;
    if v_id is null then
      insert into public.project_groups (project_id, name, position) values (p_project, trim(e ->> 'name'), n) returning id into v_id;
    end if;
    keep := keep || v_id;
    insert into public.project_members (project_id, group_id, student_id) select p_project, v_id, m::uuid from jsonb_array_elements_text(e -> 'members') m;
  end loop;
  delete from public.project_groups where project_id = p_project and id <> all (keep);
end $$;

create function private.guard_project() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.published and new.source_label <> '' and not coalesce(private.section_live(new.section_id), false)
     and (tg_op = 'INSERT' or not old.published) then
    raise exception 'SOURCE_CLOSED';
  end if;
  if tg_op = 'UPDATE' and (new.team <> old.team or (old.team and new.class_id is distinct from old.class_id)) then
    if exists (select 1 from public.submissions where project_id = new.id) then raise exception 'GROUP_IN_USE'; end if;
    delete from public.project_groups where project_id = new.id;
  end if;
  return new;
end $$;
create trigger guard_project before insert or update on public.projects for each row execute function private.guard_project();

drop function public.submit_project(uuid, text, text, text);
create function public.submit_project(p_project uuid, p_content text, p_link text, p_files jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_group uuid; v_team boolean; v_old public.submissions; v_files jsonb := coalesce(p_files, '[]');
begin
  if not private.can_submit(p_project) then raise exception 'NOT_ALLOWED'; end if;
  if jsonb_typeof(v_files) <> 'array' then raise exception 'NOT_ALLOWED'; end if;
  if trim(coalesce(p_content, '')) = '' and p_link is null and jsonb_array_length(v_files) = 0 then
    raise exception 'EMPTY_SUBMISSION';
  end if;
  select team into v_team from public.projects where id = p_project;
  if v_team then v_group := private.my_group(p_project); end if;
  -- Two members may send at once.
  perform pg_advisory_xact_lock(hashtextextended(p_project::text || coalesce(v_group, auth.uid())::text, 0));
  select * into v_old from public.submissions where project_id = p_project and (case when v_team then group_id = v_group else group_id is null and student_id = auth.uid() end);
  -- Checked again under the lock: the teacher may have graded it meanwhile.
  if v_old.graded_at is not null then raise exception 'NOT_ALLOWED'; end if;
  if exists (select 1 from jsonb_array_elements(v_files) f where jsonb_typeof(f -> 'path') is distinct from 'string' or length(coalesce(f ->> 'name', '')) not between 1 and 200
     or not (coalesce(v_old.files, '[]') @> jsonb_build_array(jsonb_build_object('path', f ->> 'path')) or exists (
       select 1 from storage.objects where bucket_id = 'project-files' and name = f ->> 'path'
         and name like p_project::text || '/' || auth.uid()::text || '/%'))) then
    raise exception 'NOT_ALLOWED';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('path', f -> 'path', 'name', f -> 'name') order by n), '[]') into v_files from jsonb_array_elements(v_files) with ordinality x(f, n);
  if v_old.id is null then
    insert into public.submissions (project_id, student_id, group_id, content, link_url, files)
    values (p_project, auth.uid(), v_group, coalesce(p_content, ''), p_link, v_files);
  else
    update public.submissions set student_id = auth.uid(), content = coalesce(p_content, ''), link_url = p_link, files = v_files, submitted_at = now() where id = v_old.id;
  end if;
end $$;

-- ---------- reports ----------
-- Work a student took part in, alone or in a group.
create function private.works_of(p_student uuid) returns setof public.submissions
language sql stable security definer set search_path = '' as
$$ select s.* from public.submissions s where (s.group_id is null and s.student_id = p_student)
     or s.group_id in (select group_id from public.project_members where student_id = p_student) $$;
create function public.student_work(p_student uuid)
returns table (id uuid, project_id uuid, title_en text, title_vi text, rubric jsonb, group_name text, submitted_at timestamptz, score numeric, graded_at timestamptz)
language sql stable security definer set search_path = '' as
$$ select s.id, p.id, p.title_en, p.title_vi, p.rubric, g.name, s.submitted_at, s.score, s.graded_at
   from private.works_of(p_student) s join public.projects p on p.id = s.project_id left join public.project_groups g on g.id = s.group_id
   where (p_student = auth.uid() and private.my_role() is not null) or private.teaches_student(p_student) order by s.submitted_at desc $$;

create or replace function public.class_report(p_class uuid)
returns table (student_id uuid, full_name text, email text, lessons_done bigint,
               tests_done bigint, test_avg numeric, projects_done bigint, project_avg numeric)
language sql stable security definer set search_path = '' as $$
  with best as (
    select a.student_id, a.test_id, max(case when a.marked_at is not null then a.score / nullif(a.max_score, 0) end) r
    from public.attempts a where a.submitted_at is not null group by 1, 2)
  select p.id, p.full_name, p.email,
    (select count(*) from public.lesson_progress lp where lp.student_id = p.id),
    (select count(*) from best b where b.student_id = p.id),
    (select round(avg(b.r) * 10, 1) from best b where b.student_id = p.id),
    (select count(*) from private.works_of(p.id)),
    (select round(avg(s.score / (select sum((c ->> 'max')::numeric) from jsonb_array_elements(pr.rubric) c)) * 10, 1)
       from private.works_of(p.id) s join public.projects pr on pr.id = s.project_id where s.graded_at is not null)
  from public.enrollments e join public.profiles p on p.id = e.student_id
  where e.class_id = p_class and private.teaches_class(p_class)
  order by p.full_name
$$;

-- Written answers have a share of the points instead of right or wrong; answers still waiting are left out.
drop function public.test_question_stats(uuid);
create function public.test_question_stats(p_test uuid)
returns table (question_id uuid, correct bigint, total bigint, share numeric)
language sql stable security definer set search_path = '' as $$
  select aa.question_id, count(*) filter (where aa.is_correct), count(*), sum(aa.points) / nullif(sum(aa.max_points), 0)
  from public.attempt_answers aa join public.attempts a on a.id = aa.attempt_id
  where a.test_id = p_test and a.submitted_at is not null and aa.points is not null and private.sees_attempt(a.id)
  group by 1
$$;

create or replace function public.admin_stats() returns jsonb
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
    'ungraded', (select count(*) from public.submissions where graded_at is null) + (select count(*) from public.attempts where submitted_at is not null and marked_at is null),
    'by_grade', (select jsonb_agg(jsonb_build_object(
        'grade', g,
        'students', (select count(*) from public.profiles where role = 'student' and grade = g),
        'lessons_done', (select count(*) from public.lesson_progress lp
                         join public.profiles p on p.id = lp.student_id where p.grade = g),
        'attempts', (select count(*) from public.attempts a join public.tests t on t.id = a.test_id
                     where t.grade = g and a.submitted_at is not null),
        'test_avg', (select round(avg(a.score / nullif(a.max_score, 0)) * 10, 1) from public.attempts a
                     join public.tests t on t.id = a.test_id where t.grade = g and a.marked_at is not null)
      ) order by g) from generate_series(6, 9) g));
end $$;

revoke execute on function private.is_right, private.my_group, private.in_group, private.team_file, private.guard_project, private.works_of,
  public.test_question_stats, public.mark_attempt, public.skill_report, public.save_question, public.add_source_questions, public.my_team, public.save_groups, public.submit_project, public.student_work from public, anon;
revoke execute on function private.works_of from authenticated;
grant execute on function private.is_right, private.my_group, private.in_group, private.team_file,
  public.test_question_stats, public.mark_attempt, public.skill_report, public.save_question, public.add_source_questions, public.my_team, public.save_groups, public.submit_project, public.student_work to authenticated;
