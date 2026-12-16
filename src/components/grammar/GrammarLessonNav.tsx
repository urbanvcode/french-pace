// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import { ListChecks, Table2, CircleHelp, ArrowLeftRight, BookOpen } from "lucide-react";
import { AiIcon, HintIcon, RuleIcon, WarningIcon } from "@/components/ui/icons";
import TooltipButton from "@/components/ui/TooltipButton";
import s from "./GrammarLessonStudio.module.css";

const sections = [
  { id: "regle", label: "La règle", Icon: RuleIcon },
  { id: "construction", label: "Construction", Icon: ListChecks },
  { id: "formes", label: "Conjugaison et formes", Icon: Table2 },
  { id: "usages", label: "Quand l’utiliser", Icon: CircleHelp },
  { id: "comparaisons", label: "À ne pas confondre", Icon: ArrowLeftRight },
  { id: "exemples", label: "Exemples en contexte", Icon: BookOpen },
  { id: "erreurs", label: "Erreurs à éviter", Icon: WarningIcon },
  { id: "reperes", label: "Repères et mémorisation", Icon: HintIcon },
  { id: "exercices", label: "S’entraîner", Icon: AiIcon },
];

export default function GrammarLessonNav({
  available,
  selected,
  onSelect,
  panelId,
  ready = true,
}: {
  available: string[];
  selected?: string;
  onSelect?: (id: string) => void;
  panelId?: string;
  ready?: boolean;
}) {
  const [active, setActive] = useState("regle");
  useEffect(() => {
    if (onSelect) return;
    const update = () => {
      const candidates = sections
        .filter((section) => available.includes(section.id))
        .map((section) => document.getElementById(section.id))
        .filter((el): el is HTMLElement => !!el);
      const passed = candidates.filter(
        (el) => el.getBoundingClientRect().top <= 180,
      );
      setActive((passed.at(-1) || candidates[0])?.id || "regle");
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [available, onSelect]);
  return (
    <nav
      className={s.navigation}
      aria-label="Contenu de la leçon"
      role={onSelect ? "tablist" : undefined}
      aria-orientation={onSelect ? "vertical" : undefined}
      onKeyDown={(event) => {
        if (
          !onSelect ||
          ![
            "ArrowLeft",
            "ArrowRight",
            "ArrowUp",
            "ArrowDown",
            "Home",
            "End",
          ].includes(event.key)
        )
          return;
        const tabs = Array.from(
          event.currentTarget.querySelectorAll<HTMLButtonElement>(
            '[role="tab"]',
          ),
        );
        const index = tabs.indexOf(event.target as HTMLButtonElement);
        if (index < 0) return;
        event.preventDefault();
        const next =
          event.key === "Home"
            ? 0
            : event.key === "End"
              ? tabs.length - 1
              : (index +
                  (event.key === "ArrowLeft" || event.key === "ArrowUp"
                    ? -1
                    : 1) +
                  tabs.length) %
                tabs.length;
        tabs[next].click();
        tabs[next].focus();
      }}
    >
      {sections
        .filter((section) => available.includes(section.id))
        .map(({ id, label, Icon }) => (
          <TooltipButton
            key={id}
            tooltip={label}
            aria-label={label}
            role={onSelect ? "tab" : undefined}
            aria-selected={onSelect ? id === selected : undefined}
            aria-controls={onSelect ? panelId : undefined}
            tabIndex={onSelect ? (id === selected ? 0 : -1) : undefined}
            disabled={!ready}
            aria-current={id === (selected || active) ? "location" : undefined}
            onClick={() => {
              if (onSelect) {
                onSelect(id);
                return;
              }
              document.getElementById(id)?.scrollIntoView({
                behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
                  .matches
                  ? "instant"
                  : "smooth",
                block: "start",
              });
              window.history.replaceState(null, "", `#${id}`);
              setActive(id);
            }}
          >
            <Icon size={21} />
          </TooltipButton>
        ))}
    </nav>
  );
}
