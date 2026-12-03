import { API_KEY, current } from "@/lib/oldbooks";

// OldBooks' REST API (the fake old tool): GET /api/oldbooks/v1/{customers|invoices|activity}
//   Authorization: Bearer <api key>     ?page=1&per_page=100 (max 200)
// → { data: [...], page, per_page, total, next_page }
export async function GET(req: Request, { params }: { params: Promise<{ object: string }> }) {
  const { object } = await params;
  if (req.headers.get("authorization") !== `Bearer ${API_KEY()}`) {
    return Response.json({ error: "Invalid API key" }, { status: 401 });
  }
  const state = await current();
  const rows = object === "customers" ? state.customers : object === "invoices" ? state.invoices : object === "activity" ? state.activity : null;
  if (!rows) return Response.json({ error: "Unknown object" }, { status: 404 });
  const q = new URL(req.url).searchParams;
  const perPage = Math.min(200, Math.max(1, Number(q.get("per_page")) || 100));
  const page = Math.max(1, Number(q.get("page")) || 1);
  const data = rows.slice((page - 1) * perPage, page * perPage);
  const more = page * perPage < rows.length;
  return Response.json({ data, page, per_page: perPage, total: rows.length, next_page: more ? page + 1 : null });
}
