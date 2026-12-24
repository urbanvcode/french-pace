// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import Popover from "@/components/ui/Popover";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { CorrectIcon, DisclosureIcon, ScreenIcon, iconSize } from "@/components/ui/icons";
import { setWordLooks, useWordLooks, type WordLooks } from "@/lib/word-looks";
import s from "./Words.module.css";
import c from "./CardLooks.module.css";

const LOOKS: { id: WordLooks["card"]; name: string; text: string }[] = [
  { id: 1, name: "Côte à côte", text: "Le mot reste à gauche, une chose à la fois à droite" },
  { id: 2, name: "En cartes", text: "Chaque information sur sa petite carte" },
  { id: 3, name: "Classique", text: "Un dossier, avec la famille du mot en onglets" },
];
function Drawing({ look }: { look: WordLooks["card"] }) {
  const box = (x: number, y: number, width: number, height: number, tone: string, r = 4) => <rect key={`${x}-${y}`} x={x} y={y} width={width} height={height} rx={r} data-tone={tone} />;
  return (
    <svg viewBox="0 0 160 92" aria-hidden="true">
      {look === 1 ? <>{box(0, 0, 160, 92, "card", 10)}<path d="M10 0h44v92H10A10 10 0 0 1 0 82V10A10 10 0 0 1 10 0z" data-tone="soft" />{box(8, 12, 36, 8, "ink")}{box(5, 48, 44, 11, "card")}{[51, 64, 76].map((y) => box(11, y, 24, 5, y === 51 ? "ink" : "mid", 2))}{box(66, 24, 80, 8, "ink")}{box(66, 38, 56, 8, "ink")}{box(66, 60, 80, 16, "soft")}</>
        : look === 2 ? <>{box(0, 0, 160, 92, "soft", 10)}{[7, 37, 67, 97, 127].map((x) => box(x, 6, 26, 10, x === 7 ? "card" : "mid", 3))}{box(7, 22, 96, 28, "card", 6)}{box(109, 22, 44, 28, "card", 6)}{box(7, 56, 70, 30, "card", 6)}{box(83, 56, 70, 30, "card", 6)}{box(14, 31, 48, 9, "ink")}{box(14, 66, 50, 5, "ink", 2)}{box(90, 66, 50, 5, "ink", 2)}</>
          : <>{box(0, 0, 160, 92, "soft", 10)}{box(12, 9, 52, 9, "ink")}<path d="M0 36h8a5 5 0 0 0 5-5v-1a5 5 0 0 1 5-5h28a5 5 0 0 1 5 5v1a5 5 0 0 0 5 5h104v46a10 10 0 0 1-10 10H10A10 10 0 0 1 0 82z" data-tone="card" />{box(64, 27, 26, 5, "mid", 2)}{box(98, 27, 26, 5, "mid", 2)}{[12, 34, 56, 78].map((x) => box(x, 43, 16, 4, x === 12 ? "ink" : "mid", 2))}{box(12, 56, 84, 7, "ink")}{box(12, 70, 64, 7, "ink")}{box(108, 56, 42, 28, "soft")}</>}
    </svg>
  );
}
/** The three layouts of the word card, drawn small; the choice holds for every word. */
export function CardLookChoice({ small = false }: { small?: boolean }) {
  const { card } = useWordLooks();
  return (
    <div className={c.choice} data-small={small || undefined} role="radiogroup" aria-label="Présentation de la fiche">
      {LOOKS.map(({ id, name, text }) => <SurfaceButton key={id} role="radio" aria-checked={card === id} onClick={() => setWordLooks({ card: id })}><Drawing look={id} /><b>{name}{card === id && <CorrectIcon size={iconSize.md} aria-hidden="true" />}</b><small>{text}</small></SurfaceButton>)}
    </div>
  );
}
export default function CardLooks() {
  const { card } = useWordLooks();
  return (
    <Popover label="Présentation de la fiche" className={c.pop} trigger={(props) => <SurfaceButton {...props} className={s.tool} aria-label={`Présentation de la fiche : ${LOOKS[card - 1].name}`}><ScreenIcon size={iconSize.md} />{LOOKS[card - 1].name}<DisclosureIcon size={iconSize.sm} /></SurfaceButton>}>
      <h2>Votre fiche</h2>
      <CardLookChoice small />
    </Popover>
  );
}
