// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import path from "node:path";
import { audioDir } from "@/lib/ingestion/audio-uploader";
import { audioFileResponse } from "@/lib/server/audio-file-response";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const { name } = await params;
  if (!/^[\w-]+\.(mp3|wav|m4a)$/.test(name))
    return new Response(null, { status: 404 });
  try {
    return await audioFileResponse(req, path.join(audioDir, name), {
      "Content-Type": name.endsWith(".wav")
        ? "audio/wav"
        : name.endsWith(".m4a")
          ? "audio/mp4"
          : "audio/mpeg",
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
