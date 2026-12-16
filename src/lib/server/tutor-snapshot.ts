// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { db } from "@/lib/db";
import { localDate } from "@/lib/schedule/planner";
import { SKILLS } from "@/lib/tutor/parts";
import {
  capText,
  SNAPSHOT_KEYS,
  SNAPSHOT_SECTION_MAX,
  type SnapshotKey,
  type SnapshotSection,
} from "@/lib/tutor/context";

const RECENT_DAYS = 14;
const MISTAKES = 3;
const WORDS = 12;
const DAY = 86_400_000;

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const parsed = (json: string | null | undefined): unknown => {
  try {
    return json ? JSON.parse(json) : null;
  } catch {
    return null;
  }
};
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

async function planSection(now: Date): Promise<SnapshotSection | null> {
  const day = await db.scheduleDay.findFirst({
    where: { dateKey: localDate(now), schedule: { active: true } },
    orderBy: { schedule: { createdAt: "desc" } },
    select: { isRestDay: true, activitiesJson: true },
  });
  if (!day || day.isRestDay) return null;
  const list = parsed(day.activitiesJson);
  const open = (Array.isArray(list) ? list : []).map(record).filter((item) => typeof item.title === "string" && !item.checked);
  if (!open.length) return null;
  const targets: NonNullable<SnapshotSection["targets"]> = {};
  const lines = open.slice(0, 4).map((item, index) => {
    const href = typeof item.appLink === "string" && item.appLink.startsWith("/") ? item.appLink : "";
    if (href) targets[`plan-${index + 1}`] = { title: String(item.title), href };
    return `${item.title}${item.minutes ? ` (${item.minutes} min)` : ""}`;
  });
  return {
    key: "plan",
    label: "Plan du jour",
    detail: capText(lines.join(", "), 80),
    text: capText(`Reste à faire aujourd'hui : ${lines.join(" ; ")}`, SNAPSHOT_SECTION_MAX),
    targets,
    starter: {
      id: "plan",
      skill: SKILLS.includes(open[0].skill as (typeof SKILLS)[number]) ? (open[0].skill as (typeof SKILLS)[number]) : "reading",
      group: "Dans votre plan",
      text: `Aidez-moi à préparer : ${capText(String(open[0].title), 70)}`,
    },
  };
}

function questionText(session: { questionsJson: string }, questionId: string) {
  const stored = parsed(session.questionsJson);
  const list = Array.isArray(stored) ? stored : record(stored).questions;
  if (!Array.isArray(list)) return "";
  const found = list.map(record).find((item, index) => String(item.id ?? index) === questionId);
  const text = found?.question ?? found?.prompt ?? found?.sentence;
  return typeof text === "string" ? text : "";
}

async function mistakesSection(now: Date): Promise<SnapshotSection | null> {
  const rows = await db.practiceAnswer.findMany({
    where: {
      correct: false,
      createdAt: { gte: new Date(now.getTime() - RECENT_DAYS * DAY) },
    },
    orderBy: { createdAt: "desc" },
    take: MISTAKES * 4,
    select: {
      questionId: true,
      session: { select: { questionsJson: true, kind: true } },
    },
  });
  const seen = new Set<string>();
  const texts: string[] = [];
  for (const row of rows) {
    const text = capText(questionText(row.session, row.questionId), 130);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    texts.push(text);
    if (texts.length === MISTAKES) break;
  }
  if (!texts.length) return null;
  return {
    key: "mistakes",
    label: plural(texts.length, "erreur de quiz", "erreurs de quiz"),
    detail: capText(texts[0], 80),
    text: capText(`Questions récemment manquées : ${texts.join(" | ")}`, SNAPSHOT_SECTION_MAX),
    starter: {
      id: "erreurs",
      skill: "grammar",
      group: "Vos erreurs",
      text: `Revoyons ${texts.length === 1 ? "ma dernière erreur" : `mes ${texts.length} dernières erreurs`} de quiz.`,
    },
  };
}

async function wordsSection(): Promise<SnapshotSection | null> {
  const rows = await db.vocabularyItem.findMany({
    where: { saved: true, status: { not: "mastered" } },
    orderBy: { lastReviewedAt: { sort: "desc", nulls: "last" } },
    take: WORDS,
    select: { french: true },
  });
  if (!rows.length) return null;
  const words = rows.map((row) => row.french);
  return {
    key: "words",
    label: plural(rows.length, "mot enregistré", "mots enregistrés"),
    detail: capText(words.slice(0, 4).join(", "), 80),
    text: capText(`Mots enregistrés, encore à apprendre : ${words.join(", ")}`, SNAPSHOT_SECTION_MAX),
    starter: {
      id: "mots-enregistres",
      skill: "vocabulary",
      group: "Vos mots",
      text: `Faites-moi réviser ${rows.length === 1 ? "mon mot enregistré" : `mes ${rows.length} mots enregistrés`}.`,
    },
  };
}

async function writingSection(now: Date): Promise<SnapshotSection | null> {
  const row = await db.writingSubmission.findFirst({
    where: { submittedAt: { gte: new Date(now.getTime() - RECENT_DAYS * DAY) } },
    orderBy: { submittedAt: "desc" },
    select: { userText: true, estimatedCefr: true, prompt: { select: { title: true } } },
  });
  if (!row) return null;
  return {
    key: "writing",
    label: "Dernier écrit",
    detail: capText(row.prompt?.title ?? "Votre dernier texte", 80),
    text: capText(
      `Dernier texte écrit (niveau estimé ${row.estimatedCefr}), début : ${row.userText}`,
      SNAPSHOT_SECTION_MAX,
    ),
    starter: { id: "dernier-ecrit", skill: "writing", group: "Votre écrit", text: "Reprenons mon dernier écrit." },
  };
}

/**
 * A short read of the learner's work, sent with each message. Read-only. A section that can't be
 * read is left out, and the chat carries on without it.
 */
export async function readTutorSnapshot(
  exclude: readonly SnapshotKey[] = [],
  now = new Date(),
): Promise<SnapshotSection[]> {
  const readers: Record<SnapshotKey, () => Promise<SnapshotSection | null>> = {
    plan: () => planSection(now),
    mistakes: () => mistakesSection(now),
    words: () => wordsSection(),
    writing: () => writingSection(now),
  };
  const results = await Promise.all(
    SNAPSHOT_KEYS.filter((key) => !exclude.includes(key)).map((key) =>
      readers[key]().catch((error) => {
        console.error(`[tutor] snapshot section ${key} failed`, error);
        return null;
      }),
    ),
  );
  return results.filter((section): section is SnapshotSection => !!section);
}
