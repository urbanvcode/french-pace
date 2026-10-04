import { stat, open } from "node:fs/promises";
import path from "node:path";
import { audioDir } from "@/lib/ingestion/audio-uploader";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const { name } = await params;
  if (!/^[\w-]+\.(mp3|wav|m4a)$/.test(name))
    return new Response(null, { status: 404 });
  try {
    const file = path.join(audioDir, name);
    const { size } = await stat(file);
    let start = 0,
      end = size - 1;
    const range = req.headers.get("range");
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!m || (!m[1] && !m[2]))
        return new Response(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${size}` },
        });
      if (!m[1]) start = Math.max(0, size - Number(m[2]));
      else {
        start = Number(m[1]);
        if (m[2]) end = Math.min(Number(m[2]), size - 1);
      }
      if (start > end || start >= size)
        return new Response(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${size}` },
        });
    }
    const h = await open(file, "r");
    const bytes = Buffer.alloc(end - start + 1);
    try {
      await h.read(bytes, 0, bytes.length, start);
    } finally {
      await h.close();
    }
    return new Response(bytes, {
      status: range ? 206 : 200,
      headers: {
        "Content-Type": name.endsWith(".wav")
          ? "audio/wav"
          : name.endsWith(".m4a")
            ? "audio/mp4"
            : "audio/mpeg",
        "Content-Length": String(bytes.length),
        "Accept-Ranges": "bytes",
        ...(range ? { "Content-Range": `bytes ${start}-${end}/${size}` } : {}),
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
