# Go back: one switch puts everything on the old way

One row in the ERP database, `backend.controls` → `old_way`. No deploy, no restart. The server sees it within 5 seconds.

## Something is wrong: go back

Supabase → SQL Editor → paste → Run:

```sql
insert into backend.controls (key, value, note) values ('old_way', 'true', 'the go-back switch: see GO-BACK.md')
on conflict (key) do update set value = 'true', updated_at = now();
```

## It is fixed: go on again

```sql
update backend.controls set value = 'false', updated_at = now() where key = 'old_way';
```

Every single switch is as it was before, because none of them was changed.

## Check it

Open the server's `/health`: `"oldWay": { "on": true, "why": "switched on" }`. It shows the last look, so open it twice, some seconds apart.

## What goes back

| | While the switch is on |
|---|---|
| Jobs (catalogue, orders, shipments, stock, Replenish snapshot, Shopify, order alerts) | Not started. Every dataset counts as Apps Script's. |
| Saves through the server | Refused before anything is written, code `old_way`. The page saves by itself, as it always did. |
| Screen reads and trials | Refused, code `old_way`. The page uses the rows it works out by itself. |

Nothing has to be copied back: the server saves into the same ERP data as the pages do.

## What does NOT go back

- **MIS (Sellora's sales figures) and the heartbeat keep running.** The old MIS on Firebase was deleted on 10 Dec, so there is nothing to
  go back to. `pause_all` stops MIS.
- **What is already running is let finish.** A save is one database transaction; a job cut in the middle could leave half a snapshot. The catalogue job can take 6 minutes.
- **The Replenish snapshot** comes back with Apps Script's next run (every 3 hours), or at once when that run is started by hand. It needs the
  Apps Script triggers: **do not delete the old triggers** until a piece has run on the server for two quiet weeks.
- **Wrong figures already written stay written.** The switch stops new ones; it does not undo old ones.

## When the switch cannot be read

The answer is the old way: screens and saves are refused as above, and jobs wait 2 minutes and look again.

## The rule for every page that goes live on the server

1. The page's own code stays in the page. It is the way back.
2. Only `code: 'old_way'` on the FIRST try of a save lets the page save by itself. After an error or no answer the save may already have been made:
   the page says so and looks, it does not save again.
3. The drill (`test/old-way.test.ts`) passes, and it is done once by hand on the test site before the first live screen.
