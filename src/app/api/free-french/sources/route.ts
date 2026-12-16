// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { DEFAULT_FREE_SOURCES, freeSourcesSchema } from "@/lib/free-french";
import { assertLocalSettingsOrigin } from "@/lib/server/local-request-origin";
import { loadFreeSources, saveFreeSources } from "@/lib/server/free-french";

export const dynamic = "force-dynamic";

/** The learner's « Français libre » sources (Réglages). */
export async function GET() {
  return Response.json({ sources: await loadFreeSources(), defaults: DEFAULT_FREE_SOURCES }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request) {
  try {
    assertLocalSettingsOrigin(request);
    const { sources } = z.object({ sources: freeSourcesSchema }).parse(await jsonBody(request));
    return Response.json({ sources: await saveFreeSources(sources) });
  } catch (error) {
    return failure(error);
  }
}
