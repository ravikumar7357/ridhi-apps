"use client";

import { useState, useTransition } from "react";
import { checkAmazonConnection } from "@/actions/amazon-check";
import { Button } from "@/components/ui/button";
import type { AccountCheck } from "@/lib/mcf-check";

const when = (value: string | null) => (value ? new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "no date");

/**
 * Admin page: asks Amazon, for each seller account, whether the keys work, what FBA stock it has and its
 * latest MCF orders. Only reads; it never places or cancels an order. Keys are shown as set or not, never
 * their values.
 */
export function AmazonConnectionCheck() {
  const [pending, start] = useTransition();
  const [results, setResults] = useState<AccountCheck[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  function run() {
    setError(null);
    start(async () => {
      try {
        setResults(await checkAmazonConnection());
      } catch {
        setError("The check could not run just now. Try again in a minute.");
      }
    });
  }

  return (
    <div className="grid gap-3 p-4">
      <p className="text-muted-foreground">Reads from Amazon only: nothing is ordered, changed or cancelled.</p>
      <div>
        <Button variant="outline" disabled={pending} onClick={run}>
          {pending ? "Asking Amazon..." : "Check the Amazon connection"}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm font-semibold text-danger-text">
          {error}
        </p>
      ) : null}
      {results?.map((account) => (
        <div key={account.account} className="grid gap-1.5 rounded-xl border px-4 py-3 text-sm">
          <p className="font-bold">
            {account.name} seller account{account.brands.length > 1 ? ` (also ships ${account.brands.filter((name) => name !== account.name).join(", ")})` : ""}
          </p>
          <p className="text-xs text-muted-foreground">
            Settings: {account.settings.map((setting) => `${setting.name} ${setting.set ? "set" : "not set"}`).join(", ")}.{" "}
            {account.sharedPair ? "Signs in with the shared app pair (SPAPI_LWA_CLIENT_ID and SPAPI_LWA_CLIENT_SECRET)." : "Signs in with its own app pair."}
          </p>
          <p className={account.signIn.ok ? "" : "font-semibold text-danger-text"}>Sign-in: {account.signIn.ok ? "OK" : account.signIn.error}</p>
          {account.stock ? (
            account.stock.ok ? (
              <div>
                <p>
                  FBA stock: {account.stock.count}
                  {account.stock.complete ? "" : "+"} SKUs
                </p>
                {account.stock.first.length > 0 ? (
                  <ul className="mt-0.5 grid gap-0.5 text-xs text-muted-foreground">
                    {account.stock.first.map((item) => (
                      <li key={item.sellerSku}>
                        {item.sellerSku}
                        {item.productName ? ` (${item.productName.slice(0, 60)})` : ""}: {item.fulfillable} ready to ship
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : (
              <p className="font-semibold text-danger-text">FBA stock: {account.stock.error}</p>
            )
          ) : null}
          {account.orders ? (
            account.orders.ok ? (
              <div>
                <p>
                  Amazon orders (MCF) in the last 30 days:{" "}
                  {account.orders.recent.length === 0
                    ? account.orders.firstPageOnly
                      ? "none on the first page Amazon returned"
                      : "none"
                    : account.orders.firstPageOnly
                      ? `${account.orders.recent.length} latest on the first page Amazon returned (Amazon has more pages, so these may not be the very latest)`
                      : `latest ${account.orders.recent.length}`}
                </p>
                {account.orders.recent.length > 0 ? (
                  <ul className="mt-0.5 grid gap-0.5 text-xs text-muted-foreground">
                    {account.orders.recent.map((order) => (
                      <li key={order.id}>
                        {order.id}: {order.status}, {when(order.date)}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {account.orders.newest ? (
                  <p className="mt-1 text-xs">
                    {account.orders.firstPageOnly ? "Newest on that page" : "Newest"}, {account.orders.newest.id}: {account.orders.newest.status}
                    {account.orders.newest.trackingNumber ? `, ${account.orders.newest.carrier ?? "carrier unknown"} ${account.orders.newest.trackingNumber}` : ", no tracking yet"}
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="font-semibold text-danger-text">Amazon orders: {account.orders.error}</p>
            )
          ) : null}
        </div>
      ))}
    </div>
  );
}
