import { readLabHistory } from "@/lib/grammar-lab/history";
import { failure } from "@/lib/http";
export async function GET(req: Request) {
  try {
    const q = new URL(req.url).searchParams;
    return Response.json(
      await readLabHistory({
        q: q.get("q") || "",
        category: q.get("category") || "",
        level: q.get("level") || "",
        tag: q.get("tag") || "",
        page: Number(q.get("page") || 1),
        sort: q.get("sort") || "recent",
      }),
      { headers: { "cache-control": "no-store" } },
    );
  } catch (e) {
    return failure(e);
  }
}
