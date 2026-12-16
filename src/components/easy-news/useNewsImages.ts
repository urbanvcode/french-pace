// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useState } from "react";
import type { NewsImageAsset } from "@/lib/news-images";

/** Resolve lead photographs while the presenter reads the opening. */
export function useNewsImages(
  sources: { sourceUrl: string; imageUrl: string | null }[],
) {
  const [images, setImages] = useState<Record<string, NewsImageAsset>>({});
  useEffect(() => {
    const controller = new AbortController();
    for (const source of sources) {
      if (!source.imageUrl) continue;
      const params = new URLSearchParams({
        source: source.sourceUrl,
        thumbnail: source.imageUrl,
      });
      void fetch(`/api/easy-news/image?${params}`, {
        signal: controller.signal,
      })
        .then(async (response) => {
          if (!response.ok) return;
          const image = (await response.json()) as NewsImageAsset;
          if (!controller.signal.aborted && typeof image.url === "string") {
            const preload = new Image();
            preload.decoding = "async";
            preload.src = image.url;
            setImages((old) => ({ ...old, [source.sourceUrl]: image }));
          }
        })
        .catch(() => {
          /* The stored thumbnail remains available offline. */
        });
    }
    return () => controller.abort();
  }, [sources]);
  return images;
}
