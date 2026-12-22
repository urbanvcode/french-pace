// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  CalendarCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  Library,
  MessageCircleMore,
} from "lucide-react";
import Brand from "@/components/ui/Brand";
import LiquidGlass from "@/components/ui/LiquidGlass";
import ControlButton from "@/components/ui/ControlButton";
import { AnalyseIcon, ChartIcon, CloseIcon, GuideIcon, NewsIcon, RevisionIcon, StreakIcon, TrainTaskIcon, TutorNavIcon, WordIcon, iconSize } from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { MENU_NARROW, readMenuCompact, subscribeMenuLayout } from "@/lib/menu-layout";
import { TOUR_MENU_EVENT } from "@/lib/onboarding";
import { skillColors, skills, type SkillId } from "@/lib/skill-appearance";
import "./Navbar.css";

type Item = { href: string; name: string; icon: React.ComponentType<{ size?: number | string }>; colour: string; skill?: SkillId };

/** A place with no one competence takes the flag's colours; a competence, its own. */
const FLAG_A = "var(--menu-flag-a)";
const FLAG_B = "var(--menu-flag-b)";

const skillItem = (skill: SkillId, href: string): Item => ({
  href,
  name: skills[skill].label,
  icon: skillIcons[skill],
  colour: skillColors[skill],
  skill,
});

const home: Item = { href: "/", name: "Tableau de bord", icon: LayoutDashboard, colour: FLAG_A };
const learn: Item[] = [
  { href: "/easy-news", name: "Actualités faciles", icon: NewsIcon, colour: FLAG_B },
  { href: "/tutor", name: "Tuteur IA", icon: TutorNavIcon, colour: FLAG_A },
  { href: "/daily-french", name: "Daily French", icon: MessageCircleMore, colour: FLAG_B },
  skillItem("vocabulary", "/vocabulary"),
  skillItem("grammar", "/grammar"),
  { href: "/text-analysis", name: "Analyse de texte", icon: AnalyseIcon, colour: FLAG_A },
];
const competences: Item[] = [
  skillItem("listening", "/listening"),
  skillItem("reading", "/reading"),
  skillItem("writing", "/writing"),
  skillItem("speaking", "/speaking"),
];
const own: Item[] = [
  { href: "/lessons", name: "Mes leçons", icon: Library, colour: FLAG_B },
  { href: "/flashcards", name: "Activités & révision", icon: RevisionIcon, colour: FLAG_A },
  { href: "/mes-erreurs", name: "Mes erreurs", icon: TrainTaskIcon, colour: FLAG_B },
  { href: "/schedule", name: "Planifier", icon: CalendarCheck, colour: FLAG_B },
  { href: "/serie", name: "Ma série", icon: StreakIcon, colour: FLAG_B },
  { href: "/progress", name: "Mes progrès", icon: ChartIcon, colour: FLAG_A },
  { href: "/aide", name: "Aide", icon: GuideIcon, colour: FLAG_B },
];
const everything = [home, ...learn, ...competences, ...own];

const isCurrent = (item: Item, path: string) =>
  item.href === "/" ? path === "/" : path === item.href || path.startsWith(`${item.href}/`);
const rowColour = (item: Item) => ({ "--row": item.colour }) as CSSProperties;

function Row({ item, path }: { item: Item; path: string }) {
  const Glyph = item.icon;
  const current = isCurrent(item, path);
  return (
    <SurfaceButton
      href={item.href}
      className="menu-row"
      style={rowColour(item)}
      data-menu-row={item.href}
      data-current={current || undefined}
      aria-current={current ? "page" : undefined}
    >
      <span key={String(current)} className={`menu-mark ${current ? "motion-mark" : ""}`}>
        <Glyph size={iconSize.md} />
      </span>
      <span className="menu-row-name">{item.name}</span>
    </SurfaceButton>
  );
}

/** One moving piece under the current row: it glides on a change of page and rests still. */
function CurrentPill({ host, path }: { host: React.RefObject<HTMLElement | null>; path: string }) {
  const current = everything.find((item) => isCurrent(item, path));
  const [box, setBox] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
  // A plain effect: the parent's ref isn't attached yet during a child's layout effect.
  useEffect(() => {
    const root = host.current;
    if (!root || !current) return setBox(null);
    const measure = () => {
      const row = root.querySelector<HTMLElement>(`[data-menu-row="${current.href}"]`);
      if (!row || row.closest("[inert]") || !row.offsetParent) return setBox(null);
      const a = row.getBoundingClientRect();
      const b = root.getBoundingClientRect();
      setBox({ top: a.top - b.top + root.scrollTop, left: a.left - b.left, width: a.width, height: a.height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    for (const child of root.children) observer.observe(child);
    return () => observer.disconnect();
  }, [host, current]);
  if (!box || !current) return null;
  return (
    <span
      className="menu-pill"
      aria-hidden="true"
      style={{
        ...rowColour(current),
        transform: `translate(${box.left}px, ${box.top}px)`,
        width: box.width,
        height: box.height,
      }}
    />
  );
}

/** The full menu: the home's own glass, one list, and the one group that folds. */
function FullMenu({ path, hidden, phone, ready }: { path: string; hidden: boolean; phone: boolean; ready: boolean }) {
  const list = useRef<HTMLElement>(null);
  const inCompetences = competences.some((item) => isCurrent(item, path));
  const [open, setOpen] = useState(inCompetences);
  useEffect(() => {
    if (inCompetences) setOpen(true);
  }, [inCompetences]);
  return (
    <aside
      id="app-sidebar"
      // Over a phone's reading text it is frost; on a computer it is the same panel as the page's.
      className={`app-menu ${phone ? "material-frost" : "material-panel"}`}
      aria-label="Navigation principale"
      aria-hidden={hidden}
      inert={hidden}
    >
      <header className="app-menu-head">
        <SurfaceButton href="/" className="menu-logo" aria-label="FrenchPace, accueil">
          <Brand variant="logo" size="md" reveal active={ready && !hidden} />
        </SurfaceButton>
      </header>
      <nav ref={list} className="app-menu-list" aria-label="Parcourir FrenchPace">
        <CurrentPill host={list} path={path} />
        <Row item={home} path={path} />
        <p className="menu-label">Apprendre</p>
        {learn.map((item) => (
          <Row key={item.href} item={item} path={path} />
        ))}
        <SurfaceButton className="menu-row" data-menu-group aria-expanded={open} onClick={() => setOpen((now) => !now)}>
          <span className="menu-mark">
            <WordIcon size={iconSize.md} />
          </span>
          <span className="menu-row-name">Compétences</span>
          <ChevronDown className="menu-chevron" size={iconSize.sm} data-open={open || undefined} />
        </SurfaceButton>
        <div className="menu-reveal" data-open={open || undefined} inert={!open}>
          <div className="menu-reveal-inner" aria-label="Compétences">
            {competences.map((item) => (
              <Row key={item.href} item={item} path={path} />
            ))}
          </div>
        </div>
        <p className="menu-label">Votre espace</p>
        {own.map((item) => (
          <Row key={item.href} item={item} path={path} />
        ))}
      </nav>
    </aside>
  );
}

/**
 * The compact menu: one circle in the corner with FrenchPace's own mark. Pressed, the icons come down
 * out of it one after another and go back up the same way. Hovering or focusing one slides its name
 * out beside it. On a computer only: a phone has its drawer.
 */
function CompactMenu({ path, active }: { path: string; active: boolean }) {
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLElement>(null);
  useEffect(() => setOpen(false), [path, active]);
  // The guided tour opens the circle to show each place, and folds it at the end.
  useEffect(() => {
    const fromTour = (event: Event) => setOpen(Boolean((event as CustomEvent<{ open?: boolean }>).detail?.open));
    window.addEventListener(TOUR_MENU_EVENT, fromTour);
    return () => window.removeEventListener(TOUR_MENU_EVENT, fromTour);
  }, []);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      // A press on the tour's card belongs to the tour, not outside the menu.
      if (event.target instanceof Element && event.target.closest("[data-tour-layer]")) return;
      if (event.target instanceof Node && !host.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <aside ref={host} className="compact-menu" data-open={open || undefined} aria-label="Navigation principale" inert={!active}>
      {/* Liquid glass with the logo's initial: the user kept it over a tint (icons pass, 11 Nov). */}
      <LiquidGlass guardReading className="compact-glass" data-menu-glass>
        <ControlButton
          variant="icon"
          size="row"
          className="compact-circle"
          tooltip={open ? "Fermer le menu" : "Ouvrir le menu"}
          aria-expanded={open}
          data-menu-circle
          onClick={() => setOpen((now) => !now)}
        >
          <span key={String(open)} className="compact-face motion-mark">
            {open ? <CloseIcon size={iconSize.md} /> : <Brand variant="initial" size="md" />}
          </span>
        </ControlButton>
      </LiquidGlass>
      <nav className="compact-drop" aria-label="Parcourir FrenchPace" inert={!open}>
        {everything.map((item, index) => {
          const Glyph = item.icon;
          const current = isCurrent(item, path);
          return (
            <SurfaceButton
              key={item.href}
              href={item.href}
              className="compact-item"
              style={{ ...rowColour(item), "--drop-order": index, "--drop-rest": everything.length - 1 - index } as CSSProperties}
              data-menu-drop={item.href}
              data-current={current || undefined}
              data-section-start={item === learn[0] || item === competences[0] || item === own[0] || undefined}
              aria-label={item.name}
              aria-current={current ? "page" : undefined}
              onClick={() => setOpen(false)}
            >
              <span className="compact-mark">
                <Glyph size={iconSize.md} />
              </span>
              <span className="compact-name material-frost" aria-hidden="true">
                {item.name}
              </span>
            </SurfaceButton>
          );
        })}
      </nav>
    </aside>
  );
}

const PHONE = "(max-width: 780px)";

export default function Navbar() {
  const path = usePathname();
  const [ready, setReady] = useState(false);
  const [phone, setPhone] = useState(false);
  const [chosenCompact, setChosenCompact] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const hideButton = useRef<HTMLButtonElement>(null);
  const showButton = useRef<HTMLButtonElement>(null);
  const edgeGesture = useRef<{ x: number; y: number } | null>(null);
  const compact = chosenCompact || narrow;
  const hidden = phone ? !drawerOpen : compact;

  useEffect(() => {
    const media = window.matchMedia(PHONE);
    const readPhone = () => {
      setPhone(media.matches);
      setDrawerOpen(false);
    };
    const narrowMedia = window.matchMedia(MENU_NARROW);
    const readNarrow = () => setNarrow(narrowMedia.matches);
    const readCompact = () => setChosenCompact(readMenuCompact());
    readPhone();
    readNarrow();
    readCompact();
    setReady(true);
    media.addEventListener("change", readPhone);
    narrowMedia.addEventListener("change", readNarrow);
    const stop = subscribeMenuLayout(readCompact);
    return () => {
      media.removeEventListener("change", readPhone);
      narrowMedia.removeEventListener("change", readNarrow);
      stop();
    };
  }, []);

  // Until the saved choice is read, what the inline script set before the first paint stands.
  useEffect(() => {
    if (ready) document.documentElement.dataset.sidebarHidden = String(hidden);
  }, [ready, hidden]);

  const setDrawer = (open: boolean) => {
    setDrawerOpen(open);
    requestAnimationFrame(() => (open ? hideButton : showButton).current?.focus());
  };

  useEffect(() => setDrawerOpen(false), [path]);
  useEffect(() => {
    if (!drawerOpen) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setDrawer(false);
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [drawerOpen]);

  return (
    <>
      {/* A phone's tabs on the screen's edge. On a computer full or compact is in Réglages, Apparence. */}
      <SurfaceButton
        ref={showButton}
        className="sidebar-reopen"
        aria-label="Afficher la barre latérale"
        title="Afficher la navigation — cliquez ou glissez vers la droite"
        aria-controls="app-sidebar"
        aria-expanded={drawerOpen}
        hidden={!phone || drawerOpen}
        onPointerDown={(event) => {
          edgeGesture.current = { x: event.clientX, y: event.clientY };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerUp={(event) => {
          const start = edgeGesture.current;
          edgeGesture.current = null;
          if (start && event.clientX - start.x > 40 && Math.abs(event.clientY - start.y) < 60) setDrawer(true);
        }}
        onPointerCancel={() => {
          edgeGesture.current = null;
        }}
        onClick={() => setDrawer(true)}
      >
        <span className="sidebar-edge-grip" aria-hidden="true">
          <ChevronRight size={iconSize.xs} />
        </span>
      </SurfaceButton>
      {phone && drawerOpen && (
        <SurfaceButton className="sidebar-scrim" aria-label="Fermer la navigation" onClick={() => setDrawer(false)} />
      )}
      <SurfaceButton
        ref={hideButton}
        className="sidebar-edge-close"
        aria-label="Masquer la barre latérale"
        title="Masquer la navigation"
        aria-controls="app-sidebar"
        aria-expanded={drawerOpen}
        hidden={!phone || !drawerOpen}
        onClick={() => setDrawer(false)}
      >
        <span className="sidebar-edge-grip" aria-hidden="true">
          <ChevronLeft size={iconSize.xs} />
        </span>
      </SurfaceButton>
      <FullMenu path={path} hidden={hidden} phone={phone} ready={ready} />
      <CompactMenu path={path} active={ready && !phone && compact} />
    </>
  );
}
