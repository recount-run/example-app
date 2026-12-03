import "server-only";
import type { DB } from "./index";
import * as schema from "./schema";
import { hashPassword } from "../crypto";
import { applyEvent, emptyLedger, type LedgerEvent } from "../core";

// A real (non-sandbox) Ledgerly customer to sign in as: Ledgerly Demo Co, demo@ledgerly.test / demo.
// Its invoices are made relative to today so it always has some overdue ones.
export async function seed(db: DB) {
  const existing = await db.select({ id: schema.workspaces.id }).from(schema.workspaces).limit(1);
  if (existing.length) return;
  const DAY = 86_400_000;
  const today = Math.floor(Date.now() / DAY) * DAY;
  const iso = (t: number) => new Date(t).toISOString();
  const ledger = emptyLedger();
  const events: LedgerEvent[] = [
    { type: "customer.created", at: iso(today - 90 * DAY), id: "c1", data: { name: "Marlow Studio", email: "billing@marlow.example" } },
    { type: "customer.created", at: iso(today - 90 * DAY), id: "c2", data: { name: "Tidewater Cafe", email: "owner@tidewater.example" } },
    { type: "customer.created", at: iso(today - 90 * DAY), id: "c3", data: { name: "Quarry Labs", email: "ap@quarry.example" } },
  ];
  const inv = (id: string, c: string, amount: number, issuedDaysAgo: number, paidDaysAgo?: number) => {
    const issued = today - issuedDaysAgo * DAY;
    events.push({
      type: "invoice.created",
      at: iso(issued),
      id,
      data: { customer_id: c, number: id, amount, issued_at: iso(issued), due_at: iso(issued + 30 * DAY) },
    });
    if (paidDaysAgo !== undefined) events.push({ type: "invoice.paid", at: iso(today - paidDaysAgo * DAY), id, data: { paid_at: iso(today - paidDaysAgo * DAY) } });
  };
  inv("LD-2001", "c1", 2400, 70, 41);
  inv("LD-2002", "c2", 860, 62, 20);
  inv("LD-2003", "c3", 18500, 55);
  inv("LD-2004", "c1", 3100, 44);
  inv("LD-2005", "c2", 540, 20);
  events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const quiet = { remind: () => {}, flag: () => {} };
  for (const e of events) applyEvent(ledger, e, quiet);
  await db.insert(schema.workspaces).values({ id: "ws_demo", name: "Ledgerly Demo Co", state: ledger }).onConflictDoNothing();
  await db
    .insert(schema.users)
    .values({ id: "u_demo", workspaceId: "ws_demo", name: "Dana Demo", email: "demo@ledgerly.test", passwordHash: hashPassword("demo") })
    .onConflictDoNothing();
}
