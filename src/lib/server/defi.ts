// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "../db";
import { isRight, scoreRun, starsFor, themeOf, type DefiAnswer, type ScoredQuestion } from "../defi-rules";
import { dailyWordIds } from "../dashboard-discoveries";
import { addDays, localDate } from "../schedule/planner";

/*
 * Défi du jour (8 Dec 2026, private/docs/plans/gamification.md): five short rounds built each day from what
 * the learner already has (the word of the day, words due in Révision, their own example sentences,
 * the reading exam sets). Nothing is generated and nothing calls an AI. The same day always gives the
 * same défi, so a past day can be replayed. Seven rounds, three lives, points with a combo and a boss. One scored attempt a day; finishing it counts the day
 * for the streak. Micro-écoute waits for the learner's yes on the ElevenLabs credits.
 */
export const DEFI_KIND = "defi_du_jour";

export type DefiQuestion = ScoredQuestion & { prompt: string; detail?: string; wordId?: string; wordOfDay?: boolean; withText?: boolean };
export type DefiRoundId = "warm" | "match" | "truefalse" | "complete" | "order" | "read" | "boss";
export type DefiRound = { id: DefiRoundId; title: string; kind: string; text?: string; textTitle?: string; boss?: boolean; questions: DefiQuestion[] };
export type Defi = { date: string; theme: { id: string; name: string }; rounds: DefiRound[] };
export type DefiResult = { date: string; stars: number; right: number; total: number; bestCombo: number; seconds: number; theme: string; wordOfDayRight: boolean; points: number };

/** A small seeded random, so a day's défi is the same on every visit. */
function seeded(text: string) {
  let value = [...text].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7);
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}
const shuffle = <T,>(items: T[], rand: () => number) => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};
const pickChoices = (right: string, others: string[], rand: () => number, count = 3) => {
  const wrong = shuffle([...new Set(others.filter((o) => o && o.toLowerCase() !== right.toLowerCase()))], rand).slice(0, count - 1);
  const choices = shuffle([right, ...wrong], rand);
  return { choices, answer: choices.indexOf(right) };
};
/** Where a word stands alone in a sentence (not inside a longer word), or -1. */
function wordAt(sentence: string, word: string) {
  const lower = sentence.toLowerCase();
  const target = word.toLowerCase();
  for (let at = lower.indexOf(target); at >= 0; at = lower.indexOf(target, at + 1)) {
    const before = lower.charAt(at - 1);
    const after = lower.charAt(at + target.length);
    if (!/\p{L}/u.test(before) && !/\p{L}/u.test(after)) return at;
  }
  return -1;
}
/** The meaning's first sense, short enough for a button. */
const firstSense = (english: string) => {
  // A comma inside brackets belongs to the sense: « to save (money, time) » stays whole.
  let depth = 0;
  for (let i = 0; i < english.length; i++) {
    const ch = english[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if ((ch === "," || ch === ";") && depth === 0) return english.slice(0, i).trim();
  }
  return english.trim();
};

const unitSchema = z.object({
  id: z.string(),
  documents: z.array(z.object({ title: z.string().catch(""), body: z.string().catch("") })).catch([]),
  questions: z
    .array(
      z.object({
        id: z.string(),
        questionFrench: z.string(),
        options: z.record(z.string(), z.string()),
        correctOption: z.string(),
      }),
    )
    .catch([]),
  difficultyLevel: z.string().catch("B1"),
});
type Unit = z.infer<typeof unitSchema>;

async function readingUnits(): Promise<Unit[]> {
  const sets = await db.practiceSession.findMany({ where: { kind: "reading_exam_set" }, select: { id: true, questionsJson: true }, orderBy: { createdAt: "asc" } });
  return sets.flatMap((set) => {
    try {
      const raw: unknown = JSON.parse(set.questionsJson);
      return Array.isArray(raw)
        ? raw.flatMap((item) => {
            const unit = unitSchema.safeParse(item);
            return unit.success && unit.data.questions.length && unit.data.documents.some((d) => d.body.trim())
              ? [{ ...unit.data, id: `${set.id}:${unit.data.id}` }]
              : [];
          })
        : [];
    } catch {
      return [];
    }
  });
}

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const levelIndex = (level: string) => Math.max(0, LEVELS.indexOf(level.toUpperCase().slice(0, 2)));

function unitQuestions(unit: Unit, take: number, rand: () => number, boss = false): DefiQuestion[] {
  return unit.questions.slice(0, take).map((q) => {
    const letters = Object.keys(q.options).sort();
    const texts = letters.map((letter) => q.options[letter]);
    const order = shuffle(letters.map((_, i) => i), rand);
    return {
      id: `${unit.id}:${q.id}`,
      type: "choice" as const,
      prompt: q.questionFrench,
      choices: order.map((i) => texts[i]),
      answer: order.indexOf(letters.indexOf(q.correctOption)),
      withText: true,
      boss,
    };
  });
}

/** The day's défi. The same date always gives the same rounds while the words stay the same. */
export async function buildDefi(date = localDate()): Promise<Defi> {
  const rand = seeded(`defi:${date}`);
  const theme = themeOf(date);
  const words = await db.vocabularyItem.findMany({
    where: { saved: true },
    select: { id: true, french: true, english: true, partOfSpeech: true, contextSentence: true, nextReviewDate: true, createdAt: true },
    orderBy: { id: "asc" },
  });
  const rounds: DefiRound[] = [];

  if (words.length >= 4) {
    const byId = new Map(words.map((w) => [w.id, w]));
    const dayEnd = new Date(`${addDays(date, 1)}T00:00:00`);
    const ofDay = dailyWordIds(words, date)[0];
    const due = words.filter((w) => w.id !== ofDay && w.nextReviewDate < dayEnd).sort((a, z) => +a.nextReviewDate - +z.nextReviewDate);
    const pool = due.length >= 2 ? due.slice(0, 12) : shuffle(words.filter((w) => w.id !== ofDay), rand);
    const warm = [byId.get(ofDay)!, ...shuffle(pool, rand).slice(0, 2)].filter(Boolean);
    const meanings = words.map((w) => firstSense(w.english));
    rounds.push({
      id: "warm",
      title: "Échauffement",
      kind: "Mot du jour et mots à revoir",
      questions: warm.map((w, i) => ({
        id: `warm:${w.id}`,
        prompt: w.french,
        detail: i === 0 ? "Mot du jour" : due.includes(w) ? "À revoir" : "Vos mots",
        type: "choice" as const,
        wordId: w.id,
        wordOfDay: i === 0,
        ...pickChoices(firstSense(w.english), shuffle(meanings, rand), rand),
      })),
    });

    const used = new Set(warm.map((w) => w.id));
    const fresh = () => shuffle(words.filter((w) => !used.has(w.id)), rand);

    // Paires: five words and their meanings, matched against one clock.
    const pairs = fresh()
      .filter((w, i, all) => all.findIndex((o) => firstSense(o.english) === firstSense(w.english)) === i)
      .slice(0, 5);
    if (pairs.length >= 4) {
      pairs.forEach((w) => used.add(w.id));
      const board = shuffle(pairs.map((w) => firstSense(w.english)), rand);
      rounds.push({
        id: "match",
        title: "Paires",
        kind: "Reliez chaque mot à son sens, contre la montre",
        questions: pairs.map((w) => ({ id: `match:${w.id}`, type: "match" as const, prompt: w.french, wordId: w.id, choices: board, answer: board.indexOf(firstSense(w.english)) })),
      });
    }

    // Vrai ou faux: a word and a meaning, half of them wrong, answered fast.
    const quick = fresh().slice(0, 4);
    if (quick.length === 4) {
      quick.forEach((w) => used.add(w.id));
      rounds.push({
        id: "truefalse",
        title: "Vrai ou faux",
        kind: "Sept secondes par mot",
        questions: quick.map((w, i) => {
          const truthful = (i + Math.floor(rand() * 2)) % 2 === 0;
          const other = shuffle(words.filter((o) => firstSense(o.english) !== firstSense(w.english)), rand)[0];
          return {
            id: `truefalse:${w.id}`,
            type: "truefalse" as const,
            prompt: `${w.french} = ${truthful || !other ? firstSense(w.english) : firstSense(other.english)}`,
            wordId: w.id,
            choices: ["Vrai", "Faux"],
            answer: truthful || !other ? 0 : 1,
          };
        }),
      });
    }

    // The learner's own example sentences, with the word taken out.
    const withSentence = shuffle(
      words.filter((w) => !used.has(w.id) && w.contextSentence && w.contextSentence.length < 180 && wordAt(w.contextSentence, w.french) >= 0),
      rand,
    ).slice(0, 2);
    if (withSentence.length) {
      rounds.push({
        id: "complete",
        title: "Le bon mot",
        kind: "Une phrase de vos mots, un mot à remettre",
        questions: withSentence.map((w) => {
          const at = wordAt(w.contextSentence!, w.french);
          const sentence = `${w.contextSentence!.slice(0, at)}…${w.contextSentence!.slice(at + w.french.length)}`;
          const same = words.filter((o) => o.partOfSpeech === w.partOfSpeech && o.id !== w.id).map((o) => o.french);
          return { id: `complete:${w.id}`, type: "choice" as const, prompt: sentence, detail: "Complétez", wordId: w.id, ...pickChoices(w.french, shuffle(same.length >= 2 ? same : words.map((o) => o.french), rand), rand) };
        }),
      });
    }

    // Dans l'ordre: one of their short sentences, its words shuffled.
    const tokensOf = (text: string) => text.replace(/[.!?…]+\s*$/u, "").split(/\s+/u).filter(Boolean);
    const orderWord = fresh().find((w) => {
      const n = w.contextSentence ? tokensOf(w.contextSentence).length : 0;
      return n >= 4 && n <= 9;
    });
    if (orderWord) {
      const solution = tokensOf(orderWord.contextSentence!);
      let choices = shuffle(solution, rand);
      for (let i = 0; i < 5 && choices.join(" ") === solution.join(" "); i++) choices = shuffle(solution, rand);
      rounds.push({
        id: "order",
        title: "Dans l’ordre",
        kind: "Remettez les mots de la phrase dans l’ordre",
        questions: [{ id: `order:${orderWord.id}`, type: "order", prompt: orderWord.french, detail: "Avec le mot", wordId: orderWord.id, choices, answer: -1, solution }],
      });
    }
  }

  const units = await readingUnits();
  if (units.length) {
    const easy = units.filter((u) => levelIndex(u.difficultyLevel) <= 2 && u.questions.length >= 2);
    const readUnit = shuffle(easy.length ? easy : units, rand)[0];
    const doc = readUnit.documents.find((d) => d.body.trim())!;
    rounds.push({ id: "read", title: "Micro-lecture", kind: `Un petit texte · niveau ${readUnit.difficultyLevel}`, textTitle: doc.title, text: doc.body, questions: unitQuestions(readUnit, 2, rand) });
    const hard = units.filter((u) => u.id !== readUnit.id).sort((a, z) => levelIndex(z.difficultyLevel) - levelIndex(a.difficultyLevel));
    const top = hard.filter((u) => levelIndex(u.difficultyLevel) === levelIndex(hard[0]?.difficultyLevel || "A1"));
    const boss = shuffle(top, rand)[0];
    if (boss) {
      const bossDoc = boss.documents.find((d) => d.body.trim())!;
      rounds.push({ id: "boss", title: "Question boss", kind: `Compréhension écrite · niveau ${boss.difficultyLevel} · points doublés`, boss: true, textTitle: bossDoc.title, text: bossDoc.body, questions: unitQuestions(boss, 1, rand, true) });
    }
  }
  return { date, theme, rounds };
}

const metaSchema = z.object({
  stars: z.number().int().min(1).max(3),
  bestCombo: z.number().int().min(0),
  theme: z.string(),
  wordOfDayRight: z.boolean().catch(false),
  points: z.number().int().min(0).catch(0),
});

/** Every scored défi, oldest first. */
export async function defiResults(): Promise<DefiResult[]> {
  const rows = await db.practiceSession.findMany({ where: { kind: DEFI_KIND, status: "completed" }, orderBy: { reference: "asc" } });
  return rows.flatMap((row) => {
    const meta = metaSchema.safeParse(JSON.parse(row.metaJson || "{}"));
    return meta.success && row.reference
      ? [{ date: row.reference, right: row.score, total: row.questionCount, seconds: row.durationSeconds || 0, ...meta.data }]
      : [];
  });
}

/** Minutes of Défi each day, for the streak and the weekly ring. */
export async function defiMinutesByDate() {
  const minutes = new Map<string, number>();
  for (const r of await defiResults()) minutes.set(r.date, Math.max(1, Math.round(r.seconds / 60)));
  return minutes;
}

export class DefiError extends Error {}

/**
 * Saves today's scored défi. Answers are checked against the day's own défi, so the score is the
 * server's. Words missed come back in Révision today. A second attempt is practice and isn't kept.
 */
export async function saveDefi(input: { date: string; answers: Record<string, { a?: DefiAnswer; ms?: number }>; seconds: number }, today = localDate()) {
  if (input.date !== today) throw new DefiError("Seul le défi d’aujourd’hui est noté ; les autres jours se rejouent pour s’entraîner.");
  const id = `defi-${today}`;
  if (await db.practiceSession.findUnique({ where: { id } })) throw new DefiError("Le défi d’aujourd’hui est déjà noté.");
  const defi = await buildDefi(today);
  const questions = defi.rounds.flatMap((r) => r.questions);
  const { right, points, bestCombo } = scoreRun(questions, input.answers);
  const missedWords = questions.filter((q) => q.wordId && input.answers[q.id] && !isRight(q, input.answers[q.id].a)).map((q) => q.wordId!);
  const wordOfDayRight = questions.some((q) => q.wordOfDay && isRight(q, input.answers[q.id]?.a));
  const stars = starsFor(right, questions.length, bestCombo);
  const seconds = Math.max(30, Math.min(3600, Math.round(input.seconds)));
  await db.practiceSession.create({
    data: {
      id,
      kind: DEFI_KIND,
      reference: today,
      questionsJson: "[]",
      metaJson: JSON.stringify({ stars, bestCombo, theme: defi.theme.id, wordOfDayRight, points }),
      status: "completed",
      questionCount: questions.length,
      score: right,
      durationSeconds: seconds,
      completedAt: new Date(),
    },
  });
  if (missedWords.length) {
    const now = new Date();
    await db.vocabularyItem.updateMany({ where: { id: { in: missedWords }, nextReviewDate: { gt: now } }, data: { nextReviewDate: now } });
  }
  const best = Math.max(0, ...(await defiResults()).filter((r) => r.date !== today).map((r) => r.points));
  return { date: today, stars, right, total: questions.length, bestCombo, seconds, theme: defi.theme.id, wordOfDayRight, points, best, missed: missedWords.length };
}
