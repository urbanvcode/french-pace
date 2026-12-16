// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { failure } from "@/lib/http";
import { refreshStudyStreak } from "@/lib/schedule/streak";

export async function GET() {
  try {
    const streak = await refreshStudyStreak();
    return Response.json(streak);
  } catch (e) {
    return failure(e);
  }
}
