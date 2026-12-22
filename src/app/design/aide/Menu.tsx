// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Brand from "@/components/ui/Brand";
import SkillDrawing from "@/components/ui/SkillDrawing";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AddIcon, CloseIcon, ExploreIcon, GuideIcon, HomeIcon, ProfileIcon, WordIcon, iconSize } from "@/components/ui/icons";
import { PLACE_ICONS } from "@/components/help/space-icons";
import { openCreator } from "@/components/create/events";
import { TOUR_MENU_EVENT } from "@/lib/onboarding";
import { skillColors, skills, type SkillId } from "@/lib/skill-appearance";
import type { HelpLang } from "@/lib/help-content";
import m from "./menu.module.css";

export type MenuKind = "full" | "grid" | "rail";
type Place = { href: string; fr: string; en: string; tone: string; skill?: SkillId };
const BLUE = "var(--tint-flag-a)";
const RED = "var(--tint-flag-b)";
const skill = (id: SkillId, href: string, en: string): Place => ({ href, fr: skills[id].shortLabel, en, tone: skillColors[id], skill: id });

/**
 * Home, then the two the app is built around: the planner and its activities. The skills'
 * own spaces are a supplement, another way to learn, so they come after and stay quiet. Making an
 * activity of your own belongs to Activités, so its button is there and nowhere else.
 */
const HOME: Place = { href: "/", fr: "Accueil", en: "Home", tone: BLUE };
const CORE: Place[] = [
  { href: "/schedule", fr: "Planifier", en: "Planner", tone: RED },
  { href: "/flashcards", fr: "Activités", en: "Activities", tone: BLUE },
];
const SKILLS: Place[] = [skill("listening", "/listening", "Listening"), skill("speaking", "/speaking", "Speaking"), skill("reading", "/reading", "Reading"), skill("writing", "/writing", "Writing"), skill("vocabulary", "/vocabulary", "Vocabulary"), skill("grammar", "/grammar", "Grammar")];
const EXPLORE: Place[] = [
  { href: "/easy-news", fr: "Actualités faciles", en: "Easy news", tone: RED },
  { href: "/daily-french", fr: "Daily French", en: "Daily French", tone: BLUE },
  { href: "/text-analysis", fr: "Analyse de texte", en: "Text analysis", tone: RED },
  { href: "/tutor", fr: "Tuteur IA", en: "AI tutor", tone: BLUE },
];
const YOURS: Place[] = [
  { href: "/progress", fr: "Mes progrès", en: "My progress", tone: BLUE },
  { href: "/serie", fr: "Ma série", en: "My streak", tone: RED },
  { href: "/mes-erreurs", fr: "Mes erreurs", en: "My mistakes", tone: BLUE },
  { href: "/lessons", fr: "Mes leçons", en: "My lessons", tone: RED },
];
const HELP: Place = { href: "/aide", fr: "Aide", en: "Help", tone: BLUE };
/** The sample is Aide, so that is where you are. */
const HERE = "/aide";

const tint = (tone: string) => ({ "--tone": tone }) as CSSProperties;
const iconOf = (place: Place) => PLACE_ICONS[place.href === "/serie" ? "serie" : place.href] ?? GuideIcon;

type Mark = "data-menu-row" | "data-menu-drop";
function Item({ place, lang, look, mark }: { place: Place; lang: HelpLang; look: "lead" | "door" | "skill" | "row"; mark: Mark }) {
  const Icon = iconOf(place);
  const current = place.href === HERE;
  return (
    <li>
      <SurfaceButton href={place.href === HERE ? "/design/aide" : place.href} className={m[look]} style={tint(place.tone)} aria-current={current ? "page" : undefined} {...{ [mark]: place.href }}>
        {look === "lead" ? (
          <svg className={m.cards} viewBox="0 0 120 80" aria-hidden="true">
            {place.href === "/schedule" ? (
              [0, 1, 2, 3, 4].flatMap((day) => [0, 1, 2].map((row) => <circle key={`${day}${row}`} data-front={(row >= 2 - [2, 1, 2, 0, -1][day]) || undefined} cx={12 + day * 24} cy={14 + row * 26} r={9} />))
            ) : (
              <>
                <rect x={8} y={14} width={44} height={58} rx={11} transform="rotate(-10 30 43)" />
                <rect x={66} y={14} width={44} height={58} rx={11} transform="rotate(10 88 43)" />
                <rect data-front x={36} y={8} width={48} height={64} rx={12} />
                <path d="m50 40 8 8 14-16" />
              </>
            )}
          </svg>
        ) : look === "skill" && place.skill ? <SkillDrawing skill={place.skill} /> : <Icon size={iconSize.lg} aria-hidden="true" />}
        <span>{place[lang]}</span>
      </SurfaceButton>
      {look === "lead" && place.href === "/flashcards" && (
        <TooltipButton className={m.create} style={tint(place.tone)} tooltip={lang === "fr" ? "Créer une activité" : "Make an activity"} aria-label={lang === "fr" ? "Créer une activité" : "Make an activity"} onClick={() => openCreator("activity")}>
          <AddIcon size={iconSize.lg} aria-hidden="true" />
        </TooltipButton>
      )}
    </li>
  );
}

/** The menu's whole content, the same in the full panel and in the compact grid. */
function Places({ lang, mark }: { lang: HelpLang; mark: Mark }) {
  const x = (fr: string, en: string) => (lang === "fr" ? fr : en);
  return (
    <>
      <ul className={m.doors}>
        <Item place={HOME} lang={lang} look="door" mark={mark} />
        {CORE.map((place) => (
          <Item key={place.href} place={place} lang={lang} look="lead" mark={mark} />
        ))}
      </ul>
      <h3>{x("Compétences", "Skills")}</h3>
      <ul className={m.twos} data-menu-group={mark === "data-menu-row" ? "" : undefined}>
        {SKILLS.map((place) => (
          <Item key={place.href} place={place} lang={lang} look="row" mark={mark} />
        ))}
      </ul>
      <h3>{x("Explorer", "Explore")}</h3>
      <ul className={m.rows}>
        {EXPLORE.map((place) => (
          <Item key={place.href} place={place} lang={lang} look="row" mark={mark} />
        ))}
      </ul>
      <h3>{x("À vous", "Yours")}</h3>
      <ul className={m.rows}>
        {[...YOURS, HELP].map((place) => (
          <Item key={place.href} place={place} lang={lang} look="row" mark={mark} />
        ))}
      </ul>
    </>
  );
}

/** Folds on a press elsewhere, on Escape, and follows the guided tour. */
function useFold() {
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLElement>(null);
  useEffect(() => {
    const fromTour = (event: Event) => setOpen(Boolean((event as CustomEvent<{ open?: boolean }>).detail?.open));
    window.addEventListener(TOUR_MENU_EVENT, fromTour);
    return () => window.removeEventListener(TOUR_MENU_EVENT, fromTour);
  }, []);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Element && !host.current?.contains(event.target) && !event.target.closest("[popover]")) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return { open, setOpen, host };
}

function Full({ lang }: { lang: HelpLang }) {
  return (
    <aside className={m.full} aria-label={lang === "fr" ? "Navigation principale" : "Main menu"}>
      <SurfaceButton href="/" className={`${m.logo} menu-logo`} aria-label="FrenchPace">
        <Brand variant="logo" size="md" />
      </SurfaceButton>
      <nav>
        <Places lang={lang} mark="data-menu-row" />
      </nav>
    </aside>
  );
}

/** Compact, first way: one circle; pressed, the whole menu opens from it, every place with its name. */
function Grid({ lang }: { lang: HelpLang }) {
  const { open, setOpen, host } = useFold();
  const x = (fr: string, en: string) => (lang === "fr" ? fr : en);
  return (
    <aside ref={host} className={m.grid} aria-label={x("Navigation principale", "Main menu")}>
      <TooltipButton className={m.circle} tooltip={open ? x("Fermer le menu", "Close the menu") : x("Ouvrir le menu", "Open the menu")} aria-label={open ? x("Fermer le menu", "Close the menu") : x("Ouvrir le menu", "Open the menu")} aria-expanded={open} data-menu-circle onClick={() => setOpen(!open)}>
        {open ? <CloseIcon size={iconSize.lg} aria-hidden="true" /> : <Brand variant="initial" size="md" />}
      </TooltipButton>
      {open && (
        <nav className={m.sheet}>
          <Places lang={lang} mark="data-menu-drop" />
        </nav>
      )}
    </aside>
  );
}

const GROUPS = [
  { id: "skills", fr: "Compétences", en: "Skills", Icon: WordIcon, tone: "var(--skill-listening)", places: SKILLS },
  { id: "explore", fr: "Explorer", en: "Explore", Icon: ExploreIcon, tone: RED, places: EXPLORE },
  { id: "yours", fr: "À vous", en: "Yours", Icon: ProfileIcon, tone: BLUE, places: YOURS },
];

/**
 * Compact, second way: a slim rail that is always there, each mark with its name. Four go straight
 * to their place; three open a second column beside the rail, and the page moves over to make room,
 * so nothing is ever hidden. It closes on the same mark, on a choice, on Escape or on the page.
 */
function Rail({ lang, onOpen }: { lang: HelpLang; onOpen: (open: boolean) => void }) {
  const { open, setOpen, host } = useFold();
  const [group, setGroup] = useState("skills");
  const x = (fr: string, en: string) => (lang === "fr" ? fr : en);
  useEffect(() => onOpen(open), [open, onOpen]);
  const shown = open ? GROUPS.find((item) => item.id === group) : undefined;
  return (
    <aside ref={host} className={m.rail} aria-label={x("Navigation principale", "Main menu")}>
      <nav className={m.strip}>
        <SurfaceButton href="/" className={m.initial} aria-label={x("FrenchPace, accueil", "FrenchPace, home")} data-menu-circle>
          <Brand variant="initial" size="md" />
        </SurfaceButton>
        <ul>
          {[HOME, ...CORE].map((place, index) => {
            const Icon = place.href === "/" ? HomeIcon : iconOf(place);
            return (
              <li key={place.href} data-core={index > 0 || undefined}>
                <SurfaceButton href={place.href} style={tint(place.tone)} data-menu-drop={place.href}>
                  <Icon size={iconSize.lg} aria-hidden="true" />
                  <small>{place[lang]}</small>
                </SurfaceButton>
              </li>
            );
          })}
          {GROUPS.map(({ id, fr, en, Icon, tone, places }) => (
            <li key={id}>
              <SurfaceButton
                style={tint(tone)}
                aria-expanded={shown?.id === id}
                // The tour lights the group a place sits in.
                data-menu-drop={places[0].href}
                onClick={() => {
                  setOpen(shown?.id !== id);
                  setGroup(id);
                }}
              >
                <Icon size={iconSize.lg} aria-hidden="true" />
                <small>{x(fr, en)}</small>
              </SurfaceButton>
            </li>
          ))}
          <li>
            <SurfaceButton href="/design/aide" style={tint(HELP.tone)} aria-current="page" data-menu-drop={HELP.href}>
              <GuideIcon size={iconSize.lg} aria-hidden="true" />
              <small>{HELP[lang]}</small>
            </SurfaceButton>
          </li>
        </ul>
      </nav>
      {shown && (
        <div className={m.flyout}>
          <h3>{x(shown.fr, shown.en)}</h3>
          <ul key={shown.id} className={`${shown.id === "skills" ? m.pairs : m.rows} ${m.fresh}`}>
            {shown.places.map((place) => (
              <Item key={place.href} place={place} lang={lang} look={shown.id === "skills" ? "skill" : "row"} mark="data-menu-row" />
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}

/** A phone has room for the circle only, whatever was chosen for a computer. */
export function useMenuKind(chosen: MenuKind): MenuKind {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 780px)");
    const read = () => setPhone(media.matches);
    read();
    media.addEventListener("change", read);
    return () => media.removeEventListener("change", read);
  }, []);
  return phone ? "grid" : chosen;
}

export default function Menu({ kind, lang, onOpen }: { kind: MenuKind; lang: HelpLang; /** The rail's second column is open: the page makes room. */ onOpen: (open: boolean) => void }) {
  if (kind === "full") return <Full lang={lang} />;
  if (kind === "rail") return <Rail lang={lang} onOpen={onOpen} />;
  return <Grid lang={lang} />;
}
