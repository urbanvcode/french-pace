// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { generate, turnDeadline, type Provider } from "@/lib/ai/client";
import { db } from "@/lib/db";
import { sceneLabels, type ListeningScene } from "@/lib/listening-scene";
import { validateActivityExercise } from "@/lib/schedule/activity-content";
import { missionForPrompt } from "@/lib/schedule/format-contract";
import type { Activity } from "@/lib/schedule/planner";
import { readExercise } from "@/lib/schedule/read-exercise";
import type { ScriptRequest } from "@/lib/spoken-script/prompt";
import { writeListening, type ScriptCall, type WrittenListening } from "@/lib/spoken-script/write";
import { reportPreparation } from "./activity-job";
import { checkExerciseFitsActivity, saveGeneratedExercise } from "./activity-attempt-save";
import { writeScript } from "./script-writer";

const TOTAL_MS = 14 * 60_000, TURN_MS = 5 * 60_000;

/**
 * The listening activities written the new way: with Codex, and only invented scenes. News and talks on
 * a real source keep the old way, which checks every fact, and so does a dictation.
 */
export function writesSpokenScript(activity: Activity, provider: string) {
  const kind = activity.listeningPresentation ?? "dialogue";
  return provider === "codex-cli" && activity.skill === "listening" && kind !== "news" && (kind === "dialogue" || !!activity.brief) &&
    activity.listeningType !== "dictation" && !activity.listeningObjectives?.includes("dictation");
}

/** How long, and how many questions: a longer slot hears more. */
export function listeningSize(activity: Pick<Activity, "minutes" | "cefrLevel">) {
  const [min, max, questions] = activity.minutes >= 40 ? [380, 480, 8] : activity.minutes >= 25 ? [300, 390, 7] : [210, 290, 6], more = /^[BC]2|C1/u.test(activity.cefrLevel || "B1") ? 1.1 : 1;
  return { words: { min: Math.round(min * more), max: Math.round(max * more) }, questions };
}
export const scriptKind = (activity: Activity): ScriptRequest["kind"] => {
  const types = [activity.listeningType, ...(activity.listeningObjectives ?? [])];
  if ((activity.listeningPresentation ?? "dialogue") !== "dialogue") return "voice";
  return types.includes("chronology") ? "story" : types.includes("announcement") ? "notice" : "talk";
};

export function listeningScriptCall(provider: Provider, onPhase?: (phase: Parameters<ScriptCall>[1]) => void | Promise<void>): ScriptCall {
  const total = turnDeadline(TOTAL_MS);
  return async (prompt, phase) => {
    await onPhase?.(phase);
    const deadlines = [total, turnDeadline(TURN_MS)];
    if (phase === "script") return writeScript("listening", prompt, { deadlines });
    return generate(provider, prompt, phase === "questions" ? { feature: "listening-questions", task: "atelier-writing", deadlines } : { feature: "listening-check", task: "atelier-check", deadlines });
  };
}

/** What the audio player and the correction need, from what was written. */
export function listeningExercise({ script, played, mission, questions, order }: WrittenListening, activity: Activity) {
  const turns = script.turns.map((turn, n) => ({ speakerId: turn.who, text: turn.text, ...played[n] })), third = Math.max(1, Math.ceil(turns.length / 3));
  const label = { detail: "details", reason: "details", deduction: "inference", attitude: "inference", purpose: "inference", meaning: "inference" } as const;
  const own = activity.listeningObjectives;
  const objective = (kind: keyof typeof label) => { const plain = label[kind]; return !own?.length || own.includes(plain) ? plain : own[0]; };
  return {
    format: "listening" as const,
    listeningType: activity.listeningType ?? "details",
    title: script.title,
    activityMission: mission,
    instructions: "Écoutez une première fois sans lire, puis choisissez une réponse par question. Réécoutez autant que vous voulez.",
    dialoguePlan: {
      communicationMode: script.mode,
      listeningPerspective: script.mode === "phone_call" ? "Vous entendez la conversation comme si vous étiez à côté du téléphone." : "Vous êtes tout près, comme quelqu’un qui passe par là.",
      situation: script.situation,
      speakerGoals: script.speakers.map(({ id, role, wants }) => ({ speakerId: id, personality: role, baselineEmotion: "calm" as const, intention: wants })),
      beats: ["Le début de la scène", "Ce qui se complique", "Comment ils s’en sortent"].map((purpose, at) => ({ purpose, turnIndexes: turns.map((_, n) => n).slice(at * third, (at + 1) * third) })).filter(({ turnIndexes }) => turnIndexes.length),
    },
    scene: { setting: script.place in sceneLabels ? (script.place as ListeningScene) : ("studio" as const), description: script.placeNote },
    speakers: script.speakers.map(({ id, name, gender, role, channel }) => ({ id, name, gender, role, channel })),
    turns,
    questions: [
      ...questions.map((question, index) => ({
        id: `q${index + 1}`,
        learningObjective: "Comprendre à l’oral.",
        practiceFormat: "choice" as const,
        responseType: "choice" as const,
        question: question.question,
        ...(question.english ? { questionEnglish: question.english } : {}),
        options: question.options,
        ...(question.optionsEnglish ? { optionsEnglish: question.optionsEnglish } : {}),
        correctIndex: question.correct,
        explanation: question.why.map((why, at) => `${at + 1}. ${why.replace(/\s*\n+\s*/gu, " ")}`).join("\n"),
        explanationEnglish: "",
        evidence: question.proof,
        evidenceTurnIndex: question.turn,
        listeningObjective: objective(question.kind),
      })),
      ...(order.length
        ? [{
            id: "ordre",
            learningObjective: "Remettre les moments d’une histoire dans l’ordre.",
            practiceFormat: "typed_gap" as const,
            responseType: "text" as const,
            question: "Remettez les moments de l’histoire dans l’ordre où ils se sont passés.",
            options: [],
            expectedAnswer: order.map(({ text }) => text).join(" → "),
            correctIndex: 0,
            explanation: `Dans l’ordre : ${order.map(({ text }) => text).join(" ; ")}.`,
            explanationEnglish: "",
            evidence: order[0].proof,
            listeningObjective: "chronology" as const,
            task: { kind: "chronology" as const, items: order.map(({ text, proof }, n) => ({ id: `m${n + 1}`, text, evidence: proof })), correctOrder: order.map((_, n) => `m${n + 1}`) },
          }]
        : []),
    ],
    positionsBalanced: true,
    hints: [],
  };
}

/** A listening activity whose script comes first, written for the ear. */
export async function generateSpokenListening(input: { attempt: { id: string; requestId: string }; activity: Activity; token: string; cast: string; scenes: string[]; call: ScriptCall }) {
  const { attempt, activity } = input, brief = activity.brief ? missionForPrompt(activity).brief : undefined, size = listeningSize(activity), kind = scriptKind(activity);
  const earlier = await db.scheduledActivityAttempt.findMany({ where: { format: "listening", generatedJson: { not: "" }, id: { not: attempt.id } }, orderBy: { createdAt: "desc" }, take: 12, select: { generatedJson: true, schemaVersion: true } });
  const avoid = earlier.flatMap((row) => { const read = readExercise(row); return read.status === "readable" && read.exercise.format === "listening" ? [`${read.exercise.title} : ${read.exercise.dialoguePlan?.situation ?? ""}`.slice(0, 200)] : []; });
  // The ordering takes a question's place: an audio holds eight.
  const questions = kind === "story" ? size.questions - 1 : size.questions;
  const written = await writeListening(
    {
      level: activity.cefrLevel || "B1",
      day: brief ? { theme: brief.theme, topic: brief.mission?.topic, situation: brief.mission?.situation } : { theme: activity.customTopic || activity.title, about: activity.objective },
      kind,
      words: size.words,
      dayWords: brief?.targets.words.slice(0, 6) ?? [],
      avoid: [...new Set(avoid)],
      cast: input.cast,
      places: input.scenes,
      questions,
      least: Math.max(4, questions - 2),
    },
    input.call,
    attempt.id,
  );
  const exercise = validateActivityExercise(listeningExercise(written, activity), "listening");
  checkExerciseFitsActivity(activity, exercise);
  await reportPreparation(attempt.requestId, { stage: "saving" });
  await saveGeneratedExercise({ attemptId: attempt.id, claim: { leaseToken: input.token }, activity, exercise });
}
