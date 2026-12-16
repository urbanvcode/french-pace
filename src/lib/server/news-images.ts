// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { writeFileAtomic } from "./atomic-file";
import { createHash } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { dataPath } from "../runtime-paths";
import { canonicalNewsUrl } from "../easy-news";
import {
  extractPublisherImage,
  isTrustedPublisherMediaUrl,
} from "../ingestion/article";
import { newsImageDimensions, type NewsImageAsset } from "../news-images";

const state = globalThis as typeof globalThis & {
  newsImageJobs?: Map<string, Promise<NewsImageAsset>>;
};
const jobs = (state.newsImageJobs ??= new Map());
export async function resolveNewsImage(
  source: string,
  thumbnail: string,
  fetcher: typeof fetch = fetch,
) {
  const host = new URL(source).hostname.toLowerCase();
  const url = canonicalNewsUrl(
    source,
    host === "rfi.fr" || host.endsWith(".rfi.fr") ? "rfi" : "franceinfo",
  );
  if (!isTrustedPublisherMediaUrl(thumbnail, url, "image"))
    throw new Error("Image de source invalide.");
  const fallback = {
    url: new URL(thumbnail, url).href,
    ...newsImageDimensions(thumbnail),
  };
  const key = createHash("sha256").update(`${url}\n${thumbnail}`).digest("hex");
  const file = dataPath("cache", "news-images", `${key}.json`);
  const cached = await readFile(file, "utf8")
    .then(
      (text) =>
        JSON.parse(text) as { expiresAt: number; image: NewsImageAsset },
    )
    .catch(() => null);
  if (
    cached &&
    cached.expiresAt > Date.now() &&
    isTrustedPublisherMediaUrl(cached.image.url, url, "image")
  )
    return cached.image;
  if (jobs.has(key)) return jobs.get(key)!;
  const task = (async () => {
    let image: NewsImageAsset = fallback,
      found = false;
    try {
      const response = await fetcher(url, {
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        headers: {
          "user-agent": "FrenchPace lesson importer",
          accept: "text/html",
        },
      });
      if (
        !response.ok ||
        !response.body ||
        !response.headers.get("content-type")?.includes("text/html")
      )
        throw new Error("Article unavailable");
      const reader = response.body.getReader();
      const parts: Uint8Array[] = [];
      let size = 0;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 2_000_000) {
          await reader.cancel();
          throw new Error("Article too large");
        }
        parts.push(value);
      }
      const candidate = extractPublisherImage(
        Buffer.concat(parts).toString("utf8"),
        url,
      );
      if (
        candidate &&
        (!fallback.width ||
          !candidate.width ||
          candidate.width >= fallback.width)
      ) {
        image = candidate;
        found = true;
      }
    } catch {
      /* A failed metadata lookup must not hide the existing news photograph. */
    }
    await mkdir(path.dirname(file), { recursive: true });
    await writeFileAtomic(
      file,
      JSON.stringify({
        expiresAt: Date.now() + (found ? 86_400_000 : 600_000),
        image,
      }),
      { makeDirectory: false },
    );
    return image;
  })();
  jobs.set(key, task);
  try {
    return await task;
  } finally {
    jobs.delete(key);
  }
}
