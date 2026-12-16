// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { gatherProblemFacts, logProblem } from "@/lib/server/problem-log";

/** The facts for « Signaler un problème »: version, system, recent errors. Nothing is sent anywhere. */
export async function GET(request: Request) {
  try {
    const job = new URL(request.url).searchParams.get("job") || undefined;
    const facts = await gatherProblemFacts({ jobId: job });
    return Response.json(facts, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failure(error);
  }
}

const pageProblem = z.object({
  where: z.string().max(300),
  message: z.string().max(2000),
  details: z.string().max(4000).optional(),
  /** A screen whose AI work failed says so, so the report is titled and labelled as one. */
  kind: z.enum(["page", "generation"]).default("page"),
});

/** A page that broke records its error locally, so a later report can include it. */
export async function POST(request: Request) {
  try {
    const problem = pageProblem.parse(await jsonBody(request));
    await logProblem(problem);
    return Response.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
