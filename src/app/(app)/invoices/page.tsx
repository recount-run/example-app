import { revalidatePath } from "next/cache";
import { desc, eq } from "drizzle-orm";
import { requireViewer } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { dailyCheck } from "@/lib/core";
import { newId } from "@/lib/crypto";
import { isPastDue, shortDate } from "@/lib/format";
import { Badge } from "@/components/ui";

// The real product: this workspace's invoices, what Ledgerly flagged, and the reminders it sent.

async function morningCheck() {
  "use server";
  const { workspace } = await requireViewer();
  const db = await getDb();
  const ledger = workspace.state;
  const now = new Date().toISOString();
  const sent: { invoiceId: string; step: number; to: string }[] = [];
  dailyCheck(ledger, now, {
    // In this demo a "sent" reminder is logged, not mailed.
    remind: (inv, step) => sent.push({ invoiceId: inv.id, step, to: ledger.customers[inv.customerId]?.email ?? "" }),
    flag: () => {},
  });
  await db.update(schema.workspaces).set({ state: ledger }).where(eq(schema.workspaces.id, workspace.id));
  for (const s of sent) await db.insert(schema.sentReminders).values({ id: newId(), workspaceId: workspace.id, ...s, sentAt: new Date(now) });
  revalidatePath("/invoices");
}

const euro = (n: number) => `€${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default async function InvoicesPage() {
  const { workspace } = await requireViewer();
  const db = await getDb();
  const reminders = await db
    .select()
    .from(schema.sentReminders)
    .where(eq(schema.sentReminders.workspaceId, workspace.id))
    .orderBy(desc(schema.sentReminders.sentAt))
    .limit(20);
  const ledger = workspace.state;
  const invoices = Object.values(ledger.invoices).sort((a, b) => (a.issuedAt < b.issuedAt ? 1 : -1));

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.01em]">Invoices</h1>
          <p className="mt-1 text-[13px] text-muted">Ledgerly checks every morning, flags risky invoices and sends reminders on day 1, 7, 14 and 30 overdue.</p>
        </div>
        <form action={morningCheck}>
          <button className="btn btn-primary h-9">Run the morning check now</button>
        </form>
      </div>

      <div className="mt-6 overflow-x-auto rounded-[10px] border border-line bg-panel">
        <table className="w-full text-[13px]">
          <thead className="text-left text-muted">
            <tr className="border-b border-line">
              <th className="px-4 py-2 font-medium">Invoice</th>
              <th className="px-4 py-2 font-medium">Customer</th>
              <th className="px-4 py-2 text-right font-medium">Amount</th>
              <th className="px-4 py-2 font-medium">Due</th>
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2 font-medium">Ledgerly</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((i) => {
              const overdue = !i.paidAt && isPastDue(i.dueAt);
              return (
                <tr key={i.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-2 font-mono">{i.number}</td>
                  <td className="px-4 py-2">{ledger.customers[i.customerId]?.name ?? i.customerId}</td>
                  <td className="px-4 py-2 text-right font-mono">{euro(i.amount)}</td>
                  <td className="px-4 py-2">{shortDate(i.dueAt)}</td>
                  <td className="px-4 py-2">
                    {i.paidAt ? <Badge tone="good">Paid</Badge> : overdue ? <Badge tone="bad">Overdue</Badge> : <Badge>Open</Badge>}
                  </td>
                  <td className="px-4 py-2 text-muted">
                    {i.flaggedAt && <Badge tone="warn">At risk: {i.flagReason}</Badge>} {i.step > 0 && <span>Reminder {i.step}d sent</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h2 className="mt-8 text-[15px] font-semibold">Reminders sent</h2>
      {reminders.length === 0 ? (
        <p className="mt-2 text-[13px] text-muted">None yet. Run the morning check.</p>
      ) : (
        <ul className="mt-2 space-y-1 text-[13px]">
          {reminders.map((r) => (
            <li key={r.id}>
              <span className="font-mono">{r.invoiceId}</span> · day {r.step} reminder to {r.to} · {shortDate(r.sentAt)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
