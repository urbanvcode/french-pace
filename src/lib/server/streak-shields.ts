// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "../db";
import { addDays, localDate } from "../schedule/planner";
import { FREE_SHIELDS, PROTECT_BACK_DAYS, computeStreak, type ShieldRecord, type StreakSummary } from "../streak/engine";
import { streakInputs } from "./streak-data";

/*
 * The game layer's own settings and records (8 Dec 2026): Boucliers placed by hand, the auto-apply
 * switch, the weekly goal and the day the game began. No new tables: like Français libre, one
 * PracticeSession row of its own kind holds them.
 */
const GAME_ID = "streak-game";
const GAME_KIND = "streak_game";

const shieldSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  source: z.enum(["free", "earned"]),
  mode: z.enum(["protect", "book"]),
});
const gameSchema = z.object({
  shields: z.array(shieldSchema).catch([]),
  autoApply: z.boolean().catch(true),
  /** Minutes a week; null follows the active programme. */
  weeklyTarget: z.number().int().min(30).max(3000).nullable().catch(null),
  /** Badges and challenges count from this day onward. */
  launch: z.string().nullable().catch(null),
  /** Things the database doesn't keep on its own: word cards opened, scenes played, pressure held. */
  counters: z.record(z.string(), z.number().int().min(0)).catch({}),
  /** Days when every due word was reviewed, noted when seen. */
  clearDays: z.array(z.string()).catch([]),
  /** Each badge's reached tiers, with the day each was won. */
  badges: z.record(z.string(), z.array(z.string())).catch({}),
  /** Each stamp won (« Les petites victoires »), with its day. */
  stamps: z.record(z.string(), z.string()).catch({}),
  /** What was won and not celebrated yet: a badge with its stage, or a stamp. */
  news: z.array(z.object({ id: z.string(), tier: z.number().int().min(1).max(5).optional() })).catch([]),
});
export type GameState = z.infer<typeof gameSchema>;

/**
 * One change to the game at a time. It is one record, read then saved whole: two requests crossing (a page
 * opens with two of them) would undo each other's. Never call it inside itself.
 */
const turns = globalThis as unknown as { frenchPaceGameTurn?: Promise<unknown> };
export function gameTurn<T>(work: () => Promise<T>): Promise<T> {
  const turn = (turns.frenchPaceGameTurn ?? Promise.resolve()).then(work, work);
  turns.frenchPaceGameTurn = turn.catch(() => undefined);
  return turn;
}

export async function loadGame(): Promise<GameState> {
  const row = await db.practiceSession.findUnique({ where: { id: GAME_ID } });
  let raw: unknown = {};
  try {
    raw = JSON.parse(row?.metaJson || "{}");
  } catch {
    raw = {};
  }
  const state = gameSchema.parse({ shields: [], autoApply: true, weeklyTarget: null, launch: null, counters: {}, clearDays: [], badges: {}, stamps: {}, news: [], ...(raw as object) });
  if (!state.launch) {
    state.launch = localDate();
    await saveGame(state);
  }
  return state;
}

export async function saveGame(state: GameState) {
  const metaJson = JSON.stringify(gameSchema.parse(state));
  await db.practiceSession.upsert({
    where: { id: GAME_ID },
    create: { id: GAME_ID, kind: GAME_KIND, questionsJson: "{}", metaJson, status: "settings" },
    update: { metaJson },
  });
}

/** The streak with the learner's Boucliers: the one every screen reads. */
export async function streakWithShields(today = localDate(), game?: GameState): Promise<StreakSummary> {
  const state = game || (await loadGame());
  return computeStreak(await streakInputs(today), today, {
    shields: state.shields,
    autoApply: state.autoApply,
    freePerMonth: FREE_SHIELDS,
    freeFrom: state.launch || today,
  });
}

export class ShieldError extends Error {}

/**
 * Protect a missed day (up to PROTECT_BACK_DAYS back), book a future one, or give a placed Bouclier
 * back. Earned Boucliers go first, as auto-apply does. A booked day that has passed can't be undone.
 */
export const placeShield = (action: "protect" | "book" | "cancel", date: string, today = localDate()) => gameTurn(() => place(action, date, today));
async function place(action: "protect" | "book" | "cancel", date: string, today: string) {
  const game = await loadGame();
  const streak = await streakWithShields(today, game);
  if (action === "cancel") {
    const record = game.shields.find((r) => r.date === date);
    if (!record) throw new ShieldError("Aucun Bouclier sur ce jour.");
    if (date < today) throw new ShieldError("Ce jour est passé : son Bouclier reste en place.");
    game.shields = game.shields.filter((r) => r.date !== date);
  } else {
    if (game.shields.some((r) => r.date === date)) throw new ShieldError("Ce jour a déjà un Bouclier.");
    if (action === "protect" && !streak.protectable.includes(date))
      throw new ShieldError(`Seul un jour manqué des ${PROTECT_BACK_DAYS} derniers jours peut être protégé.`);
    if (action === "book" && (date <= today || date > addDays(today, 60)))
      throw new ShieldError("Réservez un jour à venir, dans les deux prochains mois.");
    const month = date.slice(0, 7);
    const freeLeft =
      month === today.slice(0, 7)
        ? streak.freeShields
        : FREE_SHIELDS - game.shields.filter((r) => r.source === "free" && r.date.slice(0, 7) === month).length;
    const source = streak.jokers > 0 ? "earned" : freeLeft > 0 ? "free" : null;
    if (!source) throw new ShieldError("Plus de Bouclier disponible ce mois-ci.");
    game.shields.push({ date, source, mode: action } satisfies ShieldRecord);
  }
  await saveGame(game);
  return streakWithShields(today, game);
}
