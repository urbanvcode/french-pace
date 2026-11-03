import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { assertLocalSettingsOrigin } from "@/lib/server/local-request-origin";
import {
  getNewsIdentity,
  quoteNewsIdentity,
  startNewsIdentity,
  newsDateSchema,
} from "@/lib/server/news-audio";
export const runtime = "nodejs";
const voice = z.string().regex(/^[A-Za-z0-9_-]{1,100}$/);
export async function GET(request: Request) {
  try {
    return Response.json(
      {
        pack: await getNewsIdentity(
          voice.parse(new URL(request.url).searchParams.get("voiceId")),
        ),
      },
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
    if (body.action === "quote") {
      const input = z
        .object({
          dateKey: newsDateSchema,
          sourceScript: z.string().min(20).max(30000),
          voiceId: voice,
          maxCredits: z.number().int().min(1).max(500).default(500),
        })
        .parse(body);
      return Response.json({ pack: await quoteNewsIdentity(input) });
    }
    if (body.action === "generate") {
      const input = z
        .object({
          dateKey: newsDateSchema,
          voiceId: voice,
          id: z.string().uuid(),
        })
        .parse(body);
      return Response.json({ pack: await startNewsIdentity(input) });
    }
    throw new Error("Action inconnue.");
  } catch (error) {
    return failure(error);
  }
}
