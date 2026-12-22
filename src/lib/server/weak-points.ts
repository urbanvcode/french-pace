// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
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

const isKnown = (word: { learnedAt: Date | null; status: string; intervalDays: number; nextReviewDate: Date }) =>
  !!word.learnedAt || word.status === "mastered" || (word.intervalDays >= 21 && word.nextReviewDate > new Date());

/**
 * The words of a vocabulary atelier: the plan's words still to learn, and saved or missed words that
 * are due, missed ones first. The writer takes those that suit the situation.
 */
export async function wordsForAtelier(planned: string[], count: number) {
  const theme: string[] = [];
  for (const word of [...new Set(planned.map((item) => item.trim()).filter(Boolean))]) {
    const item = await findWord(db, word);
    if (!item || !isKnown(item)) theme.push(word);
  }
  const taken = new Set(planned.map(normalizeWord));
  const usable = { learnedAt: null, status: { not: "mastered" }, nextReviewDate: { lte: new Date() } };
  const select = { french: true } as const;
  const [met, fresh] = await Promise.all([
    db.vocabularyItem.findMany({ where: { ...usable, lastReviewedAt: { not: null } }, orderBy: [{ repetitions: "asc" }, { nextReviewDate: "asc" }], select, take: 12 }),
    db.vocabularyItem.findMany({ where: { ...usable, saved: true, lastReviewedAt: null, cefrLevel: { in: ["B1", "B2", "C1"] } }, orderBy: { createdAt: "desc" }, select, take: 60 }),
  ]);
  const saved = [...met, ...fresh].map((item) => item.french.trim()).filter((word) => word && word.split(/\s+/u).length <= 5 && !taken.has(normalizeWord(word)));
  const kept = theme.slice(0, count);
  const room = count - kept.length;
  // Saved words fill what the plan leaves, with at least one new word when the plan's are all known.
  const invent = kept.length ? Math.max(0, room - 3) : Math.ceil(count / 2);
  const pick = Math.min(room - invent, new Set(saved).size);
  return { theme: kept, saved: [...new Set(saved)].slice(0, 40), pick, invent: room - pick };
}
