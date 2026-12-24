// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import Popover from "@/components/ui/Popover";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { CorrectIcon, ScreenIcon, iconSize } from "@/components/ui/icons";
import s from "./Looks.module.css";

export type Look = "prompter" | "duo";
export type Section = "learn" | "repeat";
const KEY = "frenchprep:oral-look", FIRST = { learn: "prompter", repeat: "prompter" } as Record<Section, Look>;
const LOOKS: { id: Look; name: string; text: Record<Section, string> }[] = [
  { id: "prompter", name: "Le prompteur", text: { learn: "Toute la largeur, une réplique à la fois", repeat: "De grandes lignes qui défilent au rythme des voix" } },
  { id: "duo", name: "Deux côtés", text: { learn: "La conversation à gauche, votre réponse à droite", repeat: "Tout le script à gauche, la réplique à droite" } },
];

/** Chosen once for every speaking activity, one look for each section; kept on this device. */
export function useLooks() {
  const [looks, setLooks] = useState(FIRST);
  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(KEY); } catch { /* chosen again next time */ }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- readable only once the page is there
    if (saved) try { setLooks({ ...FIRST, ...JSON.parse(saved) }); } catch { /* the first looks stand */ }
  }, []);
  const set = (section: Section, look: Look) => {
    const next = { ...looks, [section]: look };
    setLooks(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* it lasts until the page is left */ }
  };
  return { looks, set };
}

/** Both looks, drawn small. */
export function LookChoice({ section, value, onPick, small = false }: { small?: boolean; section: Section; value: Look; onPick: (look: Look) => void }) {
  return <div className={s.pair} data-small={small || undefined} role="radiogroup" aria-label={section === "learn" ? "L’affichage d’Apprendre" : "L’affichage de Répéter"}>{LOOKS.map(({ id, name, text }) => <SurfaceButton key={id} role="radio" aria-checked={value === id} onClick={() => onPick(id)}><Drawing look={id} section={section} /><b>{name}{value === id && <CorrectIcon size={iconSize.md} aria-hidden="true" />}</b>{!small && <small>{text[section]}</small>}</SurfaceButton>)}</div>;
}

function Drawing({ look, section }: { look: Look; section: Section }) {
  const line = (x: number, y: number, w: number, tone = "ink", h = 5) => <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx={h / 2} data-tone={tone} />;
  return (
    <svg viewBox="0 0 200 112" aria-hidden="true">
      <rect width="200" height="112" rx="10" data-tone="page" />
      {look === "prompter"
        ? <><path d="M0 84h200v18a10 10 0 0 1-10 10H10a10 10 0 0 1-10-10z" data-tone="soft" /><rect y="83" width="200" height="2" data-tone="mid" /><rect y="83" width="92" height="2" data-tone="full" /><circle cx="92" cy="84" r="5" data-tone="full" /><circle cx="100" cy="99" r="7" data-tone="page" />
          {section === "learn" ? <>{line(14, 24, 62, "ink", 7)}{line(14, 36, 48, "ink", 7)}{line(98, 20, 52, "full", 7)}{[36, 49, 62].map((y) => <g key={y}><rect x="98" y={y} width="88" height="10" rx="4" data-tone="soft" />{line(110, y + 3, y === 49 ? 58 : 46, "ink", 4)}</g>)}</> : <>{line(20, 8, 74, "pale", 7)}{line(72, 28, 112, "full", 10)}{line(72, 43, 78, "full", 10)}{line(20, 66, 90, "pale", 7)}</>}</>
        : <><path d="M100 0h90a10 10 0 0 1 10 10v92a10 10 0 0 1-10 10h-90z" data-tone="soft" />{[16, 58].map((y) => <g key={y}><circle cx="19" cy={y + 4} r="6" data-tone="mid" />{line(30, y, 52)}{line(30, y + 9, 36)}<rect x="38" y={y + 20} width="50" height="14" rx="5" data-tone="soft" /></g>)}
          {section === "learn" ? <>{line(112, 14, 44, "full", 7)}{[32, 52, 72].map((y) => <rect key={y} x="112" y={y} width="76" height="15" rx="5" data-tone="page" />)}</> : <><rect x="112" y="12" width="76" height="76" rx="8" data-tone="page" /><circle cx="150" cy="36" r="13" data-tone="mid" />{line(124, 58, 52)}{line(132, 68, 36)}</>}</>}
    </svg>
  );
}

/** A small button in Mission: both looks, set once for every speaking activity. */
export function LookButton({ looks, onPick }: { looks: Record<Section, Look>; onPick: (section: Section, look: Look) => void }) {
  return (
    <span>
      <Popover label="L’affichage" align="start" className={s.pop} trigger={(props) => <SurfaceButton {...props} className={s.open}><i><ScreenIcon size={iconSize.lg} aria-hidden="true" /></i>Affichage</SurfaceButton>}>
        <h2>Votre affichage</h2>
        {(["learn", "repeat"] as const).map((section) => <div key={section}><h3>{section === "learn" ? "Apprendre" : "Répéter"}</h3><LookChoice small section={section} value={looks[section]} onPick={(look) => onPick(section, look)} /></div>)}
        <p>Gardé pour toutes vos activités orales.</p>
      </Popover>
    </span>
  );
}
