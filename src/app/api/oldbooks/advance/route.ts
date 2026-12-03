import { API_KEY, advanceOneDay } from "@/lib/oldbooks";

// "Advance one day" for scripts and tests (the OldBooks page has the same as a button).
export async function POST(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${API_KEY()}`) return Response.json({ error: "Invalid API key" }, { status: 401 });
  return Response.json(await advanceOneDay());
}
