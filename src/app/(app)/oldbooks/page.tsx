import { revalidatePath } from "next/cache";
import { API_KEY, advanceOneDay, current, extraCount } from "@/lib/oldbooks";

// OldBooks: the old tool the sample buyer, Acme Supply, uses today. It's here so the demo has a real
// source to connect: CSV export files, a REST API with a key, and new business on demand for live mode.

async function advance() {
  "use server";
  await advanceOneDay();
  revalidatePath("/oldbooks");
}

export default async function OldBooksPage() {
  const state = await current();
  const extra = await extraCount();
  const base = (process.env.LEDGERLY_URL || "http://localhost:3021").replace(/\/+$/, "");
  const paid = state.invoices.filter((i) => i.paid).length;

  return (
    <div className="max-w-[760px]">
      <h1 className="text-[22px] font-semibold tracking-[-0.01em]">OldBooks · Acme Supply</h1>
      <p className="mt-1 text-[13px] text-muted">
        A stand-in for the invoicing tool a prospect uses today. Recount reads Acme&apos;s history from here, read-only.
      </p>

      <div className="mt-6 grid grid-cols-3 gap-3">
        {[
          ["Customers", state.customers.length],
          ["Invoices", `${state.invoices.length} (${paid} paid)`],
          ["Chase log entries", state.activity.length],
        ].map(([k, v]) => (
          <div key={k} className="rounded-[10px] border border-line bg-panel p-4">
            <p className="text-[12px] text-muted">{k}</p>
            <p className="mt-1 text-[18px] font-semibold">{v}</p>
          </div>
        ))}
      </div>

      <h2 className="mt-8 text-[15px] font-semibold">Export (upload these to Recount)</h2>
      <ul className="mt-2 space-y-1 text-[13px]">
        {["customers.csv", "invoices.csv", "activity.csv"].map((f) => (
          <li key={f}>
            <a className="text-accent underline" href={`/api/oldbooks/files/${f}`}>
              acme-{f}
            </a>
          </li>
        ))}
      </ul>

      <h2 className="mt-8 text-[15px] font-semibold">API (connect it in Recount as &quot;Any API&quot;)</h2>
      <div className="mt-2 rounded-[10px] border border-line bg-panel p-4 font-mono text-[12px] leading-6">
        <p>GET {base}/api/oldbooks/v1/customers</p>
        <p>GET {base}/api/oldbooks/v1/invoices</p>
        <p>GET {base}/api/oldbooks/v1/activity</p>
        <p>Authorization: Bearer {API_KEY()}</p>
        <p className="text-muted">?page=1&amp;per_page=100 → {"{ data, page, per_page, total, next_page }"}</p>
      </div>

      <h2 className="mt-8 text-[15px] font-semibold">New business</h2>
      <p className="mt-1 text-[13px] text-muted">
        Adds a day of Acme&apos;s business happening now: a few new invoices and payments. Recount&apos;s live mode picks it up on its next pull.
        {extra > 0 && ` ${extra} changes added so far.`}
      </p>
      <form action={advance} className="mt-3">
        <button className="btn btn-primary h-9">Advance one day</button>
      </form>
    </div>
  );
}
