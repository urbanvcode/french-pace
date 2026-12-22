// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import type { HelpLang } from "@/lib/help-content";
import { readOnboarding, saveOnboarding } from "@/lib/onboarding";

const CHANGED = "frenchprep:help-lang";

/** The help language, shared with the welcome and the tour, kept between visits and the same everywhere on the page. */
export function useHelpLang(): [HelpLang, (lang: HelpLang) => void] {
  const [lang, setLang] = useState<HelpLang>("fr");
  useEffect(() => {
    const read = () => setLang(readOnboarding().lang);
    read();
    window.addEventListener(CHANGED, read);
    return () => window.removeEventListener(CHANGED, read);
  }, []);
  return [
    lang,
    (next) => {
      saveOnboarding({ lang: next });
      window.dispatchEvent(new Event(CHANGED));
    },
  ];
}
