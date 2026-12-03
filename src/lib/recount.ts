import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { recountHandler, type Manifest } from "@recount/sdk/server";
import manifest from "../../recount.json";
import { getDb, schema } from "./db";
import { applyEvent, emptyLedger, type Effects, type Ledger } from "./core";
import { newId } from "./crypto";

// Ledgerly, connected to Recount. Each recount gets its own sandbox workspace; the real product
// logic (core.ts) runs on the buyer's replayed history, and every reminder or flag it would have made
// is reported with ctx.output instead of being sent.

const APP_URL = () => (process.env.LEDGERLY_URL || "http://localhost:3021").replace(/\/+$/, "");

// The batch being applied, per sandbox, until saveBatch stores it together with the batch number.
const pending = new Map<string, Ledger>();

async function sandbox(sandboxId: string) {
  const db = await getDb();
  const [ws] = await db
    .select()
    .from(schema.workspaces)
    .where(and(eq(schema.workspaces.id, sandboxId), eq(schema.workspaces.sandbox, true)));
  if (!ws) throw new Error(`No sandbox ${sandboxId}.`);
  return ws;
}

export const recount = recountHandler({
  manifest: manifest as Manifest,

  start: async ({ runId, buyer }) => {
    const db = await getDb();
    const id = `sb_${newId(9)}`;
    await db.insert(schema.workspaces).values({ id, name: `Sandbox: ${buyer.company || runId}`, sandbox: true, runId, state: emptyLedger() });
    return { sandboxId: id };
  },

  // The whole batch at once, so the ledger is loaded and saved once per batch.
  handleBatch: async (ctx, events) => {
    const ws = await sandbox(ctx.sandboxId);
    const ledger = ws.state;
    const fx: Effects = {
      remind: (inv, step) => ctx.output("reminder.sent", { entity: "invoice", id: inv.id }, { step }),
      flag: (inv, reason) => ctx.output("invoice.flagged_at_risk", { entity: "invoice", id: inv.id }, { reason }),
    };
    for (const e of ctx.walk(events)) applyEvent(ledger, { type: e.type, at: e.at, id: e.id, data: e.data }, fx);
    pending.set(`${ctx.sandboxId}:${ctx.seq}`, ledger);
  },

  lastBatch: async (sandboxId) => {
    const ws = await sandbox(sandboxId);
    return ws.lastSeq ? { seq: ws.lastSeq, outputs: ws.lastOutputs as never } : null;
  },

  // The ledger, the batch number and its outputs in one update, so a crash can't apply a batch twice.
  saveBatch: async (sandboxId, batch) => {
    const key = `${sandboxId}:${batch.seq}`;
    const ledger = pending.get(key);
    pending.delete(key);
    if (!ledger) throw new Error("Batch state went missing.");
    const ws = await sandbox(sandboxId);
    const db = await getDb();
    await db
      .update(schema.workspaces)
      .set({ state: ledger, lastSeq: batch.seq, lastOutputs: batch.outputs, outputsTotal: ws.outputsTotal + batch.outputs.length })
      .where(and(eq(schema.workspaces.id, sandboxId), eq(schema.workspaces.sandbox, true)));
  },

  destroy: async ({ sandboxId }) => {
    const db = await getDb();
    await db.delete(schema.workspaces).where(and(eq(schema.workspaces.id, sandboxId), eq(schema.workspaces.sandbox, true)));
  },

  // "Make it real": the sandbox becomes the buyer's own Ledgerly workspace. Names and emails were masked
  // during the run, so the real ones come from the export the buyer agreed to share.
  promote: async ({ sandboxId, buyer, fetchExport }) => {
    const ws = await sandbox(sandboxId);
    const data = await fetchExport();
    const ledger = ws.state;
    for (const c of data.entities.customer ?? []) {
      const existing = ledger.customers[c.id];
      if (existing) {
        existing.name = String(c.fields.name ?? existing.name);
        existing.email = String(c.fields.email ?? existing.email);
      }
    }
    const db = await getDb();
    await db
      .update(schema.workspaces)
      .set({ state: ledger, sandbox: false, name: buyer.company || ws.name, promotedAt: new Date() })
      .where(eq(schema.workspaces.id, sandboxId));
    const token = randomBytes(24).toString("base64url");
    await db.insert(schema.joinTokens).values({
      tokenHash: createHash("sha256").update(token).digest("hex"),
      workspaceId: sandboxId,
      email: (buyer.email ?? "").toLowerCase(),
      expiresAt: new Date(Date.now() + 7 * 86_400_000),
    });
    return { accountUrl: `${APP_URL()}/join/${token}` };
  },
});
