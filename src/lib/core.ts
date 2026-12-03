// Ledgerly's product logic: what it does when invoices come and go, and every morning.
// Pure code with no imports, used by the real app (with real reminders) and by recounts (where every
// side effect is reported instead), and by the sample-data script to work out the right answers.

export type Customer = { id: string; name: string; email: string };
export type Invoice = {
  id: string;
  customerId: string;
  number: string;
  amount: number;
  issuedAt: string;
  dueAt: string;
  paidAt: string | null;
  flaggedAt: string | null;
  flagReason: string | null;
  // Highest reminder step sent (0 = none).
  step: number;
  manualChases: number;
};

export type Ledger = {
  customers: Record<string, Customer>;
  invoices: Record<string, Invoice>;
};

export const emptyLedger = (): Ledger => ({ customers: {}, invoices: {} });

// What Ledgerly does about it. In the real app these send emails and show badges; in a recount they
// become ctx.output(...) calls.
export type Effects = {
  remind: (invoice: Invoice, step: number) => void;
  flag: (invoice: Invoice, reason: string) => void;
};

const DAY = 86_400_000;
// Reminders on these days overdue.
export const STEPS = [1, 7, 14, 30];
// A customer is risky once this many of their invoices were paid more than LATE_DAYS late.
const LATE_DAYS = 7;
const RISKY_LATE_COUNT = 2;
// Invoices this big are watched from day one.
const BIG_AMOUNT = 15_000;

export type LedgerEvent = { type: string; at: string; id?: string; data?: Record<string, unknown> };

const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));
const num = (v: unknown) => (typeof v === "number" ? v : Number(v));

function lateCount(ledger: Ledger, customerId: string): number {
  let n = 0;
  for (const inv of Object.values(ledger.invoices)) {
    if (inv.customerId !== customerId || !inv.paidAt) continue;
    if (Date.parse(inv.paidAt) - Date.parse(inv.dueAt) > LATE_DAYS * DAY) n++;
  }
  return n;
}

// Applies one event at its time. `now` is the event's time: the logic never reads the real clock.
export function applyEvent(ledger: Ledger, event: LedgerEvent, fx: Effects) {
  const now = event.at;
  const d = event.data ?? {};
  switch (event.type) {
    case "customer.created": {
      const id = str(event.id);
      ledger.customers[id] = { id, name: str(d.name), email: str(d.email) };
      return;
    }
    case "invoice.created": {
      const id = str(event.id);
      const inv: Invoice = {
        id,
        customerId: str(d.customer_id),
        number: str(d.number) || id,
        amount: num(d.amount) || 0,
        issuedAt: str(d.issued_at) || now,
        dueAt: str(d.due_at) || now,
        paidAt: null,
        flaggedAt: null,
        flagReason: null,
        step: 0,
        manualChases: 0,
      };
      ledger.invoices[id] = inv;
      if (inv.amount >= BIG_AMOUNT) flag(inv, now, "big invoice", fx);
      else if (lateCount(ledger, inv.customerId) >= RISKY_LATE_COUNT) flag(inv, now, "customer often pays late", fx);
      return;
    }
    case "invoice.paid": {
      const inv = ledger.invoices[str(event.id)];
      if (inv && !inv.paidAt) inv.paidAt = str(d.paid_at) || now;
      return;
    }
    case "reminder.logged": {
      const inv = ledger.invoices[str(event.id)];
      if (inv) inv.manualChases++;
      return;
    }
    case "clock.tick":
      dailyCheck(ledger, now, fx);
      return;
  }
}

function flag(inv: Invoice, now: string, reason: string, fx: Effects) {
  if (inv.flaggedAt) return;
  inv.flaggedAt = now;
  inv.flagReason = reason;
  fx.flag(inv, reason);
}

// Every morning: flag invoices that just went overdue, and send the next reminder that's due.
export function dailyCheck(ledger: Ledger, now: string, fx: Effects) {
  const t = Date.parse(now);
  const open = Object.values(ledger.invoices)
    .filter((i) => !i.paidAt && Date.parse(i.dueAt) < t)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const inv of open) {
    const daysOver = Math.floor((t - Date.parse(inv.dueAt)) / DAY);
    if (daysOver >= 1) flag(inv, now, "overdue", fx);
    const next = STEPS.find((s) => s > inv.step);
    if (next !== undefined && daysOver >= next) {
      inv.step = next;
      fx.remind(inv, next);
    }
  }
}
