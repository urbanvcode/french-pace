// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { providers } from "@/lib/ai/client";
import { failure } from "@/lib/http";
import { readTutorSnapshot } from "@/lib/server/tutor-snapshot";
import { acceptsImages } from "@/lib/server/tutor-turn";

export const dynamic = "force-dynamic";

/** For the chips, before anything is sent: what is attached, and whether pictures can be. No AI call. */
export async function GET(request: Request) {
  try {
    const provider = z.enum(providers).parse(new URL(request.url).searchParams.get("provider") ?? "manual");
    const sections = await readTutorSnapshot();
    return Response.json({
      imagesAccepted: acceptsImages(provider),
      attached: sections.map(({ key, label, detail, starter }) => ({ key, label, detail, starter })),
    });
  } catch (error) {
    return failure(error);
  }
}
