-- 015 · TODAY / YESTERDAY SALE PER SKU for the ERP's Reorder plan tab (Supabase / ERP data only).
-- Written 27 Dec 2026.   DATE RUN ON LIVE: not run yet (project xkpktnsdmpkwaingvdbd)
--
-- WHAT IT DOES
--   Adds ONE read-only function, core.repl_day_sales(). It returns, per brand, the units ordered on Amazon.com on the newest
--   day in inventory.orders and on the day before (cancelled orders left out), and when those orders were last read.
--   No table, row, right or existing function is changed. No order ids, buyers or revenue are returned.
--   Who may call it: a signed-in ERP person who may read the full Replenishment rows (the same rule as Firestore replrows).
--
-- HOW TO UNDO
--   drop function if exists core.repl_day_sales();
--   The Reorder plan tab then simply shows no Today / Yesterday columns.

create or replace function core.repl_day_sales() returns jsonb
language plpgsql stable security definer set search_path = core, public as $$
declare out jsonb;
begin
  if not core.rt_reader() or not core.fs_can(core.me_email(), 'replrows', 'SP_0', false) then
    raise exception 'repl_day_sales: permission denied';
  end if;
  select jsonb_object_agg(b.brand, jsonb_build_object('day', b.d, 'at', b.at, 's', coalesce(q.s, '{}'::jsonb))) into out
  from (select o.brand, max(o.order_date) d, max(o.updated_at) at from inventory.orders o
         where o.brand in ('SP', 'CPC') and o.order_date >= current_date - 10 group by o.brand) b
  left join lateral (
    select jsonb_object_agg(x.sku, jsonb_build_array(x.t, x.y)) s from (
      select o.sku, coalesce(sum(o.units) filter (where o.order_date = b.d), 0) t,
                    coalesce(sum(o.units) filter (where o.order_date = b.d - 1), 0) y
        from inventory.orders o
       where o.brand = b.brand and o.order_date >= b.d - 1 and o.channel = 'Amazon.com' and o.status <> 'Cancelled' and o.sku is not null
       group by o.sku having sum(o.units) > 0) x) q on true;
  return coalesce(out, '{}'::jsonb);
end $$;

revoke all on function core.repl_day_sales() from public;
grant execute on function core.repl_day_sales() to anon, authenticated, service_role;   -- the page calls with the person's own sign-in; the check is inside
notify pgrst, 'reload schema';
