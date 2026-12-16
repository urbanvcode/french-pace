// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ReactNode } from "react";
import s from "./AwardBadge.module.css";

/**
 * Each award's own illustration (8 Dec 2026), drawn on AwardBadge's 100 × 100 face. Months show
 * the month's French tradition; streaks grow from a match to the lit Eiffel Tower; firsts, records
 * and themed weeks each have their object. Keep the art above y = 80, where the tag sits.
 */

/* Janvier · la galette des rois, with its paper crown */
const galette = (
  <g>
    <ellipse cx="50" cy="62" rx="30" ry="11" className={s.crustD} />
    <ellipse cx="50" cy="58" rx="30" ry="11" className={s.crust} />
    <ellipse cx="50" cy="56.5" rx="26" ry="8.5" className={s.crustL} />
    <path d="M30 56 Q50 48 70 56 M34 60 Q50 52 66 60 M40 51 Q46 60 44 64 M56 51 Q52 60 58 64" className={s.lineInk} opacity="0.35" />
    <polygon points="31,42 34,22 42,33 50,18 58,33 66,22 69,42" className={s.gold} />
    <rect x="31" y="40" width="38" height="6" rx="1.5" className={s.goldD} />
    <circle cx="50" cy="29" r="2.4" className={s.red} />
    <circle cx="40" cy="36" r="1.8" className={s.blueL} />
    <circle cx="60" cy="36" r="1.8" className={s.blueL} />
  </g>
);

/* Février · la Chandeleur: a crêpe flipped from the pan */
const crepe = (
  <g>
    <path d="M30 30 Q50 6 70 26" className={s.lineW} strokeDasharray="2 3" />
    <ellipse cx="66" cy="27" rx="12" ry="4" transform="rotate(-25 66 27)" className={s.goldL} />
    <ellipse cx="66" cy="27" rx="7" ry="2" transform="rotate(-25 66 27)" className={s.crustL} />
    <rect x="62" y="57" width="30" height="6" rx="3" transform="rotate(12 62 57)" className={s.ink} />
    <ellipse cx="44" cy="60" rx="24" ry="9" className={s.ink} />
    <ellipse cx="44" cy="57" rx="22" ry="7.5" className={s.steelD} />
    <ellipse cx="44" cy="57" rx="17" ry="5.5" className={s.goldL} />
    <circle cx="38" cy="56" r="1.6" className={s.crust} />
    <circle cx="48" cy="58" r="1.3" className={s.crust} />
  </g>
);

/* Avril · le poisson d'avril, a paper fish with its tape */
const poisson = (
  <g>
    <g transform="rotate(-10 50 48)">
      <path d="M22 48 Q40 28 62 40 L76 30 L74 48 L76 66 L62 56 Q40 68 22 48 Z" className={s.paper} />
      <path d="M22 48 Q40 28 62 40 L76 30 L74 48 L76 66 L62 56 Q40 68 22 48 Z" className={s.lineInk} strokeDasharray="3 2.5" opacity="0.5" />
      <circle cx="34" cy="45" r="2.6" className={s.ink} />
      <path d="M44 40 Q48 48 44 56 M52 40 Q56 48 52 56" className={s.lineBlue} />
      <path d="M27 51 Q31 54 35 52" className={s.lineRed} />
    </g>
    <rect x="42" y="18" width="18" height="7" rx="1" transform="rotate(14 51 21)" className={s.goldL} opacity="0.85" />
  </g>
);

/* Juin · la Fête de la musique: two notes and the sound */
const musique = (
  <g>
    <path d="M14 46 Q20 40 14 34 M20 52 Q30 40 20 28" className={s.lineW} />
    <path d="M86 46 Q80 40 86 34 M80 52 Q70 40 80 28" className={s.lineW} />
    <rect x="42" y="22" width="3.5" height="36" className={s.ink} />
    <rect x="62" y="17" width="3.5" height="36" className={s.ink} />
    <polygon points="42,22 65.5,17 65.5,25 42,30" className={s.ink} />
    <ellipse cx="37.5" cy="59" rx="8" ry="6" transform="rotate(-20 37.5 59)" className={s.ink} />
    <ellipse cx="57.5" cy="54" rx="8" ry="6" transform="rotate(-20 57.5 54)" className={s.ink} />
    <ellipse cx="35.5" cy="57" rx="2.5" ry="1.4" transform="rotate(-20 35.5 57)" className={s.w} opacity="0.6" />
  </g>
);

/* Juillet · le 14 juillet: fireworks in the flag's colours over the tower */
const feuArtifice = (() => {
  const burst = (cx: number, cy: number, r: number, cls: string) => (
    <g>
      {Array.from({ length: 10 }, (_, i) => {
        const a = (Math.PI * 2 * i) / 10;
        return <line key={i} x1={cx + Math.cos(a) * r * 0.35} y1={cy + Math.sin(a) * r * 0.35} x2={cx + Math.cos(a) * r} y2={cy + Math.sin(a) * r} className={cls} />;
      })}
      <circle cx={cx} cy={cy} r="1.8" className={s.w} />
    </g>
  );
  return (
    <g>
      {burst(32, 30, 14, s.lineBlue)}
      {burst(66, 24, 12, s.lineW)}
      {burst(64, 52, 10, s.lineRed)}
      <path d="M44 80 L48 56 L49 44 L50 36 L51 44 L52 56 L56 80 Z" className={s.ink} />
      <path d="M45.5 70 Q50 64 54.5 70" className={s.lineW} strokeWidth="1.2" />
      <rect x="46.5" y="58" width="7" height="2" className={s.ink} />
    </g>
  );
})();

/* Octobre · les vendanges: a bunch of grapes and an autumn leaf */
const raisin = (
  <g>
    <path d="M50 22 Q52 14 58 12" className={s.lineInk} strokeWidth="2.4" />
    <path d="M54 22 Q70 10 76 24 Q72 34 58 28 Z" className={s.gold} />
    <path d="M56 24 Q66 20 72 24" className={s.lineInk} opacity="0.4" />
    {[
      [42, 30], [52, 30], [62, 31], [37, 40], [47, 40], [57, 40], [67, 41],
      [42, 50], [52, 50], [62, 50], [47, 60], [57, 60], [52, 69],
    ].map(([x, y], i) => (
      <g key={i}>
        <circle cx={x} cy={y} r="6" className={s.plum} />
        <circle cx={x - 2} cy={y - 2} r="1.6" className={s.plumL} />
      </g>
    ))}
  </g>
);

/* Août · les vacances (shown locked): a parasol on the beach */
const plage = (
  <g>
    <path d="M18 66 Q50 58 82 66 L82 82 L18 82 Z" className={s.goldL} />
    <rect x="49" y="32" width="2.5" height="36" className={s.ink} />
    <path d="M24 36 Q50 6 76 36 Z" className={s.red} />
    <path d="M37 36 Q50 10 50 36 M50 36 Q50 10 63 36" className={s.paper} />
    <circle cx="74" cy="20" r="7" className={s.gold} />
  </g>
);

/* Série · 7 jours: a match just lit */
const allumette = (
  <g>
    <rect x="47" y="40" width="6" height="38" rx="2" transform="rotate(14 50 59)" className={s.crustL} />
    <ellipse cx="45.5" cy="38" rx="5" ry="6.5" transform="rotate(14 45.5 38)" className={s.red} />
    <path d="M44 33 Q36 22 44 12 Q46 22 52 18 Q56 28 48 33 Z" className={s.gold} />
    <path d="M45 31 Q42 24 46 19 Q47 25 50 24 Q51 29 47 31 Z" className={s.goldL} />
  </g>
);

/* Série · 30 jours: a full flame */
const flamme = (
  <g>
    <path d="M50 12 C60 30 78 38 78 58 C78 74 66 82 50 82 C34 82 22 74 22 58 C22 46 30 38 35 28 C37 40 41 45 45 46 C43 32 45 22 50 12 Z" className={s.red} />
    <path d="M50 38 C56 48 66 54 66 64 C66 74 58 80 50 80 C42 80 34 74 34 64 C34 56 40 52 44 46 C45 52 47 54 50 55 C48 48 48 44 50 38 Z" className={s.gold} />
    <path d="M50 58 C53 63 58 66 58 71 C58 76 54 79 50 79 C46 79 42 76 42 71 C42 67 46 64 50 58 Z" className={s.goldL} />
    <circle cx="44" cy="66" r="2" className={s.ink} />
    <circle cx="56" cy="66" r="2" className={s.ink} />
    <path d="M46 72 Q50 75 54 72" className={s.lineInk} />
  </g>
);

/* Série · 100 jours: the Eiffel Tower lit, a flame at its top */
const tour = (
  <g>
    <path d="M46 14 Q42 8 46 4 Q47 9 50 7 Q52 12 48 14 Z" transform="translate(2 0)" className={s.gold} />
    <rect x="48.5" y="14" width="3" height="6" className={s.goldD} />
    <path d="M48 20 L52 20 L56 44 L44 44 Z" className={s.goldD} />
    <rect x="41" y="44" width="18" height="4" rx="1" className={s.gold} />
    <path d="M43 48 L57 48 L64 64 L36 64 Z" className={s.goldD} />
    <rect x="33" y="64" width="34" height="4" rx="1" className={s.gold} />
    <path d="M35 68 L65 68 L74 82 L60 82 Q50 70 40 82 L26 82 Z" className={s.goldD} />
    <path d="M46 26 L54 34 M54 26 L46 34 M45 52 L55 60 M55 52 L45 60" className={s.lineGold} strokeWidth="1" />
    {[[22, 24], [78, 20], [18, 50], [84, 46], [30, 12], [70, 10]].map(([x, y], i) => (
      <circle key={i} cx={x} cy={y} r="1.3" className={s.goldL} />
    ))}
  </g>
);

/* Première fois · first scene played: a stage, curtains open, a spotlight on the microphone */
const scene = (
  <g>
    <path d="M50 14 L30 74 L70 74 Z" className={s.goldL} opacity="0.25" />
    <path d="M14 14 Q30 14 32 40 Q26 60 30 80 L14 80 Z" className={s.red} />
    <path d="M86 14 Q70 14 68 40 Q74 60 70 80 L86 80 Z" className={s.red} />
    <path d="M18 20 Q22 48 20 76 M82 20 Q78 48 80 76" className={s.lineInk} opacity="0.3" />
    <rect x="48.8" y="52" width="2.4" height="24" className={s.gold} />
    <rect x="42" y="75" width="16" height="3" rx="1.5" className={s.gold} />
    <rect x="45" y="36" width="10" height="17" rx="5" className={s.goldL} />
    <path d="M45 42 H55 M45 46 H55" className={s.lineInk} opacity="0.4" />
  </g>
);

/* Première fois · first mock exam: the paper, stamped */
const examen = (
  <g>
    <rect x="26" y="16" width="40" height="54" rx="3" transform="rotate(-6 46 43)" className={s.paper} />
    <path d="M32 26 H58 M32 33 H58 M32 40 H52 M32 47 H56 M32 54 H48" transform="rotate(-6 46 43)" className={s.lineInk} strokeWidth="1.3" opacity="0.4" />
    <g transform="rotate(-14 64 58)">
      <circle cx="64" cy="58" r="13" className={s.red} opacity="0.9" />
      <circle cx="64" cy="58" r="10" className={s.lineW} strokeWidth="1.2" />
      <text x="64" y="61.5" textAnchor="middle" className={s.w} style={{ fontSize: "10px", fontWeight: 800 }}>
        B2
      </text>
    </g>
  </g>
);

/* Première fois · first text handed in (shown locked): a fountain pen */
const plume = (
  <g>
    <path d="M30 70 L58 22 L70 30 L42 78 Z" className={s.blue} />
    <path d="M30 70 L42 78 L34 84 Z" className={s.gold} />
    <path d="M30 76 Q20 80 18 74" className={s.lineInk} />
  </g>
);

/* Record · best combo: linked lightning */
const combo = (
  <g>
    <polygon points="56,10 30,48 46,48 38,80 70,36 53,36 62,10" className={s.ink} />
    <polygon points="56,14 34,46 49,46 43,72 66,38 50,38 58,14" className={s.goldL} />
    <path d="M20 30 L26 34 M18 50 L25 50 M78 46 L84 42 M76 62 L83 64" className={s.lineInk} strokeWidth="2" />
  </g>
);

/* Record · 1,000 words: a stack of dictionaries */
const livres = (
  <g>
    <rect x="22" y="58" width="56" height="12" rx="2" className={s.red} />
    <rect x="22" y="58" width="56" height="3" className={s.shade} />
    <rect x="28" y="46" width="48" height="12" rx="2" transform="rotate(-4 52 52)" className={s.blue} />
    <rect x="25" y="34" width="50" height="12" rx="2" transform="rotate(3 50 40)" className={s.paper} />
    <path d="M30 40 H70" transform="rotate(3 50 40)" className={s.lineInk} strokeWidth="1" opacity="0.4" />
    <path d="M62 34 L62 24 L67 28 L72 24 L72 34" transform="rotate(3 67 30)" className={s.red} />
    <rect x="66" y="60" width="4" height="8" className={s.gold} />
  </g>
);

/* Semaine à thème · Les voyages: a suitcase with its stickers */
const valise = (
  <g>
    <path d="M40 26 V20 Q40 16 44 16 H56 Q60 16 60 20 V26" className={s.lineInk} strokeWidth="3" />
    <rect x="22" y="26" width="56" height="44" rx="6" className={s.crust} />
    <rect x="22" y="40" width="56" height="3" className={s.crustD} />
    <circle cx="36" cy="54" r="7" className={s.blue} />
    <circle cx="36" cy="54" r="3" className={s.paper} />
    <rect x="52" y="48" width="18" height="12" rx="2" transform="rotate(8 61 54)" className={s.paper} />
    <path d="M55 52 H67 M55 56 H64" transform="rotate(8 61 54)" className={s.lineRed} strokeWidth="1.2" />
    <circle cx="30" cy="72" r="3" className={s.ink} />
    <circle cx="70" cy="72" r="3" className={s.ink} />
  </g>
);

/* Semaine à thème · Le travail: the morning coffee and croissant */
const cafe = (
  <g>
    <path d="M36 22 Q32 16 36 10 M44 22 Q40 16 44 10" className={s.lineW} />
    <path d="M22 28 H58 L54 58 Q52 64 46 64 H34 Q28 64 26 58 Z" className={s.paper} />
    <path d="M58 34 Q68 34 66 44 Q64 50 56 50" className={s.lineInk} strokeWidth="3" fill="none" />
    <ellipse cx="40" cy="29" rx="17" ry="3" className={s.crustD} />
    <ellipse cx="40" cy="66" rx="24" ry="4" className={s.steel} />
    <path d="M52 74 Q58 58 74 60 Q86 62 84 74 Q70 66 52 74 Z" className={s.gold} />
    <path d="M58 70 Q62 64 66 70 M66 70 Q70 63 76 69" className={s.lineInk} opacity="0.35" />
  </g>
);

export type ArtId =
  | "galette" | "crepe" | "poisson" | "musique" | "feu" | "raisin" | "plage"
  | "allumette" | "flamme" | "tour" | "scene" | "examen" | "plume" | "combo" | "livres" | "valise" | "cafe";

export const BADGE_ART: Record<ArtId, ReactNode> = {
  galette,
  crepe,
  poisson,
  musique,
  feu: feuArtifice,
  raisin,
  plage,
  allumette,
  flamme,
  tour,
  scene,
  examen,
  plume,
  combo,
  livres,
  valise,
  cafe,
};
