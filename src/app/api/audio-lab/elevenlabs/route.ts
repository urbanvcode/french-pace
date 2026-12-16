// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { failure, jsonBody } from "@/lib/http";
import { elevenLabConfigSchema } from "@/lib/audio-lab-elevenlabs";
import { labScenarios } from "@/lib/audio-lab";
import { elevenAccount, quoteEleven } from "@/lib/server/elevenlabs-lab";
import { z } from "zod";

export const runtime = "nodejs";
export async function GET() {
  try {
    return Response.json(await elevenAccount(undefined, "settings"), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return failure(error);
  }
}
export async function POST(request: Request) {
  try {
    const body = z
      .object({ scenarioId: z.string(), config: elevenLabConfigSchema })
      .parse(await jsonBody(request));
    const scenario = labScenarios.find((item) => item.id === body.scenarioId);
    if (!scenario) throw new Error("Scénario inconnu.");
    const { quote } = await quoteEleven(scenario, body.config);
    return Response.json(quote, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failure(error);
  }
}
