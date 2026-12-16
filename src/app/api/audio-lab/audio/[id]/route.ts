// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { readFile } from "node:fs/promises";
import path from "node:path";
import { audioLabDirectory, readLabRun } from "@/lib/server/audio-lab";

export const runtime = "nodejs";
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const run = await readLabRun(id);
    if (run.status !== "ready")
      return new Response("Audio indisponible", { status: 404 });
    const data = await readFile(
      path.join(audioLabDirectory, "audio", `${run.id}.wav`),
    );
    const headers = {
      "Content-Type": "audio/wav",
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, max-age=31536000, immutable",
    };
    const range = request.headers.get("range");
    if (range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (!match)
        return new Response(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${data.length}` },
        });
      const start = Number(match[1]),
        end = Math.min(Number(match[2] || data.length - 1), data.length - 1);
      if (start > end || start >= data.length)
        return new Response(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${data.length}` },
        });
      return new Response(data.subarray(start, end + 1), {
        status: 206,
        headers: {
          ...headers,
          "Content-Range": `bytes ${start}-${end}/${data.length}`,
          "Content-Length": String(end - start + 1),
        },
      });
    }
    return new Response(data, {
      headers: { ...headers, "Content-Length": String(data.length) },
    });
  } catch {
    return new Response("Audio introuvable", { status: 404 });
  }
}
