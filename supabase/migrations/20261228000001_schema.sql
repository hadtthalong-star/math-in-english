-- MATH IN ENGLISH: tables, helper functions, row level security.
create schema if not exists private;

create type public.user_role as enum ('student', 'teacher', 'admin');
create type public.question_type as enum ('mcq', 'truefalse', 'numeric');

-- ---------- tables ----------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '',
  email text not null default '',
  role public.user_role not null default 'student',
  grade int check (grade between 6 and 9),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  grade int not null check (grade between 6 and 9),
  school_year text not null check (school_year ~ '^\d{4}-\d{4}$'),
  teacher_id uuid not null references public.profiles on delete restrict,
  join_code text not null unique,
  created_at timestamptz not null default now()
);
create index on public.classes (teacher_id);

create table public.enrollments (
  class_id uuid not null references public.classes on delete cascade,
  student_id uuid not null references public.profiles on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (class_id, student_id)
);
create index on public.enrollments (student_id);

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  grade int not null check (grade between 6 and 9),
  title_en text not null check (trim(title_en) <> ''),
  title_vi text not null check (trim(title_vi) <> ''),
  position int not null default 0
);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics on delete restrict,
  title_en text not null check (trim(title_en) <> ''),
  title_vi text not null check (trim(title_vi) <> ''),
  content_en text not null default '',
  content_vi text not null default '',
  video_url text check (video_url ~ '^https://'),
  position int not null default 0,
  published boolean not null default false,
  created_by uuid default auth.uid() references public.profiles on delete set null,
  updated_at timestamptz not null default now()
);
create index on public.lessons (topic_id);

create table public.vocabulary (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons on delete cascade,
  term_en text not null check (trim(term_en) <> ''),
  ipa text not null default '',
  meaning_vi text not null check (trim(meaning_vi) <> ''),
  example_en text not null default '',
  position int not null default 0
);
create index on public.vocabulary (lesson_id);

create table public.lesson_progress (
  student_id uuid not null default auth.uid() references public.profiles on delete cascade,
  lesson_id uuid not null references public.lessons on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (student_id, lesson_id)
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics on delete restrict,
  type public.question_type not null,
  prompt_en text not null check (trim(prompt_en) <> ''),
  prompt_vi text not null default '',
  options jsonb not null default '[]' check (jsonb_typeof(options) = 'array'),
  difficulty int not null default 1 check (difficulty between 1 and 3),
  created_by uuid default auth.uid() references public.profiles on delete set null,
  created_at timestamptz not null default now()
);
create index on public.questions (topic_id);

-- Answers live apart from questions so students can never select them.
create table public.question_keys (
  question_id uuid primary key references public.questions on delete cascade,
  answer text not null check (trim(answer) <> ''),
  explanation_en text not null default '',
  explanation_vi text not null default ''
);

-- class_id null = open to every student in that grade.
create table public.tests (
  id uuid primary key default gen_random_uuid(),
  title_en text not null check (trim(title_en) <> ''),
  title_vi text not null check (trim(title_vi) <> ''),
  grade int not null check (grade between 6 and 9),
  class_id uuid references public.classes on delete restrict,
  duration_minutes int not null check (duration_minutes between 1 and 180),
  max_attempts int not null default 1 check (max_attempts between 1 and 20),
  show_answers boolean not null default true,
  opens_at timestamptz,
  closes_at timestamptz,
  published boolean not null default false,
  created_by uuid default auth.uid() references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  check (closes_at is null or opens_at is null or closes_at > opens_at)
);

create table public.test_questions (
  test_id uuid not null references public.tests on delete cascade,
  question_id uuid not null references public.questions on delete restrict,
  position int not null,
  points numeric(5,2) not null default 1 check (points > 0),
  primary key (test_id, question_id)
);
create index on public.test_questions (question_id);

create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.tests on delete restrict,
  student_id uuid not null references public.profiles on delete cascade,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  submitted_at timestamptz,
  score numeric(7,2),
  max_score numeric(7,2)
);
create index on public.attempts (test_id, student_id);
create index on public.attempts (student_id);

create table public.attempt_answers (
  attempt_id uuid not null references public.attempts on delete cascade,
  question_id uuid not null references public.questions on delete restrict,
  response text not null default '' check (length(response) <= 200),
  is_correct boolean,
  points numeric(5,2),
  primary key (attempt_id, question_id)
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  title_en text not null check (trim(title_en) <> ''),
  title_vi text not null check (trim(title_vi) <> ''),
  brief_en text not null default '',
  brief_vi text not null default '',
  grade int not null check (grade between 6 and 9),
  class_id uuid references public.classes on delete restrict,
  due_at timestamptz,
  -- [{ "en": "...", "vi": "...", "max": 4 }]
  rubric jsonb not null check (jsonb_typeof(rubric) = 'array' and jsonb_array_length(rubric) > 0),
  published boolean not null default false,
  created_by uuid default auth.uid() references public.profiles on delete set null,
  created_at timestamptz not null default now()
);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects on delete restrict,
  student_id uuid not null references public.profiles on delete cascade,
  content text not null default '' check (length(content) <= 20000),
  link_url text check (link_url ~ '^https://'),
  file_path text,
  submitted_at timestamptz not null default now(),
  rubric_scores jsonb,
  score numeric(7,2),
  feedback text,
  graded_by uuid references public.profiles on delete set null,
  graded_at timestamptz,
  unique (project_id, student_id)
);
create index on public.submissions (student_id);

-- ---------- helpers (security definer: they bypass RLS to avoid recursion) ----------
-- Null for signed-out and locked accounts, so every policy below denies them.
create function private.my_role() returns public.user_role
language sql stable security definer set search_path = '' as
$$ select role from public.profiles where id = auth.uid() and active $$;

create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce(private.my_role() in ('teacher', 'admin'), false) $$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce(private.my_role() = 'admin', false) $$;

create function private.owns(owner uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select private.is_admin() or (private.is_staff() and coalesce(owner = auth.uid(), false)) $$;

create function private.teaches_class(p_class uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.classes c where c.id = p_class and private.owns(c.teacher_id)) $$;

create function private.teaches_student(p_student uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select private.is_admin() or exists (
     select 1 from public.enrollments e join public.classes c on c.id = e.class_id
     where e.student_id = p_student and private.owns(c.teacher_id)) $$;

create function private.enrolled(p_class uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select private.my_role() = 'student' and exists (
     select 1 from public.enrollments where class_id = p_class and student_id = auth.uid()) $$;

-- Is content for (grade, class) aimed at the signed-in student?
create function private.targets_me(p_grade int, p_class uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select case when p_class is not null then private.enrolled(p_class)
   else exists (select 1 from public.profiles
                where id = auth.uid() and active and role = 'student' and grade = p_grade) end $$;

create function private.manages_test(p_test uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.tests where id = p_test and private.owns(created_by)) $$;

create function private.manages_project(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.projects where id = p_project and private.owns(created_by)) $$;

create function private.attempted(p_test uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select private.my_role() is not null
     and exists (select 1 from public.attempts where test_id = p_test and student_id = auth.uid()) $$;

create function private.seen_question(p_question uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.test_questions tq
                  where tq.question_id = p_question and private.attempted(tq.test_id)) $$;

create function private.can_submit(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.projects p
                  where p.id = p_project and p.published and private.targets_me(p.grade, p.class_id))
     and not exists (select 1 from public.submissions s
                  where s.project_id = p_project and s.student_id = auth.uid() and s.graded_at is not null) $$;

create function private.sees_attempt(p_attempt uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.attempts a where a.id = p_attempt and private.my_role() is not null
     and (a.student_id = auth.uid() or private.manages_test(a.test_id) or private.teaches_student(a.student_id))) $$;

-- ---------- triggers ----------
-- Role is never taken from sign-up metadata: everyone starts as a student.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare g text := new.raw_user_meta_data ->> 'grade';
begin
  insert into public.profiles (id, email, full_name, grade)
  values (new.id, coalesce(new.email, ''),
          left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 120),
          case when g ~ '^[6-9]$' then g::int end);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Once students have attempts, a test's question list is frozen so scores stay comparable.
create function private.freeze_test_questions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.attempts where test_id = coalesce(new.test_id, old.test_id)) then
    raise exception 'TEST_HAS_ATTEMPTS';
  end if;
  return coalesce(new, old);
end $$;
create trigger freeze_test_questions before insert or update or delete on public.test_questions
  for each row execute function private.freeze_test_questions();

create function private.freeze_rubric() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.rubric is distinct from old.rubric
     and exists (select 1 from public.submissions where project_id = new.id and graded_at is not null) then
    raise exception 'RUBRIC_IN_USE';
  end if;
  return new;
end $$;
create trigger freeze_rubric before update on public.projects
  for each row execute function private.freeze_rubric();

-- ---------- grants ----------
revoke all on all tables in schema public from anon, authenticated;
grant usage on schema private to authenticated;
revoke execute on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;

grant select on all tables in schema public to authenticated;
grant insert, update, delete on public.classes, public.topics, public.lessons, public.vocabulary,
  public.questions, public.question_keys, public.tests, public.test_questions, public.projects to authenticated;
grant insert, delete on public.lesson_progress to authenticated;
grant delete on public.enrollments to authenticated;
-- profiles, enrollments, attempts, attempt_answers and submissions change only through functions.

-- ---------- row level security ----------
alter table public.profiles enable row level security;
alter table public.classes enable row level security;
alter table public.enrollments enable row level security;
alter table public.topics enable row level security;
alter table public.lessons enable row level security;
alter table public.vocabulary enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.questions enable row level security;
alter table public.question_keys enable row level security;
alter table public.tests enable row level security;
alter table public.test_questions enable row level security;
alter table public.attempts enable row level security;
alter table public.attempt_answers enable row level security;
alter table public.projects enable row level security;
alter table public.submissions enable row level security;

create policy read on public.profiles for select to authenticated
  using (id = auth.uid() or private.teaches_student(id)
         or exists (select 1 from public.classes c where c.teacher_id = profiles.id and private.enrolled(c.id)));

create policy read on public.classes for select to authenticated
  using (private.owns(teacher_id) or private.enrolled(id));
create policy ins on public.classes for insert to authenticated with check (private.owns(teacher_id));
create policy upd on public.classes for update to authenticated
  using (private.owns(teacher_id)) with check (private.owns(teacher_id));
create policy del on public.classes for delete to authenticated using (private.owns(teacher_id));

create policy read on public.enrollments for select to authenticated
  using ((student_id = auth.uid() and private.my_role() is not null) or private.teaches_class(class_id));
create policy del on public.enrollments for delete to authenticated using (private.teaches_class(class_id));

create policy read on public.topics for select to authenticated using (private.my_role() is not null);
create policy write on public.topics for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

create policy read on public.lessons for select to authenticated
  using (private.is_staff() or (published and private.my_role() = 'student'));
create policy ins on public.lessons for insert to authenticated with check (private.owns(created_by));
create policy upd on public.lessons for update to authenticated
  using (private.owns(created_by)) with check (private.owns(created_by));
create policy del on public.lessons for delete to authenticated using (private.owns(created_by));

create policy read on public.vocabulary for select to authenticated
  using (exists (select 1 from public.lessons l where l.id = lesson_id));
create policy write on public.vocabulary for all to authenticated
  using (exists (select 1 from public.lessons l where l.id = lesson_id and private.owns(l.created_by)))
  with check (exists (select 1 from public.lessons l where l.id = lesson_id and private.owns(l.created_by)));

create policy read on public.lesson_progress for select to authenticated
  using ((student_id = auth.uid() and private.my_role() is not null) or private.teaches_student(student_id));
create policy ins on public.lesson_progress for insert to authenticated
  with check (student_id = auth.uid() and private.my_role() = 'student'
              and exists (select 1 from public.lessons l where l.id = lesson_id));
create policy del on public.lesson_progress for delete to authenticated
  using (student_id = auth.uid() and private.my_role() = 'student');

create policy read on public.questions for select to authenticated
  using (private.is_staff() or private.seen_question(id));
create policy ins on public.questions for insert to authenticated with check (private.owns(created_by));
create policy upd on public.questions for update to authenticated
  using (private.owns(created_by)) with check (private.owns(created_by));
create policy del on public.questions for delete to authenticated using (private.owns(created_by));

create policy read on public.question_keys for select to authenticated using (private.is_staff());
create policy write on public.question_keys for all to authenticated
  using (exists (select 1 from public.questions q where q.id = question_id and private.owns(q.created_by)))
  with check (exists (select 1 from public.questions q where q.id = question_id and private.owns(q.created_by)));

create policy read on public.tests for select to authenticated
  using (private.is_staff() or (published and private.targets_me(grade, class_id)) or private.attempted(id));
create policy ins on public.tests for insert to authenticated
  with check (private.owns(created_by) and (class_id is null or private.teaches_class(class_id)));
create policy upd on public.tests for update to authenticated using (private.owns(created_by))
  with check (private.owns(created_by) and (class_id is null or private.teaches_class(class_id)));
create policy del on public.tests for delete to authenticated using (private.owns(created_by));

create policy read on public.test_questions for select to authenticated
  using (private.is_staff() or private.attempted(test_id));
create policy write on public.test_questions for all to authenticated
  using (private.manages_test(test_id)) with check (private.manages_test(test_id));

create policy read on public.attempts for select to authenticated using (private.sees_attempt(id));
create policy read on public.attempt_answers for select to authenticated using (private.sees_attempt(attempt_id));

create policy read on public.projects for select to authenticated
  using (private.is_staff() or (published and private.targets_me(grade, class_id))
         or exists (select 1 from public.submissions s where s.project_id = projects.id and s.student_id = auth.uid()));
create policy ins on public.projects for insert to authenticated
  with check (private.owns(created_by) and (class_id is null or private.teaches_class(class_id)));
create policy upd on public.projects for update to authenticated using (private.owns(created_by))
  with check (private.owns(created_by) and (class_id is null or private.teaches_class(class_id)));
create policy del on public.projects for delete to authenticated using (private.owns(created_by));

create policy read on public.submissions for select to authenticated
  using ((student_id = auth.uid() and private.my_role() is not null)
         or private.manages_project(project_id) or private.teaches_student(student_id));

-- ---------- storage: <project_id>/<student_id>/<file> ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('project-files', 'project-files', false, 10485760, array[
  'application/pdf', 'image/png', 'image/jpeg',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation']);

create function private.path_uuid(p_name text, p_part int) returns uuid
language plpgsql immutable set search_path = '' as $$
begin
  return split_part(p_name, '/', p_part)::uuid;
exception when others then return null;
end $$;
grant execute on function private.path_uuid to authenticated;

create policy project_files_read on storage.objects for select to authenticated
  using (bucket_id = 'project-files' and private.my_role() is not null and (
    private.path_uuid(name, 2) = auth.uid()
    or private.manages_project(private.path_uuid(name, 1))
    or private.teaches_student(private.path_uuid(name, 2))));
create policy project_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'project-files' and private.path_uuid(name, 2) = auth.uid()
              and private.can_submit(private.path_uuid(name, 1)));
