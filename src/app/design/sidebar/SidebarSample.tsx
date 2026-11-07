"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignHorizontalJustifyStart,
  CalendarCheck,
  PanelLeft,
  PanelLeftDashed,
  ChevronDown,
  LayoutDashboard,
  Library,
  MessageCircleMore,
} from "lucide-react";
import Brand from "@/components/ui/Brand";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import { AnalyseIcon, CloseIcon, ListenIcon, NewsIcon, RevisionIcon, SettingsIcon, TutorNavIcon, WordIcon, iconSize } from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { playFrenchAudio } from "@/lib/audioSettings";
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
  html[data-sample-compact] .main > .topbar { padding-left: calc(var(--space-7) + var(--space-6)) !important; }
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
 * FrenchPrep's own mark for the corner: the logo's first letter and the logo's flag dot, drawn from the
 * logo's own paths. Nothing like the tutor's glass bubble. The build gives it a place in Brand.
 */
function CornerMark() {
  return (
    <svg viewBox="0 -76 92 80" className={s.cornerMark} role="img" aria-label="FrenchPrep" data-corner-mark>
      <path fill="currentColor" d="M7.17 0V-72.73H53.76V-61.68H20.35V-41.94H50.57V-30.89H20.35V0Z" />
      <g transform="translate(46 -41.11) scale(0.6852)">
        <clipPath id="sample-corner-dot">
          <path d="M12 26A20 20 0 0 1 32 6h8a20 20 0 0 1 0 40H28L12 60Z" />
        </clipPath>
        <g clipPath="url(#sample-corner-dot)">
          <rect x="10" y="4" width="17.5333" height="58" fill="var(--flag-1)" />
          <rect x="27.3333" y="4" width="17.5333" height="58" fill="var(--flag-2)" />
          <rect x="44.6667" y="4" width="17.3333" height="58" fill="var(--flag-3)" />
        </g>
      </g>
    </svg>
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
    <aside ref={host} className={s.compact} data-open={open || undefined} aria-label="Navigation principale" >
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
          {open ? <CloseIcon size={iconSize.md} /> : <CornerMark />}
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

/** Real speech through the real player, with the free voice, so the sound card has something to hold. */
function tryTheSound() {
  void playFrenchAudio(
    "Bien que le télétravail séduise de nombreux salariés, beaucoup regrettent les échanges du quotidien. Les entreprises cherchent donc un équilibre entre la maison et le bureau.",
    {
      source: { title: "Essai du son", href: "/design/sidebar" },
      customSettings: { engine: "edge" },
    } as Parameters<typeof playFrenchAudio>[1],
  );
}

/**
 * Stands in for Réglages, Apparence, where the build puts these two choices. No tab on the menu's side:
 * this is the only way between full and compact on a computer, and it uses the real menu's own state.
 */
function SampleSettings({
  hidden,
  shelfSide,
  setShelfSide,
}: {
  hidden: boolean;
  shelfSide: ShelfSide;
  setShelfSide: (side: ShelfSide) => void;
}) {
  const [open, setOpen] = useState(false);
  const setCompact = (compact: boolean) => {
    if (compact === hidden) return;
    document.querySelector<HTMLElement>(compact ? ".sidebar-edge-close" : ".sidebar-reopen")?.click();
  };
  return (
    <div className={s.setting} data-sample-settings>
      <ControlButton variant="icon" size="row" tooltip="Réglages" aria-expanded={open} data-settings-button onClick={() => setOpen((now) => !now)}>
        <SettingsIcon size={iconSize.md} />
      </ControlButton>
      {open && (
        <section className={`${s.settingPanel} material-frost motion-enter`} aria-label="Réglages, Apparence">
          <h2 className={s.settingTitle}>Réglages · Apparence</h2>
          <span className={s.settingName}>Menu</span>
          <ControlGroup aria-label="Menu" data-menu-setting>
            <ControlButton size="row" variant={hidden ? "quiet" : "primary"} icon={<PanelLeft size={iconSize.sm} />} aria-pressed={!hidden} onClick={() => setCompact(false)}>
              Complet
            </ControlButton>
            <ControlButton size="row" variant={hidden ? "primary" : "quiet"} icon={<PanelLeftDashed size={iconSize.sm} />} aria-pressed={hidden} onClick={() => setCompact(true)}>
              Compact
            </ControlButton>
          </ControlGroup>
          <span className={s.settingName}>Boutons en bas</span>
          <ControlGroup aria-label="Emplacement des boutons" data-shelf-setting>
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
          <span className={s.settingName}>Pour essayer la carte du son</span>
          <ControlButton size="row" icon={<ListenIcon size={iconSize.sm} />} data-try-sound onClick={tryTheSound}>
            Lancer un son
          </ControlButton>
        </section>
      )}
    </div>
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

  // The frame is a second window, so it wouldn't see a change of theme until it reloaded. It follows here.
  const followAppearance = () => {
    const from = document.documentElement;
    const to = frame.current?.contentDocument?.documentElement;
    if (!to) return;
    for (const name of ["theme", "themeChoice", "accent", "pageGlass"]) {
      const value = from.dataset[name];
      if (value === undefined) delete to.dataset[name];
      else if (to.dataset[name] !== value) to.dataset[name] = value;
    }
    to.style.colorScheme = from.style.colorScheme;
  };
  useEffect(() => {
    const watch = new MutationObserver(followAppearance);
    watch.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-theme-choice", "data-accent", "data-page-glass", "style"],
    });
    return () => watch.disconnect();
  }, []);

  // The page in the frame keeps its own wash and panels; only its menu and shelf step aside.
  const dress = () => {
    const doc = frame.current?.contentDocument;
    const probe = stage.current;
    if (!doc?.head || !probe) return;
    followAppearance();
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
    // Compact: the page is centred in the whole window, with its top line clear of the circle.
    doc.documentElement.toggleAttribute("data-sample-compact", hidden);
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
      {!phone && <SampleSettings hidden={hidden} shelfSide={shelfSide} setShelfSide={setShelfSide} />}
    </div>
  );
}
