// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { failure, jsonBody } from "@/lib/http";
import { assertLocalSettingsOrigin } from "@/lib/server/local-request-origin";
import { learnerProfileSchema, savedLearnerProfile, saveLearnerProfile } from "@/lib/server/learner-profile";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await savedLearnerProfile(), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  try {
    assertLocalSettingsOrigin(request);
    return Response.json(await saveLearnerProfile(learnerProfileSchema.parse(await jsonBody(request))));
  } catch (error) {
    return failure(error);
  }
}
