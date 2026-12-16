// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import fixture from "./fixtures/mission-contract.json";
import { generateFullCurriculum } from "../src/lib/ai/curriculum-generator";
import { auditProgramme } from "../src/lib/schedule/engine";
import { generateActivityJson } from "../src/lib/schedule/activity-generation";
import { activitiesFor, type Activity } from "../src/lib/schedule/planner";
import { applyBatch, batchDays, batchPrompt, type GenerationMeta } from "../src/lib/schedule/generation";
import {
  clickMissionTask,
  contractFormatOf,
  contractViolations,
  enforceContract,
  missionForPrompt,
  writtenDemand,
} from "../src/lib/schedule/format-contract";
import { missionsByTheme } from "../src/lib/schedule/missions";

const base = {
  track: "exam" as const,
  examType: "tcf",
  currentLevel: "B1",
  targetLevel: "B2",
  hoursPerDay: 3.5,
  startDate: "2026-10-05",
  totalDays: 28,
  selectedWeekdays: [1, 2, 3, 4, 5],
};
const activitiesOf = (days: { activitiesJson: string }[]) =>
  days.flatMap((day) => JSON.parse(day.activitiesJson) as Activity[]);
const clickSkills = ["listening", "reading", "grammar", "vocabulary"];
/** The test the chunk is done by: a click-only activity never has a written deliverable. */
const brokenClickActivities = (list: Activity[]) =>
  list.filter(
    (a) =>
      contractFormatOf(a.skill) === "click" &&
      (writtenDemand(a.deliverable || "", true) || (a.steps || []).some((s) => writtenDemand(s, true))),
  );

test("a repair of an old saved plan doesn't feed its written task to the model", async () => {
  const task = "Rédigez une note de synthèse de cinq phrases pour votre responsable.";
  const activity = {
    id: "old-1",
    skill: "listening",
    title: "Écoute du jour",
    minutes: 20,
    brief: { dayRole: "input", mission: { task } },
  } as unknown as Activity;
  const prompts: string[] = [];
  let tries = 0;
  await generateActivityJson(
    "PROMPT INITIAL",
    activity,
    async (prompt) => {
      prompts.push(prompt);
      return JSON.stringify({ ok: true });
    },
    (value) => {
      tries += 1;
      if (tries === 1) throw new Error("Défaut à corriger.");
      return value;
    },
  );
  assert.equal(prompts.length, 2);
  assert.ok(prompts[1].startsWith("RÉPARATION CIBLÉE D’ACTIVITÉ"));
  assert.ok(!prompts[1].includes(task), "the old written task is gone");
  assert.ok(prompts[1].includes(clickMissionTask("listening", "input")));
});

test("old listening plans get steps that ask for no writing", () => {
  const day = (skill: string) => ({
    dateKey: "2026-01-05",
    totalMinutes: 20,
    completed: false,
    isRestDay: false,
    weekNumber: 1,
    activitiesJson: JSON.stringify([{ skill, title: "Écoute", minutes: 20, guidance: "la météo de la semaine" }]),
  });
  // Immersion rows read back as listening, so they count as old listening plans too.
  for (const skill of ["listening", "immersion"]) {
    const [activity] = activitiesFor(day(skill));
    assert.equal(activity.skill, "listening");
    assert.ok(activity.steps!.length >= 3);
    assert.deepEqual(activity.steps!.filter((step) => writtenDemand(step, true)), [], skill);
    assert.ok(!activity.steps!.some((step) => /résum/iu.test(step)), skill);
  }
});

test("the planner's own days have a contract on every activity and no written demand on click activities", () => {
  const days = generateFullCurriculum({ ...base, totalDays: 95 });
  auditProgramme(days);
  const all = activitiesOf(days);
  assert.ok(all.length > 200);
  assert.ok(all.every((a) => a.formatContract));
  assert.deepEqual(brokenClickActivities(all), []);
  assert.ok(all.filter((a) => a.formatContract!.format === "click").every((a) => clickSkills.includes(a.skill)));
  // The written output task of the day appears only on the writing and speaking steps.
  const writtenTasks = new Set(Object.values(missionsByTheme).flat().map((m) => m.task));
  const leaking = all.filter(
    (a) =>
      contractFormatOf(a.skill) === "click" &&
      a.brief?.mission &&
      writtenTasks.has(a.brief.mission.task),
  );
  assert.deepEqual(leaking.map((a) => a.id), []);
  const output = all.filter((a) => a.brief?.dayRole === "output");
  assert.ok(output.length > 10 && output.every((a) => writtenTasks.has(a.brief!.mission!.task)));
});

test("the audit refuses a planned click activity that asks for writing, but leaves older plans alone", () => {
  const days = generateFullCurriculum({ ...base, totalDays: 7 });
  const day = days.find((d) => (JSON.parse(d.activitiesJson) as Activity[]).some((a) => clickSkills.includes(a.skill)))!;
  const list = JSON.parse(day.activitiesJson) as Activity[];
  const target = list.find((a) => clickSkills.includes(a.skill))!;
  const broken = (contract: boolean) =>
    days.map((d) =>
      d === day
        ? {
            ...d,
            activitiesJson: JSON.stringify(
              list.map((a) =>
                a === target
                  ? { ...a, deliverable: "Une note de synthèse des arguments entendus.", ...(contract ? {} : { formatContract: undefined }) }
                  : a,
              ),
            ),
          }
        : d,
    );
  assert.throws(() => auditProgramme(broken(true)), /Format incompatible/);
  assert.doesNotThrow(() => auditProgramme(broken(false)));
});

test("saved AI-written assignments: the detector sees the written demands and enforcement removes them", () => {
  const flagged = fixture.saved.filter((a) => contractViolations({ ...a, brief: undefined }).length);
  assert.ok(flagged.length >= 10, `only ${flagged.length} of ${fixture.saved.length} flagged`);
  for (const text of [
    "Résumé synthétique de l'enregistrement audio en 80 mots",
    "Récit d'expérience associative utilisant le vocabulaire cible.",
    "Dix phrases complexes rédigées utilisant les connecteurs ciblés",
    "Analyse des limites techniques sous forme de tableau comparatif",
    "Note de synthèse des arguments et connecteurs utilisés.",
  ])
    assert.ok(writtenDemand(text, true), text);
  for (const text of [
    "Un quiz corrigé et les mots du jour repérés dans leur contexte.",
    "Des formes justes choisies sans modèle et la règle reconnue.",
    "Choisir le résumé fidèle parmi quatre propositions.",
    "Remettre dans l’ordre les étapes de la décision.",
  ])
    assert.equal(writtenDemand(text, true), null, text);
  for (const saved of fixture.saved) {
    const { item } = enforceContract(
      { ...saved, steps: saved.steps },
      { deliverable: "Un quiz corrigé et les mots du jour repérés dans leur contexte." },
    );
    assert.deepEqual(contractViolations({ ...item, brief: undefined }), [], saved.title);
    assert.ok(item.guidance.length >= 60);
    assert.ok(item.steps.length >= 3);
  }
});

test("saved assignments that already fit their format are not touched", () => {
  assert.ok(fixture.clean.length >= 5);
  for (const good of fixture.clean) {
    assert.deepEqual(contractViolations({ ...good, brief: undefined }), [], good.title);
    const { item, repaired } = enforceContract(good, undefined);
    assert.equal(item, good);
    assert.deepEqual(repaired, []);
  }
});

test("a saved batch of AI assignments with written deliverables leaves no click activity with a written deliverable", () => {
  const config = { ...base, totalDays: 14 };
  const days = generateFullCurriculum(config);
  const meta: GenerationMeta = {
    version: 4,
    config,
    title: "test",
    summary: {},
    profile: {},
    cursor: 0,
    today: base.startDate,
    preservedDates: [],
  };
  const slots = activitiesOf(batchDays(days, meta.cursor, meta.preservedDates));
  const used: Record<string, number> = {};
  const response = {
    activities: slots.map((slot) => {
      const pool = fixture.saved.filter((s) => s.skill === slot.skill);
      const saved = pool.length ? pool[(used[slot.skill] = (used[slot.skill] ?? -1) + 1) % pool.length] : undefined;
      return {
        id: slot.id,
        skill: slot.skill,
        title: slot.title,
        // The AI's wording, kept unique per slot like a real response.
        guidance: saved ? `${saved.guidance} (${slot.id})` : slot.guidance,
        steps: saved && clickSkills.includes(slot.skill) ? saved.steps : slot.steps,
        deliverable: saved && clickSkills.includes(slot.skill) ? saved.deliverable : slot.deliverable,
        focusItems: slot.focusItems,
      };
    }),
  };
  const before = response.activities.filter((a) => clickSkills.includes(a.skill) && contractViolations({ ...a, brief: undefined }).length);
  assert.ok(before.length >= 8, `fixture only has ${before.length} broken slots`);
  const result = applyBatch(meta, days, response);
  const planned = activitiesOf(result).filter((a) => slots.some((s) => s.id === a.id));
  assert.equal(planned.length, slots.length);
  assert.deepEqual(brokenClickActivities(planned), []);
  assert.deepEqual(planned.filter((a) => contractViolations(a).length), []);
  assert.ok(planned.every((a) => a.formatContract));
  const repaired = planned.filter((a) => a.formatContract!.repaired?.length);
  assert.ok(repaired.length >= before.length - 2, `${repaired.length} repaired of ${before.length}`);
  assert.ok(planned.every((a) => a.guidance!.length >= 60 && a.steps!.length >= 3 && a.deliverable!.length >= 20));
  // Production slots are untouched by the click rules.
  const writing = planned.filter((a) => a.skill === "writing");
  assert.ok(writing.length > 0);
  assert.ok(writing.every((a) => !a.formatContract!.repaired));
  auditProgramme(result);
});

test("planning prompts give a click activity its own click mission, never the written output task", () => {
  const days = generateFullCurriculum({ ...base, totalDays: 7 });
  const config = { ...base, totalDays: 7 };
  const meta: GenerationMeta = { version: 4, config, title: "t", summary: {}, profile: {}, cursor: 0, today: base.startDate, preservedDates: [] };
  const prompt = batchPrompt(meta, days);
  const slots = JSON.parse(prompt.match(/^Slots: (.*)$/m)![1]) as {
    skill: string;
    mission?: { task: string };
    formatContract: { format: string };
  }[];
  assert.ok(slots.every((s) => s.formatContract?.format));
  const writtenTasks = new Set(Object.values(missionsByTheme).flat().map((m) => m.task));
  assert.deepEqual(slots.filter((s) => clickSkills.includes(s.skill) && s.mission && writtenTasks.has(s.mission.task)), []);
  assert.match(prompt, /formatContract/);

  // Plans saved before the contract carry the written task on listening; prompts still clean it.
  const old = activitiesOf(days).find((a) => a.skill === "listening" && a.brief?.mission)!;
  const legacy = { ...old, brief: { ...old.brief!, mission: { ...old.brief!.mission!, task: "Écrivez une note de synthèse." } } };
  assert.doesNotMatch(JSON.stringify(missionForPrompt(legacy)), /note de synthèse/);
  assert.match(missionForPrompt(legacy).brief!.mission!.task, /Comprendre le document/);
});

test("generated practice keeps no typed answers: the click contract names only click answers", () => {
  const contract = activitiesOf(generateFullCurriculum({ ...base, totalDays: 7 })).find((a) => a.skill === "grammar")!.formatContract!;
  assert.equal(contract.format, "click");
  assert.doesNotMatch(contract.accepts, /saisi|saisie|taper|typed/i);
});

// Live measure of 5 Nov: 5 of the 20 missionFit rejections came from the engine's own click text
// "répondre aux questions en le citant", which the reviewer read as a demand no click format can meet.
const OLD_CLICK_TASK =
  "Comprendre le document et répondre aux questions en le citant ; la production de fin de journée vient plus tard, dans un autre exercice.";
const QUOTATION_DEMAND = /\bcit(?:ant|er|ez)\b|justifi(?:er|ez|ant)/iu;

test("the engine's click mission text asks for no quotation and no writing, for every click skill and role", () => {
  for (const skill of clickSkills)
    for (const role of ["input", "vocabulary", "grammar", "exit", "review", undefined]) {
      const task = clickMissionTask(skill, role);
      assert.doesNotMatch(task, QUOTATION_DEMAND, `${skill}/${role}`);
      assert.match(task, /choisir/iu, `${skill}/${role}`);
    }
  // Not a text the engine could still hold: the old wording is what the checks below must catch.
  assert.match(OLD_CLICK_TASK, QUOTATION_DEMAND);
});

test("no planned click activity carries the quotation demand in its mission, text or contract", () => {
  const all = activitiesOf(generateFullCurriculum({ ...base, totalDays: 28 }));
  const click = all.filter((a) => contractFormatOf(a.skill) === "click");
  assert.ok(click.length > 50);
  for (const a of click) {
    const shown = [a.brief?.mission?.task, a.formatContract?.missionTask, a.deliverable, ...(a.steps || []), a.guidance, a.title].join(" | ");
    assert.doesNotMatch(shown, QUOTATION_DEMAND, a.id);
  }
});

test("a plan saved with the old click text gets the engine’s click text again at prompt time", () => {
  const days = generateFullCurriculum({ ...base, totalDays: 7 });
  const old = activitiesOf(days).find((a) => a.skill === "listening" && a.brief?.mission)!;
  const legacy = { ...old, brief: { ...old.brief!, mission: { ...old.brief!.mission!, task: OLD_CLICK_TASK } } };
  assert.equal(missionForPrompt(legacy).brief!.mission!.task, clickMissionTask("listening", legacy.brief!.dayRole));
  assert.doesNotMatch(JSON.stringify(missionForPrompt(legacy)), /en le citant/u);
});

test("the reviewer and the format rules see the click text, never the old quotation demand", async () => {
  const { listeningActivity } = await import("./fixtures/listening-activity");
  const { modernListeningExercise } = await import("./fixtures/listening-modern");
  const { approvedListeningReview } = await import("./fixtures/listening-modern");
  const { reviewListeningExercise } = await import("../src/lib/schedule/listening-quality");
  const { briefFormatRules } = await import("../src/lib/schedule/thread-context");
  const legacy = {
    ...listeningActivity,
    brief: {
      version: "brief-v1",
      threadId: "2026-11-06",
      dayRole: "input",
      theme: "Vie pratique",
      mission: { purpose: "inform", topic: "Un avis", input: "un dialogue", situation: "Deux voisins parlent.", task: OLD_CLICK_TASK },
      targets: { words: ["avis"] },
      operation: "recognize",
      sourceActivityIds: [],
      successEvidence: "Les réponses sont justes.",
    },
  } as unknown as Activity;
  let reviewerPrompt = "";
  await reviewListeningExercise(modernListeningExercise, legacy, [], async (prompt) => {
    reviewerPrompt = prompt;
    return JSON.stringify(approvedListeningReview);
  });
  assert.ok(reviewerPrompt.includes(CLICK_INPUT_TASK_FOR_TEST()), "the reviewer is shown the engine's click text");
  assert.doesNotMatch(reviewerPrompt, /en le citant/u);
  assert.doesNotMatch(briefFormatRules(legacy), /en le citant/u);
});
function CLICK_INPUT_TASK_FOR_TEST() {
  return clickMissionTask("listening", "input");
}
