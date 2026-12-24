// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { failure, jsonBody } from "@/lib/http";
import { changeScriptSettings, scriptSettingsSchema, writerState } from "@/lib/server/script-writer";

export const dynamic = "force-dynamic";

/** Who writes the scripts, within which limits, how often Astra did this week, and whether the learner has been told. */
export async function GET() {
  try { return Response.json(await writerState(), { headers: { "Cache-Control": "no-store" } }); } catch (error) { return failure(error); }
}
export async function PATCH(request: Request) {
  try { return Response.json(await changeScriptSettings(scriptSettingsSchema.partial().strict().parse(await jsonBody(request)))); } catch (error) { return failure(error); }
}
