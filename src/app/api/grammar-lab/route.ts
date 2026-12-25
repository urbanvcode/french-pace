// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { readLabHistory, readLabShelf } from "@/lib/grammar-lab/history";
import { failure } from "@/lib/http";
import { grammarHome } from "@/lib/server/grammar-home";
export async function GET(req: Request) {
  try {
    const q = new URL(req.url).searchParams;
    if (q.get("view") === "shelf")
      return Response.json(
        { items: await readLabShelf() },
        { headers: { "cache-control": "no-store" } },
      );
    if (q.get("view") === "home") return Response.json(await grammarHome(), { headers: { "cache-control": "no-store" } });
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
