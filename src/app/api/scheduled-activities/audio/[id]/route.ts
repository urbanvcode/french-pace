import { readFile } from "node:fs/promises";
import path from "node:path";
import { listeningAudioDir } from "@/lib/server/listening-audio";

export const runtime = "nodejs";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^[a-f0-9]{64}$/.test(id))
    return new Response("Audio introuvable.", { status: 404 });
  try {
    const bytes = await readFile(path.join(listeningAudioDir, `${id}.wav`));
    return new Response(bytes, {
      headers: {
        "Content-Type": "audio/wav",
        "Content-Length": String(bytes.length),
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response("Audio introuvable. Relancez sa préparation.", {
      status: 404,
    });
  }
}
