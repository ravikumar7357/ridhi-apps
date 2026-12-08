/* ==== LABOUR PAGE · three read-only doors (Ravi, 7 Dec 2026) ====
 * Reports & analysis → Labour: Articles (product → colour → stage), Printers (printer → running/cut → fabric → colour,
 * score), People (department → person → product → colour). Each door answers for dates p_from .. p_to, both included,
 * India-time business dates, at most 366 days.
 * Reads only. ADMIN ONLY: core.is_admin() (or the server): the figures name people, and the screen's own tab is only
 * the front door. Rules behind every figure: docs/labour/PLAN.md.
 * Run in the ERP project's SQL editor; safe to run again (create or replace).
 */

/* Admin check and date check, one place (the three doors call it). */
create or replace function core.labour_gate(p_from date, p_to date) returns void
language plpgsql stable security definer set search_path to core, public
as $$
begin
  if not core.is_admin() and auth.role() is distinct from 'service_role' then
    raise exception 'labour report: admin only';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'labour report: dates must be a range of at most 366 days';
  end if;
end $$;
revoke all on function core.labour_gate(date, date) from public, anon;
grant execute on function core.labour_gate(date, date) to authenticated, service_role;

/* ---- ARTICLES: product → colour → stage ----
 *   Printing  – days from printer order date to goods sent back; ideal = fastest 25 %.
 *   Cutting   – pieces cut per day for that product + colour; ideal = busiest 25 % of days. Waste % = fabric waste ÷ used.
 *   Stitching – 480 working minutes ÷ pieces a karigar handed in on a day spent on this product + colour only;
 *               ideal = the fastest 25 % of those karigar-days. Reject % from the karigar's rejected pieces.
 *   QC        – pieces of this product + colour one checker checked in a day; reject % = rejected ÷ checked.
 * days = how many days the figure stands on; the screen says "few days" under 5. */
create or replace function core.labour_making_time(p_from date, p_to date)
returns table (product text, colour text, stage text, pieces numeric, days bigint,
               median numeric, ideal numeric, unit text, reject_pct numeric)
language plpgsql stable security definer set search_path to core, production, public
as $$
#variable_conflict use_column
declare t0 timestamptz := (p_from::timestamp at time zone 'Asia/Kolkata');
        t1 timestamptz := ((p_to + 1)::timestamp at time zone 'Asia/Kolkata');
begin
  perform core.labour_gate(p_from, p_to);
  return query
  with
  pr as (select l.article_type a, l.color c, s.qty q, (s.at_time::date - v.order_date) d
           from production.vendor_sent s
           join production.vendor_orders v on v.id = s.vendor_order_id
           join production.vendor_order_lines l on l.vendor_order_id = v.id and l.line_id = s.line_id
          where s.at_time >= t0 and s.at_time < t1 and s.qty > 0 and s.at_time::date >= v.order_date),
  p as (select a, c, '1 Printing'::text st, sum(q) pcs, count(*) n,
               percentile_cont(0.5) within group (order by d) med, percentile_cont(0.25) within group (order by d) best,
               'days order → back'::text u, null::numeric rj from pr group by a, c),
  ct as (select article_type a, color c, (cut_date at time zone 'Asia/Kolkata')::date dy,
                sum(pieces) q, sum(fabric_waste) w, sum(fabric_used) fu
           from production.cutting where cut_date >= t0 and cut_date < t1 group by 1, 2, 3),
  k as (select a, c, '2 Cutting', sum(q), count(*), percentile_cont(0.5) within group (order by q),
               percentile_cont(0.75) within group (order by q), 'pieces per day', sum(w) * 100 / nullif(sum(fu), 0)
          from ct group by a, c),
  sr as (select j.emp_name e, j.article_type a, j.color c, (r.at_time at time zone 'Asia/Kolkata')::date dy, r.qty q
           from production.job_work_receipts r join production.job_work j on j.id = r.job_work_id
          where r.at_time >= t0 and r.at_time < t1 and r.qty > 0 and coalesce(j.emp_name, '') <> ''),
  sd as (select e, dy, min(a) a, min(c) c, count(distinct coalesce(a, '') || '|' || coalesce(c, '')) nm, sum(q) q
           from sr group by e, dy),
  rj as (select article_type a, color c, sum(rejection_pieces) * 100 / nullif(sum(received_pieces) + sum(rejection_pieces), 0) pct
           from production.job_work where issue_date >= t0 and issue_date < t1 group by 1, 2),
  s as (select sd.a, sd.c, '3 Stitching', sum(q), count(*), 480 / nullif(percentile_cont(0.5) within group (order by q), 0),
               480 / nullif(percentile_cont(0.75) within group (order by q), 0), 'minutes per piece', max(rj.pct)
          from sd left join rj on rj.a is not distinct from sd.a and rj.c is not distinct from sd.c
         where nm = 1 group by sd.a, sd.c),
  qd as (select checked_by e, article_type a, color c, (date at time zone 'Asia/Kolkata')::date dy, sum(checked) q, sum(rejected) r
           from production.qc_checks where date >= t0 and date < t1 and coalesce(checked_by, '') <> ''
          group by 1, 2, 3, 4),
  qc as (select a, c, '4 QC', sum(q), count(*), percentile_cont(0.5) within group (order by q),
                percentile_cont(0.75) within group (order by q), 'pieces per checker-day', sum(r) * 100 / nullif(sum(q), 0)
           from qd group by a, c),
  al as (select * from p union all select * from k union all select * from s union all select * from qc)
  select coalesce(nullif(trim(al.a), ''), 'Not set'), coalesce(nullif(trim(al.c), ''), 'Not set'), al.st,
         round(al.pcs), al.n, round(al.med::numeric, 1), round(al.best::numeric, 1), al.u, round(al.rj, 1)
    from al where coalesce(al.pcs, 0) > 0;
end $$;
revoke all on function core.labour_making_time(date, date) from public, anon;
grant execute on function core.labour_making_time(date, date) to authenticated, service_role;

/* ---- PRINTERS: one row per printer delivery whose delivery date is in the range ----
 * A delivery is what the printer entered on the portal (vendor_order_lines.deliveries: at, qty); "ok" inside it is our
 * side taking it in (at, by = receiver, qty). Fabric: the line's own, else the SKU master's, else "Not set". */
create or replace function core.labour_printer_deliveries(p_from date, p_to date)
returns table (printer text, kind text, fabric text, colour text, product text, order_no text,
               ordered numeric, due date, order_date date, delivered_on date, delivered numeric,
               accepted_on date, accepted numeric, receiver text)
language plpgsql stable security definer set search_path to core, production, public
as $$
#variable_conflict use_column
begin
  perform core.labour_gate(p_from, p_to);
  return query
  select coalesce(nullif(trim(v.vendor_name), ''), 'Not set'),
         coalesce(nullif(l.kind, ''), nullif(v.order_type, ''), 'Not set'),
         coalesce(nullif(trim(l.fabric_type), ''), nullif(trim(s.fabric), ''), 'Not set'),
         coalesce(nullif(trim(l.color), ''), 'Not set'),
         coalesce(nullif(trim(l.article_type), ''), 'Not set'),
         v.order_no, coalesce(l.qty, l.meters), l.delivery_date, v.order_date,
         ((d->>'at')::timestamptz at time zone 'Asia/Kolkata')::date, (d->>'qty')::numeric,
         case when jsonb_typeof(d->'ok') = 'object' then ((d->'ok'->>'at')::timestamptz at time zone 'Asia/Kolkata')::date end,
         case when jsonb_typeof(d->'ok') = 'object' then (d->'ok'->>'qty')::numeric end,
         case when jsonb_typeof(d->'ok') = 'object' then split_part(d->'ok'->>'by', '@', 1) end
    from production.vendor_order_lines l
    join production.vendor_orders v on v.id = l.vendor_order_id
    left join core.skus s on s.id = l.sku_id
    cross join lateral jsonb_array_elements(case when jsonb_typeof(l.deliveries) = 'array' then l.deliveries else '[]'::jsonb end) d
   where not coalesce(l.cancelled, false)
     and jsonb_typeof(d) = 'object' and coalesce((d->>'qty')::numeric, 0) > 0
     and ((d->>'at')::timestamptz at time zone 'Asia/Kolkata')::date between p_from and p_to
  union all
  /* Since mid-Oct 2026 the printer's goods come in as "Send" rows (vendor_sent) and the lines' deliveries list stays
   * empty; only lines with no list are read here, so nothing is counted twice. Our side's acceptance is not kept
   * on these rows, so accepted_on / accepted / receiver stay empty for them. */
  select coalesce(nullif(trim(v.vendor_name), ''), 'Not set'),
         coalesce(nullif(l.kind, ''), nullif(v.order_type, ''), 'Not set'),
         coalesce(nullif(trim(l.fabric_type), ''), nullif(trim(sk.fabric), ''), nullif(trim(x.fabric_type), ''), 'Not set'),
         coalesce(nullif(trim(l.color), ''), 'Not set'),
         coalesce(nullif(trim(l.article_type), ''), 'Not set'),
         v.order_no, coalesce(l.qty, l.meters), l.delivery_date, v.order_date,
         (x.at_time at time zone 'Asia/Kolkata')::date, x.qty, null::date, null::numeric, null::text
    from production.vendor_sent x
    join production.vendor_orders v on v.id = x.vendor_order_id
    join production.vendor_order_lines l on l.vendor_order_id = v.id and l.line_id = x.line_id
    left join core.skus sk on sk.id = l.sku_id
   where not coalesce(l.cancelled, false) and x.qty > 0
     and (jsonb_typeof(l.deliveries) is distinct from 'array' or jsonb_array_length(l.deliveries) = 0)
     and (x.at_time at time zone 'Asia/Kolkata')::date between p_from and p_to;
end $$;
revoke all on function core.labour_printer_deliveries(date, date) from public, anon;
grant execute on function core.labour_printer_deliveries(date, date) to authenticated, service_role;

/* ---- PEOPLE: one row per person, day, product, colour ----
 *   Stitching – karigar: pieces handed in (job_work_receipts), rejects on the job's receiving day.
 *   QC        – checker: pieces checked and rejected.
 *   Cutting   – the person who entered the cut (no cutter name is kept yet): pieces, fabric waste.
 *   Receiving – our person who took a printer delivery in: pieces / metres accepted. */
create or replace function core.labour_people(p_from date, p_to date)
returns table (dept text, person text, product text, colour text, day date, pieces numeric, rejected numeric, waste numeric)
language plpgsql stable security definer set search_path to core, production, public
as $$
#variable_conflict use_column
declare t0 timestamptz := (p_from::timestamp at time zone 'Asia/Kolkata');
        t1 timestamptz := ((p_to + 1)::timestamp at time zone 'Asia/Kolkata');
begin
  perform core.labour_gate(p_from, p_to);
  return query
  with x as (
    select 'Stitching'::text d, j.emp_name p, j.article_type a, j.color c, (r.at_time at time zone 'Asia/Kolkata')::date dy,
           r.qty q, 0::numeric rj, null::numeric w
      from production.job_work_receipts r join production.job_work j on j.id = r.job_work_id
     where r.at_time >= t0 and r.at_time < t1 and r.qty > 0
    union all
    select 'Stitching', emp_name, article_type, color, (receiving_date at time zone 'Asia/Kolkata')::date, 0, rejection_pieces, null
      from production.job_work where receiving_date >= t0 and receiving_date < t1 and rejection_pieces > 0
    union all
    select 'QC', checked_by, article_type, color, (date at time zone 'Asia/Kolkata')::date, checked, coalesce(rejected, 0), null
      from production.qc_checks where date >= t0 and date < t1 and checked > 0
    union all
    select 'Cutting', added_by, article_type, color, (cut_date at time zone 'Asia/Kolkata')::date, pieces, 0, fabric_waste
      from production.cutting where cut_date >= t0 and cut_date < t1 and pieces > 0
    union all
    select 'Receiving', split_part(d->'ok'->>'by', '@', 1), l.article_type, l.color,
           ((d->'ok'->>'at')::timestamptz at time zone 'Asia/Kolkata')::date, (d->'ok'->>'qty')::numeric, 0, null
      from production.vendor_order_lines l
      cross join lateral jsonb_array_elements(case when jsonb_typeof(l.deliveries) = 'array' then l.deliveries else '[]'::jsonb end) d
     where jsonb_typeof(d) = 'object' and jsonb_typeof(d->'ok') = 'object'
       and (d->'ok'->>'at')::timestamptz >= t0 and (d->'ok'->>'at')::timestamptz < t1)
  select x.d, coalesce(nullif(trim(x.p), ''), 'Not set'), coalesce(nullif(trim(x.a), ''), 'Not set'),
         coalesce(nullif(trim(x.c), ''), 'Not set'), x.dy, sum(x.q), sum(x.rj), sum(x.w)
    from x group by 1, 2, 3, 4, 5;
end $$;
revoke all on function core.labour_people(date, date) from public, anon;
grant execute on function core.labour_people(date, date) to authenticated, service_role;
