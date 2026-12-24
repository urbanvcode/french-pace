// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { chooseWriter, writerState } from "@/lib/server/script-writer";

export const dynamic = "force-dynamic";
const input = z.object({ writer: z.enum(["astra", "luna"]) });

/** Who writes the scripts, how often Astra did this week, and whether the learner has been told. */
export async function GET() {
  try { return Response.json(await writerState(), { headers: { "Cache-Control": "no-store" } }); } catch (error) { return failure(error); }
}
export async function PATCH(request: Request) {
  try { return Response.json(await chooseWriter(input.parse(await jsonBody(request)).writer)); } catch (error) { return failure(error); }
}
