// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Provider } from "@/lib/ai/client";
import { audioOf } from "@/lib/listening-set/shape";
import type { ListeningExercise } from "@/lib/schedule/listening-content";
import { listActivityAudio, quoteActivityAudio, startActivityAudio } from "./activity-audio-versions";

type Exercise = Omit<ListeningExercise, "questions">;
export type SetAudio = { state: "ready" | "working" | "failed" | "none"; share: number };

/** Where each recording of a long listening stands. */
export async function listeningSetAudio(attemptId: string, exercise: Exercise): Promise<SetAudio[]> {
  return Promise.all((exercise.audios ?? []).map(async (_, index) => {
    const versions = await listActivityAudio(attemptId, audioOf(exercise, index)), working = versions.find(({ status }) => status === "queued" || status === "running");
    if (versions.some(({ status, audio }) => status === "ready" && audio)) return { state: "ready" as const, share: 100 };
    if (working) return { state: "working" as const, share: working.total ? Math.round((100 * Math.min(working.completed, working.total)) / working.total) : 0 };
    return { state: versions.some(({ status }) => status === "failed") ? ("failed" as const) : ("none" as const), share: 0 };
  }));
}

/** Records those that have nothing yet, in order. One that fails doesn't hold the others back. */
export async function makeListeningSetAudio(attemptId: string, exercise: Exercise, provider: "local-natural" | "local-design" | "standard", aiProvider: Provider): Promise<SetAudio[]> {
  const before = await listeningSetAudio(attemptId, exercise);
  let failure: unknown = null, started = 0;
  for (const [index, { state }] of before.entries()) {
    if (state === "ready" || state === "working") continue;
    const recording = audioOf(exercise, index);
    try {
      const { version } = await quoteActivityAudio(attemptId, recording, { provider, voices: {}, maxCredits: 1 }, undefined, aiProvider);
      await startActivityAudio(attemptId, recording, version.id);
      started++;
    } catch (error) { failure ??= error; }
  }
  if (failure && !started) throw failure;
  return listeningSetAudio(attemptId, exercise);
}
