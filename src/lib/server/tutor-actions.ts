// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { onDemandActivity, onDemandSchema } from "@/lib/schedule/on-demand";
import { activitiesFor, formatDate, localDate } from "@/lib/schedule/planner";
import type { tutorActionRequestSchema, TutorActionResult } from "@/lib/tutor/actions";
import { comparable, type TutorAction } from "@/lib/tutor/parts";
import type { z } from "zod";
import { addOnDemandActivity } from "./on-demand-activity";
import { createNote } from "./tutor-store";

type Request = z.infer<typeof tutorActionRequestSchema>;
type Skill = NonNullable<Extract<TutorAction, { type: "add-to-plan" }>["skill"]>;

/** The same words give the same id, so a second click on a reloaded page adds nothing. */
function stableId(...parts: string[]) {
  const hex = createHash("sha256").update(parts.join("\n")).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** The on-demand request for a skill and topic, with each skill's plainest format. */
function activityInput(id: string, dateKey: string, level: string, skill: Skill, topic: string, minutes = 15) {
  const fitted = Math.min(60, Math.max(5, minutes));
  const format = (
    { grammar: "interactive", vocabulary: "interactive", reading: "reading", listening: "listening", writing: "writing", speaking: "speaking" } as const
  )[skill];
  return onDemandSchema.parse({
    requestId: id,
    dateKey,
    skill,
    format,
    level,
    topic: topic.slice(0, 250),
    minutes: fitted,
    readingPassageCount: fitted <= 15 ? 1 : 2,
    ...(skill === "writing" ? { writingExam: "general", writingTask: "opinion" } : {}),
    ...(skill === "speaking" ? { speakingExam: "general", speakingTask: "presentation" } : {}),
  });
}

async function learnerLevel(level: Request["level"]) {
  if (level) return level;
  const plan = await db.studySchedule.findFirst({
    where: { active: true, track: { not: "on_demand" } },
    orderBy: { createdAt: "desc" },
    select: { currentLevel: true },
  });
  return plan?.currentLevel ?? "B1";
}

/**
 * "Ouvrir dans Activités": an on-demand activity on the skill and topic, which the Activités screen
 * opens at once. It writes the activity by AI there, as any activity does, not here.
 */
async function startActivity(action: Extract<TutorAction, { type: "start-activity" }>, today: string, level: string) {
  const id = stableId("tutor-activity", today, action.skill, comparable(action.topic));
  const { scheduleId, activityId } = await addOnDemandActivity(
    activityInput(id, today, level, action.skill, action.topic, action.minutes),
  );
  return {
    status: "done",
    message: "Ouvert dans Activités",
    href: `/flashcards?${new URLSearchParams({ tab: "activities", schedule: scheduleId, activity: activityId })}`,
    go: true,
  } satisfies TutorActionResult;
}

const NO_PLAN: TutorActionResult = {
  status: "blocked",
  message: "Vous n’avez pas encore de plan. Créez-en un dans Planifier, puis réessayez.",
  href: "/schedule",
};

/**
 * "Ajouter à mon plan": a task on the next day of the active plan still open, from today. A rest day
 * or a finished day is skipped, so that adding a task can't undo a finished day or hurt a streak.
 */
async function addToPlan(action: Extract<TutorAction, { type: "add-to-plan" }>, today: string, level: string): Promise<TutorActionResult> {
  const plan = await db.studySchedule.findFirst({
    where: { active: true, track: { not: "on_demand" } },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (!plan) return NO_PLAN;
  // No skill given: a targeted quiz on the title is the plainest task that opens and can be done.
  const skill = action.skill ?? "grammar";
  return db.$transaction(async (tx) => {
    const days = await tx.scheduleDay.findMany({
      where: { scheduleId: plan.id, dateKey: { gte: today } },
      orderBy: { dateKey: "asc" },
    });
    const wanted = comparable(action.title);
    const present = days.find((day) =>
      activitiesFor(day).some((item) => !item.checked && item.skill === skill && comparable(item.title) === wanted),
    );
    if (present) return { status: "already", message: "Déjà dans votre plan", href: "/schedule" };
    const day = days.find((item) => !item.isRestDay && !item.completed);
    if (!day)
      return {
        status: "blocked",
        message: "Votre plan n’a plus de jour ouvert. Prolongez-le dans Planifier, puis réessayez.",
        href: "/schedule",
      };
    const input = activityInput(stableId("tutor-plan", plan.id, day.dateKey, skill, wanted), day.dateKey, level, skill, action.title, action.minutes);
    await tx.scheduleDay.update({
      where: { id: day.id },
      data: {
        activitiesJson: JSON.stringify([...activitiesFor(day), { ...onDemandActivity(input), title: action.title }]),
        totalMinutes: day.totalMinutes + input.minutes,
      },
    });
    await tx.studySchedule.update({ where: { id: plan.id }, data: { updatedAt: new Date() } });
    return {
      status: "done",
      message: day.dateKey === today ? "Ajouté au plan d’aujourd’hui" : `Ajouté au plan du ${formatDate(day.dateKey)}`,
      href: "/schedule",
    };
  });
}

/** Keeps its own words, so the same sentence twice is still one note. */
async function saveNote(action: Extract<TutorAction, { type: "save-note" }>, conversationId?: string): Promise<TutorActionResult> {
  const notes = await db.tutorNote.findMany({ where: { profileId: "default" }, select: { text: true } });
  if (notes.some((note) => comparable(note.text) === comparable(action.text)))
    return { status: "already", message: "Déjà dans vos notes" };
  await createNote(action.text, conversationId);
  return { status: "done", message: "Note gardée" };
}

export async function runActionRequest({ action, conversationId, level, today }: Request): Promise<TutorActionResult> {
  const date = today ?? localDate();
  switch (action.type) {
    case "start-activity":
      return startActivity(action, date, await learnerLevel(level));
    case "add-to-plan":
      return addToPlan(action, date, await learnerLevel(level));
    case "save-note":
      return saveNote(action, conversationId);
    case "open-lesson":
      // A link, handled in the page: there's nothing for the server to do.
      return { status: "failed", message: "Ce lien n’est plus disponible." };
  }
}
