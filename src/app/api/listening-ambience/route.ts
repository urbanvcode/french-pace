// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { availableListeningAmbience } from "@/lib/server/listening-ambience";

export const runtime = "nodejs";
export async function GET() {
  return Response.json(await availableListeningAmbience(), { headers: { "Cache-Control": "no-store" } });
}
