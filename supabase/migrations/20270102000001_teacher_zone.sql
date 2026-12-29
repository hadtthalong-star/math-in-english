-- Teacher Zone: favourites, teachers' own copies, classroom phrases, class tasks and the teaching record.

create table public.favourites (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  kind text not null check (kind in ('section', 'term', 'notation', 'phrase', 'doc')),
  ref text not null check (length(ref) between 1 and 300),
  title text not null check (length(title) between 1 and 1000),
  detail text not null default '' check (length(detail) <= 1000),
  href text not null check (href ~ '^/teacher(/|\?|$)' and length(href) <= 500),
  created_at timestamptz not null default now(),
  primary key (user_id, kind, ref)
);

-- A teacher's own plan or worksheet. The original section is never changed.
create table public.teacher_docs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles on delete cascade,
  kind text not null check (kind in ('lesson_plan', 'segment_plan', 'worksheet')),
  title text not null check (length(title) between 1 and 300),
  grade int not null check (grade between 6 and 9),
  section_id uuid references public.material_sections on delete set null,
  -- Set once when copied from an original, so that deleting the original does not lift the rule in assign_task.
  copied boolean not null default false,
  source_label text not null default '' check (length(source_label) <= 500),
  ai boolean not null default false,
  -- Plans: { parts: [{ key, title, group, pieces }] }. Worksheets: { intro, questions } with answers, read by the owner only.
  content jsonb not null check (jsonb_typeof(content) = 'object' and pg_column_size(content) < 1000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.teacher_docs (owner_id, kind, updated_at desc);
create index on public.teacher_docs (section_id);

create table public.phrases (
  id uuid primary key default gen_random_uuid(),
  -- Empty for the starter set shared by the whole school.
  owner_id uuid default auth.uid() references public.profiles on delete cascade,
  category text not null check (category in ('assign', 'discuss', 'feedback')),
  text_en text not null check (length(text_en) between 1 and 500),
  text_vi text not null default '' check (length(text_vi) <= 500),
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.phrases (owner_id);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes on delete cascade,
  created_by uuid references public.profiles on delete set null,
  kind text not null check (kind in ('lesson', 'worksheet')),
  title text not null check (length(title) between 1 and 300),
  note text not null default '' check (length(note) <= 2000),
  lesson_id uuid references public.lessons on delete cascade,
  -- Empty means the whole lesson.
  step public.lesson_step,
  doc_id uuid references public.teacher_docs on delete set null,
  -- Worksheet as it was when set, without answers: later edits to the copy change nothing for students.
  content jsonb,
  due_at timestamptz,
  created_at timestamptz not null default now(),
  check ((kind = 'lesson') = (lesson_id is not null)),
  check ((kind = 'worksheet') = (content is not null))
);
create index on public.assignments (class_id, created_at desc);
create index on public.assignments (lesson_id);
create index on public.assignments (doc_id);
create index on public.assignments (created_by);

create table public.assignment_keys (
  assignment_id uuid primary key references public.assignments on delete cascade,
  keys jsonb not null
);

create table public.assignment_work (
  assignment_id uuid not null references public.assignments on delete cascade,
  student_id uuid not null references public.profiles on delete cascade,
  -- One entry per question: response, correct (null when a teacher has to read it), answer, explanation.
  results jsonb not null,
  score int not null,
  max_score int not null,
  feedback text not null default '' check (length(feedback) <= 2000),
  submitted_at timestamptz not null default now(),
  primary key (assignment_id, student_id)
);
create index on public.assignment_work (student_id);

create table public.teach_log (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null default auth.uid() references public.profiles on delete cascade,
  class_id uuid references public.classes on delete set null,
  section_id uuid references public.material_sections on delete set null,
  doc_id uuid references public.teacher_docs on delete set null,
  title text not null check (length(title) between 1 and 300),
  grade int not null check (grade between 6 and 9),
  -- [{ key, title, minutes }] copied from the plan, then [{ key, done, minutes, note }] while teaching.
  steps jsonb not null default '[]' check (jsonb_typeof(steps) = 'array'),
  reflection jsonb not null default '[]' check (jsonb_typeof(reflection) = 'array'),
  notes text not null default '' check (length(notes) <= 5000),
  taught_on date not null default (now() at time zone 'Asia/Ho_Chi_Minh')::date,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.teach_log (teacher_id, taught_on desc);
create index on public.teach_log (class_id);
create index on public.teach_log (section_id);
create index on public.teach_log (doc_id);

-- ---------- helpers ----------
create function private.sets_task(p_assignment uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.assignments where id = p_assignment and private.teaches_class(class_id)) $$;

create function private.touch() returns trigger
language plpgsql set search_path = '' as $$ begin new.updated_at := now(); return new; end $$;
create trigger touch before update on public.teacher_docs for each row execute function private.touch();

-- ---------- tasks ----------
create function public.assign_task(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_class uuid := (p ->> 'class_id')::uuid; v_lesson uuid := (p ->> 'lesson_id')::uuid; v_step public.lesson_step := (p ->> 'step')::public.lesson_step;
  d public.teacher_docs; q jsonb;
begin
  if not private.is_staff() or not coalesce(private.teaches_class(v_class), false) then raise exception 'NOT_ALLOWED'; end if;
  if v_lesson is not null then
    if not private.lesson_open(v_lesson) then raise exception 'LESSON_CLOSED'; end if;
    if v_step is not null and not v_step = any(private.open_steps(v_lesson)) then raise exception 'STEP_EMPTY'; end if;
    insert into public.assignments (class_id, created_by, kind, title, note, lesson_id, step, due_at)
    select v_class, auth.uid(), 'lesson', left(title_en, 300), coalesce(p ->> 'note', ''), id, v_step, (p ->> 'due_at')::timestamptz
    from public.lessons where id = v_lesson returning id into v_id;
    return v_id;
  end if;
  select * into d from public.teacher_docs where id = (p ->> 'doc_id')::uuid;
  -- Plans are for teachers; only worksheets go to students.
  if not found or d.kind <> 'worksheet' or not private.owns(d.owner_id) then raise exception 'NOT_ALLOWED'; end if;
  -- A copy does not get round the approval of the original.
  if d.copied and not coalesce(private.section_live(d.section_id), false) then raise exception 'SOURCE_CLOSED'; end if;
  q := coalesce(d.content -> 'questions', '[]');
  if jsonb_array_length(q) = 0 then raise exception 'TEST_EMPTY'; end if;
  insert into public.assignments (class_id, created_by, kind, title, note, doc_id, content, due_at)
  values (v_class, auth.uid(), 'worksheet', d.title, coalesce(p ->> 'note', ''), d.id,
    jsonb_build_object('intro', coalesce(d.content ->> 'intro', ''), 'questions', (select jsonb_agg(
      jsonb_build_object('type', e -> 'type', 'prompt', e -> 'prompt', 'options', coalesce(e -> 'options', '[]'), 'unit', coalesce(e -> 'unit', '""')) order by n)
      from jsonb_array_elements(q) with ordinality x(e, n))),
    (p ->> 'due_at')::timestamptz) returning id into v_id;
  insert into public.assignment_keys (assignment_id, keys)
  select v_id, jsonb_agg(jsonb_build_object('answer', coalesce(e -> 'answer', '""'), 'explanation', coalesce(e -> 'explanation', '""')) order by n)
  from jsonb_array_elements(q) with ordinality x(e, n);
  return v_id;
end $$;

-- p_responses: { "0": "…", "1": "…" } by position. Handed in once; the teacher can reopen it.
create function public.submit_task(p_assignment uuid, p_responses jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.assignments; v_keys jsonb; v_results jsonb;
begin
  select * into a from public.assignments where id = p_assignment;
  if not found or a.kind <> 'worksheet' or not private.is_student() or not private.enrolled(a.class_id) then raise exception 'NOT_ALLOWED'; end if;
  select keys into v_keys from public.assignment_keys where assignment_id = p_assignment;
  select jsonb_agg(jsonb_build_object('response', r.v,
      'correct', case when e ->> 'type' = 'open' then null else private.item_right(e ->> 'type', r.v, k ->> 'answer') end,
      'answer', k -> 'answer', 'explanation', k -> 'explanation') order by n) into v_results
  from jsonb_array_elements(a.content -> 'questions') with ordinality x(e, n)
  cross join lateral (select v_keys -> (n - 1)::int as k, left(trim(coalesce(p_responses ->> (n - 1)::text, '')), 5000) as v) r;
  if not exists (select 1 from jsonb_array_elements(v_results) e where e ->> 'response' <> '') then raise exception 'EMPTY_ANSWER'; end if;
  insert into public.assignment_work (assignment_id, student_id, results, score, max_score)
  values (p_assignment, auth.uid(), v_results,
    (select count(*) from jsonb_array_elements(v_results) e where (e ->> 'correct')::boolean),
    (select count(*) from jsonb_array_elements(v_results) e where e ->> 'correct' is not null))
  on conflict do nothing;
end $$;

create function private.task_done(p_student uuid, a public.assignments) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select case when a.kind = 'worksheet' then (select submitted_at from public.assignment_work w where w.assignment_id = a.id and w.student_id = p_student)
    when a.step is null then (select completed_at from public.lesson_progress l where l.lesson_id = a.lesson_id and l.student_id = p_student)
    else (select done_at from public.lesson_steps s where s.lesson_id = a.lesson_id and s.step = a.step and s.student_id = p_student) end
$$;

create function public.my_tasks() returns table (id uuid, kind text, title text, note text, lesson_id uuid, step public.lesson_step, class_name text, due_at timestamptz, done_at timestamptz, feedback text)
language sql stable security definer set search_path = '' as $$
  select a.id, a.kind, a.title, a.note, a.lesson_id, a.step, c.name, a.due_at, private.task_done(auth.uid(), a),
    coalesce((select w.feedback from public.assignment_work w where w.assignment_id = a.id and w.student_id = auth.uid()), '')
  from public.assignments a join public.classes c on c.id = a.class_id
  where private.is_student() and private.enrolled(a.class_id) and (a.lesson_id is null or private.lesson_open(a.lesson_id))
  order by a.due_at nulls last, a.created_at desc
$$;

create function public.task_report(p_assignments uuid[]) returns table (assignment_id uuid, student_id uuid, full_name text, done_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id, p.id, coalesce(nullif(p.full_name, ''), p.email), private.task_done(p.id, a)
  from public.assignments a join public.enrollments e on e.class_id = a.class_id join public.profiles p on p.id = e.student_id
  where a.id = any(p_assignments) and private.teaches_class(a.class_id) order by 3
$$;

-- ---------- access ----------
alter table public.favourites enable row level security;
alter table public.teacher_docs enable row level security;
alter table public.phrases enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_keys enable row level security;
alter table public.assignment_work enable row level security;
alter table public.teach_log enable row level security;
revoke all on public.favourites, public.teacher_docs, public.phrases, public.assignments, public.assignment_keys, public.assignment_work, public.teach_log from anon, authenticated;
grant select, insert, delete on public.favourites to authenticated;
grant select, delete on public.teacher_docs, public.phrases, public.assignments, public.assignment_work, public.teach_log to authenticated;
grant insert (kind, title, grade, section_id, copied, source_label, ai, content), update (title, content) on public.teacher_docs to authenticated;
grant insert (category, text_en, text_vi), update (category, text_en, text_vi) on public.phrases to authenticated;
grant update (note, due_at) on public.assignments to authenticated;
grant update (feedback) on public.assignment_work to authenticated;
grant insert (class_id, section_id, doc_id, title, grade, steps, reflection, taught_on), update (class_id, steps, reflection, notes, taught_on, finished_at) on public.teach_log to authenticated;

create policy own on public.favourites for all to authenticated using (user_id = auth.uid() and private.is_staff()) with check (user_id = auth.uid() and private.is_staff());

create policy read on public.teacher_docs for select to authenticated using (private.owns(owner_id));
create policy ins on public.teacher_docs for insert to authenticated with check (owner_id = auth.uid() and private.is_staff() and (section_id is null or copied));
create policy upd on public.teacher_docs for update to authenticated using (private.owns(owner_id)) with check (private.owns(owner_id));
create policy del on public.teacher_docs for delete to authenticated using (private.owns(owner_id));

create policy read on public.phrases for select to authenticated using (private.is_staff() and (owner_id is null or private.owns(owner_id)));
create policy ins on public.phrases for insert to authenticated with check (owner_id = auth.uid() and private.is_staff());
create policy upd on public.phrases for update to authenticated using (private.owns(owner_id)) with check (private.owns(owner_id));
create policy del on public.phrases for delete to authenticated using (private.owns(owner_id));

create policy read on public.assignments for select to authenticated using (private.teaches_class(class_id) or (private.is_student() and private.enrolled(class_id)));
create policy upd on public.assignments for update to authenticated using (private.teaches_class(class_id)) with check (private.teaches_class(class_id));
create policy del on public.assignments for delete to authenticated using (private.teaches_class(class_id));

create policy read on public.assignment_work for select to authenticated using (student_id = auth.uid() or private.sets_task(assignment_id));
create policy upd on public.assignment_work for update to authenticated using (private.sets_task(assignment_id)) with check (private.sets_task(assignment_id));
create policy del on public.assignment_work for delete to authenticated using (private.sets_task(assignment_id));
-- assignment_keys has no policy: only the functions above read it.

create policy read on public.teach_log for select to authenticated using (private.owns(teacher_id));
create policy ins on public.teach_log for insert to authenticated with check (teacher_id = auth.uid() and private.is_staff() and (class_id is null or private.teaches_class(class_id)));
create policy upd on public.teach_log for update to authenticated using (private.owns(teacher_id)) with check (private.owns(teacher_id) and (class_id is null or private.teaches_class(class_id)));
create policy del on public.teach_log for delete to authenticated using (private.owns(teacher_id));

revoke execute on function private.sets_task, private.touch, private.task_done, public.assign_task, public.submit_task, public.my_tasks, public.task_report from public, anon;
grant execute on function private.sets_task, public.assign_task, public.submit_task, public.my_tasks, public.task_report to authenticated;

-- ---------- starter phrases (written for this site, not taken from the four source documents) ----------
insert into public.phrases (owner_id, category, text_en, text_vi, position)
select null, c, en, vi, row_number() over () from (values
  ('assign', 'Open your worksheet at Exercise 1.', 'Mở phiếu bài tập, Bài tập 1.'),
  ('assign', 'Read the problem silently and underline the key words.', 'Đọc thầm đề bài và gạch chân các từ khóa.'),
  ('assign', 'Work in pairs. You have three minutes.', 'Làm việc theo cặp. Các em có ba phút.'),
  ('assign', 'Work in groups of four and choose one person to report.', 'Làm việc theo nhóm bốn người và chọn một bạn báo cáo.'),
  ('assign', 'Do this one on your own first, then compare with your partner.', 'Tự làm câu này trước, sau đó so sánh với bạn bên cạnh.'),
  ('assign', 'Write down each step, not only the answer.', 'Viết ra từng bước, không chỉ ghi đáp số.'),
  ('assign', 'Draw a diagram and label it.', 'Vẽ hình và ghi kí hiệu lên hình.'),
  ('assign', 'Are the instructions clear? Who can say them again in English?', 'Yêu cầu đã rõ chưa? Bạn nào nhắc lại được bằng tiếng Anh?'),
  ('assign', 'You have one minute left.', 'Các em còn một phút.'),
  ('assign', 'Time is up. Pens down, please.', 'Hết giờ. Các em đặt bút xuống.'),
  ('assign', 'Finish Exercises 2 and 3 for homework.', 'Về nhà làm nốt Bài tập 2 và 3.'),
  ('discuss', 'What do we know? What do we need to find?', 'Đề bài cho biết gì? Cần tìm gì?'),
  ('discuss', 'How do you read this expression in English?', 'Biểu thức này đọc bằng tiếng Anh như thế nào?'),
  ('discuss', 'Which operation should we use, and why?', 'Ta nên dùng phép tính nào, vì sao?'),
  ('discuss', 'Can you explain how you got that answer?', 'Em giải thích cách tìm ra đáp số đó được không?'),
  ('discuss', 'Why does this step work?', 'Vì sao bước này đúng?'),
  ('discuss', 'Do you agree or disagree? Give a reason.', 'Em đồng ý hay không đồng ý? Nêu lí do.'),
  ('discuss', 'Did anyone solve it in a different way?', 'Có bạn nào giải theo cách khác không?'),
  ('discuss', 'What happens if we change this number?', 'Điều gì xảy ra nếu ta đổi số này?'),
  ('discuss', 'How can we check the answer?', 'Ta kiểm tra đáp số bằng cách nào?'),
  ('discuss', 'Can you give another example?', 'Em cho một ví dụ khác được không?'),
  ('discuss', 'Take ten seconds to think before you answer.', 'Suy nghĩ mười giây rồi hãy trả lời.'),
  ('feedback', 'Well explained. I could follow every step.', 'Giải thích rất tốt. Thầy cô theo dõi được từng bước.'),
  ('feedback', 'That is correct. Now say it in a full sentence.', 'Đúng rồi. Bây giờ hãy nói thành câu đầy đủ.'),
  ('feedback', 'Good idea. Can you take it one step further?', 'Ý tưởng tốt. Em phát triển thêm một bước được không?'),
  ('feedback', 'You are nearly there. Look again at the sign.', 'Em gần đúng rồi. Xem lại dấu nhé.'),
  ('feedback', 'The method is right, but check the calculation.', 'Cách làm đúng, nhưng hãy kiểm tra lại phép tính.'),
  ('feedback', 'Remember to write the unit.', 'Nhớ ghi đơn vị.'),
  ('feedback', 'Thank you for sharing. Mistakes help us learn.', 'Cảm ơn em đã chia sẻ. Lỗi sai giúp chúng ta học.'),
  ('feedback', 'Use the word “because” to give your reason.', 'Dùng từ “because” để nêu lí do.'),
  ('feedback', 'You worked well together today.', 'Hôm nay các em hợp tác rất tốt.'),
  ('feedback', 'Compare your work with the success criteria.', 'So sánh bài làm của em với tiêu chí thành công.')
) v(c, en, vi);
