// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import { onWordsStale } from "@/lib/word-changes";
import type { Pile, Word } from "./model";

type Data = { words: Word[]; series?: Pile[]; lists?: Pile[] };
/** What the page came with, read again in place after something is saved: the screen stays as it is. */
export function useFresh(first: Data) {
  const [data, setData] = useState(first);
  const asked = useRef(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = () => {
      const mine = ++asked.current;
      clearTimeout(timer);
      // Several changes in a row are read once.
      timer = setTimeout(() => void fetch("/api/vocabulary/words", { cache: "no-store" }).then((answer) => (answer.ok ? answer.json() : null)).then((next: Data | null) => next && mine === asked.current && setData(next)).catch(() => undefined), 250);
    };
    const stop = onWordsStale(read);
    return () => { stop(); clearTimeout(timer); asked.current = -1; };
  }, []);
  return data;
}
