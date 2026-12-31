-- 015 · GATE ENTRIES AND PRINTERS' CLOTH ISSUES (Supabase / ERP data only).        Prepared 31 Dec 2026.   DATE RUN: ____
--
-- WHAT IT DOES (the new Gate, printer's and receiver's pages, Replenish-App/docs/printer-screens/PLAN.md)
--   Three new lists: pt_gateEntries, pt_vendorIssues/<printer code>/<id>, pt_vendorIssuePhotos/<printer code>/<id>.
--   a) core.rt_can_read and core.rt_can_save get one branch each for them (until now they fell to the catch-all:
--      only admins could read, and any staff sign-in could save).
--        pt_gateEntries          read:  admin / owner, flchl, vpview (the receiver's page)
--                                save:  admin / owner, flchl. Printers: nothing.
--        pt_vendorIssues and
--        pt_vendorIssuePhotos    read:  admin / owner, flchl, vpview; a printer only <list>/<its own code>/...
--                                save:  admin / owner, flchl; a printer only CREATES <list>/<its own code>/<id>: an issue
--                                       as Open with no reply, a photo once. Never overwrite, delete or a part of a record.
--   b) core.sy_list learns the three lists (plain lists in core.sync_raw, 'misc'), so saves are stored and not left
--      waiting in the inbox (the pt_recvRejects mistake of 23 Nov).
--   Nothing else changes: the live text of all three functions is taken, pieces are inserted, and it refuses to run if
--   the result is anything but "live text + those pieces". No data is changed.
--
-- HOW TO UNDO
--   The live definitions are first copied, exactly, into core.rt_rights_backup.  To go back:
--     do $u$ declare r record; begin
--       for r in select distinct on (name) def from core.rt_rights_backup where note = 'before 015 gate' order by name, saved_at loop
--         execute r.def; end loop; end $u$;
--   (Entries saved meanwhile stay in core.sync_raw.)
--
-- RUN: paste in ERP data -> SQL editor, outside work hours. The last result must say PASS.
-- It checks itself with real accounts (read-only calls) and rolls itself back (raises) if any answer is wrong.

create table if not exists core.rt_rights_backup (
  name text not null, saved_at timestamptz not null default now(), note text, def text not null, def_md5 text not null);

insert into core.rt_rights_backup (name, note, def, def_md5)
select f.name, 'before 015 gate', pg_get_functiondef(f.fn::regprocedure), md5(pg_get_functiondef(f.fn::regprocedure))
from (values ('rt_can_read', 'core.rt_can_read(text,text)'), ('rt_can_save', 'core.rt_can_save(text,text,jsonb)'),
             ('sy_list', 'core.sy_list(text)')) f(name, fn)
where not exists (select 1 from core.rt_rights_backup b where b.name = f.name and b.note = 'before 015 gate');

do $patch$
declare
  read_old text := pg_get_functiondef('core.rt_can_read(text,text)'::regprocedure);
  save_old text := pg_get_functiondef('core.rt_can_save(text,text,jsonb)'::regprocedure);
  list_old text := pg_get_functiondef('core.sy_list(text)'::regprocedure);
  read_new text; save_new text; list_new text; ins_read text; ins_save text; ins_list text;
  nl text := E'\r\n';
  -- the last branch of both rights functions; the new branches go just before it
  anchor_else_like text := 'else\s+v_other_1 := s\[1\];';   -- whatever the line endings of the live text
  read_else text; save_else text;
  anchor_list text := '(''pt_orderAlerts'', ''core.sync_raw'', 2, 1, array[]::text[], ''misc''),';
  -- a signed-in staff account (not a printer)
  staff text := 'em is not null and vend is null';
  admin text := '(eml = ''ravi@thefabricrush.com'' or coalesce(perm -> ''admin'' = ''true''::jsonb, false))';
  chl text := 'coalesce(perm #> ''{t,flchl}'' = ''true''::jsonb, false)';
  look text := 'coalesce(perm #> ''{t,vpview}'' = ''true''::jsonb, false)';
  own_code text := 'em is not null and coalesce(vend -> ''code'' = to_jsonb(s[2]), false)';
  writers text; readers text; creates text;
  em_admin text := 'ravi@thefabricrush.com'; em_chl text; em_look text; em_none text; em_vend text; code1 text; code2 text;
  who text; path text; want boolean; rec jsonb; nfail int := 0;
begin
  read_else := substring(read_old from anchor_else_like);
  save_else := substring(save_old from anchor_else_like);
  writers := staff || ' and (' || admin || ' or ' || chl || ')';
  readers := staff || ' and (' || admin || ' or ' || chl || ' or ' || look || ')';

  -- a printer only ever creates: a whole record where none exists; an issue Open and unanswered, so Ridhi's reply is safe
  creates := 'n = 3 and coalesce(jsonb_typeof(p_new) = ''object'', false) and core.rt_value(array_to_string(s[1:3], ''/'')) is null'
    || ' and (s[1] = ''pt_vendorIssuePhotos'' or coalesce(p_new ->> ''status'' = ''Open'' and not p_new ?| array[''reply'', ''replyAt'', ''replyBy''], false))';

  ins_read := 'elsif s[1] = ''pt_gateEntries'' then' || nl
    || '      if ' || readers || ' then return true; end if;' || nl
    || '    elsif s[1] in (''pt_vendorIssues'', ''pt_vendorIssuePhotos'') then' || nl
    || '      if ' || readers || ' then return true; end if;' || nl
    || '      if n > 1 and ' || own_code || ' then return true; end if;' || nl || '    ';
  ins_save := 'elsif s[1] = ''pt_gateEntries'' then' || nl
    || '      if ' || writers || ' then return true; end if;' || nl
    || '    elsif s[1] in (''pt_vendorIssues'', ''pt_vendorIssuePhotos'') then' || nl
    || '      if ' || writers || ' then return true; end if;' || nl
    || '      if ' || own_code || ' and ' || creates || ' then return true; end if;' || nl || '    ';
  ins_list := nl || '    (''pt_gateEntries'', ''core.sync_raw'', 2, 1, array[]::text[], ''misc''),'
    || nl || '    (''pt_vendorIssues'', ''core.sync_raw'', 3, 1, array[]::text[], ''misc''),'
    || nl || '    (''pt_vendorIssuePhotos'', ''core.sync_raw'', 3, 1, array[]::text[], ''misc''),';

  if position('pt_gateEntries' in read_old || save_old || list_old) > 0 then raise exception '015 has already been applied'; end if;
  if read_else is null or (length(read_old) - length(replace(read_old, read_else, ''))) <> length(read_else) then raise exception 'rt_can_read: last branch not found exactly once'; end if;
  if save_else is null or (length(save_old) - length(replace(save_old, save_else, ''))) <> length(save_else) then raise exception 'rt_can_save: last branch not found exactly once'; end if;
  if (length(list_old) - length(replace(list_old, anchor_list, ''))) <> length(anchor_list) then raise exception 'sy_list: marker not found exactly once'; end if;

  read_new := replace(read_old, read_else, ins_read || read_else);
  save_new := replace(save_old, save_else, ins_save || save_else);
  list_new := replace(list_old, anchor_list, anchor_list || ins_list);
  -- PROOF that only those pieces were added: take them out again and the live text comes back exactly
  if replace(read_new, ins_read, '') <> read_old or replace(save_new, ins_save, '') <> save_old or replace(list_new, ins_list, '') <> list_old then
    raise exception 'result differs from live text by more than the new pieces — nothing changed';
  end if;
  execute read_new;
  execute save_new;
  execute list_new;

  -- SELF-CHECK with real accounts (read-only calls of the new functions)
  select replace(e.key, ',', '.') into em_chl from jsonb_each(core.rt_value('pt_perms')) e
   where e.value #> '{t,flchl}' = 'true'::jsonb and coalesce(e.value #> '{admin}', 'false'::jsonb) <> 'true'::jsonb limit 1;
  select replace(e.key, ',', '.') into em_look from jsonb_each(core.rt_value('pt_perms')) e
   where e.value #> '{t,vpview}' = 'true'::jsonb and coalesce(e.value #> '{t,flchl}', 'false'::jsonb) <> 'true'::jsonb
     and coalesce(e.value #> '{admin}', 'false'::jsonb) <> 'true'::jsonb limit 1;
  select replace(e.key, ',', '.') into em_none from jsonb_each(core.rt_value('pt_perms')) e
   where coalesce(e.value #> '{admin}', 'false'::jsonb) <> 'true'::jsonb and coalesce(e.value #> '{t,flchl}', 'false'::jsonb) <> 'true'::jsonb
     and coalesce(e.value #> '{t,vpview}', 'false'::jsonb) <> 'true'::jsonb
     and not exists (select 1 from jsonb_each(core.rt_value('pt_vendorByEmail')) v where v.key = e.key) limit 1;
  select replace(v.key, ',', '.'), v.value ->> 'code' into em_vend, code1 from jsonb_each(core.rt_value('pt_vendorByEmail')) v order by v.key limit 1;
  select v.value ->> 'code' into code2 from jsonb_each(core.rt_value('pt_vendorByEmail')) v where v.value ->> 'code' <> code1 limit 1;

  -- reads: who, path, expected
  for who, path, want in
    select * from (values
      (em_admin, 'pt_gateEntries', true),
      (em_chl, 'pt_gateEntries', true),
      (em_look, 'pt_gateEntries', true),
      (em_none, 'pt_gateEntries', false),
      ('nobody@example.com', 'pt_gateEntries', false),
      (em_vend, 'pt_gateEntries', false),
      (em_chl, 'pt_vendorIssues', true),
      (em_none, 'pt_vendorIssues', false),
      (em_vend, 'pt_vendorIssues', false),
      (em_vend, 'pt_vendorIssues/' || code1, true),
      (em_vend, 'pt_vendorIssues/' || code2, false),
      (em_vend, 'pt_vendorIssuePhotos/' || code1 || '/x', true),
      (em_vend, 'pt_vendorIssuePhotos/' || code2 || '/x', false)
    ) t(w, p, e)
  loop
    if who is not null and path is not null and core.rt_can_read(who, path) is distinct from want then
      nfail := nfail + 1; raise notice 'WRONG: % reading % expected %', who, path, want; end if;
  end loop;
  -- saves
  for who, path, want in
    select * from (values
      (em_admin, 'pt_gateEntries/999999', true),
      (em_chl, 'pt_gateEntries/999999', true),
      (em_look, 'pt_gateEntries/999999', false),
      (em_none, 'pt_gateEntries/999999', false),
      (em_vend, 'pt_gateEntries/999999', false),
      (em_chl, 'pt_vendorIssues/' || code1 || '/x', true),
      (em_none, 'pt_vendorIssues/' || code1 || '/x', false),
      (em_vend, 'pt_vendorIssues/' || code1, false),
      (em_vend, 'pt_vendorIssues/' || code2 || '/x', false),
      (em_vend, 'pt_vendorIssuePhotos/' || code2 || '/x', false)
    ) t(w, p, e)
  loop
    if who is not null and path is not null and core.rt_can_save(who, path, '{"x":1}'::jsonb) is distinct from want then
      nfail := nfail + 1; raise notice 'WRONG: % saving % expected %', who, path, want; end if;
  end loop;
  -- a printer creates and nothing more: new records first, then the same with a record already there
  for who, path, rec, want in
    select * from (values
      (em_vend, 'pt_vendorIssues/' || code1 || '/zz015', '{"status":"Open"}'::jsonb, true),
      (em_vend, 'pt_vendorIssues/' || code1 || '/zz015', '{"status":"Answered"}'::jsonb, false),
      (em_vend, 'pt_vendorIssues/' || code1 || '/zz015', '{"status":"Open","reply":"x"}'::jsonb, false),
      (em_vend, 'pt_vendorIssues/' || code1 || '/zz015', null::jsonb, false),
      (em_vend, 'pt_vendorIssues/' || code1 || '/zz015/reply', '"x"'::jsonb, false),
      (em_vend, 'pt_vendorIssues/' || code2 || '/zz015', '{"status":"Open"}'::jsonb, false),
      (em_vend, 'pt_vendorIssuePhotos/' || code1 || '/zz015', '{"data":"x"}'::jsonb, true),
      (em_vend, 'pt_vendorIssuePhotos/' || code1 || '/zz015', null::jsonb, false)
    ) t(w, p, r, e)
  loop
    if who is not null and path is not null and core.rt_can_save(who, path, rec) is distinct from want then
      nfail := nfail + 1; raise notice 'WRONG: % creating % with % expected %', who, path, rec, want; end if;
  end loop;
  if code1 is not null then
    begin   -- a made-up record, taken out again by the raise below
      insert into core.sync_raw as r (reg, k, value)
      select l, code1, '{"zz015":{"status":"Open","data":"x"}}'::jsonb from unnest(array['pt_vendorIssues', 'pt_vendorIssuePhotos']) l
      on conflict on constraint sync_raw_pkey do update set value = coalesce(r.value, '{}'::jsonb) || excluded.value;
      for path, rec in
        select l || '/' || code1 || '/zz015', r from unnest(array['pt_vendorIssues', 'pt_vendorIssuePhotos']) l,
          (values ('{"status":"Open","data":"y"}'::jsonb), (null::jsonb)) v(r)
      loop
        if core.rt_can_save(em_vend, path, rec) is distinct from false then
          nfail := nfail + 1; raise notice 'WRONG: % may % %', em_vend, case when rec is null then 'delete' else 'overwrite' end, path; end if;
      end loop;
      raise exception 'undo 015 test record';
    exception when raise_exception then
      if sqlerrm <> 'undo 015 test record' then raise; end if;
    end;
  end if;
  if not (core.sy_handles('pt_gateEntries/1') and core.sy_handles('pt_vendorIssues/V/x') and core.sy_handles('pt_vendorIssuePhotos/V/x')) then
    nfail := nfail + 1; raise notice 'WRONG: the save engine does not take the new lists'; end if;

  if nfail > 0 then raise exception '015 self-check FAILED (% wrong) — rolled back, nothing changed', nfail; end if;
  raise notice '015 applied. Tested with: flchl %, view-only %, no-rights %, printer %', em_chl, em_look, em_none, em_vend;
end $patch$;

select 'PASS — three lists added to rt_can_read, rt_can_save and sy_list; backup in core.rt_rights_backup' as result;
