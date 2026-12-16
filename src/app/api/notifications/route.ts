// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { failure } from "@/lib/http";
import { loadServerNotices } from "@/lib/server/notifications";

export const dynamic = "force-dynamic";

/** What the day asks for: the plan, reviews and the latest update. Reads only. Free: no AI. */
export async function GET() {
  try {
    return Response.json({ notices: await loadServerNotices() }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failure(error);
  }
}
