// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { GameOverview, News } from "@/lib/server/game-progress";
import { STREAK_CHECK_EVENT, STREAK_SECURED_EVENT } from "@/lib/streak/announce";
import { WON_TRY_EVENT, readWonLook, type WonLook } from "@/lib/won-look";
import WonBand from "./WonBand";
import { Home, Travel } from "./WonWhole";
import { winsOf, type Tiers, type Win } from "./won";

/** Browser tests set this to see what is won; otherwise an automated browser never gets it. */
export const WON_TEST_KEY = "frenchprep:won-test";
/** What Réglages shows as an example: the same few things for everyone. */
const EXAMPLE: News[] = [{ id: "v-etincelle", tier: 3 }, { id: "perroquet" }];
const tiersOf = ({ badges, stamps }: GameOverview): Tiers => new Map([...badges.map(({ id, tier }) => [id, tier] as const).filter(([, tier]) => tier > 0), ...stamps.filter(({ date }) => date).map(({ id }) => [id, 1] as const)]);
/** After something is saved, how long to wait for the rest of it; and how often to look again while busy. */
const SETTLE_MS = 1200;
const BUSY_MS = 1000;
/** Saves that can't win anything, or that this asks itself. */
const IGNORED = /^\/api\/(ai|streak|lookup|audio|generation|help|problems|explain|answer-analysis|settings|search)\b/;

const WORKING = [
  "dialog[open]",
  '[role="dialog"]',
  "[data-working]",
  '[data-quiz-phase="active"]',
  '[data-quiz-phase="finishing"]',
  "[data-exam-player]:not(:has([data-exam-start], [data-exam-results], [data-exam-bilan], [data-exam-outcome]))",
].join(", ");

/** In the middle of something: a window open, a quiz, a workshop or an exam not finished, words being typed. */
function busy() {
  if (document.visibilityState !== "visible") return true;
  // An activity the learner has validated is over for them, even with a step left in it. A window over it still counts.
  if ([...document.querySelectorAll(WORKING)].some((part) => !part.closest("[data-validated]") || part.matches('dialog, [role="dialog"]'))) return true;
  const field = document.activeElement;
  if (field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement) return !!field.value && !/^(checkbox|radio|range|button)$/.test(field.type);
  return field instanceof HTMLElement && field.isContentEditable;
}

/**
 * The day of the streak, a badge or a stamp is celebrated where it is won, on any page, in one band: this looks after something
 * was saved, on each new page and when the window comes back, and shows what waits as soon as the learner
 * isn't in the middle of something. The server keeps it until it has been shown.
 */
export default function WonWatcher() {
  const pathname = usePathname();
  const [news, setNews] = useState<{ wins: Win[]; look: WonLook } | null>(null);
  const waiting = useRef<News[]>([]);
  const secured = useRef<number | null>(null);
  const tiers = useRef<Tiers>(new Map());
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
    if (showing.current || (!waiting.current.length && !secured.current)) return;
    if (busy()) {
      clearTimeout(timer.current);
      timer.current = setTimeout(show, BUSY_MS);
      return;
    }
    const now = waiting.current;
    const wins = winsOf(secured.current, now, tiers.current);
    waiting.current = [];
    secured.current = null;
    if (wins.length) {
      showing.current = true;
      setNews({ wins, look: readWonLook() });
    }
    if (!now.length) return;
    void fetch("/api/streak/game", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "seen", news: now }),
      keepalive: true,
    }).catch(() => undefined);
  }, []);
  const look = useCallback(
    (after = SETTLE_MS) => {
      const quiet = off();
      if (quiet && !secured.current) return;
      clearTimeout(timer.current);
      timer.current = setTimeout(async () => {
        if (showing.current || document.visibilityState !== "visible") return;
        if (quiet) return show();
        try {
          const response = await fetch(readWonLook() === "wall" ? "/api/streak/game" : "/api/streak/game?news", { cache: "no-store" });
          if (response.ok) {
            const game = (await response.json()) as { news: News[] } & Partial<GameOverview>;
            waiting.current = game.news;
            if (game.badges) tiers.current = tiersOf(game as GameOverview);
          }
        } catch {
          /* The next save or page asks again. */
        }
        show();
      }, after);
    },
    [off, show],
  );

  useEffect(() => look(), [look, pathname]);
  useEffect(() => {
    const again = () => look();
    const day = (event: Event) => {
      secured.current = (event as CustomEvent<number>).detail;
      look();
    };
    window.addEventListener(STREAK_SECURED_EVENT, day);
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
      window.removeEventListener(STREAK_SECURED_EVENT, day);
      window.removeEventListener(STREAK_CHECK_EVENT, again);
      document.removeEventListener("visibilitychange", again);
      clearTimeout(timer.current);
      if (window.fetch === watched) window.fetch = plain;
    };
  }, [look]);

  useEffect(() => {
    // The wall shows the learner's own badges in the example too.
    const example = async () => {
      if (showing.current) return;
      showing.current = true;
      const look = readWonLook();
      try {
        if (look === "wall") tiers.current = tiersOf((await (await fetch("/api/streak/game", { cache: "no-store" })).json()) as GameOverview);
      } catch {
        /* The example is shown without them. */
      }
      setNews({ wins: winsOf(null, EXAMPLE, tiers.current), look });
    };
    window.addEventListener(WON_TRY_EVENT, example);
    return () => window.removeEventListener(WON_TRY_EVENT, example);
  }, []);
  const close = useCallback(() => {
    showing.current = false;
    setNews(null);
    look();
  }, [look]);
  if (!news) return null;
  const Shown = { band: WonBand, travel: Travel, wall: Home }[news.look];
  return <Shown wins={news.wins} onClose={close} />;
}
