// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { assertLocalSettingsOrigin } from "@/lib/server/local-request-origin";
import { requirePremiumConfirmation } from "@/lib/audio/premium-flow";
import {
  listNewsAudio,
  newsDateSchema,
  newsVersionToConfirm,
  newsQuoteSchema,
  quoteNewsAudio,
  startNewsAudio,
} from "@/lib/server/news-audio";

export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const dateKey = newsDateSchema.parse(
      new URL(request.url).searchParams.get("dateKey"),
    );
    return Response.json(
      { versions: await listNewsAudio(dateKey) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
export async function POST(request: Request) {
  try {
    assertLocalSettingsOrigin(request);
    const body = await jsonBody(request);
    if (body.action === "quote")
      return Response.json(
        { quote: await quoteNewsAudio(newsQuoteSchema.parse(body)) },
        { headers: { "Cache-Control": "no-store" } },
      );
    if (body.action === "generate") {
      const input = z
        .object({ dateKey: newsDateSchema, id: z.string().uuid() })
        .parse(body);
      // The recording is paid: it starts only with the amount the learner was shown and confirmed.
      requirePremiumConfirmation(
        await newsVersionToConfirm(input.dateKey, input.id),
        body.confirmedCredits,
      );
      return Response.json(
        { version: await startNewsAudio(input.dateKey, input.id) },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    throw new Error("Action audio inconnue.");
  } catch (error) {
    return failure(error);
  }
}
