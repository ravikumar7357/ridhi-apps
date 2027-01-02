-- 016 · CHECK THIS BROWSER'S COPY AGAINST ERP DATA (2 Jan 2027: one PC showed Job Work without the whole of 31 Dec and said nothing).
--   core.rt_list_count  how many records ERP data holds in one list, so the page can compare its own copy
--   core.rt_copy_note   a short note when a copy could not be updated, was found different, or recovered (to learn why)
-- The page works without this file: it then only does not compare. Nothing existing is changed.
-- Read the notes:  select * from core.copy_notes order by id desc limit 100;
-- Undo:  drop function core.rt_list_count(text, bigint); drop function core.rt_copy_note(text, text, text, text); drop table core.copy_notes;

-- null = "cannot compare now" (not built yet, being rebuilt, or saved since the browser's copy). Keys starting _ are not counted.
create or replace function core.rt_list_count(p_reg text, p_upto bigint) returns bigint language plpgsql stable security definer set search_path = core, public as $$
declare c record; n bigint;
begin
  if not core.rt_reader() then raise exception 'rt_list_count: not an ERP sign-in'; end if;
  if not core.rt_may_read(p_reg) then raise exception 'rt_list_count: permission denied'; end if;
  select rc.value, rc.dirty into c from core.rt_cache rc where rc.reg = p_reg;
  if not found or c.dirty or c.value is null or jsonb_typeof(c.value) <> 'object' then return null; end if;
  if exists (select 1 from core.sync_inbox where id > p_upto and split_part(path, '/', 1) = p_reg) then return null; end if;
  select coalesce(sum(case jsonb_typeof(t.value)
           when 'object' then (select count(*) from jsonb_each(t.value) e where jsonb_typeof(e.value) <> 'null')
           when 'null' then 0 else 1 end), 0) into n
    from jsonb_each(c.value) t where left(t.key, 1) <> '_';
  return n;
end $$;

create table if not exists core.copy_notes (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  who    text,
  pc     text,
  reg    text,
  kind   text,
  detail text
);
alter table core.copy_notes enable row level security;
revoke all on core.copy_notes from public, anon, authenticated;

create or replace function core.rt_copy_note(p_reg text, p_kind text, p_detail text, p_pc text) returns void language plpgsql volatile security definer set search_path = core, public as $$
begin
  if not core.rt_reader() then raise exception 'rt_copy_note: not an ERP sign-in'; end if;
  -- a page that misbehaves cannot fill the table: at most 30 notes an hour from one person, kept 60 days
  if (select count(*) from core.copy_notes where who is not distinct from core.me_email() and at > now() - interval '1 hour') >= 30 then return; end if;
  insert into core.copy_notes (who, pc, reg, kind, detail) values (core.me_email(), left(p_pc, 200), left(p_reg, 60), left(p_kind, 30), left(p_detail, 400));
  delete from core.copy_notes where at < now() - interval '60 days';
end $$;

revoke all on function core.rt_list_count(text, bigint), core.rt_copy_note(text, text, text, text) from public;
grant execute on function core.rt_list_count(text, bigint), core.rt_copy_note(text, text, text, text) to anon, authenticated, service_role;

select case when to_regprocedure('core.rt_list_count(text, bigint)') is not null and to_regprocedure('core.rt_copy_note(text, text, text, text)') is not null
  then 'OK · copy check is ready' else 'FAIL' end as result;
