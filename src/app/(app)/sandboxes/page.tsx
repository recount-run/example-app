import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { shortDate } from "@/lib/format";
import { Badge } from "@/components/ui";

// Ledgerly's side of Recount: the sandbox workspaces made for prospects' recounts.
// Nothing in a sandbox is ever sent; what Ledgerly would have done is reported to Recount.
export default async function SandboxesPage() {
  const db = await getDb();
  const rows = await db.select().from(schema.workspaces).where(eq(schema.workspaces.sandbox, true)).orderBy(desc(schema.workspaces.createdAt));
  const promoted = await db.select().from(schema.workspaces).orderBy(desc(schema.workspaces.promotedAt));
  const made = promoted.filter((w) => w.promotedAt);

  return (
    <div>
      <h1 className="text-[22px] font-semibold tracking-[-0.01em]">Recounts</h1>
      <p className="mt-1 text-[13px] text-muted">Sandboxes Recount made to replay prospects&apos; history through Ledgerly. They never send anything.</p>
      <div className="mt-6 overflow-x-auto rounded-[10px] border border-line bg-panel">
        <table className="w-full text-[13px]">
          <thead className="text-left text-muted">
            <tr className="border-b border-line">
              <th className="px-4 py-2 font-medium">Sandbox</th>
              <th className="px-4 py-2 font-medium">Run</th>
              <th className="px-4 py-2 text-right font-medium">Invoices</th>
              <th className="px-4 py-2 text-right font-medium">Batches</th>
              <th className="px-4 py-2 text-right font-medium">Would-have-done</th>
              <th className="px-4 py-2 font-medium">Made</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-4 text-muted">
                  No recounts yet.
                </td>
              </tr>
            )}
            {rows.map((w) => (
              <tr key={w.id} className="border-b border-line last:border-0">
                <td className="px-4 py-2">{w.name}</td>
                <td className="px-4 py-2 font-mono text-muted">{w.runId}</td>
                <td className="px-4 py-2 text-right">{Object.keys(w.state.invoices).length}</td>
                <td className="px-4 py-2 text-right">{w.lastSeq}</td>
                <td className="px-4 py-2 text-right">{w.outputsTotal}</td>
                <td className="px-4 py-2">{shortDate(w.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {made.length > 0 && (
        <>
          <h2 className="mt-8 text-[15px] font-semibold">Made real</h2>
          <ul className="mt-2 space-y-1 text-[13px]">
            {made.map((w) => (
              <li key={w.id}>
                <Badge tone="good">Customer</Badge> {w.name} · {Object.keys(w.state.invoices).length} invoices · since {shortDate(w.promotedAt)}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
