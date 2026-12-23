// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import Brand from "@/components/ui/Brand";
import SkillDrawing from "@/components/ui/SkillDrawing";
import SurfaceButton from "@/components/ui/SurfaceButton";
import ControlButton from "@/components/ui/ControlButton";
import LiquidGlass from "@/components/ui/LiquidGlass";
import TooltipButton from "@/components/ui/TooltipButton";
import { AddIcon, CloseIcon, ExploreIcon, GuideIcon, HomeIcon, ProfileIcon, WordIcon, iconSize } from "@/components/ui/icons";
import { PLACE_ICONS } from "@/components/help/space-icons";
import { openCreator } from "@/components/create/events";
import { TOUR_MENU_EVENT } from "@/lib/onboarding";
import { skillColors, skills, type SkillId } from "@/lib/skill-appearance";
import { UPDATE_WAITS } from "@/lib/notifications";
import { MENU_NARROW, MENU_PHONE, readMenuKind, subscribeMenuLayout, type MenuKind } from "@/lib/menu-layout";
import "./Navbar.css";
import m from "./Navbar.module.css";

type Place = { href: string; name: string; tone: string; skill?: SkillId };
const BLUE = "var(--tint-flag-a)";
const RED = "var(--tint-flag-b)";
const skill = (id: SkillId, href: string): Place => ({ href, name: skills[id].shortLabel, tone: skillColors[id], skill: id });

/**
 * Home, then the two the app is built around: the planner and its activities. The skills'
 * own spaces are a supplement, another way to learn, so they come after and stay quiet. Making an
 * activity of your own belongs to Activités, so its button is there and nowhere else.
 */
const HOME: Place = { href: "/", name: "Accueil", tone: BLUE };
const CORE: Place[] = [
  { href: "/schedule", name: "Planifier", tone: RED },
  { href: "/flashcards", name: "Activités", tone: BLUE },
];
const SKILLS: Place[] = [skill("listening", "/listening"), skill("speaking", "/speaking"), skill("reading", "/reading"), skill("writing", "/writing"), skill("vocabulary", "/vocabulary"), skill("grammar", "/grammar")];
const EXPLORE: Place[] = [
  { href: "/easy-news", name: "Actualités faciles", tone: RED },
  { href: "/daily-french", name: "Daily French", tone: BLUE },
  { href: "/text-analysis", name: "Analyse de texte", tone: RED },
  { href: "/tutor", name: "Tuteur IA", tone: BLUE },
];
const YOURS: Place[] = [
  { href: "/progress", name: "Mes progrès", tone: BLUE },
  { href: "/serie", name: "Ma série", tone: RED },
  { href: "/mes-erreurs", name: "Mes erreurs", tone: BLUE },
  { href: "/lessons", name: "Mes leçons", tone: RED },
];
const HELP: Place = { href: "/aide", name: "Aide", tone: BLUE };
const isCurrent = (place: Place, path: string) => (place.href === "/" ? path === "/" : path === place.href || path.startsWith(`${place.href}/`));

const tint = (tone: string) => ({ "--tone": tone }) as CSSProperties;
const iconOf = (place: Place) => PLACE_ICONS[place.href === "/serie" ? "serie" : place.href] ?? GuideIcon;

type Mark = "data-menu-row" | "data-menu-drop";
type Look = "lead" | "door" | "skill" | "row";
type Seen = { path: string; mark: Mark; /** A newer version waits: Aide says so. */ update: boolean };

const Picture = ({ planner }: { planner: boolean }) => (
  <svg className={m.cards} viewBox="0 0 120 80" aria-hidden="true">
    {planner ? (
      [2, 1, 2, 0, -1].flatMap((done, day) => [0, 1, 2].map((row) => <circle key={`${day}${row}`} data-front={row >= 2 - done || undefined} cx={12 + day * 24} cy={14 + row * 26} r={9} />))
    ) : (
      <>
        <rect x={8} y={14} width={44} height={58} rx={11} transform="rotate(-10 30 43)" />
        <rect x={66} y={14} width={44} height={58} rx={11} transform="rotate(10 88 43)" />
        <rect data-front x={36} y={8} width={48} height={64} rx={12} />
        <path d="m50 40 8 8 14-16" />
      </>
    )}
  </svg>
);

const UpdateDot = () => (
  <em className={m.dot} data-update-waits>
    <span className="visually-hidden-text">, une mise à jour vous attend</span>
  </em>
);

function Item({ place, look, path, mark, update }: Seen & { place: Place; look: Look }) {
  const Icon = iconOf(place);
  return (
    <li>
      <SurfaceButton href={place.href} className={m[look]} style={tint(place.tone)} aria-current={isCurrent(place, path) ? "page" : undefined} {...{ [mark]: place.href }}>
        {look === "lead" ? <Picture planner={place.href === "/schedule"} /> : look === "skill" && place.skill ? <SkillDrawing skill={place.skill} /> : <Icon size={iconSize.lg} aria-hidden="true" />}
        <span>{place.name}</span>
        {update && place === HELP && <UpdateDot />}
      </SurfaceButton>
      {look === "lead" && place.href === "/flashcards" && (
        <TooltipButton className={m.create} style={tint(place.tone)} tooltip="Créer une activité" aria-label="Créer une activité" onClick={() => openCreator("activity")} data-menu-create>
          <AddIcon size={iconSize.lg} aria-hidden="true" />
        </TooltipButton>
      )}
    </li>
  );
}

/** The menu's whole content, the same in the full panel and in the grid. */
function Places(seen: Seen) {
  const items = (places: Place[], look: Look = "row") => places.map((place) => <Item key={place.href} place={place} look={look} {...seen} />);
  return (
    <>
      <ul className={m.doors}>
        {items([HOME], "door")}
        {items(CORE, "lead")}
      </ul>
      <h2>Compétences</h2>
      <ul className={m.twos} data-menu-skills>
        {items(SKILLS)}
      </ul>
      <h2>Explorer</h2>
      <ul className={m.rows}>{items(EXPLORE)}</ul>
      <h2>À vous</h2>
      <ul className={m.rows}>{items([...YOURS, HELP])}</ul>
    </>
  );
}

type TourAsks = { open?: boolean; place?: string };
/** Folds on a press elsewhere, on Escape and on a change of page, and follows the guided tour. */
function useFold(path: string, onTour?: (place: string) => boolean) {
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLElement>(null);
  const tour = useRef(onTour);
  tour.current = onTour;
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    const fromTour = (event: Event) => {
      const { open = false, place = "" } = (event as CustomEvent<TourAsks>).detail ?? {};
      setOpen(open && (tour.current?.(place) ?? true));
    };
    window.addEventListener(TOUR_MENU_EVENT, fromTour);
    return () => window.removeEventListener(TOUR_MENU_EVENT, fromTour);
  }, []);
  useEffect(() => {
    if (!open) return;
    // On the click, not the press: the page moves back when the rail folds, and what was pressed must still be there.
    const outside = (event: MouseEvent) => {
      if (event.target instanceof Element && !host.current?.contains(event.target) && !event.target.closest("[popover]")) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (host.current?.contains(document.activeElement)) host.current.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus();
      setOpen(false);
    };
    document.addEventListener("click", outside, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("click", outside, true);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return { open, setOpen, host };
}

type Shared = { path: string; update: boolean };

function Full({ showing, ...shared }: Shared & { showing: boolean }) {
  return (
    <aside id="app-sidebar" className={m.full} aria-label="Navigation principale" data-app-menu="full">
      <SurfaceButton href="/" className={`${m.logo} menu-logo`} aria-label="FrenchPace, accueil">
        <Brand variant="logo" size="md" reveal active={showing} />
      </SurfaceButton>
      <nav aria-label="Parcourir FrenchPace">
        <Places {...shared} mark="data-menu-row" />
      </nav>
    </aside>
  );
}

/** One circle with FrenchPace's own mark; pressed, the whole menu opens from it, every place with its name. */
function Grid(shared: Shared) {
  const { open, setOpen, host } = useFold(shared.path);
  return (
    <aside ref={host} className={m.grid} aria-label="Navigation principale" data-app-menu="grid">
      <LiquidGlass guardReading className={m.glass} data-menu-glass>
        <ControlButton variant="icon" size="row" className={m.circle} tooltip={open ? "Fermer le menu" : "Ouvrir le menu"} aria-expanded={open} data-menu-circle onClick={() => setOpen(!open)}>
          {open ? <CloseIcon size={iconSize.md} aria-hidden="true" /> : <Brand variant="initial" size="md" />}
        </ControlButton>
      </LiquidGlass>
      {shared.update && !open && <UpdateDot />}
      {open && (
        <div className={m.sheet}>
          <nav aria-label="Parcourir FrenchPace">
            <Places {...shared} mark="data-menu-drop" />
          </nav>
        </div>
      )}
    </aside>
  );
}

const GROUPS = [
  { id: "skills", name: "Compétences", Icon: WordIcon, tone: skillColors.listening, places: SKILLS },
  { id: "explore", name: "Explorer", Icon: ExploreIcon, tone: RED, places: EXPLORE },
  { id: "yours", name: "À vous", Icon: ProfileIcon, tone: BLUE, places: YOURS },
];

/**
 * A slim rail that is always there, each mark with its name. Four go straight to their place; three
 * open a second column beside the rail, and the page moves over to make room, so nothing is ever
 * hidden. It closes on the same mark, on a choice, on Escape or on the page.
 */
function Rail({ path, update }: Shared) {
  const [group, setGroup] = useState("skills");
  const { open, setOpen, host } = useFold(path, (place) => {
    const holder = GROUPS.find((item) => item.places.some((one) => one.href === place));
    if (holder) setGroup(holder.id);
    return !!holder;
  });
  useEffect(() => {
    document.documentElement.toggleAttribute("data-menu-open", open);
    return () => document.documentElement.removeAttribute("data-menu-open");
  }, [open]);
  const shown = open ? GROUPS.find((item) => item.id === group) : undefined;
  const straight = (place: Place) => {
    const Icon = place === HOME ? HomeIcon : iconOf(place);
    return (
      <li key={place.href} data-core={CORE.includes(place) || undefined}>
        <SurfaceButton href={place.href} style={tint(place.tone)} aria-current={isCurrent(place, path) ? "page" : undefined} data-menu-row={place.href}>
          <Icon size={iconSize.lg} aria-hidden="true" />
          <small>{place.name}</small>
          {update && place === HELP && <UpdateDot />}
        </SurfaceButton>
      </li>
    );
  };
  return (
    <aside ref={host} className={m.rail} aria-label="Navigation principale" data-app-menu="rail">
      <nav className={m.strip} aria-label="Parcourir FrenchPace">
        <SurfaceButton href="/" className={m.initial} aria-label="FrenchPace, accueil">
          <Brand variant="initial" size="md" />
        </SurfaceButton>
        <ul>
          {[HOME, ...CORE].map(straight)}
          {GROUPS.map(({ id, name, Icon, tone, places }) => (
            <li key={id}>
              <SurfaceButton
                style={tint(tone)}
                aria-expanded={shown?.id === id}
                data-here={places.some((place) => isCurrent(place, path)) || undefined}
                data-menu-group={id}
                onClick={() => {
                  setOpen(shown?.id !== id);
                  setGroup(id);
                }}
              >
                <Icon size={iconSize.lg} aria-hidden="true" />
                <small>{name}</small>
              </SurfaceButton>
            </li>
          ))}
          {straight(HELP)}
        </ul>
      </nav>
      {shown && (
        <nav className={m.flyout} aria-label={shown.name}>
          <h2>{shown.name}</h2>
          <ul key={shown.id} className={`${shown.id === "skills" ? m.pairs : m.rows} ${m.fresh}`} data-menu-skills={shown.id === "skills" ? "" : undefined}>
            {shown.places.map((place) => (
              <Item key={place.href} place={place} look={shown.id === "skills" ? "skill" : "row"} path={path} mark="data-menu-row" update={update} />
            ))}
          </ul>
        </nav>
      )}
    </aside>
  );
}

/** The chosen menu; a phone has room for the circle only, and a small window folds the full one to it. */
export default function Navbar() {
  const path = usePathname();
  const [update, setUpdate] = useState(false);
  // The logo is written once a session, when it can be seen.
  const [showing, setShowing] = useState(false);
  useEffect(() => {
    const media = [MENU_PHONE, MENU_NARROW].map((query) => window.matchMedia(query));
    const read = () => {
      const chosen = readMenuKind();
      const kind: MenuKind = media[0].matches || (chosen === "full" && media[1].matches) ? "grid" : chosen;
      // The three are in the page and the stylesheet shows one, so nothing flashes on loading.
      document.documentElement.dataset.menu = kind;
      document.documentElement.dataset.sidebarHidden = String(kind === "grid");
      setShowing(kind === "full");
    };
    const waits = (event: Event) => setUpdate((event as CustomEvent<boolean>).detail);
    read();
    media.forEach((one) => one.addEventListener("change", read));
    window.addEventListener(UPDATE_WAITS, waits);
    const stop = subscribeMenuLayout(read);
    return () => {
      media.forEach((one) => one.removeEventListener("change", read));
      window.removeEventListener(UPDATE_WAITS, waits);
      stop();
    };
  }, []);
  return (
    <>
      <Full path={path} update={update} showing={showing} />
      <Grid path={path} update={update} />
      <Rail path={path} update={update} />
    </>
  );
}
