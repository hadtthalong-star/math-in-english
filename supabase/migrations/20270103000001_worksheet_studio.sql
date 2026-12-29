-- AI Worksheet Studio: what was asked for, the teacher's approval, pictures in worksheets, bilingual tasks.

-- Lesson, sheet type, difficulty, levels and mode chosen in the studio.
alter table public.teacher_docs add column spec jsonb not null default '{}' check (jsonb_typeof(spec) = 'object' and pg_column_size(spec) < 20000);
-- Set only by approve_sheet; any later change to the worksheet takes it away.
alter table public.teacher_docs add column approved_at timestamptz;
grant insert (spec) on public.teacher_docs to authenticated;

create function private.unapprove() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.content is distinct from old.content or new.title is distinct from old.title then new.approved_at := null; end if;
  return new;
end $$;
create trigger unapprove before update on public.teacher_docs for each row execute function private.unapprove();

-- p_seen: updated_at of the version the teacher was looking at, so nothing unseen is approved.
create function public.approve_sheet(p_doc uuid, p_seen timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.teacher_docs;
begin
  select * into d from public.teacher_docs where id = p_doc for update;
  if not found or d.kind <> 'worksheet' or not private.is_staff() or not coalesce(private.owns(d.owner_id), false) then raise exception 'NOT_ALLOWED'; end if;
  if d.updated_at is distinct from p_seen then raise exception 'DOC_CHANGED'; end if;
  if jsonb_array_length(coalesce(d.content -> 'questions', '[]')) = 0 then raise exception 'TEST_EMPTY'; end if;
  -- Everything AI wrote has to be ticked as read, question by question.
  if exists (select 1 from jsonb_array_elements(d.content -> 'questions') e
    where (e ->> 'origin' in ('ai', 'translated') or jsonb_array_length(coalesce(e -> 'ai', '[]')) > 0) and coalesce(e ->> 'checked', '') <> 'true') then raise exception 'NOT_CHECKED'; end if;
  update public.teacher_docs set approved_at = now() where id = p_doc;
end $$;

create or replace function public.assign_task(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_class uuid := (p ->> 'class_id')::uuid; v_lesson uuid := (p ->> 'lesson_id')::uuid; v_step public.lesson_step := (p ->> 'step')::public.lesson_step;
  d public.teacher_docs; q jsonb; v_both boolean;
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
  q := coalesce(d.content -> 'questions', '[]');
  if jsonb_array_length(q) = 0 then raise exception 'TEST_EMPTY'; end if;
  -- A copy does not get round the approval of the original, whether the whole sheet or single questions were copied.
  if (d.copied and not coalesce(private.section_live(d.section_id), false))
    or exists (select 1 from jsonb_array_elements(q) e where e ->> 'origin' = 'source' and coalesce(e ->> 'section', '') <> '' and not private.section_live((e ->> 'section')::uuid))
  then raise exception 'SOURCE_CLOSED'; end if;
  if d.approved_at is null then raise exception 'NOT_REVIEWED'; end if;
  v_both := coalesce(d.content ->> 'lang', '') = 'bilingual';
  insert into public.assignments (class_id, created_by, kind, title, note, doc_id, content, due_at)
  values (v_class, auth.uid(), 'worksheet', d.title, coalesce(p ->> 'note', ''), d.id,
    jsonb_build_object('intro', coalesce(d.content ->> 'intro', ''), 'questions', (select jsonb_agg(
      jsonb_build_object('type', e -> 'type', 'prompt', e -> 'prompt', 'options', coalesce(e -> 'options', '[]'), 'unit', coalesce(e -> 'unit', '""'))
      || case when v_both then jsonb_build_object('prompt_vi', coalesce(e -> 'prompt_vi', '""'), 'options_vi', coalesce(e -> 'options_vi', '[]')) else '{}' end order by n)
      from jsonb_array_elements(q) with ordinality x(e, n))),
    (p ->> 'due_at')::timestamptz) returning id into v_id;
  insert into public.assignment_keys (assignment_id, keys)
  select v_id, jsonb_agg(jsonb_build_object('answer', coalesce(e -> 'answer', '""'), 'explanation', coalesce(e -> 'explanation', '""')) order by n)
  from jsonb_array_elements(q) with ordinality x(e, n);
  return v_id;
end $$;

-- ---------- pictures and files waiting to be converted ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sheets', 'sheets', false, 20971520, array[
  'application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'image/png', 'image/jpeg', 'image/gif', 'image/svg+xml']);

-- A picture is open to those who can see a task, or their own marked work, that shows it.
create function private.sheet_file_open(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.assignments a where a.kind = 'worksheet' and position(p_name in a.content::text) > 0
      and (private.teaches_class(a.class_id) or (private.is_student() and private.enrolled(a.class_id))))
    or exists (select 1 from public.assignment_work w where position(p_name in w.results::text) > 0 and (w.student_id = auth.uid() or private.sets_task(w.assignment_id)))
$$;
create policy sheets_read on storage.objects for select to authenticated
  using (bucket_id = 'sheets' and ((private.is_staff() and name like 'sheets/' || auth.uid() || '/%') or private.is_admin() or private.sheet_file_open(name)));
create policy sheets_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'sheets' and private.is_staff() and name ~ ('^sheets/' || auth.uid() || '/[0-9a-f-]{36}\.(pdf|docx|png|jpg|gif|svg)$'));
-- Only originals go once they are converted. Pictures stay: a task already set may show them.
create policy sheets_delete on storage.objects for delete to authenticated
  using (bucket_id = 'sheets' and private.is_staff() and name like 'sheets/' || auth.uid() || '/%' and not private.sheet_file_open(name));

revoke execute on function private.unapprove, private.sheet_file_open, public.approve_sheet from public, anon;
grant execute on function private.sheet_file_open, public.approve_sheet to authenticated;
