// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { expect, type Page } from "./fixtures";
import { createHash } from "node:crypto";
import { listeningActivity, listeningExercise } from "../fixtures/listening-activity";
import { listeningWav } from "../../src/lib/server/listening-audio";
import { modernListeningExercise } from "../fixtures/listening-modern";
import { listeningExerciseSchema } from "../../src/lib/schedule/listening-content";
import { publicListeningTask } from "../../src/lib/listening-tasks";
import { speakingActivity, tcfSpeakingExercise, tefSpeakingExercise } from "../fixtures/speaking-activity";
import {
  checkedSpeakingProgress,
  chosenOption,
  emptySpeakingProgress,
  mergeSpeakingProgress,
  scoreSpeakingExercise,
  type SpeakingProgress,
} from "../../src/lib/schedule/speaking-content";

/**
 * Mocks for the 9.1c last-screens capture spec. Copied (not imported) from activity-audio-studio.spec.ts
 * and speaking-activity.spec.ts, so those specs stay untouched. Capture only.
 */
export async function setupAudio(
  page: Page,
  single = false,
  long = false,
  modern = false,
  group = false,
  femaleCast = false,
  recordedVoices?: Record<string, string>,
) {
  await page.route("**/api/audio-lab/elevenlabs", (route) =>
    route.fulfill({ json: { configured: false } }),
  );
  await page.route("**/api/listening-ambience", (route) =>
    route.fulfill({ json: {} }),
  );
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({
      json: {
        jobs: [],
        words: [],
        settings: { paused: false, autoClose: false },
      },
    }),
  );
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/practice?**", (route) =>
    route.fulfill({
      json: { savedCount: 0, dueCount: 0, active: null, history: { total: 0 } },
    }),
  );
  const base = modern ? modernListeningExercise : listeningExercise;
  const exercise = listeningExerciseSchema.parse(
    single
      ? {
          ...base,
          speakers: [base.speakers[0]],
          turns: base.turns.map((turn) => ({
            ...turn,
            speakerId: "lea",
          })),
        }
      : { ...base, turns: [...base.turns] },
  );
  if (group) {
    exercise.speakers = [
      { id: "lea", name: "Léa", gender: "female", channel: "direct" },
      { id: "marc", name: "Marc", gender: "male", channel: "phone" },
      { id: "nora", name: "Nora", gender: "female", channel: "direct" },
      { id: "hugo", name: "Hugo", gender: "male", channel: "direct" },
    ];
    exercise.turns = exercise.turns.map((turn, index) => ({
      ...turn,
      speakerId: exercise.speakers[index % 4].id,
    }));
  }
  if (long)
    exercise.turns = Array.from({ length: 12 }, (_, index) => ({
      ...listeningExercise.turns[index % 4],
    }));
  if (femaleCast)
    exercise.speakers = exercise.speakers.map((speaker) => ({
      ...speaker,
      gender: "female" as const,
    }));
  const attempt = {
    id: "player-test",
    requestId: "req-player",
    scheduleId: "player-plan",
    activityId: listeningActivity.id,
    activity: listeningActivity,
    status: "in_progress",
    provider: "gemini",
    responses: {} as Record<string, string>,
    revision: 0,
    feedback: null,
    helpUsed: false,
    error: null,
    createdAt: "2026-10-22T06:00:00Z",
    writingPrompt: null,
    submissions: [],
    exercise: {
      ...exercise,
      scene: {
        setting: "cafe",
        description: "Une discussion autour d’un café",
      },
      questions: exercise.questions.map((q) => ({
        id: q.id,
        question: q.question,
        responseType: q.responseType,
        options: q.options,
        practiceFormat: q.practiceFormat,
        ...(q.task ? { task: publicListeningTask(q.task, q.id) } : {}),
        purpose: q.purpose,
      })),
    },
  };
  await page.route(/\/api\/scheduled-activities(?:\?|$)/, (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      if (body.action === "save") {
        attempt.responses = body.responses;
        attempt.revision++;
      }
      if (body.action === "help") attempt.helpUsed = true;
      return route.fulfill({ json: { revision: attempt.revision } });
    }
    return route.fulfill({
      json: {
        task: {
          scheduleId: attempt.scheduleId,
          dateKey: "2026-10-22",
          activity: listeningActivity,
        },
        resources: null,
        history: [
          {
            id: attempt.id,
            format: "listening",
            status: "in_progress",
            createdAt: attempt.createdAt,
          },
        ],
        attempt,
      },
    });
  });
  const requests: Array<Record<string, string>> = [];
  const channelRequests: Array<Record<string, string>> = [];
  let assets = 0,
    failed = false;
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/scheduled-activities/audio", async (route) => {
    const input = route.request().postDataJSON();
    requests.push(input.voices);
    channelRequests.push(input.channels || {});
    await gate;
    if (failed)
      return route.fulfill({
        status: 503,
        json: { error: "Voix indisponible. Réessayez." },
      });
    return route.fulfill({
      json: {
        id:
          Object.keys(input.voices || {}).length ||
          Object.keys(input.channels || {}).length
            ? `mock-${createHash("sha256")
                .update(
                  JSON.stringify([input.voices || {}, input.channels || {}]),
                )
                .digest("hex")
                .slice(0, 12)}`
            : "mock",
        ...(recordedVoices ? { voices: recordedVoices } : {}),
        url: "/api/scheduled-activities/audio/mock-wav",
        duration: exercise.turns.length,
        segments: exercise.turns.map((turn, index) => ({
          turnIndex: index,
          speakerId: turn.speakerId,
          start: index,
          end: index + 1,
        })),
      },
    });
  });
  await page.route("**/api/scheduled-activities/audio/mock-wav", (route) => {
    assets++;
    return route.fulfill({
      contentType: "audio/wav",
      body: listeningWav(Buffer.alloc(exercise.turns.length * 48000)),
    });
  });
  return {
    attempt,
    requests,
    channelRequests,
    get assets() {
      return assets;
    },
    release: () => release!(),
    fail: () => {
      failed = true;
    },
    recover: () => {
      failed = false;
    },
  };
}

export const audioUrl =
  "/flashcards?tab=activities&schedule=player-plan&activity=listening-mission";

export function cachedVersion(id: string, provider = "elevenlabs") {
  return {
    id,
    provider,
    status: "ready",
    createdAt: "2026-10-23T08:00:00Z",
    stage: "Prêt à écouter",
    completed: 1,
    total: 1,
    estimatedCredits: 100,
    voiceNames: { lea: "Aurore", marc: "Steve" },
    cues: [],
    audio: {
      id,
      url: "/api/scheduled-activities/audio/mock-wav",
      duration: 4,
      segments: listeningExercise.turns.map((turn, index) => ({
        turnIndex: index,
        speakerId: turn.speakerId,
        start: index,
        end: index + 1,
      })),
    },
  };
}

export async function mockSpeaking(page: Page, { readyAudio = false } = {}) {
  const wave = Buffer.alloc(3244);
  wave.write("RIFF", 0);
  wave.writeUInt32LE(wave.length - 8, 4);
  wave.write("WAVEfmt ", 8);
  wave.writeUInt32LE(16, 16);
  wave.writeUInt16LE(1, 20);
  wave.writeUInt16LE(1, 22);
  wave.writeUInt32LE(16000, 24);
  wave.writeUInt32LE(32000, 28);
  wave.writeUInt16LE(2, 32);
  wave.writeUInt16LE(16, 34);
  wave.write("data", 36);
  wave.writeUInt32LE(3200, 40);
  let exercise = tcfSpeakingExercise;
  let progress = emptySpeakingProgress(exercise),
    revision = 0,
    completed = false;
  let created: Record<string, unknown> | null = null;
  let saves = 0,
    audioRequests = 0,
    evaluations = 0;
  // Mirrors the server: open moments hide fit, notes and the key phrase.
  function view() {
    return {
      id: "oral-attempt",
      requestId: "00000000-0000-4000-8000-000000000002",
      scheduleId: "oral-plan",
      activityId: speakingActivity.id,
      activity: { ...speakingActivity, speakingTask: exercise.task },
      status: completed ? "completed" : "in_progress",
      provider: "gemini",
      revision,
      responses: {},
      speakingProgress: progress,
      exercise: {
        ...exercise,
        turns: exercise.turns.map((turn, index) => {
          const answer = progress.turns[index];
          if (completed || chosenOption(turn, answer) !== null) return turn;
          const { keyPhrase, sayIt, ...rest } = turn;
          void keyPhrase;
          void sayIt;
          return {
            ...rest,
            options: turn.options.map((option, position) =>
              answer.tried.includes(position)
                ? option
                : { french: option.french, english: option.english },
            ),
          };
        }),
      },
      feedback: completed ? scoreSpeakingExercise(exercise, progress) : null,
      helpUsed: false,
      error: null,
      createdAt: "2026-11-02T12:00:00Z",
      completedAt: null,
      writingPrompt: null,
      submissions: [],
    };
  }
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = function () {
      this.dispatchEvent(new Event("play"));
      const media = this;
      setTimeout(() => media.dispatchEvent(new Event("ended")), 500);
      return Promise.resolve();
    };
    HTMLMediaElement.prototype.pause = function () {
      this.dispatchEvent(new Event("pause"));
    };
    HTMLMediaElement.prototype.load = function () {
      this.dispatchEvent(new Event("loadedmetadata"));
    };
  });
  await page.route("**/api/ai/queue", (route) =>
    route.fulfill({
      json: {
        jobs: [],
        words: [],
        settings: { paused: false, autoClose: false },
      },
    }),
  );
  await page.route("**/api/providers", (route) =>
    route.fulfill({ json: [{ id: "gemini", configured: true }] }),
  );
  await page.route("**/api/practice?**", (route) =>
    route.fulfill({
      json: { savedCount: 0, dueCount: 0, active: null, history: { total: 0 } },
    }),
  );
  await page.route("**/api/vocabulary/audio?**", (route) => {
    audioRequests++;
    return route.fulfill({ body: wave, contentType: "audio/wav" });
  });
  await page.route("**/api/audio-lab/elevenlabs", (route) =>
    route.fulfill({ json: { configured: false, remaining: 0, voices: [] } }),
  );
  let notesRequests = 0;
  const addedWords: string[] = [];
  await page.route("**/api/vocabulary/search", (route) => {
    addedWords.push(route.request().postDataJSON().query);
    return route.fulfill({ json: { ok: true } });
  });
  await page.route("**/api/scheduled-activities/speaking-notes**", (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: { notes: null } });
    notesRequests++;
    return route.fulfill({
      json: {
        notes: {
          grammar: [
            {
              text: "Pourriez-vous",
              title: "Le conditionnel de politesse",
              explanation: "Pouvoir au conditionnel adoucit une demande.",
            },
            {
              text: "Combien coûte",
              title: "La question avec combien",
              explanation: "Combien + verbe pour demander un prix.",
            },
          ],
          vocabulary: [
            { french: "horaires", english: "timetable" },
            {
              french: "atelier",
              english: "workshop",
              definition: "Un cours pratique en petit groupe.",
            },
            { french: "renseignements", english: "information" },
            { french: "inscription", english: "registration" },
          ],
        },
      },
    });
  });
  let clipRequests = 0;
  await page.route("**/mock-speaking.wav", (route) => {
    clipRequests++;
    return route.fulfill({ body: wave, contentType: "audio/wav" });
  });
  // A version already generated with credits: partner and model lines in
  // script order, one second each.
  const ready = {
    id: "00000000-0000-4000-8000-000000000001",
    attemptId: "oral-attempt",
    provider: "elevenlabs",
    status: "ready",
    createdAt: "2026-11-03T12:00:00Z",
    stage: "Prêt",
    completed: 12,
    total: 12,
    estimatedCredits: 120,
    voiceNames: { partner: "Camille", you: "Marc" },
    cues: [],
    audio: {
      id: "cached-oral",
      url: "/mock-speaking.wav",
      duration: 12,
      segments: Array.from({ length: 12 }, (_, index) => ({
        turnIndex: index,
        speakerId: index % 2 ? "you" : "partner",
        start: index,
        end: index + 1,
      })),
    },
  };
  let recordedLines: string[] = [];
  await page.route("**/api/scheduled-activities/audio/versions**", (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      if (body.action === "record-lines") {
        recordedLines = body.lines.map((line: { text: string }) => line.text);
        ready.audio = {
          ...ready.audio,
          extras: recordedLines.map((text) => ({
            speakerId: "you",
            text,
            url: "/mock-speaking.wav",
            duration: 1,
          })),
        } as typeof ready.audio;
        return route.fulfill({ json: { version: ready } });
      }
    }
    return route.fulfill({ json: { versions: readyAudio ? [ready] : [] } });
  });
  await page.route("**/api/scheduled-activities/on-demand", (route) => {
    created = route.request().postDataJSON();
    expect(created?.skill).toBe("speaking");
    expect(created?.format).toBe("speaking");
    exercise =
      created?.speakingExam === "tef"
        ? tefSpeakingExercise
        : tcfSpeakingExercise;
    progress = emptySpeakingProgress(exercise);
    return route.fulfill({
      json: { scheduleId: "oral-plan", activityId: speakingActivity.id },
    });
  });
  await page.route(/\/api\/scheduled-activities(?:\?|$)/, (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      if (body.action === "save") {
        expect(body.revision).toBe(revision);
        progress = mergeSpeakingProgress(
          exercise,
          progress,
          checkedSpeakingProgress(exercise, body.responses as SpeakingProgress),
        );
        revision++;
        saves++;
        return route.fulfill({ json: { revision } });
      }
      if (body.action === "evaluate") {
        expect(body.provider).toBe("manual");
        evaluations++;
        completed = true;
      }
      return route.fulfill({ json: { attempt: view() } });
    }
    if (url.searchParams.has("attempt"))
      return route.fulfill({ json: { attempt: view() } });
    if (!url.searchParams.has("activity"))
      return route.fulfill({
        json: {
          tasks: [
            {
              scheduleId: "oral-plan",
              dateKey: "2026-11-02",
              activity: { ...speakingActivity, speakingTask: exercise.task },
            },
          ],
        },
      });
    return route.fulfill({
      json: {
        task: {
          scheduleId: "oral-plan",
          dateKey: "2026-11-02",
          activity: { ...speakingActivity, speakingTask: exercise.task },
        },
        resources: null,
        history: [],
        attempt: view(),
      },
    });
  });
  const forbidden: string[] = [];
  page.on("request", (request) => {
    if (/\/api\/(speaking\/evaluate|audio\/transcribe)/.test(request.url()))
      forbidden.push(request.url());
  });
  return {
    state: () => ({
      created,
      progress,
      saves,
      audioRequests,
      evaluations,
      forbidden,
      notesRequests,
      addedWords,
      clipRequests,
      recordedLines,
    }),
  };
}
