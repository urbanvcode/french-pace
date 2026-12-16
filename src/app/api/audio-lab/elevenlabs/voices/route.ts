// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { allowedElevenVoice } from "@/lib/elevenlabs-voice-policy";
import { z } from "zod";
import { failure } from "@/lib/http";
import { elevenClient, elevenError } from "@/lib/server/elevenlabs-lab";
import { callEleven } from "@/lib/server/elevenlabs-errors";
export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const input = z
      .object({
        search: z.string().max(100).default(""),
        gender: z.enum(["female", "male"]),
        page: z.coerce.number().int().min(0).max(500).default(0),
      })
      .parse(Object.fromEntries(new URL(request.url).searchParams));
    const client = await elevenClient();
    const result = await callEleven(
      () =>
        client.voices.getShared({
          language: "fr",
          gender: input.gender,
          search: input.search || undefined,
          page: input.page,
          pageSize: 20,
          includeCustomRates: false,
        }),
      { surface: "settings", free: true },
    );
    return Response.json(
      {
        hasMore: result.hasMore,
        total: result.totalCount,
        voices: result.voices.filter(allowedElevenVoice).map((voice) => ({
          id: voice.voiceId,
          name: voice.name,
          gender: voice.gender.toLowerCase(),
          language: voice.language || "fr",
          accent: voice.accent,
          preview:
            voice.verifiedLanguages?.find(
              (item) => item.language === "fr" && item.previewUrl,
            )?.previewUrl || voice.previewUrl,
          description: voice.description,
          library: true,
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(
      error instanceof z.ZodError ? error : elevenError(error, "settings"),
    );
  }
}
