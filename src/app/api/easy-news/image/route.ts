// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { failure } from "@/lib/http";
import { resolveNewsImage } from "@/lib/server/news-images";

export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const source = z.string().url().max(2400).parse(params.get("source"));
    const thumbnail = z.string().url().max(2400).parse(params.get("thumbnail"));
    return Response.json(await resolveNewsImage(source, thumbnail), {
      headers: { "Cache-Control": "private, max-age=600" },
    });
  } catch (error) {
    return failure(error);
  }
}
