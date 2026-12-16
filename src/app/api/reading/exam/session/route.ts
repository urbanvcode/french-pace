// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { failure, jsonBody } from "@/lib/http";
import { readingRequest, runReadingSession } from "@/lib/exams/session";

export async function POST(request: Request) {
  try {
    const body = readingRequest.parse(await jsonBody(request));
    return Response.json(await runReadingSession(body));
  } catch (error) {
    return failure(error);
  }
}
