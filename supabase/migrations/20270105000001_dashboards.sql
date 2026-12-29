-- Dashboards by role. Everything is counted from work that was really recorded; page views are not tracked.

create index lesson_answers_answered_at_idx on public.lesson_answers (answered_at);
create index lesson_steps_done_at_idx on public.lesson_steps (done_at);
create index practice_answers_answered_at_idx on public.practice_answers (answered_at);
create index attempts_submitted_at_idx on public.attempts (submitted_at);

create view private.activity as
  select student_id, done_at as at, 'step' as what, lesson_id from public.lesson_steps
  union all select student_id, answered_at, 'answer', lesson_id from public.lesson_answers
  union all select student_id, submitted_at, 'lesson_test', lesson_id from public.lesson_attempts where submitted_at is not null
  union all select student_id, submitted_at, 'test', null from public.attempts where submitted_at is not null
  union all select student_id, answered_at, 'answer', null from public.practice_answers
  union all select student_id, submitted_at, 'worksheet', null from public.assignment_work
  union all select student_id, submitted_at, 'project', null from public.submissions;

create view private.staff_activity as
  select created_by as teacher_id, created_at as at, 'task' as what from public.assignments
  union all select created_by, created_at, 'test' from public.tests
  union all select created_by, created_at, 'project' from public.projects
  union all select created_by, created_at, 'question' from public.questions
  union all select owner_id, created_at, case kind when 'worksheet' then 'sheet' else 'plan' end from public.teacher_docs
  union all select teacher_id, created_at, 'taught' from public.teach_log
  union all select graded_by, graded_at, 'marked' from public.submissions where graded_at is not null
  union all select m.marked_by, a.marked_at, 'marked' from public.attempts a
    join (select distinct attempt_id, marked_by from public.attempt_answers where marked_by is not null) m on m.attempt_id = a.id where a.marked_at is not null
  union all select reviewed_by, reviewed_at, 'reviewed' from public.material_sections where reviewed_at is not null;

create function private.sees_student(p_student uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select (p_student = auth.uid() and private.is_student()) or private.teaches_student(p_student) $$;

-- ---------- Student ----------
create function public.student_overview(p_student uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.sees_student(p_student) then raise exception 'NOT_ALLOWED'; end if;
  return (
    with steps as (select lesson_id, array_agg(step) as done, max(done_at) as at from public.lesson_steps where student_id = p_student group by 1),
    latest as (select distinct on (item_id) item_id, lesson_id, correct, self_marked, answered_at from public.lesson_answers where student_id = p_student order by item_id, id desc),
    answers as (select lesson_id, max(answered_at) as at from latest group by 1),
    tests as (select lesson_id, round(max(score::numeric / nullif(max_score, 0)) * 10, 1) as best, max(submitted_at) as at
      from public.lesson_attempts where student_id = p_student and submitted_at is not null group by 1),
    mine as (
      select l.id, l.title_en, l.title_vi, tp.title_en as topic_en, tp.title_vi as topic_vi, tp.grade, tp.position as tpos, l.position as lpos, o.open,
        exists (select 1 from public.lesson_progress lp where lp.lesson_id = l.id and lp.student_id = p_student) as completed,
        coalesce(array_length(array(select unnest(s.done) intersect select unnest(o.open)), 1), 0) as done, te.best, greatest(s.at, a.at, te.at) as last_at
      from public.lessons l join public.topics tp on tp.id = l.topic_id
      cross join lateral (select private.open_steps(l.id) as open) o
      left join steps s on s.lesson_id = l.id left join answers a on a.lesson_id = l.id left join tests te on te.lesson_id = l.id
      where l.published and (tp.grade = (select grade from public.profiles where id = p_student) or s.at is not null or a.at is not null or te.at is not null)),
    checked as (
      select case i.step when 'notation' then 'word' when 'words' then 'word' when 'sentences' then 'sentence' else 'paragraph' end as level, i.step, x.correct
      from latest x join public.lesson_items i on i.id = x.item_id
      where x.correct is not null and not x.self_marked and i.step in ('words', 'notation', 'sentences', 'paragraph'))
    select jsonb_build_object(
      'lessons', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title_en', title_en, 'title_vi', title_vi, 'topic_en', topic_en, 'topic_vi', topic_vi,
        'open', coalesce(array_length(open, 1), 0), 'done', done, 'completed', completed, 'best', best, 'last_at', last_at) order by grade, tpos, lpos) from mine), '[]'),
      'words', jsonb_build_object(
        'learned', (select count(distinct lower(v.term_en)) from public.vocabulary v join steps s on s.lesson_id = v.lesson_id where 'words' = any (s.done)),
        'lessons', (select count(*) from steps where 'words' = any (done)),
        'recent', coalesce((select jsonb_agg(jsonb_build_object('en', term_en, 'vi', meaning_vi, 'lesson_id', lesson_id)) from (
          select v.term_en, v.meaning_vi, v.lesson_id from public.vocabulary v join public.lesson_steps s on s.lesson_id = v.lesson_id and s.student_id = p_student and s.step = 'words'
          order by s.done_at desc, v.position limit 12) r), '[]')),
      'levels', (select jsonb_agg(jsonb_build_object('level', g, 'right', (select count(*) from checked where level = g and correct), 'total', (select count(*) from checked where level = g)))
        from unnest(array['word', 'sentence', 'paragraph']) g)));
end $$;

-- ---------- Teacher ----------
create function public.class_progress(p_class uuid)
returns table (student_id uuid, steps bigint, answered bigint, correct bigint, tasks_done bigint, last_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select e.student_id,
    (select count(*) from public.lesson_steps s where s.student_id = e.student_id),
    a.answered, a.correct,
    (select count(*) from public.assignments x where x.class_id = p_class and private.task_done(e.student_id, x) is not null),
    (select max(at) from private.activity y where y.student_id = e.student_id)
  from public.enrollments e
  cross join lateral (select count(*) as answered, count(*) filter (where l.correct) as correct
    from (select distinct on (item_id) correct from public.lesson_answers where student_id = e.student_id order by item_id, id desc) l) a
  where e.class_id = p_class and private.teaches_class(p_class) $$;

create function public.class_work(p_class uuid)
returns table (kind text, id uuid, title_en text, title_vi text, due_at timestamptz, created_at timestamptz, done bigint, total bigint, waiting bigint)
language sql stable security definer set search_path = '' as $$
  with c as (select * from public.classes where id = p_class and private.teaches_class(p_class)),
  who as (select student_id from public.enrollments where class_id = p_class),
  n as (select count(*) as n from who)
  select 'task', a.id, a.title, a.title, a.due_at, a.created_at, (select count(*) from who where private.task_done(who.student_id, a) is not null), n.n, 0
  from public.assignments a join c on c.id = a.class_id cross join n
  union all
  select 'test', t.id, t.title_en, t.title_vi, t.closes_at, t.created_at, count(distinct x.student_id), n.n, count(x.id) filter (where x.marked_at is null)
  from public.tests t join c on t.class_id = c.id or (t.class_id is null and t.grade = c.grade and t.created_by = c.teacher_id) cross join n
  left join public.attempts x on x.test_id = t.id and x.submitted_at is not null and x.student_id in (select student_id from who)
  where t.published group by t.id, n.n
  union all
  select 'project', p.id, p.title_en, p.title_vi, p.due_at, p.created_at, count(s.id), case when p.team then (select count(*) from public.project_groups g where g.project_id = p.id) else n.n end,
    count(s.id) filter (where s.graded_at is null)
  from public.projects p join c on p.class_id = c.id or (p.class_id is null and p.grade = c.grade and p.created_by = c.teacher_id) cross join n
  left join public.submissions s on s.project_id = p.id and (s.group_id is not null or s.student_id in (select student_id from who))
  where p.published group by p.id, n.n
  order by 6 desc $$;

-- Questions that most students of a class got wrong at least once. Blank and unmarked answers do not count as mistakes.
create function public.common_mistakes(p_class uuid, p_limit int default 10)
returns table (source text, ref uuid, type text, prompt text, options jsonb, answer text, title_en text, title_vi text, wrong bigint, tried bigint, response text, response_count bigint)
language sql stable security definer set search_path = '' as $$
  with who as (select student_id from public.enrollments where class_id = p_class and private.teaches_class(p_class)),
  given as (
    select 'lesson' as source, a.item_id as question, null::int as n, a.student_id, a.response, a.correct from public.lesson_answers a join who using (student_id)
      where a.correct is not null and not a.self_marked
    union all
    select 'lesson', (e ->> 'item')::uuid, null, a.student_id, e ->> 'response', (e ->> 'correct')::boolean
      from public.lesson_attempts a join who using (student_id) cross join lateral jsonb_array_elements(a.results) e where a.submitted_at is not null
    union all
    select 'test', aa.question_id, null, a.student_id, aa.response, aa.is_correct
      from public.attempts a join who using (student_id) join public.attempt_answers aa on aa.attempt_id = a.id where a.submitted_at is not null and aa.is_correct is not null
    union all
    select 'sheet', w.assignment_id, k::int, w.student_id, e ->> 'response', (e ->> 'correct')::boolean
      from public.assignment_work w join who using (student_id) join public.assignments s on s.id = w.assignment_id and s.class_id = p_class
      cross join lateral jsonb_array_elements(w.results) with ordinality x(e, k) where e ->> 'correct' is not null),
  tally as (
    select g.source, g.question, g.n, count(distinct g.student_id) filter (where not g.correct) as wrong, count(distinct g.student_id) as tried,
      mode() within group (order by g.response) filter (where not g.correct) as response
    from given g where trim(coalesce(g.response, '')) <> '' group by 1, 2, 3 having bool_or(not g.correct)
    order by 4 desc, 5, 2, 3 limit least(greatest(p_limit, 1), 50))
  select t.source, case t.source when 'lesson' then i.lesson_id else t.question end, coalesce(i.type, q.type, s.content -> 'questions' -> (t.n - 1) ->> 'type'),
    coalesce(i.prompt_en, q.prompt_en, s.content -> 'questions' -> (t.n - 1) ->> 'prompt'), coalesce(i.options, q.options, s.content -> 'questions' -> (t.n - 1) -> 'options', '[]'),
    coalesce(ik.answer, qk.answer, sk.keys -> (t.n - 1) ->> 'answer', ''), coalesce(l.title_en, s.title, ''), coalesce(l.title_vi, s.title, ''), t.wrong, t.tried, t.response,
    (select count(distinct g.student_id) from given g where g.source = t.source and g.question = t.question and g.n is not distinct from t.n and not g.correct and g.response = t.response)
  from tally t
  left join public.lesson_items i on t.source = 'lesson' and i.id = t.question left join public.lesson_item_keys ik on ik.item_id = i.id left join public.lessons l on l.id = i.lesson_id
  left join public.questions q on t.source = 'test' and q.id = t.question left join public.question_keys qk on qk.question_id = q.id
  left join public.assignments s on t.source = 'sheet' and s.id = t.question left join public.assignment_keys sk on sk.assignment_id = s.id
  where coalesce(i.id, q.id, s.id) is not null
  order by t.wrong desc, t.tried, t.question, t.n $$;

-- ---------- Administrator ----------
create function public.usage_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  t0 timestamptz := p_from::timestamp at time zone 'Asia/Ho_Chi_Minh';
  t1 timestamptz := (p_to + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh';
  v_unit text := case when p_to - p_from <= 31 then 'day' when p_to - p_from <= 190 then 'week' else 'month' end;
begin
  if not private.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if p_from is null or p_to is null or p_from > p_to or p_to - p_from > 1100 then raise exception 'BAD_PERIOD'; end if;
  return (
    with act as materialized (select * from private.activity where at >= t0 and at < t1),
    staff as materialized (select * from private.staff_activity where at >= t0 and at < t1 and teacher_id is not null),
    per as materialized (select student_id, count(*) filter (where what = 'step') as steps, count(*) filter (where what = 'answer') as answers,
        count(*) filter (where what = 'lesson_test') as lesson_tests, count(*) filter (where what = 'test') as tests,
        count(*) filter (where what = 'worksheet') as worksheets, count(*) filter (where what = 'project') as projects,
        count(distinct (at at time zone 'Asia/Ho_Chi_Minh')::date) as days, max(at) as last_at from act group by 1),
    marks as materialized (select a.student_id, a.test_id, a.score / nullif(a.max_score, 0) * 10 as mark from public.attempts a
      where a.marked_at is not null and a.submitted_at >= t0 and a.submitted_at < t1),
    slots as (select d::date as d from generate_series(date_trunc(v_unit, p_from::timestamp), p_to::timestamp, ('1 ' || v_unit)::interval) d)
    select jsonb_build_object(
      'unit', v_unit,
      'totals', jsonb_build_object('active_students', (select count(*) from per), 'active_teachers', (select count(distinct teacher_id) from staff),
        'steps', coalesce((select sum(steps) from per), 0), 'answers', coalesce((select sum(answers) from per), 0), 'tests', coalesce((select sum(tests + lesson_tests) from per), 0),
        'handed_in', coalesce((select sum(worksheets + projects) from per), 0), 'taught', (select count(*) from staff where what = 'taught'), 'tasks', (select count(*) from staff where what = 'task')),
      'timeline', (select jsonb_agg(jsonb_build_object('from', s.d, 'students', coalesce(x.students, 0), 'actions', coalesce(x.actions, 0)) order by s.d)
        from slots s left join (select date_trunc(v_unit, at at time zone 'Asia/Ho_Chi_Minh')::date as d, count(distinct student_id) as students, count(*) as actions from act group by 1) x on x.d = s.d),
      'classes', coalesce((select jsonb_agg(to_jsonb(r) order by r.grade, r.name) from (
        select c.id, c.name, c.grade, c.school_year, coalesce(nullif(t.full_name, ''), t.email) as teacher, count(e.student_id) as students, count(p.student_id) as active,
          coalesce(sum(p.steps), 0) as steps, coalesce(sum(p.answers), 0) as answers, coalesce(sum(p.tests + p.lesson_tests), 0) as tests, coalesce(sum(p.worksheets + p.projects), 0) as handed_in,
          (select round(avg(m.mark), 1) from marks m join public.enrollments e2 on e2.student_id = m.student_id where e2.class_id = c.id) as test_avg, max(p.last_at) as last_at
        from public.classes c join public.profiles t on t.id = c.teacher_id left join public.enrollments e on e.class_id = c.id left join per p on p.student_id = e.student_id
        group by c.id, t.id) r), '[]'),
      'teachers', coalesce((select jsonb_agg(to_jsonb(r) order by r.name) from (
        select t.id, coalesce(nullif(t.full_name, ''), t.email) as name, t.active, (select count(*) from public.classes c where c.teacher_id = t.id) as classes,
          (select count(distinct e.student_id) from public.classes c join public.enrollments e on e.class_id = c.id where c.teacher_id = t.id) as students,
          count(*) filter (where s.what = 'task') as tasks, count(*) filter (where s.what = 'test') as tests, count(*) filter (where s.what = 'project') as projects,
          count(*) filter (where s.what = 'question') as questions, count(*) filter (where s.what = 'sheet') as sheets, count(*) filter (where s.what = 'plan') as plans,
          count(*) filter (where s.what = 'taught') as taught, count(*) filter (where s.what = 'marked') as marked, count(*) filter (where s.what = 'reviewed') as reviewed, max(s.at) as last_at
        from public.profiles t left join staff s on s.teacher_id = t.id where t.role = 'teacher' or s.teacher_id is not null group by t.id) r), '[]'),
      'materials', (select jsonb_agg(to_jsonb(r) order by r.grade) from (
        select g as grade, (select count(*) from public.material_sources m where m.grade = g) as files,
          (select count(*) from public.material_sections m where m.grade = g) as sections,
          (select count(*) from public.material_sections m where m.grade = g and m.status = 'approved') as approved,
          (select count(*) from public.material_sections m where m.grade = g and m.published) as published,
          (select count(*) from public.material_flags f join public.material_sections m on m.id = f.section_id where m.grade = g and f.level = 'error' and f.resolved_at is null) as errors,
          (select count(*) from public.lessons l join public.topics tp on tp.id = l.topic_id where tp.grade = g and l.published) as lessons,
          (select count(distinct a.lesson_id) from act a join public.lessons l on l.id = a.lesson_id join public.topics tp on tp.id = l.topic_id where tp.grade = g) as studied
        from generate_series(6, 9) g) r),
      'lessons', coalesce((select jsonb_agg(to_jsonb(r) order by r.students desc, r.actions desc) from (
        select l.id, l.title_en, l.title_vi, tp.grade, count(distinct a.student_id) as students, count(*) as actions
        from act a join public.lessons l on l.id = a.lesson_id join public.topics tp on tp.id = l.topic_id group by l.id, tp.id order by 5 desc, 6 desc, l.title_en limit 50) r), '[]'),
      'tests', coalesce((select jsonb_agg(to_jsonb(r) order by r.attempts desc, r.title_en) from (
        select t.id, t.title_en, t.title_vi, t.kind, t.grade, c.name as class_name, count(a.id) as attempts, count(distinct a.student_id) as students,
          count(a.id) filter (where a.marked_at is null) as waiting, (select round(avg(m.mark), 1) from marks m where m.test_id = t.id) as average
        from public.tests t join public.attempts a on a.test_id = t.id and a.submitted_at >= t0 and a.submitted_at < t1 left join public.classes c on c.id = t.class_id
        group by t.id, c.id) r), '[]'),
      'students', coalesce((select jsonb_agg(to_jsonb(r) order by r.grade, r.classes, r.name) from (
        select u.id, coalesce(nullif(u.full_name, ''), split_part(u.email, '@', 1)) as name, u.grade, u.active,
          coalesce((select string_agg(c.name, ', ' order by c.name) from public.enrollments e join public.classes c on c.id = e.class_id where e.student_id = u.id), '') as classes,
          coalesce(p.days, 0) as days, coalesce(p.steps, 0) as steps, coalesce(p.answers, 0) as answers, coalesce(p.lesson_tests, 0) as lesson_tests, coalesce(p.tests, 0) as tests,
          (select round(avg(m.mark), 1) from marks m where m.student_id = u.id) as test_avg, coalesce(p.worksheets, 0) as worksheets, coalesce(p.projects, 0) as projects, p.last_at
        from public.profiles u left join per p on p.student_id = u.id where u.role = 'student') r), '[]')));
end $$;

revoke all on private.activity, private.staff_activity from public, anon, authenticated;
revoke execute on function private.sees_student, public.student_overview, public.class_progress, public.class_work, public.common_mistakes, public.usage_report from public, anon;
grant execute on function private.sees_student, public.student_overview, public.class_progress, public.class_work, public.common_mistakes, public.usage_report to authenticated;
