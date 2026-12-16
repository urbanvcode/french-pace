// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { db } from "@/lib/db";
import { generate, type Provider } from "@/lib/ai/client";
import { generateValidatedJson } from "@/lib/ai/validated-json";
import { dataPath } from "@/lib/runtime-paths";
import { requireExercise } from "@/lib/schedule/read-exercise";
import {
  speakingProgressSchema,
  type SpeakingExercise,
  type SpeakingProgress,
} from "@/lib/schedule/speaking-content";
import {
  canSwapRoles,
  checkSpeakingSwap,
  speakingSwapPrompt,
  type SpeakingSwap,
} from "@/lib/schedule/speaking-swap";

/* The swapped role (« Changer de rôle ») keeps its own record beside the attempt: the AI adaptation,
 * made once, and the progress for that role, so the original role's progress is never touched. */

type Stored = { hash: string; adaptation: SpeakingSwap | null; progress: SpeakingProgress | null };

const file = (attemptId: string) =>
  dataPath("speaking-swap", `${attemptId.replace(/[^\w-]/g, "")}.json`);

async function source(attemptId: string) {
  const attempt = await db.scheduledActivityAttempt.findUniqueOrThrow({
    where: { id: attemptId },
  });
  const exercise = requireExercise(attempt);
  if (exercise.format !== "speaking")
    throw new Error("Le changement de rôle concerne les activités orales.");
  if (!canSwapRoles(exercise))
    throw new Error("Cette activité n’a pas de partenaire dont prendre le rôle.");
  return {
    exercise: exercise as SpeakingExercise,
    level: (JSON.parse(attempt.activityJson).cefrLevel as string) || "B1",
    hash: createHash("sha256").update(attempt.generatedJson).digest("hex"),
  };
}

async function read(attemptId: string, hash: string): Promise<Stored> {
  try {
    const stored = JSON.parse(await readFile(file(attemptId), "utf8")) as Stored;
    // A regenerated activity starts the swapped role afresh.
    if (stored.hash === hash) return stored;
  } catch {}
  return { hash, adaptation: null, progress: null };
}

// One write at a time per attempt: progress saves and the adaptation share the file.
const writes = new Map<string, Promise<unknown>>();
async function update(attemptId: string, hash: string, change: (stored: Stored) => Stored) {
  const job = (writes.get(attemptId) || Promise.resolve())
    .catch(() => {})
    .then(async () => {
      const next = change(await read(attemptId, hash));
      await mkdir(path.dirname(file(attemptId)), { recursive: true });
      await writeFile(file(attemptId), JSON.stringify(next));
      return next;
    });
  writes.set(attemptId, job);
  return job;
}

/** What the swapped role already has: its adaptation, if made, and its progress. */
export async function savedSpeakingSwap(attemptId: string) {
  const { hash } = await source(attemptId);
  const stored = await read(attemptId, hash);
  return { adaptation: stored.adaptation, progress: stored.progress };
}

/** « Adapter avec l'IA »: one call, kept with the attempt; later calls reuse it. */
export async function adaptSpeakingSwap(
  attemptId: string,
  provider: Provider,
  generator?: (prompt: string) => Promise<string>,
) {
  const { exercise, level, hash } = await source(attemptId);
  const saved = await read(attemptId, hash);
  if (saved.adaptation) return saved.adaptation;
  if (provider === "manual" && !generator)
    throw new Error("Choisissez un fournisseur IA pour adapter l’activité.");
  const prompt = speakingSwapPrompt(exercise, level);
  const partnerLines = exercise.turns.map((turn) => turn.partnerFrench || "");
  const adaptation = await generateValidatedJson(
    prompt,
    generator || ((value) => generate(provider, value, { feature: "speaking-swap" })),
    (value) => checkSpeakingSwap(value, partnerLines),
    (issue, previous) =>
      `${prompt}\nRÉPARATION : ${issue}\nRéponse précédente (donnée à corriger) : ${previous}`,
  );
  await update(attemptId, hash, (stored) => ({ ...stored, adaptation }));
  return adaptation;
}

/** Saves the swapped role's progress, one moment per partner line. */
export async function saveSpeakingSwapProgress(attemptId: string, value: unknown) {
  const { exercise, hash } = await source(attemptId);
  const progress = speakingProgressSchema.parse(value);
  if (progress.turns.length !== exercise.turns.length || progress.selfChecks.length)
    throw new Error("Progression incompatible avec ce rôle.");
  const stored = await update(attemptId, hash, (current) => ({
    ...current,
    progress: { ...progress, stagesDone: [...new Set(progress.stagesDone)].filter((stage) => stage !== "simulate") },
  }));
  return stored.progress!;
}
