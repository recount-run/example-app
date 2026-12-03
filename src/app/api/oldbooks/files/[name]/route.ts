import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DATA_DIR } from "@/lib/oldbooks";

// The CSV export a buyer downloads from OldBooks and uploads to Recount.
const FILES = new Set(["customers.csv", "invoices.csv", "activity.csv"]);

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!FILES.has(name)) return new Response("Not found", { status: 404 });
  return new Response(readFileSync(join(DATA_DIR, name)), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="acme-${name}"` },
  });
}
