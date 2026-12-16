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
  checkSpeakingNotes,
  speakingNotesPrompt,
  type SpeakingNotes,
} from "@/lib/speaking-notes";

const file = (attemptId: string) =>
  dataPath("speaking-notes", `${attemptId.replace(/[^\w-]/g, "")}.json`);

async function source(attemptId: string) {
  const attempt = await db.scheduledActivityAttempt.findUniqueOrThrow({
    where: { id: attemptId },
  });
  const exercise = requireExercise(attempt);
  if (exercise.format !== "speaking")
    throw new Error("Cette analyse concerne les activités orales.");
  // Every line the learner meets, traps included: notes never reveal which way fits.
  const text = [
    exercise.situation,
    ...exercise.turns.flatMap((turn) => [
      turn.partnerFrench || "",
      ...turn.options.map((option) => option.french),
    ]),
  ]
    .filter(Boolean)
    .join("\n");
  return {
    text,
    level: JSON.parse(attempt.activityJson).cefrLevel || "B1",
    expressions: exercise.phraseBank.map((phrase) => phrase.french),
    hash: createHash("sha256").update(attempt.generatedJson).digest("hex"),
  };
}

/** Saved notes for this activity's current content, if any. */
export async function savedSpeakingNotes(attemptId: string) {
  const { hash } = await source(attemptId);
  try {
    const stored = JSON.parse(await readFile(file(attemptId), "utf8"));
    return stored.hash === hash ? (stored.notes as SpeakingNotes) : null;
  } catch {
    return null;
  }
}

/** Asks the AI once per activity version; later calls reuse the saved notes
 * unless the learner asks for a fresh analysis. */
export async function speakingNotes(
  attemptId: string,
  provider: Provider,
  generator?: (prompt: string) => Promise<string>,
  refresh = false,
) {
  const saved = refresh ? null : await savedSpeakingNotes(attemptId);
  if (saved) return saved;
  if (provider === "manual" && !generator)
    throw new Error("Choisissez un fournisseur IA pour analyser l’activité.");
  const { text, level, expressions, hash } = await source(attemptId);
  const prompt = speakingNotesPrompt(text, level, expressions);
  const notes = await generateValidatedJson(
    prompt,
    generator || ((value) => generate(provider, value, { feature: "speaking-notes" })),
    (value) => checkSpeakingNotes(value, text),
    (issue, previous) =>
      `${prompt}\nRÉPARATION : ${issue}\nRéponse précédente (donnée à corriger) : ${previous}`,
  );
  await mkdir(path.dirname(file(attemptId)), { recursive: true });
  await writeFile(file(attemptId), JSON.stringify({ hash, notes }));
  return notes;
}
