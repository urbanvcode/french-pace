// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { PanelsTopLeft, Rows3 } from "lucide-react";
import GrammarLessonNav from "./GrammarLessonNav";
import TooltipButton from "@/components/ui/TooltipButton";
import s from "./GrammarLessonView.module.css";

const labels: Record<string, string> = {
  regle: "La règle",
  construction: "Construction",
  formes: "Conjugaison et formes",
  usages: "Quand l’utiliser",
  comparaisons: "À ne pas confondre",
  exemples: "Exemples en contexte",
  erreurs: "Erreurs à éviter",
  reperes: "Repères et mémorisation",
  exercices: "S’entraîner",
};

export default function GrammarLessonView({
  available,
  children,
}: {
  available: string[];
  children: ReactNode;
}) {
  const [full, setFull] = useState(false);
  const [active, setActive] = useState(available[0]);
  const [ready, setReady] = useState(false);
  const panelId = useId();
  useEffect(() => {
    try {
      setFull(localStorage.getItem("grammar-lesson-view") === "full");
    } catch {}
    setReady(true);
    const syncHash = () => {
      const hash = window.location.hash.slice(1);
      const section = hash === "historique-exercices" ? "exercices" : hash;
      if (available.includes(section)) {
        setActive(section);
        requestAnimationFrame(() =>
          document
            .getElementById(hash)
            ?.scrollIntoView({ behavior: "instant", block: "start" }),
        );
      }
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    window.addEventListener("popstate", syncHash);
    return () => {
      window.removeEventListener("hashchange", syncHash);
      window.removeEventListener("popstate", syncHash);
    };
  }, [available]);
  const select = (id: string) => {
    setActive(id);
    window.history.replaceState(null, "", `#${id}`);
    requestAnimationFrame(() => {
      const panel = document.getElementById(panelId);
      if (panel && panel.getBoundingClientRect().top < 0)
        panel.scrollIntoView({ behavior: "instant", block: "start" });
    });
  };
  const changeView = (value: boolean) => {
    if (!value) {
      const hash = window.location.hash.slice(1);
      const section = hash === "historique-exercices" ? "exercices" : hash;
      if (available.includes(section)) setActive(section);
    }
    setFull(value);
    try {
      localStorage.setItem("grammar-lesson-view", value ? "full" : "tabs");
    } catch {}
  };
  return (
    <div className={`grammar-v3-lesson-layout ${s.view}`}>
      <div className={s.toolbar}>
        <span>
          {full
            ? "Toute la leçon"
            : `Section ${available.indexOf(active) + 1} / ${available.length}`}
        </span>
        <div
          role="group"
          aria-label="Affichage de la leçon"
          className={s.modes}
        >
          <TooltipButton
            tooltip="Lecture par onglets"
            aria-label="Lecture par onglets"
            aria-pressed={!full}
            disabled={!ready}
            onClick={() => changeView(false)}
          >
            <PanelsTopLeft size={18} />
          </TooltipButton>
          <TooltipButton
            tooltip="Voir toute la leçon"
            aria-label="Voir toute la leçon"
            aria-pressed={full}
            disabled={!ready}
            onClick={() => changeView(true)}
          >
            <Rows3 size={18} />
          </TooltipButton>
        </div>
      </div>
      <GrammarLessonNav
        available={available}
        selected={full ? undefined : active}
        onSelect={full ? undefined : select}
        panelId={panelId}
        ready={ready}
      />
      <div
        id={panelId}
        className={`grammar-v3-content ${s.panels}`}
        data-mode={full ? "full" : "tabs"}
        data-active={active}
        role={full ? undefined : "tabpanel"}
        aria-label={full ? undefined : labels[active]}
      >
        {children}
      </div>
    </div>
  );
}
