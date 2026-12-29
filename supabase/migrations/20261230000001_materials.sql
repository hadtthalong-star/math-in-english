-- Imported teaching materials: source files, extracted sections, review, permission to use, publishing.
create type public.material_kind as enum (
  'objective', 'vocabulary', 'notation', 'expressions', 'worked_examples', 'worksheet', 'useful_language',
  'answer_key', 'lesson_plan', 'segment_plan', 'mini_project', 'other');

create table public.material_sources (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 200),
  file_name text not null check (length(file_name) between 1 and 200),
  kind text not null check (kind in ('docx', 'pdf')),
  size_bytes bigint not null check (size_bytes between 1 and 52428800),
  -- One file is processed once: the same bytes always lead back to the same row.
  sha256 text not null unique check (sha256 ~ '^[0-9a-f]{64}$'),
  grade int check (grade between 6 and 9),
  pages int check (pages between 1 and 2000),
  status text not null default 'uploaded' check (status in ('uploaded', 'processing', 'ready', 'failed')),
  started_at timestamptz,
  error text,
  cover text not null default '',
  rights text not null default 'unknown' check (rights in ('unknown', 'permitted', 'denied')),
  rights_note text not null default '',
  rights_by uuid references public.profiles on delete set null,
  rights_at timestamptz,
  uploaded_by uuid default auth.uid() references public.profiles on delete set null,
  created_at timestamptz not null default now()
);

create table public.material_sections (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.material_sources on delete cascade,
  position int not null,
  grade int not null check (grade between 6 and 9),
  kind public.material_kind not null,
  chapter_no int check (chapter_no between 1 and 99),
  chapter_title text not null default '',
  lesson_no int check (lesson_no between 1 and 200),
  lesson_title text not null default '',
  title text not null default '',
  -- Where it stands in the file.
  at_from text not null,
  at_to text not null,
  page int,
  -- Original content; never changes after the import (see trigger below).
  blocks jsonb not null check (jsonb_typeof(blocks) = 'array'),
  -- Rows derived from the original plus corrections.
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array'),
  -- Corrections by position: { "104.r8c3.1": "text with $math$" }
  fixes jsonb not null default '{}' check (jsonb_typeof(fixes) = 'object'),
  assets text[] not null default '{}',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles on delete set null,
  reviewed_at timestamptz,
  published boolean not null default false,
  published_at timestamptz,
  source_label text not null default '',
  lesson_id uuid references public.lessons on delete set null,
  unique (source_id, position)
);
create index on public.material_sections (grade, chapter_no, lesson_no) where published;
create index on public.material_sections (lesson_id);
create index on public.material_sections using gin (assets);

create table public.material_flags (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.material_sources on delete cascade,
  section_id uuid references public.material_sections on delete cascade,
  code text not null,
  level text not null check (level in ('error', 'warn')),
  at text not null default '',
  detail text not null default '' check (length(detail) <= 1000),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);
create index on public.material_flags (source_id);
create index on public.material_flags (section_id);

-- Pages already read by AI Vision. Kept by file content, so even a deleted and re-added file is not read again.
create table public.material_ocr (
  sha256 text not null,
  version text not null,
  page_from int not null check (page_from > 0),
  page_to int not null,
  result jsonb,
  model text,
  started_at timestamptz not null default now(),
  primary key (sha256, version, page_from, page_to),
  check (page_to >= page_from)
);

-- Published materials join the existing lessons: chapter = topic, lesson = lesson.
alter table public.topics add column chapter_no int;
create unique index topics_chapter on public.topics (grade, chapter_no) where chapter_no is not null;
alter table public.lessons add column lesson_no int;
create unique index lessons_number on public.lessons (topic_id, lesson_no) where lesson_no is not null;
alter table public.vocabulary add column section_id uuid references public.material_sections on delete cascade;
create index on public.vocabulary (section_id);

create function private.keep_original() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'ORIGINAL_LOCKED';
end $$;
create trigger keep_original before update of blocks, at_from, at_to, source_id on public.material_sections
  for each row when (old.blocks is distinct from new.blocks or old.at_from <> new.at_from or old.at_to <> new.at_to or old.source_id <> new.source_id)
  execute function private.keep_original();

-- ---------- helpers ----------
create function private.student_kind(k public.material_kind) returns boolean
language sql immutable set search_path = '' as
$$ select k in ('objective', 'vocabulary', 'notation', 'expressions', 'worked_examples', 'worksheet', 'useful_language', 'mini_project') $$;

create function private.manages_source(p_source uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.material_sources where id = p_source and private.owns(uploaded_by)) $$;

create function private.filling_source(p_source uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.material_sources where id = p_source and status = 'processing' and private.owns(uploaded_by)) $$;

create function private.source_published(p_source uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.material_sections where source_id = p_source and published) $$;

create function private.sees_material_file(p_name text) returns boolean
language sql stable security definer set search_path = '' as
$$ select private.is_staff() or (private.my_role() is not null and exists (
     select 1 from public.material_sections where published and private.student_kind(kind) and assets @> array[p_name])) $$;

create function private.has_open_errors(p_section uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.material_flags where section_id = p_section and level = 'error' and resolved_at is null) $$;

-- ---------- processing ----------
-- One worker at a time; a run that died is taken over after ten minutes.
create function public.material_claim(p_source uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare s public.material_sources;
begin
  select * into s from public.material_sources where id = p_source for update;
  if not found or not private.owns(s.uploaded_by) then raise exception 'NOT_ALLOWED'; end if;
  if s.status = 'processing' and s.started_at > now() - interval '10 minutes' then return false; end if;
  if exists (select 1 from public.material_sections
             where source_id = p_source and (published or status <> 'pending' or fixes <> '{}')) then
    raise exception 'MATERIAL_REVIEWED';
  end if;
  delete from public.material_sections where source_id = p_source;
  delete from public.material_flags where source_id = p_source;
  update public.material_sources set status = 'processing', started_at = now(), error = null where id = p_source;
  return true;
end $$;

create function public.material_finish(p_source uuid, p_error text, p_grade int, p_pages int, p_cover text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.filling_source(p_source) then raise exception 'NOT_ALLOWED'; end if;
  if p_error is not null then
    delete from public.material_sections where source_id = p_source;
    delete from public.material_flags where source_id = p_source;
  end if;
  update public.material_sources set status = case when p_error is null then 'ready' else 'failed' end, error = p_error,
    grade = coalesce(p_grade, grade), pages = coalesce(p_pages, pages), cover = coalesce(p_cover, cover)
  where id = p_source;
end $$;

-- Returns 'done' (already read), 'busy' (being read now) or 'go'.
create function public.ocr_claim(p_source uuid, p_version text, p_from int, p_to int) returns text
language plpgsql security definer set search_path = '' as $$
declare v_sha text; r public.material_ocr;
begin
  if not private.manages_source(p_source) then raise exception 'NOT_ALLOWED'; end if;
  select sha256 into v_sha from public.material_sources where id = p_source;
  insert into public.material_ocr (sha256, version, page_from, page_to) values (v_sha, p_version, p_from, p_to)
  on conflict do nothing;
  if found then return 'go'; end if;
  select * into r from public.material_ocr
  where sha256 = v_sha and version = p_version and page_from = p_from and page_to = p_to for update;
  if r.result is not null then return 'done'; end if;
  if r.started_at > now() - interval '10 minutes' then return 'busy'; end if;
  update public.material_ocr set started_at = now()
  where sha256 = v_sha and version = p_version and page_from = p_from and page_to = p_to;
  return 'go';
end $$;

-- p_result null = the reading failed, so the pages may be tried again.
create function public.ocr_save(p_source uuid, p_version text, p_from int, p_to int, p_result jsonb, p_model text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_sha text;
begin
  if not private.manages_source(p_source) then raise exception 'NOT_ALLOWED'; end if;
  select sha256 into v_sha from public.material_sources where id = p_source;
  if p_result is null then
    delete from public.material_ocr where sha256 = v_sha and version = p_version and page_from = p_from and page_to = p_to and result is null;
  else
    update public.material_ocr set result = p_result, model = p_model
    where sha256 = v_sha and version = p_version and page_from = p_from and page_to = p_to and result is null;
  end if;
end $$;

-- ---------- review ----------
create function private.editable_section(p_id uuid) returns public.material_sections
language plpgsql security definer set search_path = '' as $$
declare s public.material_sections;
begin
  select * into s from public.material_sections where id = p_id for update;
  if not found or not private.manages_source(s.source_id) then raise exception 'NOT_ALLOWED'; end if;
  if s.published then raise exception 'MATERIAL_PUBLISHED'; end if;
  return s;
end $$;

create function public.approve_sections(p_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; s public.material_sections;
begin
  foreach v_id in array p_ids loop
    s := private.editable_section(v_id);
    if private.has_open_errors(v_id) then raise exception 'OPEN_ERRORS'; end if;
    if s.kind = 'other' or s.chapter_no is null then raise exception 'NOT_CLASSIFIED'; end if;
    update public.material_sections set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now() where id = v_id;
  end loop;
end $$;

-- A rejection always says why; the reason is an open error until someone settles it.
create function public.reject_section(p_id uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.material_sections;
begin
  s := private.editable_section(p_id);
  if coalesce(trim(p_note), '') = '' then raise exception 'NOTE_REQUIRED'; end if;
  insert into public.material_flags (source_id, section_id, code, level, detail) values (s.source_id, p_id, 'reviewer', 'error', trim(p_note));
  update public.material_sections set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now() where id = p_id;
end $$;

create function public.resolve_flag(p_id uuid, p_done boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare f public.material_flags;
begin
  select * into f from public.material_flags where id = p_id for update;
  if not found or not private.manages_source(f.source_id) then raise exception 'NOT_ALLOWED'; end if;
  if f.section_id is not null then
    perform private.editable_section(f.section_id);
    -- Any change to the checks sends the section back to the reviewer.
    update public.material_sections set status = 'pending' where id = f.section_id;
  end if;
  update public.material_flags set resolved_at = case when p_done then now() end, resolved_by = case when p_done then auth.uid() end where id = p_id;
end $$;

-- p_text null removes the correction. The original stays in `blocks`.
create function public.fix_block(p_id uuid, p_at text, p_text text, p_items jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.material_sections;
begin
  s := private.editable_section(p_id);
  if length(p_text) > 10000 or length(p_at) > 60 then raise exception 'NOT_ALLOWED'; end if;
  update public.material_sections set
    fixes = case when p_text is null then fixes - p_at else fixes || jsonb_build_object(p_at, p_text) end,
    items = p_items, status = 'pending'
  where id = p_id;
end $$;

create function public.classify_section(p_id uuid, p_kind public.material_kind, p_chapter int, p_lesson int, p_items jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.material_sections;
begin
  s := private.editable_section(p_id);
  update public.material_sections set kind = p_kind, chapter_no = p_chapter, lesson_no = p_lesson, items = p_items, status = 'pending',
    chapter_title = coalesce((select x.chapter_title from public.material_sections x
      where x.source_id = s.source_id and x.chapter_no = p_chapter and x.chapter_title <> '' limit 1), ''),
    lesson_title = coalesce((select x.lesson_title from public.material_sections x
      where x.source_id = s.source_id and x.chapter_no = p_chapter and x.lesson_no = p_lesson and x.lesson_title <> '' limit 1), '')
  where id = p_id;
  update public.material_flags set resolved_at = now(), resolved_by = auth.uid()
  where section_id = p_id and resolved_at is null and code in ('unclassified', 'lesson_unknown', 'chapter_unknown', 'title_mismatch');
end $$;

-- ---------- permission to use and publishing ----------
create function private.withdraw(p_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.vocabulary where section_id = any(p_ids);
  update public.material_sections set published = false, published_at = null where id = any(p_ids);
  -- A lesson that only held imported material must not stay behind as an empty page.
  update public.lessons l set published = false
  where l.lesson_no is not null and l.content_en = '' and l.content_vi = '' and l.published
    and l.id in (select lesson_id from public.material_sections where id = any(p_ids))
    and not exists (select 1 from public.material_sections m where m.lesson_id = l.id and m.published)
    and not exists (select 1 from public.vocabulary v where v.lesson_id = l.id);
end $$;

create function public.set_material_rights(p_source uuid, p_rights text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ALLOWED'; end if;
  if p_rights <> 'unknown' and coalesce(trim(p_note), '') = '' then raise exception 'NOTE_REQUIRED'; end if;
  update public.material_sources set rights = p_rights, rights_note = left(trim(coalesce(p_note, '')), 1000), rights_by = auth.uid(), rights_at = now()
  where id = p_source;
  if not found then raise exception 'NOT_ALLOWED'; end if;
  if p_rights <> 'permitted' then
    perform private.withdraw(array(select id from public.material_sections where source_id = p_source and published));
  end if;
end $$;

create function public.publish_sections(p_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; s public.material_sections; src public.material_sources; v_topic uuid; v_lesson uuid;
begin
  foreach v_id in array p_ids loop
    select * into s from public.material_sections where id = v_id for update;
    if not found or not private.manages_source(s.source_id) then raise exception 'NOT_ALLOWED'; end if;
    -- Share lock: the permission cannot be withdrawn halfway through.
    select * into src from public.material_sources where id = s.source_id for share;
    if src.rights <> 'permitted' then raise exception 'NO_RIGHTS'; end if;
    if s.status <> 'approved' then raise exception 'NOT_APPROVED'; end if;
    if private.has_open_errors(v_id) then raise exception 'OPEN_ERRORS'; end if;
    v_lesson := null;
    if private.student_kind(s.kind) and s.lesson_no is not null then
      insert into public.topics (grade, chapter_no, title_en, title_vi, position)
      values (s.grade, s.chapter_no, 'Chapter ' || s.chapter_no || '. ' || s.chapter_title, 'Chương ' || s.chapter_no || '. ' || s.chapter_title, 100 + s.chapter_no)
      on conflict (grade, chapter_no) where chapter_no is not null do nothing;
      select id into v_topic from public.topics where grade = s.grade and chapter_no = s.chapter_no;
      insert into public.lessons (topic_id, lesson_no, title_en, title_vi, position, published, created_by)
      values (v_topic, s.lesson_no, 'Lesson ' || s.lesson_no || '. ' || s.lesson_title, 'Bài ' || s.lesson_no || '. ' || s.lesson_title, s.lesson_no, true, src.uploaded_by)
      on conflict (topic_id, lesson_no) where lesson_no is not null do update set published = true
      returning id into v_lesson;
    end if;
    delete from public.vocabulary where section_id = v_id;
    if s.kind = 'vocabulary' and v_lesson is not null then
      insert into public.vocabulary (lesson_id, section_id, term_en, meaning_vi, example_en, position)
      select v_lesson, v_id, e ->> 'en', e ->> 'vi', coalesce(e ->> 'ex', ''), n
      from jsonb_array_elements(s.items) with ordinality x(e, n)
      where trim(coalesce(e ->> 'en', '')) <> '' and trim(coalesce(e ->> 'vi', '')) <> '';
    end if;
    update public.material_sections set published = true, published_at = now(), lesson_id = v_lesson, source_label = src.title where id = v_id;
  end loop;
end $$;

create function public.unpublish_sections(p_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.material_sections where id = any(p_ids) and not private.manages_source(source_id)) then
    raise exception 'NOT_ALLOWED';
  end if;
  perform private.withdraw(p_ids);
end $$;

-- Editing a lesson by hand must not touch words that came from an import.
create or replace function public.save_lesson(p_id uuid, p jsonb, p_vocab jsonb) returns uuid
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
    delete from public.vocabulary where lesson_id = v_id and section_id is null;
  end if;
  insert into public.vocabulary (lesson_id, term_en, ipa, meaning_vi, example_en, position)
  select v_id, e ->> 'term_en', coalesce(e ->> 'ipa', ''), e ->> 'meaning_vi', coalesce(e ->> 'example_en', ''), n
  from jsonb_array_elements(p_vocab) with ordinality x(e, n);
  return v_id;
end $$;

-- ---------- row level security ----------
alter table public.material_sources enable row level security;
alter table public.material_sections enable row level security;
alter table public.material_flags enable row level security;
alter table public.material_ocr enable row level security;
revoke all on public.material_sources, public.material_sections, public.material_flags, public.material_ocr from anon, authenticated;
grant select, delete on public.material_sources to authenticated;
grant insert (id, title, file_name, kind, size_bytes, sha256, grade) on public.material_sources to authenticated;
grant select on public.material_sections, public.material_flags, public.material_ocr to authenticated;
-- Status, review and publishing columns are left out on purpose: only the functions above set them.
grant insert (id, source_id, position, grade, kind, chapter_no, chapter_title, lesson_no, lesson_title, title, at_from, at_to, page, blocks, items, assets)
  on public.material_sections to authenticated;
grant insert (source_id, section_id, code, level, at, detail) on public.material_flags to authenticated;

create policy read on public.material_sources for select to authenticated using (private.is_staff());
create policy ins on public.material_sources for insert to authenticated with check (private.is_staff() and uploaded_by = auth.uid());
create policy del on public.material_sources for delete to authenticated
  using (private.owns(uploaded_by) and not private.source_published(id));

create policy read on public.material_sections for select to authenticated
  using (private.is_staff() or (published and private.student_kind(kind) and private.my_role() is not null));
create policy ins on public.material_sections for insert to authenticated with check (private.filling_source(source_id));

create policy read on public.material_flags for select to authenticated using (private.is_staff());
create policy ins on public.material_flags for insert to authenticated with check (private.filling_source(source_id)
  and (section_id is null or exists (select 1 from public.material_sections m where m.id = section_id and m.source_id = material_flags.source_id)));

create policy read on public.material_ocr for select to authenticated using (private.is_staff());

-- ---------- files ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('materials', 'materials', false, 52428800, array[
  'application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png', 'image/jpeg', 'image/gif', 'image/svg+xml']);
create policy materials_read on storage.objects for select to authenticated
  using (bucket_id = 'materials' and private.sees_material_file(name));
create policy materials_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'materials' and private.manages_source(private.path_uuid(name, 1)));
create policy materials_delete on storage.objects for delete to authenticated
  using (bucket_id = 'materials' and private.manages_source(private.path_uuid(name, 1))
         and not private.source_published(private.path_uuid(name, 1)));

-- ---------- function access ----------
revoke execute on all functions in schema private from public, anon;
grant execute on function private.student_kind, private.manages_source, private.filling_source, private.source_published,
  private.sees_material_file to authenticated;
revoke execute on function private.withdraw, private.editable_section, private.has_open_errors, private.keep_original from authenticated;
revoke execute on function public.material_claim, public.material_finish, public.ocr_claim, public.ocr_save, public.approve_sections,
  public.reject_section, public.resolve_flag, public.fix_block, public.classify_section, public.set_material_rights,
  public.publish_sections, public.unpublish_sections from public, anon;
grant execute on function public.material_claim, public.material_finish, public.ocr_claim, public.ocr_save, public.approve_sections,
  public.reject_section, public.resolve_flag, public.fix_block, public.classify_section, public.set_material_rights,
  public.publish_sections, public.unpublish_sections to authenticated;
