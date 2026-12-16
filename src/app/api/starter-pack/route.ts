// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { assertLocalSettingsOrigin } from "@/lib/server/local-request-origin";
import {
  installStarterPack,
  isEmptyLibrary,
  removeStarterPack,
  starterPackState,
} from "@/lib/server/starter-pack";

export const runtime = "nodejs";

/** The starter pack's state: included in this copy, installed, how many activities. */
export async function GET() {
  try {
    return Response.json(await starterPackState(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failure(error);
  }
}

/**
 * `first-run` adds the pack only to an empty library (the welcome calls it once); `install` and
 * `remove` are Réglages › Données's buttons.
 */
export async function POST(request: Request) {
  try {
    assertLocalSettingsOrigin(request);
    const { action } = z
      .object({ action: z.enum(["first-run", "install", "remove"]) })
      .parse(await jsonBody(request));
    if (action === "remove") return Response.json(await removeStarterPack());
    if (action === "first-run") {
      const state = await starterPackState();
      if (!state.available || state.installed || !(await isEmptyLibrary()))
        return Response.json(state);
    }
    return Response.json(await installStarterPack());
  } catch (error) {
    return failure(error);
  }
}
