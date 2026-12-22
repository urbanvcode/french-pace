// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { News } from "@/lib/server/game-progress";
import { STREAK_CHECK_EVENT } from "@/lib/streak/announce";
import WonMoment from "./serie/WonMoment";

/** Browser tests set this to see what is won; otherwise an automated browser never gets it. */
export const WON_TEST_KEY = "frenchprep:won-test";
/** After something is saved, how long to wait for the rest of it; and how often to look again while busy. */
const SETTLE_MS = 1200;
const BUSY_MS = 1000;
/** Saves that can't win anything, or that this asks itself. */
const IGNORED = /^\/api\/(ai|streak|lookup|audio|generation|help|problems|explain|answer-analysis|settings|search)\b/;

const WORKING = [
  "dialog[open]",
  '[role="dialog"]',
  '[data-part="streak-secured"]',
  "[data-working]",
  '[data-quiz-phase="active"]',
  '[data-quiz-phase="finishing"]',
  "[data-exam-player]:not(:has([data-exam-start], [data-exam-results], [data-exam-bilan], [data-exam-outcome]))",
].join(", ");

/** In the middle of something: a window open, a quiz, a workshop or an exam not finished, words being typed. */
function busy() {
  if (document.visibilityState !== "visible") return true;
  if (document.querySelector(WORKING)) return true;
  const field = document.activeElement;
  if (field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement) return !!field.value && !/^(checkbox|radio|range|button)$/.test(field.type);
  return field instanceof HTMLElement && field.isContentEditable;
}

/**
 * A badge or a stamp is celebrated where it is won (22 Dec 2026), on any page: this looks after something
 * was saved, on each new page and when the window comes back, and shows what waits as soon as the learner
 * isn't in the middle of something. The server keeps it until it has been shown.
 */
export default function WonWatcher() {
  const pathname = usePathname();
  const [news, setNews] = useState<News[] | null>(null);
  const waiting = useRef<News[]>([]);
  const showing = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const off = useCallback(() => {
    if (location.pathname.startsWith("/design") || location.pathname.startsWith("/welcome")) return true;
    try {
      return navigator.webdriver && localStorage.getItem(WON_TEST_KEY) !== "1";
    } catch {
      return navigator.webdriver;
    }
  }, []);
  const show = useCallback(function show() {
    if (showing.current || !waiting.current.length) return;
    if (busy()) {
      clearTimeout(timer.current);
      timer.current = setTimeout(show, BUSY_MS);
      return;
    }
    const now = waiting.current;
    waiting.current = [];
    showing.current = true;
    setNews(now);
    void fetch("/api/streak/game", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "seen", news: now }),
      keepalive: true,
    }).catch(() => undefined);
  }, []);
  const look = useCallback(
    (after = SETTLE_MS) => {
      if (off()) return;
      clearTimeout(timer.current);
      timer.current = setTimeout(async () => {
        if (showing.current || document.visibilityState !== "visible") return;
        try {
          const response = await fetch("/api/streak/game?news", { cache: "no-store" });
          if (!response.ok) return;
          waiting.current = ((await response.json()) as { news: News[] }).news;
          show();
        } catch {
          /* The next save or page asks again. */
        }
      }, after);
    },
    [off, show],
  );

  useEffect(() => look(), [look, pathname]);
  useEffect(() => {
    const again = () => look();
    window.addEventListener(STREAK_CHECK_EVENT, again);
    document.addEventListener("visibilitychange", again);
    // Anything the app saves may win something, from whichever screen: every successful write asks for a look.
    const plain = window.fetch;
    const watched: typeof window.fetch = async (input, init) => {
      const response = await plain(input, init);
      const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
      if (method !== "GET" && response.ok) {
        const url = new URL(input instanceof Request ? input.url : String(input), location.href);
        if (url.origin === location.origin && url.pathname.startsWith("/api/") && !IGNORED.test(url.pathname)) look();
      }
      return response;
    };
    window.fetch = watched;
    return () => {
      window.removeEventListener(STREAK_CHECK_EVENT, again);
      document.removeEventListener("visibilitychange", again);
      clearTimeout(timer.current);
      if (window.fetch === watched) window.fetch = plain;
    };
  }, [look]);

  return (
    <WonMoment
      news={news}
      onClose={() => {
        showing.current = false;
        setNews(null);
        look();
      }}
    />
  );
}
