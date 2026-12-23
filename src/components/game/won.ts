// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { ALL_BADGES, BADGE_FAMILIES, badgePicture } from "@/lib/badges/catalogue";
import { ALL_STAMPS, stampPicture } from "@/lib/badges/stamps";
import type { News } from "@/lib/server/game-progress";
import { MILESTONES } from "@/lib/streak/engine";
import { TIER_NAMES, flameTier } from "./FlameMascot";
import { amount } from "./serie/badge-parts";

/** One thing the band shows: a day of the streak, a badge, a stamp, or many of them together. */
export type Win = {
  key: string;
  kind: "badge" | "stamp" | "streak" | "many";
  /** Its collection, which gives the band its colour. */
  family: string;
  kicker: string;
  name: string;
  what: string;
  /** The count that won it, in two parts: « 7 » and « jours ». */
  count?: string;
  unit?: string;
  /** The way to the next stage. */
  way?: { share: number; left: string };
  /** The drawing, and what it opens over: the stage before it, or its painted back. */
  src?: string;
  under?: string;
  days?: number;
  all?: { key: string; name: string; src: string }[];
  /** « Le voyage »: its row of pictures, the one just won, and the one the view starts from. */
  frames: Frame[];
  focus: number;
  from: number;
  /** « Le mur »: its whole collection as it stands, and its place there. */
  wall: { key: string; src: string; won: boolean }[];
  place: number;
};
/** One picture of a row: a drawing, what covers it until it is won, or a day of the streak. */
export type Frame = { key: string; src?: string; cover?: string; day?: number };
/** What the learner has won so far: the stage of each badge, and 1 for each stamp. */
export type Tiers = Map<string, number>;

/** More than this at once, and they are shown together. */
const ONE_BY_ONE = 4;

function badgeWin(id: string, tier: number, tiers: Tiers): Win | null {
  const badge = ALL_BADGES.find((one) => one.id === id);
  const family = BADGE_FAMILIES.find((one) => one.badges.some((item) => item.id === id));
  if (!badge || !family) return null;
  const have = badge.steps[Math.min(5, tier) - 1], goal = badge.steps.at(tier);
  const cover = `/badges/back-${family.id}.avif`;
  const said = amount(have, badge.unit), at = said.search(/[^\d\s]/);
  return {
    key: id, kind: "badge", family: family.id, name: badge.name, what: badge.by,
    kicker: `${family.name} · ${tier === 1 ? "nouveau badge" : `étape ${tier} sur 5`}`,
    count: said.slice(0, at).trim(), unit: said.slice(at),
    way: tier < 5 && goal ? { share: have / goal, left: `Encore ${amount(goal - have, badge.unit)} pour l’étape ${tier + 1}` } : { share: 1, left: "Toutes les étapes sont gagnées" },
    src: badgePicture(badge, tier, true),
    under: tier > 1 && !badge.single ? badgePicture(badge, tier - 1, true) : cover,
    frames: badge.single
      ? [{ key: "before", cover }, { key: id, src: badgePicture(badge, 1, true), cover }, { key: "after", cover }]
      : badge.steps.map((_, index) => ({ key: `${id}-${index}`, src: index < tier ? badgePicture(badge, index + 1, true) : undefined, cover: index >= tier - 1 ? cover : undefined })),
    focus: badge.single ? 1 : tier - 1,
    from: badge.single ? 0 : tier > 1 ? tier - 2 : 1,
    wall: family.badges.map((one) => {
      const stage = one.id === id ? tier : (tiers.get(one.id) ?? 0);
      return { key: one.id, won: stage > 0, src: stage ? badgePicture(one, stage) : cover };
    }),
    place: family.badges.indexOf(badge),
  };
}
const STAMP_BACK = "/badges/back-stamp.avif";
function stampWin(id: string, tiers: Tiers): Win | null {
  const stamp = ALL_STAMPS.find((one) => one.id === id);
  if (!stamp) return null;
  return {
    key: id, kind: "stamp", family: "stamp", kicker: "Une petite victoire", name: stamp.name, what: stamp.about, src: stampPicture(id), under: STAMP_BACK,
    frames: [{ key: "before", cover: STAMP_BACK }, { key: id, src: stampPicture(id), cover: STAMP_BACK }, { key: "after", cover: STAMP_BACK }], focus: 1, from: 0,
    wall: ALL_STAMPS.map((one) => { const won = one.id === id || tiers.has(one.id); return { key: one.id, won, src: won ? stampPicture(one.id) : STAMP_BACK }; }),
    place: ALL_STAMPS.indexOf(stamp),
  };
}
function streakWin(days: number): Win {
  const milestone = days > 1 && MILESTONES.includes(days);
  return { key: "streak", kind: "streak", family: "regularite", kicker: milestone ? `Votre série · ${TIER_NAMES[flameTier(days)]}` : "Votre série", name: "Série assurée !", what: "Aujourd’hui compte", count: String(days), unit: days > 1 ? "jours d’affilée" : "premier jour", days,
    frames: [-2, -1, 0, 1, 2].filter((by) => days + by > 0).map((by) => ({ key: String(by), day: days + by })), focus: Math.min(2, days - 1), from: Math.max(0, Math.min(2, days - 1) - 1), wall: [], place: 0 };
}

/** The day first, then the badges, then the stamps; many at once share one place. */
export function winsOf(days: number | null, news: News[], tiers: Tiers = new Map()): Win[] {
  const things = [...news.map(({ id, tier }) => (tier ? badgeWin(id, tier, tiers) : null)), ...news.map(({ id, tier }) => (tier ? null : stampWin(id, tiers)))].filter((win): win is Win => !!win);
  const day = days ? [streakWin(days)] : [];
  if (things.length <= ONE_BY_ONE) return [...day, ...things];
  return [...day, { key: "many", kind: "many", family: things[0].family, kicker: "Vous avez gagné", name: `${things.length} victoires d’un coup`, what: "", count: String(things.length), all: things.map(({ key, name, src }) => ({ key, name, src: src! })), frames: [], focus: 0, from: 0, wall: [], place: 0 }];
}
