// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { failure, jsonBody } from "@/lib/http";
import { competencyRequest, runCompetencySession } from "@/lib/exams/session";

export async function POST(req: Request) {
  try {
    const body = competencyRequest.parse(await jsonBody(req));
    return Response.json(await runCompetencySession(body));
  } catch (e) {
    return failure(e);
  }
}
