// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { newsAudioBytes } from "@/lib/server/news-audio";
export const runtime = "nodejs";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const bytes = await newsAudioBytes(
      new URL(request.url).searchParams.get("dateKey") || "",
      id,
    );
    return new Response(bytes, {
      headers: {
        "Content-Type": "audio/wav",
        "Content-Length": String(bytes.length),
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response("Audio introuvable.", { status: 404 });
  }
}
