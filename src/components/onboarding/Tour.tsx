// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import ControlButton from "@/components/ui/ControlButton";
import QuotedText from "@/components/ui/QuotedText";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { BackIcon, CloseIcon, CorrectIcon, NextIcon, PlayIcon, iconSize } from "@/components/ui/icons";
import { findTarget, litBox, setTourMenuOpen, shown, type Box } from "./tour-target";
import type { HelpLang } from "@/lib/help-content";
import { guideBySlug, type Text } from "@/lib/help-guides";
import SceneFit from "@/components/help/SceneFit";
import { FAMILIES, FamilyDrawing, Lang, toneOf, type Props } from "@/components/help/families";
import s from "./Tour.module.css";

const T = (fr: string, en: string): Text => ({ fr, en });
const menu = (href: string) => `[data-menu-row="${href}"]`;
/** Twelve stops in four chapters: one large sentence each, the thing itself lit, its scene playing. */
const STOPS: { chapter: number; slug: string; target?: string; title: Text }[] = [
  { chapter: 0, slug: "tableau-de-bord", target: menu("/"), title: T("Chaque matin, commencez ici.", "Each morning, start here.") },
  { chapter: 0, slug: "planifier", target: menu("/schedule"), title: T("Votre chemin, jour après jour.", "Your path, day after day.") },
  { chapter: 0, slug: "activites", target: menu("/flashcards"), title: T("Une envie ? Créez l’activité.", "In the mood? Make the activity.") },
  { chapter: 0, slug: "progres", target: menu("/progress"), title: T("Et regardez-vous avancer.", "And watch yourself move forward.") },
  { chapter: 1, slug: "ecoute", target: "[data-menu-skills]", title: T("Écouter, lire, écrire, parler.", "Listen, read, write, speak.") },
  { chapter: 1, slug: "vocabulaire", target: menu("/vocabulary"), title: T("Vos mots reviennent au bon moment.", "Your words come back at the right time.") },
  { chapter: 1, slug: "grammaire", target: menu("/grammar"), title: T("Une règle, enfin claire.", "A rule, clear at last.") },
  { chapter: 2, slug: "survol-des-mots", title: T("Un mot inconnu ? Survolez-le.", "An unknown word? Point at it.") },
  { chapter: 2, slug: "demander-au-tuteur", target: "[data-tutor-launcher]", title: T("Une question ? Il est toujours là.", "A question? It is always there.") },
  { chapter: 3, slug: "notifications", target: '[data-shelf-button="bell"]', title: T("On vous prévient quand c’est prêt.", "You hear when it is ready.") },
  { chapter: 3, slug: "reglages", target: '[data-shelf-button="user"]', title: T("Tout se règle à votre goût.", "Everything adjusts to your taste.") },
  { chapter: 3, slug: "sauvegarde", target: menu("/aide"), title: T("Et l’aide n’est jamais loin.", "And help is never far.") },
];

/** Before the tour: the whole of it, or the chapter you want. */
export function TourStart({ lang, onLang, onStart, onBack }: Pick<Props, "lang" | "onLang"> & { onStart: (from: number) => void; onBack: () => void }) {
  const x = (fr: string, en: string) => (lang === "fr" ? fr : en);
  return (
    <header className={`${s.card} ${s.ask}`}>
      <Lang lang={lang} onLang={onLang} />
      <ControlButton variant="icon" size="row" className={s.corner} tooltip={x("Toute l’aide", "All help")} onClick={onBack}>
        <BackIcon size={iconSize.md} aria-hidden="true" />
      </ControlButton>
      <h1>{x("On fait le tour ?", "Shall we look around?")}</h1>
      <p className={s.lead}>{x("Une minute, dans la vraie application. Tout, ou juste un chapitre.", "One minute, in the real app. All of it, or just one chapter.")}</p>
      <ControlButton variant="primary" size="row" icon={<PlayIcon size={iconSize.md} aria-hidden="true" />} onClick={() => onStart(0)}>
        {x("Tout voir", "See it all")}
      </ControlButton>
      <ul className={s.families}>
        {FAMILIES.map((family, index) => (
          <li key={family.id}>
            <SurfaceButton style={{ "--tone": index % 2 ? "var(--tint-flag-b)" : "var(--tint-flag-a)" } as CSSProperties} onClick={() => onStart(STOPS.findIndex((stop) => stop.chapter === index))}>
              <FamilyDrawing id={family.id} />
              <b>{family.name[lang]}</b>
              <small>{family.line[lang]}</small>
            </SurfaceButton>
          </li>
        ))}
      </ul>
    </header>
  );
}

/** The card stands still in the middle; only the light travels, and what the card says changes. */
export default function Tour({ lang, from, onEnd }: { lang: HelpLang; from: number; onEnd: () => void }) {
  const [index, setIndex] = useState(from);
  const [box, setBox] = useState<Box | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const stop = STOPS[index];
  const guide = guideBySlug(stop.slug)!;
  const last = index === STOPS.length - 1;
  const x = (fr: string, en: string) => (lang === "fr" ? fr : en);

  useLayoutEffect(() => {
    const node = root.current;
    node?.showPopover();
    return () => {
      node?.hidePopover();
      setTourMenuOpen(false);
    };
  }, []);
  useLayoutEffect(() => {
    // Nothing in the menu to show: it folds away.
    if (!stop.target?.includes("menu")) setTourMenuOpen(false);
    let before = "";
    let reached: Element | null = null;
    const look = () => {
      const target = findTarget(stop.target);
      // A short window scrolls its menu: the place comes into view first, once the menu is open.
      if (target && target !== reached) target.scrollIntoView({ block: "nearest" });
      reached = target;
      const next = shown(target) ? litBox(target) : null;
      const seen = JSON.stringify(next);
      // The menu's buttons slide into place: the light leaves for one only once it has stopped.
      if (seen === before) setBox((now) => (JSON.stringify(now) === seen ? now : next));
      before = seen;
    };
    look();
    const follow = window.setInterval(look, 60);
    const settle = window.setTimeout(() => window.clearInterval(follow), 1600);
    window.addEventListener("resize", look);
    return () => {
      window.clearInterval(follow);
      window.clearTimeout(settle);
      window.removeEventListener("resize", look);
    };
  }, [stop]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onEnd();
      if (event.key === "ArrowRight") setIndex((now) => Math.min(now + 1, STOPS.length - 1));
      if (event.key === "ArrowLeft") setIndex((now) => Math.max(now - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onEnd]);

  return createPortal(
    <div ref={root} popover="manual" className={s.layer} lang={lang} data-tour-layer>
      <div className={s.light} data-tour-spotlight={box ? "" : undefined} data-off={!box || undefined} style={box ? { width: box.width, height: box.height, transform: `translate(${box.left}px, ${box.top}px)` } : undefined} aria-hidden="true" />
      <section role="dialog" aria-labelledby="tour-title" className={s.stop} style={toneOf(guide.tone)}>
        <SceneFit key={stop.slug} guide={guide} lang={lang} />
        <ControlButton variant="icon" className={s.shut} tooltip={x("Fermer la visite", "Close the tour")} onClick={onEnd}>
          <CloseIcon size={iconSize.md} aria-hidden="true" />
        </ControlButton>
        <div className={s.words} key={index} aria-live="polite">
          <span>{guide.name[lang]}</span>
          <h2 id="tour-title">{stop.title[lang]}</h2>
          <p>
            <QuotedText text={guide.line[lang]} />
          </p>
        </div>
        <ol className={s.chapters}>
          {FAMILIES.map((family, chapter) => {
            const stops = STOPS.map((item, at) => ({ ...item, at })).filter((item) => item.chapter === chapter);
            return (
              <li key={family.id} data-on={chapter === stop.chapter || undefined}>
                <SurfaceButton aria-current={chapter === stop.chapter ? "step" : undefined} onClick={() => setIndex(stops[0].at)}>
                  <span>
                    {stops.map((item) => (
                      <i key={item.at} data-done={item.at <= index || undefined} />
                    ))}
                  </span>
                  {family.name[lang]}
                </SurfaceButton>
              </li>
            );
          })}
        </ol>
        <div className={s.steer}>
          <ControlButton variant="icon" size="row" disabled={!index} tooltip={x("Précédent", "Back")} onClick={() => setIndex(index - 1)}>
            <BackIcon size={iconSize.md} aria-hidden="true" />
          </ControlButton>
          <ControlButton variant="primary" size="row" icon={last ? <CorrectIcon size={iconSize.md} aria-hidden="true" /> : <NextIcon size={iconSize.md} aria-hidden="true" />} onClick={() => (last ? onEnd() : setIndex(index + 1))}>
            {last ? x("À vous !", "Your turn!") : x("Suivant", "Next")}
          </ControlButton>
        </div>
      </section>
    </div>,
    document.body,
  );
}
