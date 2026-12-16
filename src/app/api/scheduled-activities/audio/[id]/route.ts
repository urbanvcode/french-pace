// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import path from "node:path";
import { audioFileResponse } from "@/lib/server/audio-file-response";
import { listeningAudioDir } from "@/lib/server/listening-audio";

export const runtime = "nodejs";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^[a-f0-9]{64}$/.test(id))
    return new Response("Audio introuvable.", { status: 404 });
  try {
    return await audioFileResponse(
      request,
      path.join(listeningAudioDir, `${id}.wav`),
      {
        "Content-Type": "audio/wav",
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    );
  } catch {
    return new Response("Audio introuvable. Relancez sa préparation.", {
      status: 404,
    });
  }
}
