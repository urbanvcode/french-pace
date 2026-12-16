// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { LucideIcon } from "lucide-react";
import Chip from "@/components/ui/Chip";
import PageWash from "@/components/ui/PageWash";
import SectionHeading from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import { ActivityIcon, DarkThemeIcon, LightThemeIcon, LockedIcon, MissionIcon, RecordIcon, SavedWordIcon, StreakIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import FlameMascot from "@/components/game/FlameMascot";
import s from "./page.module.css";

type Hue = "flame" | "words" | "defi" | "oral" | "plan";
type Shape = "burst" | "hex" | "circle" | "gem";
type Example = { name: string; line: string; big: string; icon: LucideIcon; hue: Hue; level: 0 | 1 | 2 | 3; shape: Shape; progress?: number };

/* Five examples, the same in every style, so only the style changes. */
const EXAMPLES: Example[] = [
  { name: "Flamme", line: "30 jours de série", big: "30", icon: StreakIcon, hue: "flame", level: 3, shape: "burst" },
  { name: "Collectionneur", line: "100 mots ajoutés", big: "100", icon: SavedWordIcon, hue: "words", level: 1, shape: "hex" },
  { name: "Trois étoiles", line: "15 défis parfaits", big: "15", icon: MissionIcon, hue: "defi", level: 2, shape: "circle" },
  { name: "Au programme", line: "100 activités", big: "100", icon: ActivityIcon, hue: "plan", level: 2, shape: "gem" },
  { name: "Sang-froid", line: "10 interruptions gérées", big: "10", icon: RecordIcon, hue: "oral", level: 0, shape: "hex", progress: 0.6 },
];
const LEVELS = ["Pas encore", "Bronze", "Argent", "Or"];

function burst(n = 12, outer = 46, inner = 39) {
  return Array.from({ length: n * 2 }, (_, i) => {
    const a = (Math.PI / n) * i - Math.PI / 2;
    const r = i % 2 ? inner : outer;
    return `${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`;
  }).join(" ");
}
const SHAPES: Record<Shape, (scale: number) => React.ReactNode> = {
  burst: (k) => <polygon points={burst(12, 46 * k, 39 * k)} />,
  hex: (k) => <polygon points={[[50, 4], [90, 27], [90, 73], [50, 96], [10, 73], [10, 27]].map(([x, y]) => `${50 + (x - 50) * k},${50 + (y - 50) * k}`).join(" ")} />,
  circle: (k) => <circle cx="50" cy="50" r={45 * k} />,
  gem: (k) => <polygon points={[[50, 4], [88, 22], [94, 56], [50, 96], [6, 56], [12, 22]].map(([x, y]) => `${50 + (x - 50) * k},${50 + (y - 50) * k}`).join(" ")} />,
};

/** A · Awards: each badge its own shape and colour, a glossy token with its number. */
function Award({ e }: { e: Example }) {
  const Icon = e.icon;
  const id = `aw-${e.name.replace(/\W/g, "")}`;
  return (
    <span className={s.award} data-hue={e.hue} data-level={e.level}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0.2" y1="0" x2="0.8" y2="1">
            <stop offset="0" className={s.gLight} />
            <stop offset="0.55" className={s.gBody} />
            <stop offset="1" className={s.gDeep} />
          </linearGradient>
        </defs>
        <g className={s.awardRim}>{SHAPES[e.shape](1)}</g>
        <g className={s.awardBody} fill={`url(#${id})`}>{SHAPES[e.shape](0.86)}</g>
        <g className={s.awardBevel}>{SHAPES[e.shape](0.74)}</g>
        <ellipse cx="38" cy="26" rx="22" ry="9" className={s.awardGloss} />
        {e.progress !== undefined && <circle cx="50" cy="50" r="49" pathLength={100} className={s.awardArc} style={{ "--arc": Math.round(e.progress * 100) } as CSSProperties} />}
      </svg>
      <span className={s.awardFace}>
        {e.level === 0 ? <LockedIcon size={iconSize.lg} aria-hidden="true" /> : <Icon size={iconSize.md} aria-hidden="true" />}
        <strong>{e.big}</strong>
      </span>
    </span>
  );
}

/** B · The flame mascot, dressed for the badge: it holds the badge's object, with its number on a pill. */
function Mascot({ e }: { e: Example }) {
  const Icon = e.icon;
  return (
    <span className={s.mascot} data-hue={e.hue} data-level={e.level}>
      <span className={s.mascotDisc}>
        <FlameMascot days={e.level === 3 ? 100 : e.level === 2 ? 30 : 7} mood={e.level === 0 ? "asleep" : e.level === 3 ? "cheer" : "happy"} size={64} />
      </span>
      <span className={s.mascotProp} aria-hidden="true">
        <Icon size={iconSize.md} />
      </span>
      {e.level === 3 && <span className={s.mascotCrown} aria-hidden="true">♛</span>}
      <span className={s.mascotPill}>{e.level === 0 ? `${Math.round((e.progress || 0) * 100)} %` : e.big}</span>
    </span>
  );
}

/** C · A sticker: die-cut with a white edge, a little crooked, its word in bold. */
function Sticker({ e, i }: { e: Example; i: number }) {
  const Icon = e.icon;
  if (e.level === 0)
    return (
      <span className={s.stickerSlot}>
        <LockedIcon size={iconSize.lg} aria-hidden="true" />
        <span>{Math.round((e.progress || 0) * 100)} %</span>
      </span>
    );
  return (
    <span className={s.sticker} data-hue={e.hue} data-shape={e.shape} style={{ "--tilt": `${[-6, 4, -3, 7][i % 4]}deg` } as CSSProperties}>
      <Icon size={iconSize.xl} aria-hidden="true" />
      <strong>{e.big}</strong>
      <span className={s.stickerWord}>{e.name}</span>
      {e.level > 1 && <span className={s.stickerShine} aria-hidden="true" data-level={e.level} />}
    </span>
  );
}

/** D · Rings: the icon on a glass circle, one ring per level that fills as you earn it. */
function Rings({ e }: { e: Example }) {
  const Icon = e.icon;
  const fills = [1, 2, 3].map((n) => (e.level >= n ? 100 : e.level + 1 === n ? Math.round((e.progress ?? 0.45) * 100) : 0));
  return (
    <span className={s.rings} data-hue={e.hue}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        {[46, 38, 30].map((r, i) => (
          <g key={r}>
            <circle cx="50" cy="50" r={r} pathLength={100} className={s.ringTrack} />
            <circle cx="50" cy="50" r={r} pathLength={100} className={s.ringFill} data-ring={i} style={{ "--arc": fills[i] } as CSSProperties} />
          </g>
        ))}
      </svg>
      <span className={s.ringsFace}>
        <Icon size={iconSize.lg} aria-hidden="true" />
      </span>
    </span>
  );
}

const STYLES = [
  { id: "A", title: "Trophées", note: "Comme Apple Fitness : chaque badge a sa forme et sa couleur, brillant, avec son chiffre.", render: (e: Example) => <Award e={e} /> },
  { id: "B", title: "La flamme", note: "Comme Duolingo : la mascotte tient l’objet du badge ; elle dort tant qu’il n’est pas gagné, porte une couronne en or.", render: (e: Example) => <Mascot e={e} /> },
  { id: "C", title: "Autocollants", note: "Un album : des autocollants découpés, un peu de travers ; les manquants sont des cases vides.", render: (e: Example, i: number) => <Sticker e={e} i={i} /> },
  { id: "D", title: "Anneaux", note: "Comme les anneaux de l’Apple Watch : sobre, chaque niveau ferme un anneau.", render: (e: Example) => <Rings e={e} /> },
];

/** Four badge styles side by side (8 Dec 2026), the same five examples in each, for the learner to pick. */
export default function BadgeStylesSample() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    const html = document.documentElement;
    const before = html.dataset.theme;
    setTheme(before === "dark" ? "dark" : "light");
    return () => {
      if (before) html.dataset.theme = before;
    };
  }, []);
  const switchTo = (next: "light" | "dark") => {
    document.documentElement.dataset.theme = next;
    setTheme(next);
  };
  return (
    <div className={s.page}>
      <PageWash />
      <header className={s.head}>
        <SectionHeading as="span" icon={StreakIcon} tone="flag-1">
          Échantillon · styles de badges
        </SectionHeading>
        <h1 className={t.pageTitle}>Quel badge auriez-vous envie de gagner ?</h1>
        <div className={s.row}>
          <Chip selected={theme === "light"} icon={<LightThemeIcon size={iconSize.sm} />} onClick={() => switchTo("light")}>Clair</Chip>
          <Chip selected={theme === "dark"} icon={<DarkThemeIcon size={iconSize.sm} />} onClick={() => switchTo("dark")}>Sombre</Chip>
        </div>
      </header>
      {STYLES.map((st) => (
        <Surface key={st.id} as="section" material="panel" padding="none" className={s.section} aria-label={st.title}>
          <div className={s.styleHead}>
            <span className={s.letter}>{st.id}</span>
            <div>
              <h2 className={s.styleTitle}>{st.title}</h2>
              <p className={t.meta}>{st.note}</p>
            </div>
          </div>
          <ul className={s.examples}>
            {EXAMPLES.map((e, i) => (
              <li key={e.name}>
                {st.render(e, i)}
                <strong>{e.name}</strong>
                <span className={s.level} data-level={e.level}>{LEVELS[e.level]}</span>
                <span className={t.meta}>{e.line}</span>
              </li>
            ))}
          </ul>
        </Surface>
      ))}
    </div>
  );
}
