import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { hashPassword, newId } from "@/lib/crypto";
import { signIn } from "@/lib/auth";

// The link a buyer gets after "Make it real" in Recount: set a password and open the new workspace,
// which already holds their customers and invoices from the recount.

const hash = (t: string) => createHash("sha256").update(t).digest("hex");

async function findJoin(token: string) {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(schema.joinTokens)
    .where(and(eq(schema.joinTokens.tokenHash, hash(token)), isNull(schema.joinTokens.usedAt), gt(schema.joinTokens.expiresAt, new Date())));
  return row ?? null;
}

async function join(token: string, formData: FormData) {
  "use server";
  const row = await findJoin(token);
  if (!row) redirect(`/join/${token}?error=expired`);
  const password = String(formData.get("password") ?? "");
  const name = String(formData.get("name") ?? "").trim() || "Owner";
  if (password.length < 8) redirect(`/join/${token}?error=short`);
  const db = await getDb();
  await db.update(schema.joinTokens).set({ usedAt: new Date() }).where(eq(schema.joinTokens.tokenHash, row.tokenHash));
  await db
    .insert(schema.users)
    .values({ id: `u_${newId(9)}`, workspaceId: row.workspaceId, name, email: row.email, passwordHash: hashPassword(password) })
    .onConflictDoNothing();
  await signIn(row.email, password);
  redirect("/invoices");
}

export default async function JoinPage({ params, searchParams }: PageProps<"/join/[token]">) {
  const { token } = await params;
  const { error } = await searchParams;
  const row = await findJoin(token);
  const db = await getDb();
  const [ws] = row ? await db.select().from(schema.workspaces).where(eq(schema.workspaces.id, row.workspaceId)) : [];
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-[420px]">
        <p className="text-[18px] font-semibold tracking-[-0.01em] text-accent">Ledgerly</p>
        <div className="mt-6 rounded-[10px] border border-line bg-panel p-6">
          {!row || !ws ? (
            <>
              <h1 className="text-[17px] font-semibold">This link has expired</h1>
              <p className="mt-2 text-[13px] text-muted">Ask for a new one from the Recount report.</p>
            </>
          ) : (
            <>
              <h1 className="text-[17px] font-semibold">Welcome, {ws.name}</h1>
              <p className="mt-2 text-[13px] text-muted">
                Your account is ready with {Object.keys(ws.state.invoices).length} invoices from your recount. Set a password for{" "}
                <span className="font-mono">{row.email}</span>.
              </p>
              {error === "short" && <p className="mt-3 text-[13px] text-bad">Use at least 8 characters.</p>}
              <form action={join.bind(null, token)} className="mt-5 flex flex-col gap-3">
                <label className="flex flex-col gap-1 text-[13px] text-muted">
                  Your name
                  <input name="name" className="field" />
                </label>
                <label className="flex flex-col gap-1 text-[13px] text-muted">
                  Password
                  <input name="password" type="password" minLength={8} required className="field" />
                </label>
                <button className="btn btn-primary mt-2 h-9">Open my Ledgerly</button>
              </form>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
