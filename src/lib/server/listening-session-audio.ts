// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { writeFileAtomic } from "./atomic-file";
import { createHash } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import type {
  ListeningAudio,
  ListeningAudioProgress,
} from "../listening-audio";
import {
  listeningAudioDir,
  prepareListeningAudio,
  readListeningPcm,
} from "./listening-audio";

type Exercise = Parameters<typeof prepareListeningAudio>[0];
type Options = NonNullable<Parameters<typeof prepareListeningAudio>[2]>;
type SessionJob = {
  promise: Promise<ListeningAudio>;
  listeners: Set<NonNullable<Options["onProgress"]>>;
  latest?: ListeningAudioProgress;
};
const state = globalThis as typeof globalThis & {
  listeningSessionJobs?: Map<string, SessionJob>;
};
const jobs = (state.listeningSessionJobs ??= new Map());
const hash = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const sorted = (value: Record<string, string>) =>
  Object.entries(value).sort(([a], [b]) => a.localeCompare(b));

function bindingPath(
  attemptId: string,
  exercise: Exercise,
  overrides: Record<string, string>,
  options: Options,
) {
  // A session binding deliberately excludes current model availability/defaults.
  // Explicit voice/effect choices and audio content get their own retained version.
  return path.join(
    options.directory || listeningAudioDir,
    "sessions",
    `${hash([
      attemptId,
      exercise.speakers,
      exercise.turns,
      exercise.dialoguePlan || null,
      sorted(overrides),
      sorted(options.channels || {}),
    ])}.json`,
  );
}

export async function savedSessionListeningAudio(
  attemptId: string,
  exercise: Exercise,
  overrides: Record<string, string> = {},
  options: Options = {},
): Promise<ListeningAudio | null> {
  const directory = options.directory || listeningAudioDir;
  try {
    const binding = JSON.parse(
      await readFile(
        bindingPath(attemptId, exercise, overrides, options),
        "utf8",
      ),
    );
    if (
      typeof binding.audioId !== "string" ||
      !/^[a-f0-9]{64}$/.test(binding.audioId)
    )
      return null;
    const audio = JSON.parse(
      await readFile(path.join(directory, `${binding.audioId}.json`), "utf8"),
    ) as ListeningAudio;
    if (
      audio.id !== binding.audioId ||
      audio.segments.length !== exercise.turns.length
    )
      return null;
    readListeningPcm(await readFile(path.join(directory, `${audio.id}.wav`)));
    return audio;
  } catch {
    return null;
  }
}

export async function retainSessionListeningAudio(
  attemptId: string,
  exercise: Exercise,
  audio: ListeningAudio,
  overrides: Record<string, string> = {},
  options: Options = {},
) {
  const file = bindingPath(attemptId, exercise, overrides, options);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFileAtomic(
    file,
    JSON.stringify({
      audioId: audio.id,
      voices: audio.voices,
      savedAt: new Date().toISOString(),
    }),
    { makeDirectory: false },
  );
}

export async function prepareSessionListeningAudio(
  attemptId: string,
  exercise: Exercise,
  overrides: Record<string, string> = {},
  options: Options = {},
): Promise<ListeningAudio> {
  const file = bindingPath(attemptId, exercise, overrides, options);
  const notify = (progress: ListeningAudioProgress) => {
    try {
      options.onProgress?.(progress);
    } catch {}
  };
  const existing = jobs.get(file);
  if (existing) {
    existing.listeners.add(notify);
    if (existing.latest) notify(existing.latest);
    try {
      return await existing.promise;
    } finally {
      existing.listeners.delete(notify);
    }
  }
  const publish = (progress: ListeningAudioProgress) => {
    job.latest = progress;
    for (const listener of job.listeners) listener(progress);
  };
  const promise = Promise.resolve().then(async () => {
    const cached = await savedSessionListeningAudio(
      attemptId,
      exercise,
      overrides,
      options,
    );
    if (cached) {
      publish({
        stage: "ready",
        completed: exercise.turns.length,
        total: exercise.turns.length,
        cachedTurns: exercise.turns.length,
        startedAt: Date.now(),
      });
      return cached;
    }
    const audio = await prepareListeningAudio(exercise, overrides, {
      ...options,
      onProgress: publish,
    });
    await retainSessionListeningAudio(
      attemptId,
      exercise,
      audio,
      overrides,
      options,
    );
    return audio;
  });
  const job: SessionJob = { promise, listeners: new Set([notify]) };
  jobs.set(file, job);
  try {
    return await job.promise;
  } finally {
    jobs.delete(file);
  }
}
