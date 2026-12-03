import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { asc, count } from "drizzle-orm";
import { getDb, schema } from "./db";

// OldBooks: the old invoicing tool Acme Supply uses today (a fake, for the demo). It serves Acme's data
// over a small REST API with paging and an API key, the way a real tool would, and "advance one day"
// adds new business so Recount's live mode has something to pick up.

export type ObCustomer = { id: string; company: string; email: string; phone: string | null; created: string; notes: string | null };
export type ObInvoice = {
  number: string;
  client: string;
  amount_cents: number;
  currency: string;
  issued: string;
  due: string;
  paid: string | null;
  status: string;
};
export type ObActivity = { at: string; invoice: string; type: string; by: string };
type Base = { exportedAt: string; customers: ObCustomer[]; invoices: ObInvoice[]; activity: ObActivity[] };

export const DATA_DIR = join(process.cwd(), "data", "acme");
export const API_KEY = () => process.env.OLDBOOKS_API_KEY || "ob_test_acme_7f3k2";

let base: Base | null = null;
function loadBase(): Base {
  base ??= JSON.parse(readFileSync(join(DATA_DIR, "oldbooks.json"), "utf8")) as Base;
  return base;
}

// The current state of OldBooks: the export plus everything added since.
export async function current(): Promise<Base> {
  const b = loadBase();
  const db = await getDb();
  const extra = await db.select().from(schema.oldbooksExtra).orderBy(asc(schema.oldbooksExtra.id));
  const invoices = b.invoices.map((i) => ({ ...i }));
  const byNumber = new Map(invoices.map((i) => [i.number, i]));
  const activity = [...b.activity];
  for (const x of extra) {
    if (x.kind === "invoice") {
      const inv = x.data as unknown as ObInvoice;
      invoices.push(inv);
      byNumber.set(inv.number, inv);
    } else if (x.kind === "payment") {
      const inv = byNumber.get(String(x.data.number));
      if (inv && !inv.paid) {
        inv.paid = String(x.data.paid);
        inv.status = "paid";
      }
    } else if (x.kind === "activity") activity.push(x.data as unknown as ObActivity);
  }
  return { exportedAt: b.exportedAt, customers: b.customers, invoices, activity };
}

// One more day of Acme's business, happening now: a few new invoices and a few payments.
export async function advanceOneDay(): Promise<{ invoices: number; payments: number }> {
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(schema.oldbooksExtra);
  let seed = 9001 + n * 7919;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const state = await current();
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const iso = (d: Date) => d.toISOString();
  let last = Math.max(...state.invoices.map((i) => Number(i.number.replace(/\D/g, ""))));
  const newInvoices = 3 + Math.floor(rand() * 3);
  for (let k = 0; k < newInvoices; k++) {
    const c = state.customers[Math.floor(rand() * state.customers.length)];
    const inv: ObInvoice = {
      number: `INV-${String(++last).padStart(5, "0")}`,
      client: c.id,
      amount_cents: Math.round(Math.exp(5.5 + rand() * 4.6) * 100),
      currency: "EUR",
      issued: iso(today),
      due: iso(new Date(today.getTime() + 30 * 86_400_000)),
      paid: null,
      status: "open",
    };
    await db.insert(schema.oldbooksExtra).values({ kind: "invoice", data: inv });
  }
  const open = state.invoices.filter((i) => !i.paid && Date.parse(i.issued) < today.getTime());
  const payments = Math.min(open.length, 4 + Math.floor(rand() * 4));
  for (let k = 0; k < payments; k++) {
    const inv = open.splice(Math.floor(rand() * open.length), 1)[0];
    await db.insert(schema.oldbooksExtra).values({ kind: "payment", data: { number: inv.number, paid: iso(today) } });
  }
  return { invoices: newInvoices, payments };
}

export async function extraCount(): Promise<number> {
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(schema.oldbooksExtra);
  return n;
}
