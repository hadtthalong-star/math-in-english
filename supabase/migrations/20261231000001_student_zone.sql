-- Interactive lessons built from published materials: activities, answers, steps, lesson tests.

create type public.lesson_step as enum ('objectives', 'words', 'notation', 'sentences', 'paragraph', 'practice', 'test');

create table public.lesson_items (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons on delete cascade,
  -- The approved section this came from; taking the section down hides the activity too.
  section_id uuid references public.material_sections on delete cascade,
  -- Exercise and part in the source ("ex2b"), so that building again never doubles or overwrites.
  source_key text,
  step public.lesson_step not null check (step not in ('objectives', 'test')),
  type text not null check (type in ('mcq', 'truefalse', 'numeric', 'text', 'open')),
  exercise int,
  part text not null default '',
  prompt_en text not null check (length(prompt_en) between 1 and 5000),
  prompt_vi text not null default '',
  options jsonb not null default '[]' check (jsonb_typeof(options) = 'array'),
  unit text not null default '',
  hint_en text not null default '',
  hint_vi text not null default '',
  -- True once a teacher has accepted wording proposed by AI for this activity.
  ai boolean not null default false,
  position int not null default 0,
  approved boolean not null default false,
  unique (lesson_id, source_key)
);
create index on public.lesson_items (section_id);

create table public.lesson_item_keys (
  item_id uuid primary key references public.lesson_items on delete cascade,
  answer text not null default '',
  explanation_en text not null default '',
  explanation_vi text not null default '',
  -- mcq only: why each option is wrong, in option order.
  notes jsonb not null default '[]' check (jsonb_typeof(notes) = 'array'),
  -- AI proposal waiting for a teacher; never sent to students.
  suggestion jsonb
);

create table public.section_translations (
  section_id uuid primary key references public.material_sections on delete cascade,
  lines jsonb not null check (jsonb_typeof(lines) = 'object'),
  ai boolean not null default false,
  approved boolean not null default false
);

-- School-wide corrections to the built-in pronunciation list.
create table public.pronunciations (
  term text primary key check (term = lower(term) and length(term) between 1 and 120),
  ipa text not null check (length(ipa) between 1 and 200)
);

create table public.lesson_steps (
  student_id uuid not null default auth.uid() references public.profiles on delete cascade,
  lesson_id uuid not null references public.lessons on delete cascade,
  step public.lesson_step not null,
  done_at timestamptz not null default now(),
  primary key (student_id, lesson_id, step)
);
create index on public.lesson_steps (lesson_id);

-- Every answer is kept; the latest one counts.
create table public.lesson_answers (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.profiles on delete cascade,
  item_id uuid not null references public.lesson_items on delete cascade,
  lesson_id uuid not null references public.lessons on delete cascade,
  response text not null,
  correct boolean,
  -- The student compared an open answer with the model answer.
  self_marked boolean not null default false,
  answered_at timestamptz not null default now()
);
create index on public.lesson_answers (student_id, lesson_id, item_id, id desc);
create index on public.lesson_answers (item_id);
create index on public.lesson_answers (lesson_id);

create table public.lesson_attempts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles on delete cascade,
  lesson_id uuid not null references public.lessons on delete cascade,
  item_ids uuid[] not null,
  -- Filled when handed in: response, result, answer and explanation of each question.
  results jsonb,
  score int,
  max_score int not null,
  started_at timestamptz not null default now(),
  submitted_at timestamptz
);
create unique index lesson_attempts_open on public.lesson_attempts (student_id, lesson_id) where submitted_at is null;
create index on public.lesson_attempts (lesson_id);

-- The student's own written solutions.
create table public.lesson_writing (
  student_id uuid not null default auth.uid() references public.profiles on delete cascade,
  lesson_id uuid not null references public.lessons on delete cascade,
  ref text not null check (length(ref) between 1 and 80),
  content text not null check (length(content) <= 5000),
  updated_at timestamptz not null default now(),
  primary key (student_id, lesson_id, ref)
);
create index on public.lesson_writing (lesson_id);

-- ---------- helpers ----------
create function private.is_student() returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce(private.my_role() = 'student', false) $$;

create function private.owns_lesson(p_lesson uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.lessons where id = p_lesson and private.owns(created_by)) $$;

create function private.section_live(p_section uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.material_sections where id = p_section and published) $$;

create function private.lesson_open(p_lesson uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.lessons where id = p_lesson and published) $$;

create function private.item_live(p_item uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.lesson_items i where i.id = p_item and i.approved
     and private.lesson_open(i.lesson_id) and (i.section_id is null or private.section_live(i.section_id))) $$;

create function private.item_in_attempt(p_item uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.lesson_attempts where student_id = auth.uid() and p_item = any(item_ids)) $$;

create function private.item_owner(p_item uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.lesson_items where id = p_item and private.owns_lesson(lesson_id)) $$;

-- "x = 2 1/2 m" -> 2.5. Accepts what students really type: variable, currency, unit, mixed number.
create function private.lesson_number(p text) returns numeric
language plpgsql immutable set search_path = '' as $$
declare s text := lower(trim(replace(replace(coalesce(p, ''), '−', '-'), '$', ''))); m text[];
begin
  s := regexp_replace(s, '^[a-z]\s*=\s*', '');
  s := trim(regexp_replace(s, '[[:alpha:]²³°%][[:alpha:]²³°%/ .]*$', ''));
  m := regexp_match(s, '^([+-]?)\s*(\d{1,9})\s+(\d{1,9})\s*/\s*(\d{1,9})$');
  if m is not null and m[4]::numeric <> 0 then
    return (case when m[1] = '-' then -1 else 1 end) * (m[2]::numeric + m[3]::numeric / m[4]::numeric);
  end if;
  -- Spaces may only group thousands: "1 374" is a number, "1 2 3/4" is not.
  if s ~ '\d\s+\d' and s !~ '^[+-]?\d{1,3}(\s\d{3})+([.,]\d+)?$' then return null; end if;
  return private.to_number(s);
end $$;

create function private.plain_text(p text) returns text
language sql immutable set search_path = '' as
$$ select trim(regexp_replace(regexp_replace(lower(coalesce(p, '')), '[.,;:!?"''“”’()]', '', 'g'), '\s+', ' ', 'g')) $$;

create function private.item_right(p_type text, p_response text, p_answer text) returns boolean
language sql immutable set search_path = '' as $$
  select case p_type
    when 'open' then null
    when 'numeric' then coalesce(abs(private.lesson_number(p_response) - private.lesson_number(p_answer)) < 0.000001, false)
    -- Several accepted wordings are separated by |.
    when 'text' then private.plain_text(p_response) <> '' and exists (
      select 1 from unnest(string_to_array(p_answer, '|')) a where private.plain_text(a) = private.plain_text(p_response))
    else coalesce(trim(p_response) = trim(p_answer), false) end
$$;

-- The usual slips, recognised by comparing the two numbers.
create function private.item_mistake(p_type text, p_response text, p_answer text) returns text
language plpgsql immutable set search_path = '' as $$
declare a numeric; b numeric;
begin
  if p_type <> 'numeric' then return null; end if;
  a := private.lesson_number(p_response); b := private.lesson_number(p_answer);
  if a is null then return 'not_number'; end if;
  if b is null or a = b then return null; end if;
  if abs(a + b) < 0.000001 then return 'sign'; end if;
  if a <> 0 and b <> 0 then
    if abs(a * b - 1) < 0.000001 then return 'reciprocal'; end if;
    if abs(a / b) in (10, 100, 1000, 0.1, 0.01, 0.001) then return 'place'; end if;
    if abs(a - b) <= abs(b) * 0.02 then return 'close'; end if;
  end if;
  return null;
end $$;

-- ---------- students ----------
-- Steps that have something to study. Nothing is offered for a step the source does not cover.
create function private.open_steps(p_lesson uuid) returns public.lesson_step[]
language sql stable security definer set search_path = '' as $$
  with kinds as (select kind::text as k from public.material_sections where lesson_id = p_lesson and published),
  items as (select step, type from public.lesson_items i where lesson_id = p_lesson and approved
    and (section_id is null or private.section_live(section_id)))
  select coalesce(array_agg(s order by s), '{}') from unnest(enum_range(null::public.lesson_step)) s
  where case s
    when 'objectives' then exists (select 1 from kinds where k = 'objective')
    when 'words' then exists (select 1 from public.vocabulary where lesson_id = p_lesson)
    when 'notation' then exists (select 1 from kinds where k = 'notation')
    when 'sentences' then exists (select 1 from kinds where k = 'expressions')
    when 'paragraph' then exists (select 1 from kinds where k in ('worked_examples', 'useful_language'))
      or exists (select 1 from public.lessons where id = p_lesson and content_en || content_vi || coalesce(video_url, '') <> '')
    when 'practice' then exists (select 1 from kinds where k = 'worksheet')
    when 'test' then exists (select 1 from items where type <> 'open') end
    or exists (select 1 from items where step = s)
$$;

-- Records a step; the lesson is complete once every open step is done. True when the step is new.
create function private.mark_step(p_lesson uuid, p_step public.lesson_step) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_new boolean;
begin
  insert into public.lesson_steps (student_id, lesson_id, step) values (auth.uid(), p_lesson, p_step) on conflict do nothing;
  v_new := found;
  if private.open_steps(p_lesson) <@ array(select step from public.lesson_steps where student_id = auth.uid() and lesson_id = p_lesson) then
    insert into public.lesson_progress (student_id, lesson_id) values (auth.uid(), p_lesson) on conflict do nothing;
  end if;
  return v_new;
end $$;

create function public.lesson_outline(p_lessons uuid[]) returns table (lesson_id uuid, open public.lesson_step[], done public.lesson_step[])
language sql stable security definer set search_path = '' as $$
  select l.id, private.open_steps(l.id), array(select step from public.lesson_steps s where s.lesson_id = l.id and s.student_id = auth.uid() order by step)
  from public.lessons l where l.id = any(p_lessons) and (private.is_staff() or (private.is_student() and l.published))
$$;

-- One student's results per lesson. Runs with the reader's rights, so row level security decides whose.
create function public.lesson_report(p_student uuid)
returns table (lesson_id uuid, title_en text, title_vi text, steps public.lesson_step[], answered int, correct int, tests int, best numeric, last_at timestamptz)
language sql stable set search_path = '' as $$
  with s as (select lesson_id, array_agg(step order by step) as steps, max(done_at) as at from public.lesson_steps where student_id = p_student group by 1),
  latest as (select distinct on (item_id) item_id, lesson_id, correct, answered_at from public.lesson_answers where student_id = p_student order by item_id, id desc),
  a as (select lesson_id, count(*)::int as answered, (count(*) filter (where correct))::int as correct, max(answered_at) as at from latest group by 1),
  t as (select lesson_id, count(*)::int as tests, round(max(score::numeric / nullif(max_score, 0)) * 10, 1) as best, max(submitted_at) as at
    from public.lesson_attempts where student_id = p_student and submitted_at is not null group by 1)
  select l.id, l.title_en, l.title_vi, coalesce(s.steps, '{}'), coalesce(a.answered, 0), coalesce(a.correct, 0), coalesce(t.tests, 0), t.best, greatest(s.at, a.at, t.at)
  from public.lessons l left join s on s.lesson_id = l.id left join a on a.lesson_id = l.id left join t on t.lesson_id = l.id
  where greatest(s.at, a.at, t.at) is not null order by 9 desc
$$;

create function public.check_item(p_item uuid, p_response text, p_reveal boolean default false, p_self boolean default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i public.lesson_items; k public.lesson_item_keys; ok boolean; v_step boolean := false; v_response text := left(trim(coalesce(p_response, '')), 5000);
begin
  if not private.is_student() or not private.item_live(p_item) then raise exception 'NOT_ALLOWED'; end if;
  select * into i from public.lesson_items where id = p_item;
  select * into k from public.lesson_item_keys where item_id = p_item;
  if p_reveal then
    -- The answer opens only after an honest try.
    if not exists (select 1 from public.lesson_answers where student_id = auth.uid() and item_id = p_item) then raise exception 'TRY_FIRST'; end if;
  else
    if v_response = '' then raise exception 'EMPTY_ANSWER'; end if;
    ok := private.item_right(i.type, v_response, k.answer);
    if i.type = 'open' and p_self is not null and k.answer <> '' then ok := p_self; end if;
    insert into public.lesson_answers (student_id, item_id, lesson_id, response, correct, self_marked)
    values (auth.uid(), p_item, i.lesson_id, v_response, ok, i.type = 'open' and ok is not null);
    if i.step = 'practice' and not exists (
      select 1 from public.lesson_items x where x.lesson_id = i.lesson_id and x.step = 'practice' and private.item_live(x.id)
        and not exists (select 1 from public.lesson_answers a where a.item_id = x.id and a.student_id = auth.uid())) then
      v_step := private.mark_step(i.lesson_id, 'practice');
    end if;
  end if;
  if ok or p_reveal or i.type = 'open' then
    return jsonb_build_object('correct', ok, 'step_done', v_step, 'answer', k.answer, 'explanation_en', k.explanation_en, 'explanation_vi', k.explanation_vi);
  end if;
  return jsonb_build_object('correct', false, 'step_done', v_step, 'mistake', private.item_mistake(i.type, v_response, k.answer),
    'note', case when i.type = 'mcq' and v_response ~ '^\d$' then k.notes ->> v_response::int end);
end $$;

create function public.finish_step(p_lesson uuid, p_step public.lesson_step) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_student() or not private.lesson_open(p_lesson) then raise exception 'NOT_ALLOWED'; end if;
  -- These two are earned by answering.
  if p_step = 'test' or (p_step = 'practice' and exists (
      select 1 from public.lesson_items where lesson_id = p_lesson and step = 'practice' and private.item_live(id))) then
    raise exception 'NOT_ALLOWED';
  end if;
  perform private.mark_step(p_lesson, p_step);
end $$;

-- Up to ten objective questions, spread evenly over the steps of the lesson.
create function public.start_lesson_test(p_lesson uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_items uuid[];
begin
  if not private.is_student() or not private.lesson_open(p_lesson) then raise exception 'NOT_ALLOWED'; end if;
  select id into v_id from public.lesson_attempts where student_id = auth.uid() and lesson_id = p_lesson and submitted_at is null;
  if v_id is not null then return v_id; end if;
  select array_agg(id order by step, exercise, part, position) into v_items from (
    select * from (
      select i.*, row_number() over (partition by step order by random()) as turn
      from public.lesson_items i where lesson_id = p_lesson and type <> 'open' and private.item_live(id)) q
    order by turn, random() limit 10) picked;
  if v_items is null then raise exception 'NO_QUESTIONS'; end if;
  insert into public.lesson_attempts (student_id, lesson_id, item_ids, max_score)
  values (auth.uid(), p_lesson, v_items, cardinality(v_items))
  on conflict (student_id, lesson_id) where submitted_at is null do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from public.lesson_attempts where student_id = auth.uid() and lesson_id = p_lesson and submitted_at is null;
  end if;
  return v_id;
end $$;

create function public.submit_lesson_test(p_attempt uuid, p_responses jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.lesson_attempts; v_results jsonb;
begin
  select * into a from public.lesson_attempts where id = p_attempt and student_id = auth.uid() for update;
  if not found or not private.is_student() then raise exception 'NOT_ALLOWED'; end if;
  if a.submitted_at is not null then return; end if;
  select coalesce(jsonb_agg(jsonb_build_object('item', i.id, 'response', r.v, 'correct', private.item_right(i.type, r.v, k.answer),
      'mistake', case when r.v <> '' and not private.item_right(i.type, r.v, k.answer) then private.item_mistake(i.type, r.v, k.answer) end,
      'note', case when i.type = 'mcq' and r.v ~ '^\d$' and r.v <> k.answer then k.notes ->> r.v::int end,
      'answer', k.answer, 'explanation_en', k.explanation_en, 'explanation_vi', k.explanation_vi) order by o.n), '[]')
    into v_results
  from unnest(a.item_ids) with ordinality o(id, n)
  join public.lesson_items i on i.id = o.id join public.lesson_item_keys k on k.item_id = i.id
  cross join lateral (select left(trim(coalesce(p_responses ->> i.id::text, '')), 200) as v) r;
  update public.lesson_attempts set results = v_results, submitted_at = now(), max_score = jsonb_array_length(v_results),
    score = (select count(*) from jsonb_array_elements(v_results) e where (e ->> 'correct')::boolean) where id = p_attempt;
  perform private.mark_step(a.lesson_id, 'test');
end $$;

-- ---------- teachers (row level security decides whose lessons) ----------
create function private.check_item_shape(p jsonb) returns void
language plpgsql immutable set search_path = '' as $$
declare v_type text := p ->> 'type'; v_answer text := trim(coalesce(p ->> 'answer', '')); n int := jsonb_array_length(coalesce(p -> 'options', '[]'));
begin
  if (v_type = 'numeric' and private.lesson_number(v_answer) is null)
     or (v_type = 'truefalse' and v_answer not in ('true', 'false'))
     or (v_type = 'text' and private.plain_text(v_answer) = '')
     or (v_type = 'mcq' and (n not between 2 and 6 or v_answer !~ '^\d$' or v_answer::int >= n)) then
    raise exception 'BAD_ANSWER';
  end if;
end $$;

create function private.write_key(p_item uuid, p jsonb) returns void
language sql set search_path = '' as $$
  insert into public.lesson_item_keys (item_id, answer, explanation_en, explanation_vi, notes)
  values (p_item, trim(coalesce(p ->> 'answer', '')), coalesce(p ->> 'explanation_en', ''), coalesce(p ->> 'explanation_vi', ''), coalesce(p -> 'notes', '[]'))
  on conflict (item_id) do update set answer = excluded.answer, explanation_en = excluded.explanation_en,
    explanation_vi = excluded.explanation_vi, notes = excluded.notes, suggestion = null
$$;

-- Adds activities found in the source. Drafts are refreshed; anything a teacher approved stays as it is.
create function public.add_lesson_items(p_lesson uuid, p_items jsonb) returns int
language plpgsql set search_path = '' as $$
declare e jsonb; v_id uuid; n int := 0;
begin
  for e in select * from jsonb_array_elements(p_items) loop
    perform private.check_item_shape(e);
    insert into public.lesson_items (lesson_id, section_id, source_key, step, type, exercise, part, prompt_en, prompt_vi, options, unit, ai, position)
    values (p_lesson, (e ->> 'section_id')::uuid, e ->> 'source_key', (e ->> 'step')::public.lesson_step, e ->> 'type', (e ->> 'exercise')::int,
      coalesce(e ->> 'part', ''), e ->> 'prompt_en', coalesce(e ->> 'prompt_vi', ''), coalesce(e -> 'options', '[]'), coalesce(e ->> 'unit', ''), coalesce((e ->> 'ai')::boolean, false), (e ->> 'position')::int)
    on conflict (lesson_id, source_key) do update set section_id = excluded.section_id, type = excluded.type, prompt_en = excluded.prompt_en,
      options = excluded.options, unit = excluded.unit, position = excluded.position where not lesson_items.approved
    returning id into v_id;
    if v_id is not null then perform private.write_key(v_id, e); n := n + 1; end if;
    v_id := null;
  end loop;
  return n;
end $$;

-- Saving is the teacher's approval.
create function public.save_lesson_item(p_id uuid, p_lesson uuid, p jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare v_id uuid := p_id;
begin
  perform private.check_item_shape(p);
  if v_id is null then
    insert into public.lesson_items (lesson_id, step, type, prompt_en, prompt_vi, options, unit, hint_en, hint_vi, position, approved)
    values (p_lesson, (p ->> 'step')::public.lesson_step, p ->> 'type', p ->> 'prompt_en', p ->> 'prompt_vi', p -> 'options', p ->> 'unit',
      p ->> 'hint_en', p ->> 'hint_vi', 1000, true) returning id into v_id;
  else
    update public.lesson_items set step = (p ->> 'step')::public.lesson_step, type = p ->> 'type', prompt_en = p ->> 'prompt_en', prompt_vi = p ->> 'prompt_vi',
      options = p -> 'options', unit = p ->> 'unit', hint_en = p ->> 'hint_en', hint_vi = p ->> 'hint_vi', approved = true,
      ai = ai or exists (select 1 from public.lesson_item_keys where item_id = v_id and suggestion is not null)
    where id = v_id and lesson_id = p_lesson;
    if not found then raise exception 'NOT_ALLOWED'; end if;
  end if;
  perform private.write_key(v_id, p);
  return v_id;
end $$;

-- ---------- row level security ----------
alter table public.lesson_items enable row level security;
alter table public.lesson_item_keys enable row level security;
alter table public.section_translations enable row level security;
alter table public.pronunciations enable row level security;
alter table public.lesson_steps enable row level security;
alter table public.lesson_answers enable row level security;
alter table public.lesson_attempts enable row level security;
alter table public.lesson_writing enable row level security;
revoke all on public.lesson_items, public.lesson_item_keys, public.section_translations, public.pronunciations, public.lesson_steps,
  public.lesson_answers, public.lesson_attempts, public.lesson_writing from anon, authenticated;
grant select, insert, update, delete on public.lesson_items, public.lesson_item_keys, public.section_translations, public.pronunciations to authenticated;
grant select on public.lesson_steps, public.lesson_answers, public.lesson_attempts to authenticated;
grant select, insert (lesson_id, ref, content), update (content, updated_at) on public.lesson_writing to authenticated;

create policy read on public.lesson_items for select to authenticated
  using (private.is_staff() or (private.is_student() and (private.item_live(id) or private.item_in_attempt(id))));
create policy write on public.lesson_items for all to authenticated
  using (private.owns_lesson(lesson_id)) with check (private.owns_lesson(lesson_id));

create policy read on public.lesson_item_keys for select to authenticated using (private.is_staff());
create policy write on public.lesson_item_keys for all to authenticated
  using (private.item_owner(item_id)) with check (private.item_owner(item_id));

create policy read on public.section_translations for select to authenticated
  using (private.is_staff() or (approved and private.is_student() and private.section_live(section_id)
    and exists (select 1 from public.material_sections m where m.id = section_id)));
create policy write on public.section_translations for all to authenticated
  using (exists (select 1 from public.material_sections m where m.id = section_id and private.manages_source(m.source_id)))
  with check (exists (select 1 from public.material_sections m where m.id = section_id and private.manages_source(m.source_id)));

create policy read on public.pronunciations for select to authenticated using (private.my_role() is not null);
create policy write on public.pronunciations for all to authenticated using (private.is_staff()) with check (private.is_staff());

create policy read on public.lesson_steps for select to authenticated
  using ((student_id = auth.uid() and private.my_role() is not null) or private.teaches_student(student_id));
create policy read on public.lesson_answers for select to authenticated
  using ((student_id = auth.uid() and private.my_role() is not null) or private.teaches_student(student_id));
create policy read on public.lesson_attempts for select to authenticated
  using ((student_id = auth.uid() and private.my_role() is not null) or private.teaches_student(student_id));
create policy read on public.lesson_writing for select to authenticated
  using ((student_id = auth.uid() and private.my_role() is not null) or private.teaches_student(student_id));
create policy ins on public.lesson_writing for insert to authenticated
  with check (student_id = auth.uid() and private.is_student() and private.lesson_open(lesson_id));
create policy upd on public.lesson_writing for update to authenticated
  using (student_id = auth.uid() and private.is_student()) with check (student_id = auth.uid());

-- ---------- function access ----------
revoke execute on all functions in schema private from public, anon;
grant execute on function private.is_student, private.owns_lesson, private.section_live, private.lesson_open, private.item_live,
  private.item_in_attempt, private.item_owner, private.lesson_number, private.plain_text, private.check_item_shape, private.write_key to authenticated;
revoke execute on function private.mark_step, private.open_steps, private.item_right, private.item_mistake from authenticated;
revoke execute on function public.check_item, public.finish_step, public.start_lesson_test, public.submit_lesson_test,
  public.add_lesson_items, public.save_lesson_item, public.lesson_outline, public.lesson_report from public, anon;
grant execute on function public.check_item, public.finish_step, public.start_lesson_test, public.submit_lesson_test,
  public.add_lesson_items, public.save_lesson_item, public.lesson_outline, public.lesson_report to authenticated;
