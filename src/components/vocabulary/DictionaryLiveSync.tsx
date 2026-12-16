// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

type SearchEvent = CustomEvent<{ query: string }>;

export default function DictionaryLiveSync() {
  const router = useRouter();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onSearch = (event: Event) => {
      const query = (event as SearchEvent).detail?.query?.trim() || "";
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const params = new URLSearchParams(window.location.search);
        params.set("mode", "dictionary");
        params.set("view", "collection");
        params.delete("open");
        params.delete("page");
        if (query) params.set("q", query);
        else params.delete("q");
        router.replace(`/vocabulary?${params.toString()}`, { scroll: false });
      }, 280);
    };

    window.addEventListener("vocabulary:live-search", onSearch);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("vocabulary:live-search", onSearch);
    };
  }, [router]);

  return null;
}
