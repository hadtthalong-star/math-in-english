-- Which row of which answer key belongs to a worksheet. Teachers can correct it; students never see it.
create table public.material_links (
  worksheet_id uuid primary key references public.material_sections on delete cascade,
  key_id uuid not null references public.material_sections on delete cascade,
  key_at text not null check (length(key_at) between 1 and 60)
);
create index on public.material_links (key_id);
alter table public.material_links enable row level security;
revoke all on public.material_links from anon, authenticated;
grant select on public.material_links to authenticated;
create policy read on public.material_links for select to authenticated using (private.is_staff());

-- p = [{ "worksheet": id, "key": id or null, "at": position of the row }]; key null removes the link.
create function public.link_answers(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare e jsonb; w public.material_sections; k public.material_sections;
begin
  for e in select value from jsonb_array_elements(p) loop
    select * into w from public.material_sections where id = (e ->> 'worksheet')::uuid;
    if not found or w.kind <> 'worksheet' or not private.manages_source(w.source_id) then raise exception 'NOT_ALLOWED'; end if;
    if e ->> 'key' is null then
      delete from public.material_links where worksheet_id = w.id;
      continue;
    end if;
    select * into k from public.material_sections where id = (e ->> 'key')::uuid;
    if not found or k.kind <> 'answer_key' or k.source_id <> w.source_id then raise exception 'NOT_ALLOWED'; end if;
    insert into public.material_links (worksheet_id, key_id, key_at) values (w.id, k.id, e ->> 'at')
    on conflict (worksheet_id) do update set key_id = excluded.key_id, key_at = excluded.key_at;
  end loop;
end $$;
revoke execute on function public.link_answers from public, anon;
grant execute on function public.link_answers to authenticated;

-- A section moved to another lesson or type no longer has the right partner.
create function private.drop_link() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.material_links where worksheet_id = new.id or key_id = new.id;
  return new;
end $$;
revoke execute on function private.drop_link from public, anon, authenticated;
create trigger drop_link after update of kind, chapter_no, lesson_no on public.material_sections
  for each row when ((old.kind, old.chapter_no, old.lesson_no) is distinct from (new.kind, new.chapter_no, new.lesson_no))
  execute function private.drop_link();
