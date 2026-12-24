// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { failure } from "@/lib/http";
import { assertLocalSettingsOrigin } from "@/lib/server/local-request-origin";
import { keepDaysWritten } from "@/lib/server/plan-days";

/** « Are the coming days written? » Asked by any open page; the writing goes on by itself, after the answer. */
export async function POST(request: Request) {
  try {
    assertLocalSettingsOrigin(request);
    void keepDaysWritten().catch((error) => console.warn("[programme] the next days weren't written; tried again later:", error instanceof Error ? error.message : error));
    return Response.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
