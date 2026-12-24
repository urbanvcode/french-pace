// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { cardShare, leastSeen } from "@/lib/atelier/planned-words";
import type { Prisma } from "@prisma/client-frenchprep-v4";
import { db } from "@/lib/db";
import { recallSchedule } from "@/lib/ai/srs";
import type { PointResult } from "@/lib/atelier/engine";
import { dateKeyAfter, WINS_TO_BEAT } from "@/lib/revanche";
import { localDate } from "@/lib/schedule/planner";
import { normalizeWord } from "@/lib/vocabulary";

type Client = Prisma.TransactionClient | typeof db;
export type WeakExample = { sentence: string; given: string; answer: string; why?: string };
export type NewWeakPoint = { skill: "grammar" | "vocabulary"; label: string; rule: string; topic: string; examples: WeakExample[] };

export const weakKey = (skill: string, label: string) =>
  skill === "vocabulary"
    ? normalizeWord(label)
    : label.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export function readExamples(json: string): WeakExample[] {
  try {
    const value = JSON.parse(json);
    return Array.isArray(value) ? value.filter((item) => item && typeof item.sentence === "string") : [];
  } catch {
    return [];
  }
}

/** A miss joins La Revanche, due from tomorrow. One the learner took off the list stays off. */
export async function recordWeakPoints(client: Client, points: NewWeakPoint[], today = localDate()) {
  let added = 0;
  for (const point of points) {
    const key = weakKey(point.skill, point.label);
    if (!key) continue;
    const existing = await client.weakPoint.findUnique({ where: { skill_key: { skill: point.skill, key } } });
    const examples = [...point.examples, ...readExamples(existing?.examplesJson || "[]")]
      .filter((item, index, all) => all.findIndex((other) => other.sentence === item.sentence) === index)
      .slice(0, 8);
    const due = dateKeyAfter(today, 1);
    if (!existing) {
      await client.weakPoint.create({ data: { skill: point.skill, key, label: point.label.replace(/«\s*|\s*»/gu, ""), rule: point.rule, topic: point.topic, examplesJson: JSON.stringify(examples), dueKey: due } });
      added++;
    } else if (existing.status !== "removed") {
      const back = existing.status === "beaten";
      await client.weakPoint.update({
        where: { id: existing.id },
        data: {
          examplesJson: JSON.stringify(examples),
          misses: { increment: 1 },
          rule: point.rule || existing.rule,
          topic: existing.topic || point.topic,
          dueKey: due,
          ...(back ? { status: "active", wins: 0, lastWinKey: "", beatenAt: null } : {}),
        },
      });
      if (back) added++;
    }
  }
  return added;
}

/** What one revanche changes for a point: a win counts once a day, and a loss brings it back tomorrow. */
export function afterRevanche(point: { wins: number; lastWinKey: string }, won: boolean, today: string) {
  if (!won) return { dueKey: dateKeyAfter(today, 1) };
  if (point.lastWinKey === today) return {};
  const wins = point.wins + 1;
  return {
    wins,
    lastWinKey: today,
    dueKey: dateKeyAfter(today, wins === 1 ? 2 : 5),
    ...(wins >= WINS_TO_BEAT ? { status: "beaten", beatenAt: new Date() } : {}),
  };
}

const wordKeys = (word: string) => [...new Set([normalizeWord(word), word.trim().toLocaleLowerCase("fr")])];
export async function findWord(client: Client, word: string) {
  const [key] = wordKeys(word);
  return (
    (await client.vocabularyItem.findFirst({ where: { OR: [{ normalizedKey: key }, { normalizedKey: { startsWith: `${key}::` } }, { french: word }] }, orderBy: { saved: "desc" } })) ||
    null
  );
}

/** Planned words and saved words share one memory: each result moves the word's next review. */
export async function rememberWords(client: Client, results: Pick<PointResult, "point" | "recall">[], level: string, now = new Date()) {
  for (const { point, recall } of results) {
    let word = await findWord(client, point.label);
    word ??= await client.vocabularyItem.create({
      data: {
        french: point.label,
        english: point.english || "",
        definitionFrench: point.rule,
        contextSentence: point.example,
        partOfSpeech: point.partOfSpeech || null,
        cefrLevel: level,
        normalizedKey: normalizeWord(point.label),
      },
    });
    const next = recallSchedule(word, recall, now);
    if (!next) continue;
    await client.vocabularyItem.update({
      where: { id: word.id },
      data: { ...next.data, ...(word.status === "to_learn" ? { status: "learning" } : {}) },
    });
    await client.reviewLog.create({ data: { vocabularyId: word.id, grade: next.grade } });
  }
}

/** Planned words without those the learner already knows. */
export async function stillToLearn(words: string[]) {
  const left: string[] = [];
  for (const word of [...new Set(words.map((item) => item.trim()).filter(Boolean))]) {
    const item = await findWord(db, word);
    if (!item || !isKnown(item)) left.push(word);
  }
  return left;
}

const isKnown = (word: { learnedAt: Date | null; status: string; intervalDays: number; nextReviewDate: Date }) =>
  !!word.learnedAt || word.status === "mastered" || (word.intervalDays >= 21 && word.nextReviewDate > new Date());

/** Cards the learner made one by one: series the app wrote are not theirs. */
async function ownCards() {
  const [cards, packs, daily] = await Promise.all([
    db.vocabularyItem.findMany({ where: { saved: true, learnedAt: null, status: { not: "mastered" }, cefrLevel: { in: ["B1", "B2", "C1"] } }, select: { id: true, french: true, learnedAt: true, status: true, intervalDays: true, nextReviewDate: true } }),
    db.vocabularyPack.findMany({ select: { wordIdsJson: true } }),
    db.dailyWordSet.findMany({ select: { wordIdsJson: true } }),
  ]);
  const made = new Set([...packs, ...daily].flatMap((set) => JSON.parse(set.wordIdsJson) as string[]));
  return cards.filter((card) => !made.has(card.id) && !isKnown(card)).map((card) => card.french.trim()).filter((word) => word && word.split(/\s+/u).length <= 5);
}

/**
 * The words of a vocabulary atelier: those already chosen, then a few of the learner's own cards. The cards
 * offered are those that came up least, drawn at random among equals so each gets its turn. « une compétence »
 * was in 11 sets of 18 while 382 cards waited (the user, 24 Dec 2026). `elsewhere` holds the words of the
 * day's other set, and `seen` those of earlier sets, one entry per time.
 */
export async function wordsForAtelier(chosen: string[], count: number, { elsewhere = [], seen = [], exact = false }: { elsewhere?: string[]; seen?: string[]; /** A set of the plan: the app takes the cards itself. One made on demand has its own topic, so the writer picks those that suit it. */ exact?: boolean } = {}) {
  const theme = chosen.slice(0, count);
  const taken = new Set([...theme, ...elsewhere].map(normalizeWord));
  const cards = [...new Set(await ownCards())].filter((word) => !taken.has(normalizeWord(word)));
  const mixed = cards.map((word) => ({ word, at: Math.random() })).sort((a, b) => a.at - b.at).map(({ word }) => word);
  const saved = leastSeen(mixed, seen).slice(0, 40);
  const room = count - theme.length;
  const pick = Math.min(exact ? room : cardShare(count), room, saved.length);
  if (exact) return { theme, cards: saved.slice(0, pick), saved: [], pick: 0, invent: room - pick, seen: [...new Set(seen)].slice(0, 120) };
  return { theme, saved, pick, invent: room - pick, seen: [...new Set(seen)].slice(0, 120) };
}
