// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { searchEverywhere } from "@/lib/server/spotlight";
import {
  SEARCH_CATEGORIES,
  SEARCH_SKILLS,
  type SearchCategory,
  type SearchSkill,
} from "@/lib/spotlight";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const q = params.get("q") || "",
    category = params.get("category") || "all",
    skill = params.get("skill") || "";
  if (
    q.length > 160 ||
    !Object.hasOwn(SEARCH_CATEGORIES, category) ||
    (skill && !Object.hasOwn(SEARCH_SKILLS, skill))
  )
    return Response.json({ error: "Recherche invalide." }, { status: 400 });
  try {
    return Response.json(
      await searchEverywhere(
        q,
        category as SearchCategory,
        skill ? (skill as SearchSkill) : undefined,
      ),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json(
      { error: "La recherche est indisponible. Réessayez." },
      { status: 503 },
    );
  }
}
