// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import {
  AUTOMATIC_PROVIDERS,
  preferredAutomaticProvider,
} from "@/lib/ai/automatic-providers";
import { providerStatus } from "@/lib/ai/client";
import { failure, jsonBody } from "@/lib/http";
import {
  savedAIProvider,
  saveAIProvider,
} from "@/lib/server/ai-provider-setting";
import { assertLocalSettingsOrigin } from "@/lib/server/local-request-origin";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(
    { provider: await savedAIProvider() },
    {
      headers: { "Cache-Control": "no-store" },
    },
  );
}

export async function POST(request: Request) {
  try {
    assertLocalSettingsOrigin(request);
    const body = z
      .discriminatedUnion("action", [
        z.object({
          action: z.literal("initialize"),
          legacyProvider: z.string().nullable().optional(),
        }),
        z.object({
          action: z.literal("change"),
          provider: z.enum(AUTOMATIC_PROVIDERS),
        }),
      ])
      .parse(await jsonBody(request));
    const provider =
      body.action === "initialize"
        ? await saveAIProvider(
            preferredAutomaticProvider(providerStatus(), body.legacyProvider),
            true,
          )
        : await saveAIProvider(body.provider);
    return Response.json({ provider });
  } catch (error) {
    return failure(error);
  }
}
