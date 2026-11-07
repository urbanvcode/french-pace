"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  CalendarCheck,
  ChevronDown,
  GraduationCap,
  LayoutDashboard,
  Library,
  Menu,
  MessageCircleMore,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import Brand from "@/components/ui/Brand";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import { AnalyseIcon, NewsIcon, RevisionIcon, TutorNavIcon, WordIcon, iconSize } from "@/components/ui/icons";
import LiquidGlass from "@/components/ui/LiquidGlass";
import { skillIcons } from "@/components/ui/skill-icons";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { skillColors, skills, type SkillId } from "@/lib/skill-appearance";
import s from "./sidebar.module.css";

export type Direction = "a" | "b" | "c";
type Icon = React.ComponentType<{ size?: number | string }>;
type Item = { id: string; href: string; name: string; icon: Icon; colour: string; skill?: SkillId };
export type SamplePage = string;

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

const groups = [
  { id: "learn", name: "Apprendre", icon: GraduationCap, items: learn },
  { id: "competences", name: "Compétences", icon: WordIcon, items: competences },
  { id: "own", name: "Votre espace", icon: Library, items: own },
];

/** Which real page sits behind the menu: the home, or a competence's own wash. */
const frameFor = (item: Item) => (item.skill ? `/design/wash?skill=${item.skill}` : "/");

/** What the real page in the frame gives up: its own menu and shelf, as the sample stands in for them. */
const FRAME_CSS = `
#app-sidebar, .sidebar-reopen, .sidebar-edge-close, .sidebar-scrim, [data-floating-layer], [data-shelf] { display: none !important; }
@media (min-width: 781px) {
  html body:has(.sidebar-glass) .main, html body .main { margin-left: var(--sample-gutter) !important; }
  html[data-sidebar-hidden="true"] .main > .topbar { padding-left: calc(var(--space-7) + var(--space-5)); }
}
@media (max-width: 780px) { html body .main { padding-bottom: var(--sample-foot, 0px); } }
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
function ActivePill({ host, active, glass }: { host: React.RefObject<HTMLElement | null>; active: Item; glass: boolean }) {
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
  return glass ? (
    <LiquidGlass overReading carriesText className={s.pill} style={style} aria-hidden="true" />
  ) : (
    <span className={s.pill} style={style} aria-hidden="true" />
  );
}

/** The rows of A and B: one list, the one foldable group, and the current row's moving pill. */
function RowList({ active, onPick, glass }: { active: Item; onPick: (item: Item) => void; glass: boolean }) {
  const list = useRef<HTMLElement>(null);
  const inCompetences = competences.some((item) => item.id === active.id);
  const [open, setOpen] = useState(inCompetences);
  useEffect(() => {
    if (inCompetences) setOpen(true);
  }, [inCompetences]);
  return (
    <nav ref={list} className={s.list} aria-label="Parcourir FrenchPrep">
      <ActivePill host={list} active={active} glass={glass} />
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
  );
}

function ListMenu({
  direction,
  active,
  onPick,
  onCollapse,
  phone,
  onClose,
}: {
  direction: "a" | "b";
  active: Item;
  onPick: (item: Item) => void;
  onCollapse: () => void;
  phone: boolean;
  onClose: () => void;
}) {
  // Over a phone's reading text every menu is frost; on a computer only A is a panel, and B is nothing.
  const material = phone ? "material-frost" : direction === "a" ? "material-panel" : "";
  return (
    <aside className={`${s.menu} ${material} ${phone ? "motion-fade-in" : ""}`} data-menu={direction} aria-label="Navigation principale">
      <header className={s.head}>
        <Brand variant="logo" size="md" />
        <ControlButton
          variant="icon"
          tooltip={phone ? "Fermer la navigation" : "Masquer la navigation"}
          onClick={phone ? onClose : onCollapse}
        >
          <PanelLeftClose size={iconSize.md} />
        </ControlButton>
      </header>
      <RowList active={active} onPick={onPick} glass={direction === "b"} />
    </aside>
  );
}

/** B, folded: the same marks standing on the wash, one column, nothing round them. */
function BareColumn({ active, onPick, onOpen }: { active: Item; onPick: (item: Item) => void; onOpen: () => void }) {
  return (
    <aside className={s.column} aria-label="Navigation principale">
      <ControlButton variant="icon" tooltip="Afficher la navigation" onClick={onOpen}>
        <PanelLeftOpen size={iconSize.md} />
      </ControlButton>
      {[...everything].map((item) => {
        const Glyph = item.icon;
        return (
          <ControlButton
            key={item.id}
            variant="icon"
            tooltip={item.name}
            className={s.columnMark}
            style={rowStyle(item)}
            data-active={active.id === item.id || undefined}
            onClick={() => onPick(item)}
          >
            <Glyph size={iconSize.md} />
          </ControlButton>
        );
      })}
    </aside>
  );
}

/** C: four places in a slim rail; each group opens beside it, or above the dock on a phone. */
function Rail({
  active,
  onPick,
  phone,
  initiallyOpen,
}: {
  active: Item;
  onPick: (item: Item) => void;
  phone: boolean;
  initiallyOpen: boolean;
}) {
  const [group, setGroup] = useState<string | null>(initiallyOpen ? "learn" : null);
  const closing = useRef<number | undefined>(undefined);
  const shown = groups.find((one) => one.id === group);
  useEffect(() => {
    if (initiallyOpen) setGroup("learn");
  }, [initiallyOpen]);
  useEffect(() => {
    if (!group) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setGroup(null);
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [group]);
  const keep = () => window.clearTimeout(closing.current);
  const leave = () => {
    if (phone) return;
    keep();
    closing.current = window.setTimeout(() => setGroup(null), 240);
  };
  const place = (id: string, name: string, Glyph: Icon, colour: string | null, onPress: () => void, onEnter?: () => void) => (
    <SurfaceButton
      key={id}
      className={s.railPlace}
      style={colour ? ({ "--row": colour } as CSSProperties) : undefined}
      data-active={colour ? true : undefined}
      data-open={group === id || undefined}
      aria-expanded={id === "home" ? undefined : group === id}
      onClick={onPress}
      onPointerEnter={onEnter}
    >
      <span key={String(Boolean(colour))} className={colour ? "motion-mark" : ""}>
        <Glyph size={iconSize.lg} />
      </span>
      <span className={s.railName}>{name}</span>
    </SurfaceButton>
  );
  return (
    <div onPointerLeave={leave} onPointerEnter={keep}>
      <aside className={`${s.rail} ${phone ? "material-liquid" : "material-panel"}`} aria-label="Navigation principale">
        {!phone && <Brand variant="mark" size="md" />}
        <nav className={s.railPlaces} aria-label="Parcourir FrenchPrep">
          {place("home", home.name, home.icon, active.id === "home" ? home.colour : null, () => {
            setGroup(null);
            onPick(home);
          })}
          {groups.map((one) =>
            place(
              one.id,
              one.name,
              one.icon,
              one.items.some((item) => item.id === active.id) ? active.colour : null,
              // On a computer the pointer has already opened it, so a click mustn't shut it again.
              () => setGroup((now) => (phone && now === one.id ? null : one.id)),
              phone ? undefined : () => setGroup(one.id),
            ),
          )}
        </nav>
      </aside>
      {shown && (
        <>
          {phone && <div className={`sidebar-scrim ${s.scrim}`} onClick={() => setGroup(null)} />}
          <section key={shown.id} className={`${s.flyout} material-panel motion-fade-in`} aria-label={shown.name}>
            <h2 className={s.flyoutTitle}>{shown.name}</h2>
            {shown.items.map((item) => (
              <Row
                key={item.id}
                item={item}
                active={active.id === item.id}
                onPick={(picked) => {
                  setGroup(null);
                  onPick(picked);
                }}
              />
            ))}
          </section>
        </>
      )}
    </div>
  );
}

const GUTTERS: Record<Direction, string> = {
  a: "calc(var(--shelf-menu-w) + var(--space-7))",
  b: "calc(var(--shelf-menu-w) + var(--space-5))",
  c: "var(--sample-rail-gutter)",
};

export default function SidebarSample({
  direction,
  initialPage,
  initiallyCollapsed,
  initiallyOpen,
  bare,
}: {
  direction: Direction;
  initialPage: SamplePage;
  initiallyCollapsed: boolean;
  initiallyOpen: boolean;
  bare: boolean;
}) {
  const phone = usePhone();
  const [active, setActive] = useState<Item>(everything.find((item) => item.id === initialPage) ?? home);
  const [collapsed, setCollapsed] = useState(initiallyCollapsed);
  const [phoneOpen, setPhoneOpen] = useState(initiallyOpen);
  const frame = useRef<HTMLIFrameElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  // The real shelf goes where a folded menu sends it: for C, always.
  const folded = direction === "c" || collapsed;
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.sidebarSample = direction;
    // C always, and B when folded: the real shelf stands up as a column under the marks.
    if (direction === "c" || (direction === "b" && collapsed)) root.dataset.sidebarSampleColumn = direction;
    else delete root.dataset.sidebarSampleColumn;
    const force = () => {
      const want = String(folded);
      if (root.dataset.sidebarHidden !== want) root.dataset.sidebarHidden = want;
    };
    force();
    const watch = new MutationObserver(force);
    watch.observe(root, { attributes: true, attributeFilter: ["data-sidebar-hidden"] });
    return () => {
      watch.disconnect();
      delete root.dataset.sidebarSample;
      delete root.dataset.sidebarSampleColumn;
    };
  }, [direction, folded, collapsed]);

  const gutter = direction === "b" && collapsed ? "var(--sample-column-gutter)" : collapsed ? "0px" : GUTTERS[direction];

  // The page in the frame keeps its own wash, panels and theme; only its menu and shelf step aside.
  const dress = () => {
    const doc = frame.current?.contentDocument;
    if (!doc?.head) return;
    if (!doc.getElementById("sidebar-sample-dress")) {
      const style = doc.createElement("style");
      style.id = "sidebar-sample-dress";
      style.textContent = FRAME_CSS;
      doc.head.append(style);
    }
    const root = doc.documentElement;
    root.style.setProperty("--sample-gutter", gutter === "0px" ? "0px" : measure(gutter));
    root.style.setProperty("--sample-foot", direction === "c" ? "var(--space-7)" : "0px");
  };
  const measure = (value: string) => {
    const probe = stage.current;
    if (!probe) return value;
    probe.style.setProperty("--sample-probe", value);
    const box = document.createElement("div");
    box.style.width = "var(--sample-probe)";
    probe.append(box);
    const width = box.getBoundingClientRect().width;
    box.remove();
    return `${width}px`;
  };
  useEffect(dress);

  const pick = (item: Item) => {
    setActive(item);
    if (phone) setPhoneOpen(false);
  };

  let menu: ReactNode = null;
  if (direction === "c") {
    menu = <Rail active={active} onPick={pick} phone={phone} initiallyOpen={initiallyOpen} />;
  } else if (phone) {
    menu = phoneOpen ? (
      <>
        <div className={`sidebar-scrim ${s.scrim}`} onClick={() => setPhoneOpen(false)} />
        <ListMenu direction={direction} active={active} onPick={pick} onCollapse={() => {}} phone onClose={() => setPhoneOpen(false)} />
      </>
    ) : (
      <span className={s.phoneOpener}>
        <ControlButton variant="icon" size="row" tooltip="Afficher la navigation" onClick={() => setPhoneOpen(true)}>
          <Menu size={iconSize.md} />
        </ControlButton>
      </span>
    );
  } else if (collapsed) {
    menu =
      direction === "b" ? (
        <BareColumn active={active} onPick={pick} onOpen={() => setCollapsed(false)} />
      ) : (
        <span className={s.opener}>
          <ControlButton variant="icon" size="row" tooltip="Afficher la navigation" onClick={() => setCollapsed(false)}>
            <PanelLeftOpen size={iconSize.md} />
          </ControlButton>
        </span>
      );
  } else {
    menu = (
      <ListMenu direction={direction} active={active} onPick={pick} onCollapse={() => setCollapsed(true)} phone={false} onClose={() => {}} />
    );
  }

  return (
    <div ref={stage} className={s.stage} data-sidebar-stage data-d={direction}>
      <iframe ref={frame} className={s.frame} src={frameFor(active)} title="La page derrière le menu" onLoad={dress} />
      {menu}
      {!bare && (
        <ControlGroup className={s.switcher} aria-label="Directions">
          {(["a", "b", "c"] as const).map((one) => (
            <ControlLink
              key={one}
              href={`/design/sidebar?d=${one}`}
              size="row"
              variant={one === direction ? "primary" : "quiet"}
              icon={<LayoutDashboard size={iconSize.sm} />}
            >
              {{ a: "A · Le panneau", b: "B · Sur le voile", c: "C · Le rail" }[one]}
            </ControlLink>
          ))}
        </ControlGroup>
      )}
    </div>
  );
}
