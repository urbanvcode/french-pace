// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { extractPublisherImage } from "../src/lib/ingestion/article";
import { resolveNewsImage } from "../src/lib/server/news-images";

const url = "https://www.franceinfo.fr/economie/article.html";
const thumb =
  "https://www.franceinfo.fr/pictures/feed/0x184:3543x2177/432x243/filters:format(jpg)/photo.jpg";
const large =
  "https://www.franceinfo.fr/pictures/signed-large/0x369:3543x2362/2656x1494/filters:format(webp)/photo.jpg";
const html = `<meta property="og:image" content="https://www.franceinfo.fr/pictures/social/0x369:3543x2362/1500x843/photo.jpg">
<article><picture><source srcset="https://www.franceinfo.fr/pictures/signed-small/0x369:3543x2362/1328x747/filters:format(webp)/photo.jpg 1328w, ${large} 2656w"><img src="${thumb}"></picture>
<picture><source srcset="https://www.franceinfo.fr/pictures/6000x4000/unrelated.jpg 6000w"></picture></article>`;

test("news images use the publisher's signed full-size photograph rather than an enlarged RSS thumbnail", () => {
  const image = extractPublisherImage(html, url)!;
  assert.equal(image.url, large);
  assert.equal(image.width, 2656);
  assert.equal(image.height, 1494);
  assert.ok(!image.url.includes("unrelated"));
});

test("image selection avoids publisher variants that upscale a smaller original", () => {
  const input = html
    .replaceAll("3543x2362", "1024x576")
    .replace("1328x747", "1024x576")
    .replace("1328w", "1024w");
  const image = extractPublisherImage(input, url)!;
  assert.equal(image.width, 1024);
});

test("large image metadata is deduplicated and cached; unavailable pages retain the original photograph", async () => {
  const source = `https://www.franceinfo.fr/economie/${randomUUID()}.html`;
  let calls = 0;
  const fetcher = (async () => {
    calls++;
    return new Response(html, { headers: { "Content-Type": "text/html" } });
  }) as typeof fetch;
  const results = await Promise.all([
    resolveNewsImage(source, thumb, fetcher),
    resolveNewsImage(source, thumb, fetcher),
  ]);
  assert.equal(calls, 1);
  assert.equal(results[0].url, large);
  assert.deepEqual(await resolveNewsImage(source, thumb, fetcher), results[0]);
  assert.equal(calls, 1);
  const failed = await resolveNewsImage(
    source + "?unavailable=1",
    thumb,
    (async () => new Response("Unavailable", { status: 503 })) as typeof fetch,
  );
  assert.equal(failed.url, thumb);
  assert.equal(failed.width, 432);
  await assert.rejects(
    () => resolveNewsImage("https://example.com/article", thumb, fetcher),
    /source autorisée/,
  );
  await assert.rejects(
    () => resolveNewsImage(source, "https://example.com/photo.jpg", fetcher),
    /Image de source invalide/,
  );
  assert.equal(calls, 1);
});
