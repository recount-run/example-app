// Makes the sample buyer, Acme Supply: six months of customers, invoices, payments and a chase log, as
// exported from their old tool "OldBooks", with the mess real exports have. Same seed → same files.
//
//   node --experimental-strip-types scripts/generate-acme.ts
//
// Writes data/acme/:
//   customers.csv, invoices.csv, activity.csv   the export a buyer would upload
//   oldbooks.json                                the same data as OldBooks' API serves it (another shape)
//   truth.json                                   the right answers: what Ledgerly does on this history and
//                                                the numbers Recount's rules must come out with
import { mkdirSync, writeFileSync } from "node:fs";
import { applyEvent, emptyLedger, type LedgerEvent } from "../src/lib/core.ts";

const SEED = 20261130;
const START = Date.UTC(2026, 5, 1); // 1 June 2026
const END = Date.UTC(2026, 10, 30); // 30 November 2026, the export day
const DAY = 86_400_000;

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(SEED);
const between = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
const pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
const day = (t: number) => Math.floor(t / DAY) * DAY;
const iso = (t: number) => new Date(t).toISOString();
const pad = (n: number, w = 2) => String(n).padStart(w, "0");
const dmy = (t: number) => {
  const d = new Date(t);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
};
const ymd = (t: number) => iso(t).slice(0, 10);
// "€1.234,50", the way OldBooks writes money in its CSV export.
const euro = (cents: number) => {
  const whole = Math.floor(cents / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `€${whole},${pad(cents % 100)}`;
};
const csv = (rows: (string | number | null)[][]) =>
  rows.map((r) => r.map((v) => (v === null ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))).join(",")).join("\n") + "\n";

const FIRST = ["Northfield", "Brightway", "Harbor", "Kestrel", "Oakline", "Summit", "Bluewater", "Ironbark", "Meridian", "Silverleaf", "Redwood", "Granite", "Clearpath", "Westbrook", "Lakeside", "Pinecrest", "Copperfield", "Stonegate", "Riverside", "Foxglove"];
const LAST = ["Foods", "Builders", "Logistics", "Dental", "Fitness", "Print Co", "Clinic", "Hotels", "Labs", "Garden Centre", "Bakery", "Motors", "Studios", "Pharmacy", "Cafe", "Supplies", "Electric", "Interiors", "Cleaning", "Optics"];
const PEOPLE = ["jane", "omar", "li", "sofia", "tom", "priya", "lucas", "emma", "noah", "mia", "ivan", "sara"];

type Kind = "punctual" | "slow" | "late";
type Cust = { id: string; name: string; email: string; phone: string; notes: string; since: number; kind: Kind; every: number };
const customers: Cust[] = [];
for (let i = 1; i <= 40; i++) {
  const name = `${pick(FIRST)} ${pick(LAST)}`;
  const slug = name.toLowerCase().replace(/[^a-z]+/g, "");
  const r = rand();
  const kind: Kind = r < 0.6 ? "punctual" : r < 0.85 ? "slow" : "late";
  const person = pick(PEOPLE);
  customers.push({
    id: `C-${pad(i, 3)}`,
    name,
    email: `accounts@${slug}.example`,
    phone: rand() < 0.15 ? "" : `+31 6 ${between(10, 99)} ${between(100, 999)} ${between(100, 999)}`,
    // Free text with personal data in it, like real notes columns.
    notes: rand() < 0.4 ? `AP contact: ${person}@${slug}.example` : rand() < 0.5 ? "Prefers email" : "",
    since: day(START - between(1, 31) * DAY),
    kind,
    every: between(5, 14),
  });
}

type Inv = { number: string; customer: Cust; cents: number; issued: number; due: number; paid: number | null };
const invoices: Inv[] = [];
let seq = 1000;
for (const c of customers) {
  for (let t = START + between(0, c.every) * DAY; t <= END; t += between(c.every - 3, c.every + 3) * DAY) {
    const issued = day(t);
    const due = issued + 30 * DAY;
    // Log-normal-ish amounts: mostly a few hundred to a few thousand, a few big ones.
    const cents = Math.round(Math.exp(5.5 + rand() * 4.6) * 100);
    let paid: number | null;
    if (c.kind === "punctual") paid = due + between(-12, 2) * DAY;
    else if (c.kind === "slow") paid = due + between(5, 25) * DAY;
    else paid = rand() < 0.3 ? null : due + between(30, 70) * DAY;
    if (paid !== null) paid = Math.max(paid, issued + DAY);
    if (paid !== null && paid > END) paid = null;
    invoices.push({ number: `INV-${pad(++seq, 5)}`, customer: c, cents, issued, due, paid });
  }
}

// The team's own chasing, logged in OldBooks: reminder emails and calls on invoices that ran late, plus notes.
type Act = { at: number; invoice: string; type: "Reminder email" | "Call" | "Note"; by: string };
const activity: Act[] = [];
for (const inv of invoices) {
  const stop = inv.paid ?? END;
  const overdueDays = (stop - inv.due) / DAY;
  if (overdueDays > 20 && rand() < 0.45) {
    const at = inv.due + between(18, 40) * DAY + between(9, 16) * 3_600_000 + between(0, 59) * 60_000;
    if (at < stop && at <= END) {
      activity.push({ at, invoice: inv.number, type: "Reminder email", by: pick(["Anna", "Joost", "Mei"]) });
      const call = at + between(5, 12) * DAY;
      if (rand() < 0.3 && call < stop && call <= END) activity.push({ at: call, invoice: inv.number, type: "Call", by: "Joost" });
    }
  }
  if (rand() < 0.08) {
    const at = inv.issued + between(1, 20) * DAY + 10 * 3_600_000;
    if (at <= END) activity.push({ at, invoice: inv.number, type: "Note", by: "Anna" });
  }
}
activity.sort((a, b) => a.at - b.at || (a.invoice < b.invoice ? -1 : 1));

/* ---- The export files (what the buyer uploads) ---- */

const status = (i: Inv) => (i.paid ? "Paid" : i.due < END ? "Overdue" : "Open");
const invoiceRows = invoices.map((i) => [
  i.number,
  i.customer.id,
  euro(i.cents),
  dmy(i.issued),
  dmy(i.due),
  i.paid ? ymd(i.paid) : "",
  status(i),
  // Only true today: how late it is at export time. Must never be replayed into the past.
  i.paid ? "" : String(Math.max(0, Math.floor((END - i.due) / DAY))),
]);
// Real exports have duplicate rows.
for (let k = 0; k < 6; k++) invoiceRows.splice(between(0, invoiceRows.length - 1), 0, [...pick(invoiceRows)]);

const out = new URL("../data/acme/", import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(
  new URL("customers.csv", out),
  csv([["Customer ID", "Company Name", "Contact Email", "Phone", "Customer since", "Notes"], ...customers.map((c) => [c.id, c.name, c.email, c.phone, dmy(c.since), c.notes])]),
);
writeFileSync(new URL("invoices.csv", out), csv([["Invoice #", "Client", "Amount", "Issued", "Due", "Paid on", "Status", "Days overdue"], ...invoiceRows]));
writeFileSync(
  new URL("activity.csv", out),
  csv([["When", "Invoice", "Type", "By"], ...activity.map((a) => [iso(a.at).replace("T", " ").slice(0, 16), a.invoice, a.type, a.by])]),
);

// The same data as OldBooks' API serves it: other names, cents as integers, ISO dates, nulls.
writeFileSync(
  new URL("oldbooks.json", out),
  JSON.stringify(
    {
      exportedAt: iso(END),
      customers: customers.map((c) => ({ id: c.id, company: c.name, email: c.email, phone: c.phone || null, created: iso(c.since), notes: c.notes || null })),
      invoices: invoices.map((i) => ({
        number: i.number,
        client: i.customer.id,
        amount_cents: i.cents,
        currency: "EUR",
        issued: iso(i.issued),
        due: iso(i.due),
        paid: i.paid ? iso(i.paid) : null,
        status: status(i).toLowerCase(),
      })),
      activity: activity.map((a) => ({ at: iso(a.at), invoice: a.invoice, type: a.type, by: a.by })),
    },
    null,
    1,
  ),
);

/* ---- The right answers ---- */

// The events Recount should build from this export (see the app's replay order): customers at their
// "since" date, invoices at issue, payments at payment, and chases (emails and calls, not notes) at their time.
const ORDER = ["customer.created", "invoice.created", "invoice.paid", "reminder.logged"];
type Ev = LedgerEvent & { entity?: string };
const events: Ev[] = [];
for (const c of customers) events.push({ type: "customer.created", at: iso(c.since), entity: "customer", id: c.id, data: { name: c.name, email: c.email } });
const seen = new Set<string>();
for (const i of invoices) {
  if (seen.has(i.number)) continue;
  seen.add(i.number);
  events.push({
    type: "invoice.created",
    at: iso(i.issued),
    entity: "invoice",
    id: i.number,
    data: { customer_id: i.customer.id, number: i.number, amount: i.cents / 100, issued_at: iso(i.issued), due_at: iso(i.due) },
  });
  if (i.paid) events.push({ type: "invoice.paid", at: iso(i.paid), entity: "invoice", id: i.number, data: { paid_at: iso(i.paid) } });
}
// The activity log is minute-precise in the export ("2026-07-03 14:05"), so that's what replays.
for (const a of activity) {
  if (a.type === "Note") continue;
  const at = new Date(Math.floor(a.at / 60_000) * 60_000).toISOString();
  events.push({ type: "reminder.logged", at, entity: "invoice", id: a.invoice, data: { channel: a.type } });
}
const prio = (e: Ev) => (e.type === "clock.tick" ? 0 : 1 + ORDER.indexOf(e.type));
const first = Math.min(...events.map((e) => Date.parse(e.at)));
const last = Math.max(...events.map((e) => Date.parse(e.at)));
for (let t = day(first) + DAY; t <= day(last) + DAY; t += DAY) events.push({ type: "clock.tick", at: iso(t) });
events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || prio(a) - prio(b) || ((a.entity ?? "") < (b.entity ?? "") ? -1 : (a.entity ?? "") > (b.entity ?? "") ? 1 : 0) || ((a.id ?? "") < (b.id ?? "") ? -1 : (a.id ?? "") > (b.id ?? "") ? 1 : 0));

type Out = { type: string; at: string; id: string };
const outputs: Out[] = [];
const ledger = emptyLedger();
for (const e of events) {
  applyEvent(ledger, e, {
    remind: (inv, step) => outputs.push({ type: "reminder.sent", at: e.at, id: inv.id, ...{ step } }),
    flag: (inv) => outputs.push({ type: "invoice.flagged_at_risk", at: e.at, id: inv.id }),
  });
}

const firstAt = (list: { at: string; id?: string; type: string }[], type: string) => {
  const m = new Map<string, number>();
  for (const x of list) if (x.type === type && x.id && !m.has(x.id)) m.set(x.id, Date.parse(x.at));
  return m;
};
const amount = new Map(invoices.map((i) => [i.number, i.cents / 100]));
const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

function leadTime(output: string, actual: string) {
  const o = firstAt(outputs, output);
  const a = firstAt(events, actual);
  let count = 0,
    days = 0,
    money = 0,
    notAhead = 0,
    open = 0;
  for (const [id, t1] of o) {
    const t2 = a.get(id);
    if (t2 === undefined) open++;
    else if (t2 > t1) {
      count++;
      days += (t2 - t1) / DAY;
      money += amount.get(id) ?? 0;
    } else notAhead++;
  }
  return { count, totalLeadDays: round(days), avgLeadDays: count ? round(days / count) : 0, money: round(money), notAhead, open };
}
function missed(output: string, actual: string) {
  const o = firstAt(outputs, output);
  const a = firstAt(events, actual);
  let count = 0,
    money = 0;
  for (const id of o.keys()) if (!a.has(id)) {
    count++;
    money += amount.get(id) ?? 0;
  }
  return { count, money: round(money) };
}

const truth = {
  seed: SEED,
  exportDay: iso(END),
  rows: { customers: customers.length, invoices: invoices.length, invoiceRowsWithDuplicates: invoiceRows.length, activity: activity.length },
  events: { total: events.length, ticks: events.filter((e) => e.type === "clock.tick").length, byType: Object.fromEntries(ORDER.map((t) => [t, events.filter((e) => e.type === t).length])) },
  outputs: { total: outputs.length, byType: { "reminder.sent": outputs.filter((o) => o.type === "reminder.sent").length, "invoice.flagged_at_risk": outputs.filter((o) => o.type === "invoice.flagged_at_risk").length } },
  rules: {
    flag_lead: leadTime("invoice.flagged_at_risk", "invoice.paid"),
    chased_first: leadTime("reminder.sent", "reminder.logged"),
    never_chased: missed("reminder.sent", "reminder.logged"),
    reminders_written: { count: outputs.filter((o) => o.type === "reminder.sent").length },
  },
};
writeFileSync(new URL("truth.json", out), JSON.stringify(truth, null, 2) + "\n");
console.log(JSON.stringify({ rows: truth.rows, events: truth.events, outputs: truth.outputs, rules: truth.rules }, null, 2));
