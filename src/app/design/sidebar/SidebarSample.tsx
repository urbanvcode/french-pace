"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignHorizontalJustifyStart,
  CalendarCheck,
  ChevronDown,
  LayoutDashboard,
  Library,
  MessageCircleMore,
} from "lucide-react";
import Brand from "@/components/ui/Brand";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import { AnalyseIcon, CloseIcon, NewsIcon, RevisionIcon, TutorNavIcon, WordIcon, iconSize } from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { skillColors, skills, type SkillId } from "@/lib/skill-appearance";
import s from "./sidebar.module.css";

type Icon = React.ComponentType<{ size?: number | string }>;
type Item = { id: string; href: string; name: string; icon: Icon; colour: string; skill?: SkillId };

const FLAG_BLUE = "var(--sample-flag-a)";
const FLAG_RED = "var(--sample-flag-b)";

const skillItem = (id: SkillId, href: string): Item => ({
  id,
  href,
  name: skills[id].label,
  icon: skillIcons[id],
  colour: skillColors[id],
  skill: id,
});

const home: Item = { id: "home", href: "/", name: "Tableau de bord", icon: LayoutDashboard, colour: FLAG_BLUE };
const learn: Item[] = [
  { id: "news", href: "/easy-news", name: "Actualités faciles", icon: NewsIcon, colour: FLAG_RED },
  { id: "tutor", href: "/tutor", name: "Tuteur IA", icon: TutorNavIcon, colour: FLAG_BLUE },
  { id: "daily", href: "/daily-french", name: "Daily French", icon: MessageCircleMore, colour: FLAG_RED },
  skillItem("vocabulary", "/vocabulary"),
  skillItem("grammar", "/grammar"),
  { id: "analysis", href: "/text-analysis", name: "Analyse de texte", icon: AnalyseIcon, colour: FLAG_BLUE },
];
const competences: Item[] = [
  skillItem("listening", "/listening"),
  skillItem("reading", "/reading"),
  skillItem("writing", "/writing"),
  skillItem("speaking", "/speaking"),
];
const own: Item[] = [
  { id: "lessons", href: "/lessons", name: "Mes leçons", icon: Library, colour: FLAG_RED },
  { id: "revision", href: "/flashcards", name: "Activités & révision", icon: RevisionIcon, colour: FLAG_BLUE },
  { id: "plan", href: "/schedule", name: "Planifier", icon: CalendarCheck, colour: FLAG_RED },
];
const everything = [home, ...learn, ...competences, ...own];

/** Which real page sits behind the menu: the home, or a competence's own wash. */
const frameFor = (item: Item) => (item.skill ? `/design/wash?skill=${item.skill}` : "/");

/** What the real page in the frame gives up: its own menu and shelf, as the sample stands in for them. */
const FRAME_CSS = `
#app-sidebar, .sidebar-reopen, .sidebar-edge-close, .sidebar-scrim, [data-floating-layer], [data-shelf] { display: none !important; }
@media (min-width: 781px) {
  html body:has(.sidebar-glass) .main, html body .main { margin-left: var(--sample-gutter) !important; padding-bottom: calc(var(--control-row-h) + var(--space-5)); }
  html[data-sidebar-hidden="true"] .main > .topbar { padding-left: var(--space-7) !important; }
}
`;

function usePhone() {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 780px)");
    const read = () => setPhone(media.matches);
    read();
    media.addEventListener("change", read);
    return () => media.removeEventListener("change", read);
  }, []);
  return phone;
}

/** The real menu's own state: its side tab is the real one, so full or compact is whatever it says. */
function useMenuHidden() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const tab = document.querySelector<HTMLElement>(".sidebar-reopen");
    if (!tab) return;
    const read = () => setHidden(!tab.hidden);
    read();
    const watch = new MutationObserver(read);
    watch.observe(tab, { attributes: true, attributeFilter: ["hidden"] });
    return () => watch.disconnect();
  }, []);
  return hidden;
}

/**
 * The shelf is a row at the foot of the window, never part of the menu. The real shelf goes there when
 * it believes the menu is hidden, so the sample keeps it believing that. The build makes this real.
 */
function useShelfAlwaysRow() {
  useEffect(() => {
    const root = document.documentElement;
    const force = () => {
      if (root.dataset.sidebarHidden !== "true") root.dataset.sidebarHidden = "true";
    };
    force();
    const watch = new MutationObserver(force);
    watch.observe(root, { attributes: true, attributeFilter: ["data-sidebar-hidden"] });
    return () => watch.disconnect();
  }, []);
}

type ShelfSide = "left" | "center" | "right";
const SHELF_SIDES: { side: ShelfSide; name: string; icon: Icon }[] = [
  { side: "left", name: "Gauche", icon: AlignHorizontalJustifyStart },
  { side: "center", name: "Centre", icon: AlignHorizontalJustifyCenter },
  { side: "right", name: "Droite", icon: AlignHorizontalJustifyEnd },
];
const SHELF_KEY = "frenchprep:sample-shelf-side";

function useShelfSide(initial?: string) {
  const [side, setSide] = useState<ShelfSide>("left");
  useEffect(() => {
    let saved: string | null = initial ?? null;
    try {
      saved ??= localStorage.getItem(SHELF_KEY);
    } catch {}
    if (saved === "center" || saved === "right" || saved === "left") setSide(saved);
  }, [initial]);
  const choose = (next: ShelfSide) => {
    setSide(next);
    try {
      localStorage.setItem(SHELF_KEY, next);
    } catch {}
  };
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.sampleShelf = side;
    return () => {
      delete root.dataset.sampleShelf;
    };
  }, [side]);
  return [side, choose] as const;
}

const rowStyle = (item: Item) => ({ "--row": item.colour }) as CSSProperties;

function Row({ item, active, onPick }: { item: Item; active: boolean; onPick: (item: Item) => void }) {
  const Glyph = item.icon;
  return (
    <SurfaceButton
      href={item.href}
      className={s.row}
      style={rowStyle(item)}
      data-row={item.id}
      data-skill={item.skill}
      data-active={active || undefined}
      aria-current={active ? "page" : undefined}
      onClick={(event) => {
        event.preventDefault();
        onPick(item);
      }}
    >
      <span key={String(active)} className={`${s.mark} ${active ? "motion-mark" : ""}`}>
        <Glyph size={iconSize.md} />
      </span>
      <span className={s.name}>{item.name}</span>
    </SurfaceButton>
  );
}

/** One moving piece under the current row: it glides on change and rests still. */
function ActivePill({ host, active }: { host: React.RefObject<HTMLElement | null>; active: Item }) {
  const [box, setBox] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
  // A plain effect: the parent's ref isn't attached yet during a child's layout effect.
  useEffect(() => {
    const root = host.current;
    if (!root) return;
    const measure = () => {
      const row = root.querySelector<HTMLElement>(`[data-row="${active.id}"]`);
      const shown = row && row.offsetParent && !row.closest("[inert]");
      if (!row || !shown) return setBox(null);
      const a = row.getBoundingClientRect();
      const b = root.getBoundingClientRect();
      setBox({ top: a.top - b.top + root.scrollTop, left: a.left - b.left, width: a.width, height: a.height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    for (const child of root.children) observer.observe(child);
    return () => observer.disconnect();
  }, [host, active.id]);
  if (!box) return null;
  const style = {
    ...rowStyle(active),
    transform: `translate(${box.left}px, ${box.top}px)`,
    width: box.width,
    height: box.height,
  } as CSSProperties;
  return <span className={s.pill} style={style} aria-hidden="true" />;
}

/** The full menu: the home's own glass, one list, and the one foldable group. */
function FullMenu({ active, onPick, phone }: { active: Item; onPick: (item: Item) => void; phone: boolean }) {
  const list = useRef<HTMLElement>(null);
  const inCompetences = competences.some((item) => item.id === active.id);
  const [open, setOpen] = useState(inCompetences);
  useEffect(() => {
    if (inCompetences) setOpen(true);
  }, [inCompetences]);
  // Over a phone's reading text it is frost; on a computer it is the same panel as the page's.
  return (
    <aside className={`${s.menu} ${phone ? "material-frost motion-fade-in" : "material-panel"}`} aria-label="Navigation principale">
      <header className={s.head}>
        <Brand variant="logo" size="md" />
      </header>
      <nav ref={list} className={s.list} aria-label="Parcourir FrenchPrep">
        <ActivePill host={list} active={active} />
        <Row item={home} active={active.id === home.id} onPick={onPick} />
        <p className={s.label}>Apprendre</p>
        {learn.map((item) => (
          <Row key={item.id} item={item} active={active.id === item.id} onPick={onPick} />
        ))}
        <SurfaceButton
          className={s.row}
          data-group
          aria-expanded={open}
          style={rowStyle({ ...home, colour: "var(--ink-muted)" })}
          onClick={() => setOpen((now) => !now)}
        >
          <span className={s.mark}>
            <WordIcon size={iconSize.md} />
          </span>
          <span className={s.name}>Compétences</span>
          <ChevronDown className={s.chevron} size={iconSize.sm} data-open={open || undefined} />
        </SurfaceButton>
        <div className={s.reveal} data-open={open || undefined} inert={!open}>
          <div className={s.revealInner}>
            {competences.map((item) => (
              <Row key={item.id} item={item} active={active.id === item.id} onPick={onPick} />
            ))}
          </div>
        </div>
        <p className={s.label}>Votre espace</p>
        {own.map((item) => (
          <Row key={item.id} item={item} active={active.id === item.id} onPick={onPick} />
        ))}
      </nav>
    </aside>
  );
}

/**
 * Compact: one circle in the corner. Pressed, the icons come down out of it one after another and go
 * back up the same way. Hovering or focusing one slides its name out beside it.
 */
function CompactMenu({ active, onPick, initiallyOpen }: { active: Item; onPick: (item: Item) => void; initiallyOpen: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  const host = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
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
    <aside ref={host} className={s.compact} data-open={open || undefined} aria-label="Navigation principale" style={rowStyle(active)}>
      <ControlButton
        variant="icon"
        size="row"
        className={s.circle}
        tooltip={open ? "Fermer le menu" : "Ouvrir le menu"}
        aria-expanded={open}
        data-menu-circle
        onClick={() => setOpen((now) => !now)}
      >
        <span key={String(open)} className={`${s.circleFace} motion-mark`}>
          {open ? <CloseIcon size={iconSize.md} /> : <Brand variant="mark" size="sm" />}
        </span>
      </ControlButton>
      <nav className={s.drop} aria-label="Parcourir FrenchPrep" inert={!open}>
        {everything.map((item, index) => {
          const Glyph = item.icon;
          return (
            <SurfaceButton
              key={item.id}
              href={item.href}
              className={s.dropItem}
              style={{ ...rowStyle(item), "--drop-order": index, "--drop-rest": everything.length - 1 - index } as CSSProperties}
              data-drop={item.id}
              data-active={active.id === item.id || undefined}
              data-section-start={item === learn[0] || item === competences[0] || item === own[0] || undefined}
              aria-label={item.name}
              aria-current={active.id === item.id ? "page" : undefined}
              onClick={(event) => {
                event.preventDefault();
                setOpen(false);
                onPick(item);
              }}
            >
              <span className={s.dropMark}>
                <Glyph size={iconSize.md} />
              </span>
              <span className={`${s.dropName} material-frost`} aria-hidden="true">
                {item.name}
              </span>
            </SurfaceButton>
          );
        })}
      </nav>
    </aside>
  );
}

export default function SidebarSample({
  initialPage,
  initiallyOpen,
  initialShelf,
}: {
  initialPage: string;
  initiallyOpen: boolean;
  initialShelf?: string;
}) {
  const phone = usePhone();
  const hidden = useMenuHidden();
  useShelfAlwaysRow();
  const [shelfSide, setShelfSide] = useShelfSide(initialShelf);
  const [active, setActive] = useState<Item>(everything.find((item) => item.id === initialPage) ?? home);
  const frame = useRef<HTMLIFrameElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.sidebarSample = "chosen";
    return () => {
      delete root.dataset.sidebarSample;
    };
  }, []);

  // The page in the frame keeps its own wash, panels and theme; only its menu and shelf step aside.
  const dress = () => {
    const doc = frame.current?.contentDocument;
    const probe = stage.current;
    if (!doc?.head || !probe) return;
    if (!doc.getElementById("sidebar-sample-dress")) {
      const style = doc.createElement("style");
      style.id = "sidebar-sample-dress";
      style.textContent = FRAME_CSS;
      doc.head.append(style);
    }
    const name = hidden ? "--sample-gutter-compact" : "--sample-gutter-full";
    const box = document.createElement("div");
    box.style.width = `var(${name})`;
    probe.append(box);
    doc.documentElement.style.setProperty("--sample-gutter", `${box.getBoundingClientRect().width}px`);
    box.remove();
  };
  useEffect(dress);

  // A phone keeps the drawer, opened and closed by the real tab, as today.
  const closeOnPhone = () => document.querySelector<HTMLElement>(".sidebar-edge-close")?.click();
  const pick = (item: Item) => {
    setActive(item);
    if (phone) closeOnPhone();
  };

  return (
    <div ref={stage} className={s.stage} data-sidebar-stage>
      <iframe ref={frame} className={s.frame} src={frameFor(active)} title="La page derrière le menu" onLoad={dress} />
      {phone ? (
        !hidden && (
          <>
            <div className={`sidebar-scrim ${s.scrim}`} onClick={closeOnPhone} />
            <FullMenu active={active} onPick={pick} phone />
          </>
        )
      ) : hidden ? (
        <CompactMenu active={active} onPick={pick} initiallyOpen={initiallyOpen} />
      ) : (
        <FullMenu active={active} onPick={pick} phone={false} />
      )}
      {!phone && (
        <div className={s.setting} data-shelf-setting>
          <span className={s.settingName}>Boutons en bas</span>
          <ControlGroup aria-label="Emplacement des boutons">
            {SHELF_SIDES.map(({ side, name, icon: Glyph }) => (
              <ControlButton
                key={side}
                size="row"
                variant={shelfSide === side ? "primary" : "quiet"}
                icon={<Glyph size={iconSize.sm} />}
                aria-pressed={shelfSide === side}
                onClick={() => setShelfSide(side)}
              >
                {name}
              </ControlButton>
            ))}
          </ControlGroup>
        </div>
      )}
    </div>
  );
}
