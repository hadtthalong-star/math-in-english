-- Untimed practice with instant feedback. Only questions marked for practice are
-- open to students, so test questions stay secret.
alter table public.questions add column practice boolean not null default false;

create table public.practice_answers (
  student_id uuid not null references public.profiles on delete cascade,
  question_id uuid not null references public.questions on delete cascade,
  tries int not null default 1,
  correct boolean not null,          -- result of the latest try
  answered_at timestamptz not null default now(),
  primary key (student_id, question_id)
);
create index on public.practice_answers (question_id);
alter table public.practice_answers enable row level security;
revoke all on public.practice_answers from anon, authenticated;
grant select on public.practice_answers to authenticated;
create policy read on public.practice_answers for select to authenticated
  using ((student_id = auth.uid() and private.my_role() is not null) or private.teaches_student(student_id));

drop policy read on public.questions;
create policy read on public.questions for select to authenticated
  using (private.is_staff() or (practice and private.my_role() = 'student') or private.seen_question(id));

create function public.check_practice(p_question uuid, p_response text)
returns table (correct boolean, answer text, explanation_en text, explanation_vi text)
language plpgsql security definer set search_path = '' as $$
declare k public.question_keys; ok boolean;
begin
  if private.my_role() is distinct from 'student'::public.user_role then raise exception 'NOT_ALLOWED'; end if;
  select qk.* into k from public.question_keys qk join public.questions q on q.id = qk.question_id
  where q.id = p_question and q.practice;
  if k.question_id is null then raise exception 'NOT_ALLOWED'; end if;
  select private.is_right(q.type, left(p_response, 200), k.answer) into ok from public.questions q where q.id = p_question;
  insert into public.practice_answers as pa (student_id, question_id, correct) values (auth.uid(), p_question, ok)
  on conflict (student_id, question_id) do update
    set tries = pa.tries + 1, correct = excluded.correct, answered_at = now();
  return query select ok, k.answer, k.explanation_en, k.explanation_vi;
end $$;

-- A question cannot be both open for practice and part of a class test.
-- The grade-wide practice tests are exempt: they are practice themselves.
create function private.guard_practice() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'questions' then
    if new.practice and not old.practice and exists (
      select 1 from public.test_questions tq join public.tests t on t.id = tq.test_id
      where tq.question_id = new.id and t.class_id is not null) then
      raise exception 'PRACTICE_IN_TEST';
    end if;
  elsif tg_table_name = 'test_questions' then
    if exists (select 1 from public.questions where id = new.question_id and practice)
       and exists (select 1 from public.tests where id = new.test_id and class_id is not null) then
      raise exception 'PRACTICE_IN_TEST';
    end if;
  elsif new.class_id is not null and exists (
      select 1 from public.test_questions tq join public.questions q on q.id = tq.question_id
      where tq.test_id = new.id and q.practice) then
    raise exception 'PRACTICE_IN_TEST';
  end if;
  return new;
end $$;
create trigger guard_practice before update of practice on public.questions
  for each row execute function private.guard_practice();
create trigger guard_practice before insert or update on public.test_questions
  for each row execute function private.guard_practice();
-- Deferred: save_test changes the audience first and the question list second.
create constraint trigger guard_practice after update of class_id on public.tests
  deferrable initially deferred for each row execute function private.guard_practice();

create or replace function public.save_question(p_id uuid, p jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare v_id uuid := p_id; v_type public.question_type := (p ->> 'type')::public.question_type;
  v_answer text := trim(p ->> 'answer'); v_options jsonb := coalesce(p -> 'options', '[]');
  v_practice boolean := coalesce((p ->> 'practice')::boolean, false);
begin
  if (v_type = 'numeric' and private.to_number(v_answer) is null)
     or (v_type = 'truefalse' and v_answer not in ('true', 'false'))
     or (v_type = 'mcq' and (jsonb_array_length(v_options) < 2 or v_answer !~ '^\d$'
         or v_answer::int >= jsonb_array_length(v_options))) then
    raise exception 'BAD_ANSWER';
  end if;
  if v_id is null then
    insert into public.questions (topic_id, type, prompt_en, prompt_vi, options, difficulty, practice)
    values ((p ->> 'topic_id')::uuid, v_type, p ->> 'prompt_en', p ->> 'prompt_vi', v_options, (p ->> 'difficulty')::int, v_practice)
    returning id into v_id;
  else
    update public.questions set topic_id = (p ->> 'topic_id')::uuid, type = v_type, prompt_en = p ->> 'prompt_en',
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

-- Starter questions were written for practice.
update public.questions q set practice = true where created_by is null and not exists (
  select 1 from public.test_questions tq join public.tests t on t.id = tq.test_id
  where tq.question_id = q.id and t.class_id is not null);

revoke execute on function public.check_practice, private.guard_practice from public, anon;
grant execute on function public.check_practice to authenticated;
