// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useState } from "react";
import type { HelpLang } from "@/lib/help-content";
import { readOnboarding, saveOnboarding, TOUR_EVENT, WELCOME_EVENT } from "@/lib/onboarding";
import Tour from "./Tour";
import Welcome from "./Welcome";

/**
 * Mounted once in the layout. On the first visit it opens the welcome and adds the starter pack to
 * an empty library (the server checks it is empty); afterwards the welcome and the tour open again
 * from Aide. Nothing else here talks to a server except reading which AI is connected.
 */
export default function Onboarding() {
  const [lang, setLangState] = useState<HelpLang>("fr");
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [touring, setTouring] = useState<number | null>(null);

  useEffect(() => {
    const state = readOnboarding();
    setLangState(state.lang);
    // Only on a real first visit: never over an automated browser test.
    if (!state.welcomeSeen && !navigator.webdriver) {
      setWelcomeOpen(true);
      void fetch("/api/starter-pack", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "first-run" }),
      }).catch(() => undefined);
    }
    const onWelcome = () => {
      setLangState(readOnboarding().lang);
      setWelcomeOpen(true);
    };
    const onTour = (event: Event) => {
      setLangState(readOnboarding().lang);
      setTouring((event as CustomEvent<number | undefined>).detail ?? 0);
    };
    window.addEventListener(WELCOME_EVENT, onWelcome);
    window.addEventListener(TOUR_EVENT, onTour);
    return () => {
      window.removeEventListener(WELCOME_EVENT, onWelcome);
      window.removeEventListener(TOUR_EVENT, onTour);
    };
  }, []);

  const setLang = useCallback((next: HelpLang) => {
    setLangState(next);
    saveOnboarding({ lang: next });
  }, []);

  const closeWelcome = useCallback(() => {
    setWelcomeOpen(false);
    saveOnboarding({ welcomeSeen: true });
  }, []);

  const endTour = useCallback(() => {
    setTouring(null);
    saveOnboarding({ tourDone: true });
  }, []);

  return (
    <>
      {welcomeOpen && (
        <Welcome
          lang={lang}
          onLang={setLang}
          onClose={closeWelcome}
          onTour={() => {
            closeWelcome();
            setTouring(0);
          }}
        />
      )}
      {touring !== null && <Tour lang={lang} from={touring} onEnd={endTour} />}
    </>
  );
}
