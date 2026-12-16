// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { appPath } from "@/lib/runtime-paths";

/** The 2.0 film for Aide: the same file as the README's, served in pieces so it starts at once. */
const FILES = {
  film: { path: ["docs", "media", "frenchpace-feature-tour.mp4"], type: "video/mp4" },
  poster: { path: ["docs", "media", "tour-poster.png"], type: "image/png" },
} as const;
const PIECE = 4 * 1024 * 1024;

export async function GET(request: Request) {
  const which = new URL(request.url).searchParams.get("poster") === null ? FILES.film : FILES.poster;
  const file = appPath(...which.path);
  let size: number, mtimeMs: number;
  try {
    ({ size, mtimeMs } = await stat(file));
  } catch {
    return new Response(null, { status: 404 });
  }
  // The browser asks each time whether the file changed, so a new film after an update shows at once.
  const etag = `"${size.toString(36)}-${Math.floor(mtimeMs).toString(36)}"`;
  const headers: Record<string, string> = {
    "Content-Type": which.type,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-cache",
    ETag: etag,
  };
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  const range = request.headers.get("range");
  let start = 0,
    end = size - 1;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2]))
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    if (!match[1]) start = Math.max(0, size - Number(match[2]));
    else {
      start = Number(match[1]);
      end = match[2] ? Math.min(Number(match[2]), size - 1) : Math.min(start + PIECE - 1, size - 1);
    }
    if (start > end || start >= size)
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
  }
  headers["Content-Length"] = String(end - start + 1);
  const body = Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream;
  return new Response(body, { status: range ? 206 : 200, headers });
}
