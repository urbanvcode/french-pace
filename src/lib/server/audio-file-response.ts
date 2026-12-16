// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { open, stat } from "node:fs/promises";

/**
 * An audio file, or the part of it the browser asked for: without this a player can't jump to a
 * sentence it hasn't downloaded yet. Throws if the file can't be read; the caller says what then.
 */
export async function audioFileResponse(
  request: Request,
  file: string,
  headers: Record<string, string>,
) {
  const { size } = await stat(file);
  let start = 0,
    end = size - 1;
  const range = request.headers.get("range");
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    const refuse = () =>
      new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${size}` },
      });
    if (!match || (!match[1] && !match[2])) return refuse();
    if (!match[1]) start = Math.max(0, size - Number(match[2]));
    else {
      start = Number(match[1]);
      if (match[2]) end = Math.min(Number(match[2]), size - 1);
    }
    if (start > end || start >= size) return refuse();
  }
  const handle = await open(file, "r");
  const bytes = Buffer.alloc(end - start + 1);
  try {
    await handle.read(bytes, 0, bytes.length, start);
  } finally {
    await handle.close();
  }
  return new Response(bytes, {
    status: range ? 206 : 200,
    headers: {
      ...headers,
      "Content-Length": String(bytes.length),
      "Accept-Ranges": "bytes",
      ...(range ? { "Content-Range": `bytes ${start}-${end}/${size}` } : {}),
    },
  });
}
