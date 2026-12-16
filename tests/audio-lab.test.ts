// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, open, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  labCast,
  labDirection,
  labGenerationOrder,
  labProfiles,
  labPerformanceAt,
  labScenarios,
  labTurnDirection,
  validateLabPerformance,
} from "../src/lib/audio-lab";
import {
  createLabRun,
  deleteLabRun,
  listLabRuns,
  rateLabRun,
  readLabRun,
  waitForLabRuns,
} from "../src/lib/server/audio-lab";
import {
  listeningWav,
  readListeningPcm,
} from "../src/lib/server/listening-audio";
import { DEFAULT_AUDIO_SETTINGS } from "../src/lib/audio-options";
import { prepareLabAnchors } from "../src/lib/server/audio-lab-anchors";
import {
  labPace,
  labPhraseDirection,
  labSpeechUnits,
} from "../src/lib/audio-lab-phrasing";
const availability = labProfiles.map((profile) => ({
  id: profile.id,
  available: true,
  reason: "Test runtime",
}));
const scenario = labScenarios.find((s) => s.id === "pronunciation")!;
const input = {
  profileId: "edge",
  scenarioId: "pronunciation",
  order: "speaker" as const,
};
const temporary = () => mkdtemp(path.join(tmpdir(), "french-audio-lab-"));
const renderTurn = async () => listeningWav(Buffer.alloc(4800));

test("speaker grouping keeps fixed voices and assembles the original conversation order", async () => {
  const directory = await temporary(),
    calls: { text: string; voice: string }[] = [];
  const run = await createLabRun(input, {
    directory,
    availability,
    renderTurn: async (text, voice, delivery, progress, options) => {
      assert.equal(options?.scope, "lab");
      assert.equal(delivery.pitch, 0);
      assert.equal(delivery.rate, 1);
      assert.equal(delivery.exaggeration, 0.4);
      assert.match(delivery.instruction, /Pas de jeu théâtral/);
      calls.push({ text, voice: voice.id });
      progress?.({
        stage: "synthesizing",
        device: "gpu",
        deviceName: "Test GPU",
      });
      const pcm = Buffer.alloc(4800);
      for (let i = 0; i < pcm.length; i += 2)
        pcm.writeInt16LE(
          100 + scenario.turns.findIndex((t) => t.text === text),
          i,
        );
      return listeningWav(pcm);
    },
  });
  await waitForLabRuns();
  const ready = await readLabRun(run.id, directory);
  assert.equal(ready.status, "ready");
  assert.deepEqual(
    calls.map((call) => call.voice),
    [
      "fr-FR-DeniseNeural",
      "fr-FR-DeniseNeural",
      "fr-FR-HenriNeural",
      "fr-FR-HenriNeural",
    ],
  );
  assert.deepEqual(
    ready.audio!.segments.map((segment) => segment.speakerId),
    scenario.turns.map((turn) => turn.speakerId),
  );
  const pcm = readListeningPcm(
    await readFile(path.join(directory, "audio", `${run.id}.wav`)),
  );
  for (const segment of ready.audio!.segments)
    assert.equal(
      pcm.readInt16LE(Math.round(segment.start * 24000) * 2),
      100 +
        scenario.turns.findIndex(
          (t) => t.text === scenario.turns[segment.turnIndex].text,
        ),
    );
  assert.equal(ready.progress.completed, 4);
  assert.equal(ready.progress.device, "Test GPU");
  assert.equal(ready.direction, labDirection);
  assert.equal(ready.rating.verdict, "unreviewed");
  assert.equal(DEFAULT_AUDIO_SETTINGS.engine, "edge");
});

test("a save that lands while the run's file is being read still succeeds", async () => {
  const directory = await temporary();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let rendering!: () => void;
  const rendered = new Promise<void>((resolve) => {
    rendering = resolve;
  });
  const run = await createLabRun(input, {
    directory,
    availability,
    renderTurn: async () => {
      rendering();
      await gate;
      return renderTurn();
    },
  });
  await rendered;
  // What a poll of the page does: Windows refuses to replace a file that is open for reading.
  const reader = await open(path.join(directory, "runs", `${run.id}.json`), "r");
  release();
  await new Promise((resolve) => setTimeout(resolve, 100));
  await reader.close();
  await waitForLabRuns();
  const finished = await readLabRun(run.id, directory);
  assert.equal(finished.error, undefined);
  assert.equal(finished.status, "ready");
});

test("identical tests reuse saved audio, queued work is shared, and unavailable casts never fall back", async (t) => {
  const directory = await temporary();
  let release!: () => void,
    count = 0;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  // A failing assertion must not leave the shared render chain waiting on this gate for ever.
  t.after(() => release());
  const options = {
    directory,
    availability,
    renderTurn: async () => {
      count++;
      await gate;
      return renderTurn();
    },
  };
  const first = await createLabRun(input, options),
    same = await createLabRun(input, options);
  assert.equal(first.id, same.id);
  release();
  await waitForLabRuns();
  assert.equal((await createLabRun(input, options)).id, first.id);
  assert.equal(count, 4);
  await assert.rejects(
    createLabRun({ ...input, profileId: "kokoro" }, options),
    /pas assez de voix/,
  );
  await assert.rejects(
    createLabRun(input, { ...options, availability: [] }),
    /pas disponible/,
  );
  assert.throws(
    () =>
      labCast(
        labProfiles.find((p) => p.id === "piper")!,
        labScenarios.find((s) => s.id === "hotel")!,
      ),
    /pas assez/,
  );
  assert.deepEqual(labGenerationOrder(scenario, "dialogue"), [0, 1, 2, 3]);
  assert.deepEqual(labGenerationOrder(scenario, "speaker"), [0, 2, 1, 3]);
});

test("scene direction follows dialogue context even when each speaker is rendered separately", async () => {
  const scene = labScenarios.find((item) => item.id === "forgotten-bag")!;
  const samples: { profile: string; text: string; direction: string }[] = [];
  for (const profileId of ["qwen-design", "qwen-custom"]) {
    const directory = await temporary();
    const run = await createLabRun(
      { profileId, scenarioId: scene.id, order: "speaker" },
      {
        directory,
        availability,
        renderTurn: async (text, voice, delivery) => {
          assert.equal(delivery.rate, 1);
          assert.equal(delivery.pitch, 0);
          const index = scene.turns.findIndex((turn) => turn.text === text);
          assert.equal(delivery.instruction, labTurnDirection(scene, index));
          assert.ok(delivery.instruction.includes(scene.scene!.progression));
          assert.ok(delivery.instruction.includes(scene.turns[index].purpose!));
          if (index > 0)
            assert.ok(
              delivery.instruction.includes(
                `Ce qui précède dans le dialogue : ${scene.turns[index - 1].purpose}`,
              ),
            );
          assert.equal(
            voice.id,
            labCast(
              labProfiles.find((profile) => profile.id === profileId)!,
              scene,
            )[scene.turns[index].speakerId].id,
          );
          samples.push({
            profile: profileId,
            text,
            direction: delivery.instruction,
          });
          return renderTurn();
        },
      },
    );
    await waitForLabRuns();
    assert.equal((await readLabRun(run.id, directory)).status, "ready");
  }
  assert.deepEqual(
    samples
      .filter((sample) => sample.profile === "qwen-design")
      .map(({ text, direction }) => ({ text, direction })),
    samples
      .filter((sample) => sample.profile === "qwen-custom")
      .map(({ text, direction }) => ({ text, direction })),
  );
});

test("anchored designs retain the first passage per identity after source replacement and deletion", async () => {
  const directory = await temporary();
  const original = await createLabRun(
    { ...input, profileId: "qwen-design" },
    { directory, availability, renderTurn },
  );
  await waitForLabRuns();
  const first = await readLabRun(original.id, directory);
  const profile = labProfiles.find(
    (item) => item.id === "qwen-design-anchored",
  )!;
  const voices = Object.values(labCast(profile, scenario));
  const anchors = await prepareLabAnchors(directory, [first], voices);
  assert.equal(anchors[voices[0].id].sourceTurnIndex, 0);
  assert.equal(anchors[voices[1].id].sourceTurnIndex, 1);
  assert.equal(anchors[voices[0].id].text, scenario.turns[0].text);
  await deleteLabRun(first.id, directory);
  assert.deepEqual(await prepareLabAnchors(directory, [], voices), anchors);
  for (const voice of voices)
    assert.ok(
      readListeningPcm(
        await readFile(path.join(directory, "voices", `${voice.id}.wav`)),
      ).length > 0,
    );
  const run = await createLabRun(
    { ...input, profileId: profile.id },
    { directory, availability, renderTurn },
  );
  await waitForLabRuns();
  assert.equal((await readLabRun(run.id, directory)).status, "ready");
  assert.deepEqual((await readLabRun(run.id, directory)).anchors, anchors);
});

test("natural expressive direction stays steady for a character across the whole scene", () => {
  const scene = labScenarios.find((item) => item.id === "forgotten-bag")!;
  assert.equal(
    labTurnDirection(scene, 0, true),
    labTurnDirection(scene, 6, true),
  );
  assert.notEqual(
    labTurnDirection(scene, 0, true),
    labTurnDirection(scene, 1, true),
  );
  assert.ok(
    labTurnDirection(scene, 0, true).includes(scene.scene!.progression),
  );
  assert.ok(!labTurnDirection(scene, 6, true).includes("excitation"));
  assert.ok(
    labTurnDirection(scene, 0, true).length < labTurnDirection(scene, 0).length,
  );
});

test("performance plans keep each speaker's state separate and motivate vocal events", async () => {
  const scene = labScenarios.find((item) => item.id === "library-cinema")!;
  validateLabPerformance(scene);
  assert.equal(labPerformanceAt(scene, 0)!.beat.channel, "quiet");
  assert.equal(labPerformanceAt(scene, 1)!.beat.channel, "quiet");
  assert.equal(labPerformanceAt(scene, 2)!.beat.channel, "normal");
  assert.match(labPerformanceAt(scene, 3)!.state, /embarrassé/);
  assert.match(labPerformanceAt(scene, 4)!.state, /Calme et pratique/);
  assert.match(labPerformanceAt(scene, 4)!.previousState!, /Détendue/);
  assert.match(labPerformanceAt(scene, 5)!.previousState!, /embarrassé/);
  assert.match(labPerformanceAt(scene, 5)!.state, /rassuré/);
  assert.deepEqual(
    scene.turns.flatMap((turn, index) => (turn.cue ? [index] : [])),
    [7],
  );
  assert.equal(labPerformanceAt(scene, 7)!.cue!.triggerTurn, 6);
  assert.ok(
    labTurnDirection(scene, 7, true).includes(scene.turns[7].cue!.reason),
  );
  assert.equal(labPerformanceAt(scene, 9)!.beat.channel, "normal");
  assert.equal(labPerformanceAt(scene, 9)!.cue, undefined);
  assert.ok(
    !labTurnDirection(scene, 9, true).includes(scene.turns[7].cue!.delivery),
  );
  const directory = await temporary();
  const calls = new Map<string, string>();
  const cast = labCast(
    labProfiles.find((profile) => profile.id === "qwen-custom-natural")!,
    scene,
  );
  const run = await createLabRun(
    {
      profileId: "qwen-custom-natural",
      scenarioId: scene.id,
      order: "speaker",
    },
    {
      directory,
      availability,
      renderTurn: async (text, voice, delivery) => {
        const index = scene.turns.findIndex((turn) => turn.text === text);
        assert.equal(voice.id, cast[scene.turns[index].speakerId].id);
        assert.equal(delivery.rate, 1);
        assert.equal(delivery.pitch, 0);
        assert.equal(
          delivery.instruction,
          labTurnDirection(scene, index, true),
        );
        calls.set(text, delivery.instruction);
        return renderTurn();
      },
    },
  );
  await waitForLabRuns();
  const saved = await readLabRun(run.id, directory);
  assert.equal(saved.status, "ready");
  assert.equal(saved.progress.completed, 10);
  assert.deepEqual(
    saved.performanceDirections,
    scene.turns.map((turn) => calls.get(turn.text)),
  );
  assert.deepEqual(
    saved.audio!.segments.map((item) => item.speakerId),
    scene.turns.map((turn) => turn.speakerId),
  );
});

test("performance plans reject missing states, gaps and unmotivated or premature effects", () => {
  const scene = labScenarios.find((item) => item.id === "library-cinema")!;
  const missingState = structuredClone(scene);
  delete missingState.scene!.performance!.beats[0].states.marc;
  assert.throws(() => validateLabPerformance(missingState), /propre état/);
  const gap = structuredClone(scene);
  gap.scene!.performance!.beats[1].start++;
  assert.throws(() => validateLabPerformance(gap), /dans l’ordre/);
  const futureCue = structuredClone(scene);
  futureCue.turns[7].cue!.triggerTurn = 8;
  assert.throws(() => validateLabPerformance(futureCue), /déjà établi/);
  const unmotivated = structuredClone(scene);
  unmotivated.turns[7].cue!.reason = "";
  assert.throws(() => validateLabPerformance(unmotivated), /déjà établi/);
});

test("guided phrasing retries an excessively slow group and inserts only the authored pauses", async () => {
  const scene = labScenarios.find(
    (item) => item.id === "library-cinema-phrased",
  )!;
  validateLabPerformance(scene);
  const directory = await temporary();
  const calls: { turn: number; unit: number; take: number }[] = [];
  const pcmAtRate = (text: string, wpm: number) => {
    const words = text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)!.length;
    const pcm = Buffer.alloc(Math.round(((words * 60) / wpm) * 24000) * 2);
    for (let i = 0; i < pcm.length; i += 2) pcm.writeInt16LE(222, i);
    return pcm;
  };
  const run = await createLabRun(
    {
      profileId: "qwen-custom-natural",
      scenarioId: scene.id,
      order: "speaker",
    },
    {
      directory,
      availability,
      renderTurn: async (text, voice, delivery, progress, options) => {
        const turn = scene.turns.findIndex((_, index) =>
          labSpeechUnits(scene, index).some((unit) => unit.text === text),
        );
        const unit = labSpeechUnits(scene, turn).findIndex(
          (item) => item.text === text,
        );
        const take = options!.labControl!.take;
        assert.equal(options?.labControl?.steady, true);
        assert.equal(delivery.rate, 1);
        assert.equal(delivery.pitch, 0);
        assert.equal(
          voice.id,
          scene.turns[turn].speakerId === "lea"
            ? "qwen-natural-vivian"
            : "qwen-natural-ryan",
        );
        assert.equal(
          delivery.instruction,
          labPhraseDirection(scene, turn, unit),
        );
        calls.push({ turn, unit, take });
        return listeningWav(
          pcmAtRate(
            text,
            turn === 5 && unit === 0 && take === 0
              ? 65
              : turn === 6 && take === 0
                ? 290
                : 150,
          ),
        );
      },
    },
  );
  await waitForLabRuns();
  const saved = await readLabRun(run.id, directory);
  assert.equal(saved.status, "ready");
  assert.equal(
    calls.filter((call) => call.turn === 5 && call.unit === 0).length,
    2,
  );
  assert.equal(calls.filter((call) => call.turn === 6).length, 2);
  assert.ok(
    calls.filter((call) => call.turn === 6).every((call) => call.unit === 0),
  );
  assert.deepEqual(
    saved.pacing!.find((item) => item.turnIndex === 5 && item.unitIndex === 0),
    { turnIndex: 5, unitIndex: 0, wpm: 150, attempts: 2, review: false },
  );
  const pcm = readListeningPcm(
    await readFile(path.join(directory, "clips", `${saved.id}-5.wav`)),
  );
  const units = labSpeechUnits(scene, 5);
  const start = pcmAtRate(units[0].text, 150).length;
  assert.ok(
    pcm
      .subarray(start, start + units[0].pauseMs * 48)
      .every((byte) => byte === 0),
  );
  assert.equal(pcm.readInt16LE(start + units[0].pauseMs * 48), 222);
  assert.ok(labPhraseDirection(scene, 9, 0).includes("Dehors, dans la cour"));
  assert.ok(!labPhraseDirection(scene, 9, 0).includes("salle de lecture"));
  assert.ok(labPhraseDirection(scene, 7, 0).includes("Un petit rire bref"));
  assert.ok(!labPhraseDirection(scene, 7, 1).includes("Un petit rire bref"));
  assert.deepEqual(
    saved.phraseDirections,
    scene.turns.map((_, index) =>
      labSpeechUnits(scene, index).map((_, unit) =>
        labPhraseDirection(scene, index, unit),
      ),
    ),
  );
});

test("phrase pauses preserve source text and require a reason", () => {
  const scene = structuredClone(
    labScenarios.find((item) => item.id === "library-cinema-phrased")!,
  );
  scene.turns[2].phrasing![0].text = "Texte différent.";
  assert.throws(() => validateLabPerformance(scene), /exactement le texte/);
  const missingReason = structuredClone(
    labScenarios.find((item) => item.id === "library-cinema-phrased")!,
  );
  missingReason.turns[2].phrasing![0].reason = "";
  assert.throws(
    () => validateLabPerformance(missingReason),
    /pause intérieure/,
  );
  assert.equal(
    labPace(
      "Un groupe de six mots ordinaires",
      Buffer.alloc(48000 * 6),
      false,
      false,
    ).slow,
    true,
  );
  assert.equal(
    labPace(
      "Un groupe de six mots ordinaires",
      Buffer.alloc(48000 * 2),
      false,
      false,
    ).slow,
    false,
  );
});

test("failed regeneration preserves the previous sample and successful replacement cleans only that test's files", async () => {
  const directory = await temporary(),
    options = { directory, availability, renderTurn };
  const original = await createLabRun(input, options);
  await waitForLabRuns();
  const other = await createLabRun({ ...input, order: "dialogue" }, options);
  await waitForLabRuns();
  const failed = await createLabRun(
    { ...input, replacesId: original.id },
    {
      ...options,
      renderTurn: async () => {
        throw Error("GPU unavailable");
      },
    },
  );
  await waitForLabRuns();
  assert.equal((await readLabRun(failed.id, directory)).status, "failed");
  assert.equal((await readLabRun(original.id, directory)).status, "ready");
  assert.ok(
    (await readFile(path.join(directory, "audio", `${original.id}.wav`)))
      .length > 44,
  );
  const replacement = await createLabRun(
    { ...input, replacesId: original.id },
    options,
  );
  await waitForLabRuns();
  assert.equal((await readLabRun(replacement.id, directory)).status, "ready");
  await assert.rejects(readLabRun(original.id, directory));
  await assert.rejects(
    readFile(path.join(directory, "audio", `${original.id}.wav`)),
  );
  assert.equal((await readLabRun(other.id, directory)).status, "ready");
  assert.ok(
    !(await readdir(path.join(directory, "clips"))).some((file) =>
      file.startsWith(original.id),
    ),
  );
  await assert.rejects(deleteLabRun("../../activity-audio", directory));
});

test("listening assessments persist and an English accent cannot be marked as a kept French voice", async () => {
  const directory = await temporary();
  const run = await createLabRun(input, {
    directory,
    availability,
    renderTurn,
  });
  await waitForLabRuns();
  const scores = { accent: 5, identity: 4, naturalness: 4, fidelity: 5 };
  await assert.rejects(
    rateLabRun(
      run.id,
      {
        scores,
        englishAccent: true,
        notes: "Accent anglais sur parfait.",
        verdict: "keep",
      },
      directory,
    ),
    /aucun accent anglais/,
  );
  await assert.rejects(
    rateLabRun(
      run.id,
      { scores: {}, englishAccent: false, notes: "", verdict: "keep" },
      directory,
    ),
    /quatre critères/,
  );
  await rateLabRun(
    run.id,
    {
      scores,
      englishAccent: true,
      notes: "Accent anglais sur parfait.",
      verdict: "reject",
    },
    directory,
  );
  const reopened = (await listLabRuns(directory)).find(
    (item) => item.id === run.id,
  )!;
  assert.equal(reopened.rating.notes, "Accent anglais sur parfait.");
  assert.equal(reopened.rating.verdict, "reject");
  await deleteLabRun(run.id, directory);
  assert.equal((await listLabRuns(directory)).length, 0);
});
