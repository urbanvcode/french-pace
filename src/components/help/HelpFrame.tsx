// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ControlLink } from "@/components/ui/ControlButton";
import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { RowMark } from "@/components/ui/SectionHeading";
import { BackIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import { LanguageSwitch } from "@/components/onboarding/Onboarding";
import type { HelpLang } from "@/lib/help-content";
import type { GuideTone, Text } from "@/lib/help-guides";
import { readOnboarding, saveOnboarding } from "@/lib/onboarding";
import s from "./HelpPages.module.css";

/** The help language, shared with the welcome and the tour, kept between visits. */
export function useHelpLang(): [HelpLang, (lang: HelpLang) => void] {
  const [lang, setLang] = useState<HelpLang>("fr");
  useEffect(() => setLang(readOnboarding().lang), []);
  return [
    lang,
    (next) => {
      setLang(next);
      saveOnboarding({ lang: next });
    },
  ];
}

const BACK: Text = { fr: "Aide", en: "Help" };

/** A page of Aide below the hub: back to Aide, a mark and title, the language switch, then the page. */
export default function HelpFrame({
  title,
  lead,
  icon,
  tone,
  action,
  children,
}: {
  title: Text;
  lead?: Text;
  icon: LucideIcon;
  tone: GuideTone;
  action?: (lang: HelpLang) => ReactNode;
  children: (lang: HelpLang, x: (text: Text) => string) => ReactNode;
}) {
  const [lang, setLang] = useHelpLang();
  const x = (text: Text) => text[lang];
  return (
    <div className={s.page} lang={lang}>
      <div className={s.top}>
        <ControlLink
          href="/aide"
          variant="quiet"
          icon={<BackIcon size={iconSize.sm} />}
        >
          {x(BACK)}
        </ControlLink>
        <LanguageSwitch lang={lang} onChange={setLang} />
      </div>
      <header className={s.head}>
        <RowMark icon={icon} tone={tone} size="lg" />
        <div className={s.headText}>
          <h1 className={t.pageTitle}>{x(title)}</h1>
          {lead ? <p className={s.lead}>{formatQuotedNodes(x(lead))}</p> : null}
        </div>
        {action ? <div className={s.headAction}>{action(lang)}</div> : null}
      </header>
      {formatQuotedNodes(children(lang, x))}
    </div>
  );
}

/** Opens the `<details>` a link points at (#id), and brings it into view. */
export function useOpenFromHash() {
  useEffect(() => {
    const open = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      const target = document.getElementById(id);
      if (target instanceof HTMLDetailsElement) target.open = true;
      target?.scrollIntoView({ block: "start" });
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
}
