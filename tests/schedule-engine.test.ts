// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fixture from "./fixtures/schedule-regression.json";
import test from "node:test";
import assert from "node:assert/strict";
import { generateFullCurriculum } from "../src/lib/ai/curriculum-generator";
import {
  activityDurations,
  auditProgramme,
  competencies,
  assignmentKey,
  assignmentOfDay,
} from "../src/lib/schedule/engine";
import {
  activitiesFor,
  addDays,
  plannerPreview,
  rescheduleRemaining,
  boundedActivityParts,
  type Activity,
} from "../src/lib/schedule/planner";
import {
  applyBatch,
  batchPrompt,
  batchDays,
  generateValidatedBatch,
  type GenerationMeta,
  MISSION_SETTINGS,
} from "../src/lib/schedule/generation";

const base = {
  track: "exam" as const,
  examType: "tcf",
  currentLevel: "B1",
  targetLevel: "B2",
  hoursPerDay: 3.5,
  startDate: "2026-10-05",
  totalDays: 95,
  selectedWeekdays: [1, 2, 3, 4, 5],
};
const items = (days: ReturnType<typeof generateFullCurriculum>) =>
  days.flatMap((day) => JSON.parse(day.activitiesJson) as Activity[]);

test("95-day regression: distinct assignments, one introduction, a few connected blocks, progressive levels", () => {
  assert.equal(fixture.baseline.subjunctiveIntroductions, 3);
  const days = generateFullCurriculum({
    ...base,
    ...fixture.config,
    track: "exam",
    totalDays: fixture.totalDays,
    selectedWeekdays: fixture.selectedWeekdays,
    sessionMinutes: fixture.sessionMinutes,
    simulations: true,
  });
  auditProgramme(days);
  assert.equal(days.length, 95);
  assert.equal(
    days.reduce((n, d) => n + d.totalMinutes, 0),
    fixture.benchmarkHours * 60,
  );
  // Fewer, longer blocks: a 3.5-hour day has at most six steps.
  assert.ok(days.filter((d) => !d.isRestDay).every((d) => JSON.parse(d.activitiesJson).length <= 6));
  const all = items(days);
  const newWork = all.filter((a) => a.learningStage !== "recall");
  assert.equal(new Set(newWork.map(assignmentOfDay)).size, newWork.length);
  const introductions = all.filter(
    (a) => a.learningStage === "discovery" && a.skill === "grammar",
  );
  assert.equal(
    new Set(introductions.map((a) => a.conceptId)).size,
    introductions.length,
  );
  assert.ok(all.some((a) => a.learningStage === "recall"));
  assert.ok(all.some((a) => a.cefrLevel === "B1"));
  assert.ok(all.some((a) => a.cefrLevel === "B2"));
  assert.ok(all.some((a) => a.practiceFormat === "timed"));
});

test("settings matrix preserves budgets, actual weekdays and six-skill coverage", () => {
  for (const track of ["learning", "exam"] as const)
    for (const priorityFocus of [
      "balanced",
      "oral",
      "listening",
      "writing",
      "grammar",
      "vocabulary",
    ])
      for (const minutes of [30, 60, 119, 180, 210])
        for (const selectedWeekdays of [
          [3],
          [2, 4, 7],
          [1, 2, 3, 4, 5, 6, 7],
        ]) {
          const days = generateFullCurriculum({
            ...base,
            track,
            priorityFocus,
            selectedWeekdays,
            totalDays: 56,
            hoursPerDay: minutes / 60,
          });
          auditProgramme(days);
          const study = days.filter((d) => !d.isRestDay);
          assert.ok(study.every((d) => d.totalMinutes === minutes));
          for (let i = 0; i + 7 <= study.length; i++)
            assert.deepEqual(
              new Set(items(study.slice(i, i + 7)).map((a) => a.skill)),
              new Set(competencies),
            );
          for (const a of items(days))
            if (a.practiceFormat !== "timed") assert.ok(a.minutes <= 60);
        }
});

test("all supported trajectories and exams retain starting difficulty and truthful launch settings", () => {
  for (const [currentLevel, targetLevel] of [
    ["A1", "A2"],
    ["A1", "C1"],
    ["A2", "B1"],
    ["A2", "B2"],
    ["B1", "B2"],
    ["B2", "C1"],
  ])
    for (const examType of ["tcf", "tef", "delf_b1", "delf_b2"]) {
      const days = generateFullCurriculum({
        ...base,
        currentLevel,
        targetLevel,
        examType,
      });
      auditProgramme(days);
      assert.equal(items(days)[0].cefrLevel, currentLevel);
      for (const a of items(days))
        if (a.lessonDraft)
          assert.equal(
            a.lessonDraft.exam,
            examType.startsWith("delf") ? "general" : examType,
          );
    }
});

test("reviews follow their source and nominal due date on sparse weekdays", () => {
  const days = generateFullCurriculum({
    ...base,
    selectedWeekdays: [3],
    totalDays: 180,
    hoursPerDay: 1,
  });
  const dates = new Map(
    days.flatMap((d) => items([d]).map((a) => [a.id, d.dateKey] as const)),
  );
  for (const d of days)
    for (const a of items([d]))
      if (a.reviewSourceId)
        assert.ok(
          d.dateKey >= addDays(dates.get(a.reviewSourceId)!, a.reviewInterval!),
        );
});

test("deadline uses the actual selected weekdays; short final session is exact", () => {
  const goal = plannerPreview({
    currentLevel: "B1",
    targetLevel: "B2",
    planMode: "goal",
    hoursPerDay: 1,
    startDate: "2026-10-12",
    endDate: "2026-10-16",
    selectedWeekdays: [1, 3],
  });
  assert.equal(goal.requiredHoursPerDay, 120);
  assert.equal(goal.sessions.length, 2);
  assert.equal(goal.dailyMinutes, 210);
  assert.ok(goal.uncoveredMinutes > 0);
  assert.equal(activityDurations(30, false).length, 2);
  assert.deepEqual(activityDurations(1, false), [1]);
  const days = generateFullCurriculum({
    ...base,
    totalDays: 2,
    sessionMinutes: { "2026-10-05": 30, "2026-10-06": 7 },
  });
  assert.equal(
    items([days[1]]).reduce((n, a) => n + a.minutes, 0),
    7,
  );
});

test("batch validation rejects omitted, duplicated, mismatched and repetitive assignments", () => {
  const config = { ...base, totalDays: 21 };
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
  const content = items(batchDays(days, meta.cursor, meta.preservedDates));
  const response = {
    activities: content.map((a) => ({
      id: a.id,
      skill: a.skill,
      title: a.title,
      guidance: a.guidance,
      steps: a.steps,
      deliverable: a.deliverable,
      focusItems: a.focusItems,
    })),
  };
  assert.doesNotThrow(() => applyBatch(meta, days, response));
  assert.throws(() =>
    applyBatch(meta, days, { activities: response.activities.slice(1) }),
  );
  assert.throws(() =>
    applyBatch(meta, days, {
      activities: response.activities.map((a, i) =>
        i === 1 ? { ...a, id: response.activities[0].id } : a,
      ),
    }),
  );
  assert.throws(() =>
    applyBatch(meta, days, {
      activities: response.activities.map((a, i) =>
        i === 0 ? { ...a, skill: "writing" } : a,
      ),
    }),
  );
  const repeatedIndex = content.findIndex(
    (a, i) => i > 0 && a.skill === content[0].skill,
  );
  const sharedTitle = {
    activities: response.activities.map((a, i) =>
      i === repeatedIndex ? { ...a, title: response.activities[0].title } : a,
    ),
  };
  const sharedTitleDays = applyBatch(meta, days, sharedTitle);
  assert.doesNotThrow(() => auditProgramme(sharedTitleDays));
  assert.throws(() =>
    applyBatch(meta, days, {
      activities: response.activities.map((a, i) =>
        i === repeatedIndex
          ? { ...a, guidance: response.activities[0].guidance }
          : a,
      ),
    }),
  );
  assert.match(batchPrompt(meta, days), /two curriculum weeks/);
  assert.ok(content.length <= 32);
  assert.ok(!batchPrompt(meta, days).includes("2026-10-19"));
});

test("partial regeneration retains checked IDs and seeds completed concepts", () => {
  const original = generateFullCurriculum({
    ...base,
    startDate: "2099-10-05",
    totalDays: 14,
  });
  const first = JSON.parse(original[0].activitiesJson) as Activity[];
  const grammar = first.find((a) => a.skill === "grammar")!;
  grammar.checked = true;
  original[0].activitiesJson = JSON.stringify(first);
  const fresh = generateFullCurriculum({
    ...base,
    startDate: "2099-10-05",
    totalDays: 14,
    idPrefix: "regenerated",
    preservedDays: original.map((d) => ({ ...d, completed: false })),
  });
  const kept = items(fresh).find((a) => a.id === grammar.id)!;
  assert.deepEqual(kept, grammar);
  assert.equal(
    items(fresh).filter(
      (a) =>
        a.conceptId === grammar.conceptId && a.learningStage === "discovery",
    ).length,
    1,
  );
  assert.equal(fresh[0].totalMinutes, 210);
  auditProgramme(fresh);
});

test("catch-up preserves new assignments and review dependencies; deadline backlog is retained", () => {
  const generated = generateFullCurriculum({
    ...base,
    hoursPerDay: 0.5,
    totalDays: 14,
  });
  const days = generated.map((d) => ({ ...d, completed: false }));
  const moved = rescheduleRemaining(days, {
    today: "2026-10-20",
    startDate: base.startDate,
    endDate: "2026-10-21",
    hoursPerDay: 0.5,
    selectedWeekdays: [1, 2, 3, 4, 5],
    planMode: "goal",
  });
  assert.equal(moved.endDate, "2026-10-21");
  assert.ok(moved.unallocatedActivities.length);
  assert.equal(
    moved.remainingMinutes,
    days.reduce((n, d) => n + d.totalMinutes, 0),
  );
  const newActivity = items(generated)[0];
  assert.deepEqual(boundedActivityParts(newActivity), [newActivity]);
  const legacy = boundedActivityParts({
    id: "legacy",
    skill: "grammar",
    title: "Subjonctif",
    minutes: 65,
    guidance: "Appliquer le subjonctif après une expression de nécessité.",
  });
  assert.equal(
    legacy.reduce((n, a) => n + a.minutes, 0),
    65,
  );
  assert.equal(new Set(legacy.map((a) => a.objective)).size, legacy.length);
  const paced = rescheduleRemaining(days, {
    today: "2026-10-20",
    startDate: base.startDate,
    endDate: "2026-10-21",
    hoursPerDay: 0.5,
    selectedWeekdays: [1, 2, 3, 4, 5],
    planMode: "pace",
  });
  const dates = new Map(
    paced.days.flatMap((d) =>
      activitiesFor(d).map((a) => [a.id, d.dateKey] as const),
    ),
  );
  for (const d of paced.days)
    for (const a of activitiesFor(d))
      if (a.reviewSourceId)
        assert.ok(
          d.dateKey >= addDays(dates.get(a.reviewSourceId)!, a.reviewInterval!),
        );
});

test("automatic providers repair one invalid batch; failures and manual imports never change input", async () => {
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
  const before = JSON.stringify(days);
  const response = JSON.stringify({
    missions: dayMissionsFor(batchDays(days, 0, [])),
    activities: items(batchDays(days, 0, [])).map((a) => ({
      id: a.id,
      skill: a.skill,
      title: a.title,
      guidance: a.guidance,
      steps: a.steps,
      deliverable: a.deliverable,
      focusItems: a.focusItems,
    })),
  });
  for (const provider of [
    "gemini-cli",
    "codex-cli",
    "gemini",
    "anthropic",
    "openai",
    "openrouter",
  ] as const) {
    const requests: string[] = [];
    await generateValidatedBatch(
      meta,
      days,
      provider,
      undefined,
      async (_, prompt) => {
        requests.push(prompt);
        return requests.length === 1 ? "truncated JSON" : response;
      },
    );
    assert.equal(requests.length, 2);
    assert.match(requests[1], /Correct these errors/);
  }
  let calls = 0;
  await assert.rejects(
    generateValidatedBatch(meta, days, "openai", undefined, async () => {
      calls++;
      return "invalid";
    }),
  );
  assert.equal(calls, 2);
  const shortOutput = JSON.parse(response);
  const validOutput = JSON.parse(response);
  // Envelopes carry the activities only; day missions are compared apart.
  const activitiesOnly = { activities: validOutput.activities };
  assert.deepEqual(
    applyBatch(meta, days, validOutput.activities),
    applyBatch(meta, days, activitiesOnly),
  );
  assert.deepEqual(
    applyBatch(meta, days, { days: [{ activities: validOutput.activities }] }),
    applyBatch(meta, days, activitiesOnly),
  );
  assert.throws(
    () => applyBatch(meta, days, { result: validOutput }),
    /tableau « activities » non vide/,
  );
  assert.throws(
    () => applyBatch(meta, days, { activities: [null] }),
    /Chaque activité doit être un objet JSON/,
  );
  shortOutput.activities[0].deliverable = "Un résumé";
  let repairCalls = 0;
  await generateValidatedBatch(
    meta,
    days,
    "gemini",
    undefined,
    async (_, prompt) => {
      repairCalls++;
      if (repairCalls === 2) assert.match(prompt, /20 à 500 caractères/);
      return repairCalls === 1 ? JSON.stringify(shortOutput) : response;
    },
  );
  assert.equal(repairCalls, 1);
  const normalized = applyBatch(meta, days, shortOutput);
  assert.equal(items(normalized)[0].deliverable, items(days)[0].deliverable);
  assert.equal(shortOutput.activities[0].deliverable, "Un résumé");
  shortOutput.activities[0].deliverable = "";
  await assert.rejects(
    generateValidatedBatch(meta, days, "gemini", undefined, async () =>
      JSON.stringify(shortOutput),
    ),
    /Activité 1.*livrable observable.*lots déjà préparés sont conservés/s,
  );
  assert.throws(
    () => applyBatch(meta, days, shortOutput),
    /Activité 1.*20 à 500 caractères/,
  );
  await assert.rejects(
    generateValidatedBatch(meta, days, "manual", "{}", async () => {
      throw new Error("must not call external provider");
    }),
  );
  assert.equal(JSON.stringify(days), before);
});

test("a shorter daily budget stages normal work without copying it or losing review sources", () => {
  const original: Activity = {
    id: "intro",
    skill: "grammar",
    title: "Découvrir le subjonctif",
    guidance:
      "Observez le subjonctif après une expression de nécessité, puis produisez et corrigez cinq phrases.",
    minutes: 35,
    learningStage: "discovery",
    conceptId: "subjunctive-introduction",
  };
  const parts = boundedActivityParts(original, 30);
  assert.equal(
    parts.reduce((n, a) => n + a.minutes, 0),
    35,
  );
  assert.ok(parts.every((a) => a.minutes <= 30));
  assert.equal(parts[0].id, original.id);
  assert.equal(parts[0].learningStage, "discovery");
  assert.notEqual(parts[0].guidance, parts[1].guidance);
  const timed = { ...original, practiceFormat: "timed" as const, minutes: 60 };
  assert.deepEqual(boundedActivityParts(timed, 30), [timed]);
});

test("each study day is one thread: output and practice build on the day's input", () => {
  const days = generateFullCurriculum({ ...base, totalDays: 28 });
  for (const day of days.filter((d) => !d.isRestDay)) {
    const list = items([day]);
    const input = list.find((a) => a.brief?.dayRole === "input");
    const output = list.find((a) => a.brief?.dayRole === "output");
    if (!input || !output) continue;
    assert.equal(input.brief!.mission!.topic, output.brief!.mission!.topic);
    assert.ok(output.brief!.sourceActivityIds.includes(input.id));
    for (const a of list.filter((x) => ["vocabulary", "grammar"].includes(x.brief?.dayRole || "")))
      assert.ok(a.brief!.sourceActivityIds.includes(input.id));
    // The output reuses the very words the input exposes.
    assert.deepEqual(output.brief!.targets.words, input.brief!.targets.words);
    assert.ok(!/en comparant une solution individuelle et une solution collective/.test(output.guidance || ""));
  }
});

test("reviews are consolidated, never early, and labelled with the real elapsed time", () => {
  const days = generateFullCurriculum({ ...base, totalDays: 95 });
  let reviews = 0;
  for (const day of days)
    for (const a of items([day]).filter((x) => x.brief?.reviewOf?.length)) {
      reviews++;
      const ages = a.brief!.reviewOf!.map((r) => r.daysSince);
      assert.ok(ages.length <= 3);
      assert.ok(Math.min(...ages) >= 2);
      // Said as a date, never as a count of days or a computer date.
      assert.match(a.guidance!, /\ble \d{1,2}(?:er)? /u);
      assert.doesNotMatch(`${a.title} ${a.guidance} ${a.objective}`, /\d{4}-\d\d|il y a \d+|Rappel|Bilan/u);
    }
  assert.ok(reviews > 30);
  // At most two short review blocks a day.
  assert.ok(days.every((d) => items([d]).filter((a) => a.brief?.dayRole === "review").length <= 2));
});

test("grammar topics get a practice ladder, not only discovery and recall", () => {
  const all = items(generateFullCurriculum({ ...base, totalDays: 95 })).filter((a) => a.brief?.dayRole === "grammar");
  const stages = new Map<string, number>();
  for (const a of all) stages.set(a.learningStage!, (stages.get(a.learningStage!) || 0) + 1);
  assert.ok((stages.get("application") || 0) >= (stages.get("discovery") || 0) - 1);
  assert.ok((stages.get("correction") || 0) >= (stages.get("discovery") || 0) - 1);
});

test("exam-labelled output tasks match the mission's communicative act", () => {
  for (const a of items(generateFullCurriculum({ ...base, totalDays: 60 })).filter((x) => x.brief?.dayRole === "output")) {
    const purpose = a.brief!.mission!.purpose;
    if (a.skill === "writing" && purpose === "argue") assert.equal(a.lessonDraft?.task, "task3");
    if (a.skill === "writing" && purpose === "recount") assert.equal(a.lessonDraft?.task, "task2");
    if (a.skill === "speaking" && purpose === "request") assert.equal(a.lessonDraft?.task, "task2");
  }
});

test("every engine production slot passes the batch length check unchanged", () => {
  const days = generateFullCurriculum({ ...base, totalDays: 95 });
  for (const a of items(days))
    if (["writing", "speaking"].includes(a.skill)) assert.ok((a.guidance || "").length >= 120, a.title);
});

test("long plans revisiting themes never repeat an assignment", () => {
  for (const [currentLevel, targetLevel] of [["A2", "B2"], ["A1", "C1"]]) {
    const days = generateFullCurriculum({ ...base, currentLevel, targetLevel, totalDays: 400, hoursPerDay: 1 });
    auditProgramme(days);
    const consolidations = items(days).filter((a) => a.brief?.dayRole === "vocabulary" && a.learningStage === "application");
    assert.ok(new Set(consolidations.map((a) => a.focusItems!.join("|"))).size > 3);
  }
});

test("short exam simulations leave no language block over an hour", () => {
  // A 12-minute oral simulation leaves most of a 3 h 30 day to language work.
  let simulations = 0;
  for (const totalDays of [60, 75, 95, 120, 150])
    for (const selectedWeekdays of [[1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6, 7], [2, 4, 6]]) {
      const days = generateFullCurriculum({ ...base, totalDays, selectedWeekdays, simulations: true });
      const simulationDays = days.filter((d) =>
        (JSON.parse(d.activitiesJson) as Activity[]).some((a) => a.brief?.dayRole === "simulation"),
      );
      simulations += simulationDays.length;
      for (const a of items(simulationDays))
        if (a.practiceFormat !== "timed" && a.brief?.dayRole !== "simulation")
          assert.ok(a.minutes <= 60, `${totalDays} days ${selectedWeekdays}: ${a.title} ${a.minutes} min`);
    }
  assert.ok(simulations > 0);
});

/** A valid AI reply's day missions: one per threaded day, settings spread over the list. */
function dayMissionsFor(batch: { dateKey: string; activitiesJson: string }[]) {
  return batch
    .filter((d) => (JSON.parse(d.activitiesJson) as { brief?: { mission?: unknown } }[]).some((a) => a.brief?.mission))
    .map((d, i) => ({
      date: d.dateKey,
      setting: MISSION_SETTINGS[i % MISSION_SETTINGS.length],
      topic: `Situation du ${d.dateKey}`,
      input: "un échange entre deux personnes qui préparent une sortie",
      situation: "Vous aidez une amie à organiser une sortie le week-end.",
      task: "Proposez une sortie et expliquez pourquoi elle convient à tout le monde.",
    }));
}

test("the retry still asks for fresh missions, and keeps the engine's only when its own fail", async () => {
  const config = { ...base, totalDays: 14 };
  const days = generateFullCurriculum(config);
  const meta: GenerationMeta = { version: 4, config, title: "test", summary: {}, profile: {}, cursor: 0, today: base.startDate, preservedDates: [] };
  const batch = batchDays(days, 0, []);
  const activities = items(batch).map((a) => ({ id: a.id, skill: a.skill, title: a.title, guidance: a.guidance, steps: a.steps, deliverable: a.deliverable, focusItems: a.focusItems }));
  const fresh = dayMissionsFor(batch);
  const topicsOf = (out: typeof days) =>
    out.filter((d) => fresh.some((m) => m.date === d.dateKey)).map((d) => (JSON.parse(d.activitiesJson) as { brief?: { mission?: { topic?: string } } }[]).find((a) => a.brief?.mission)?.brief?.mission?.topic);
  const prompts: string[] = [];
  const good = await generateValidatedBatch(meta, days, "openai", undefined, async (_, prompt) => {
    prompts.push(prompt);
    return prompts.length === 1 ? "truncated JSON" : JSON.stringify({ missions: fresh, activities });
  });
  assert.deepEqual(topicsOf(good), fresh.map((m) => m.topic), "the retry's own missions are used");
  const same = fresh.map((m) => ({ ...m, topic: "Toujours la même situation" }));
  let calls = 0;
  const kept = await generateValidatedBatch(meta, days, "openai", undefined, async () =>
    ++calls === 1 ? "truncated JSON" : JSON.stringify({ missions: same, activities }),
  );
  assert.equal(calls, 2, "no third call");
  assert.ok(!topicsOf(kept).includes("Toujours la même situation"), "repeated missions fall back to the engine's");
});

test("a reply that skips slots keeps its sound days and asks again only for the faulty one", async () => {
  const config = { ...base, totalDays: 14 };
  const days = generateFullCurriculum(config);
  const meta: GenerationMeta = { version: 4, config, title: "test", summary: {}, profile: {}, cursor: 0, today: base.startDate, preservedDates: [] };
  const batch = batchDays(days, 0, []);
  const write = (list: Activity[]) => list.map((a) => ({ id: a.id, skill: a.skill, title: `Neuf ${a.title}`.slice(0, 250), guidance: a.guidance, steps: a.steps, deliverable: a.deliverable, focusItems: a.focusItems }));
  const missions = dayMissionsFor(batch);
  const faulty = batch.filter((d) => items([d]).length > 3)[1];
  const slots = items([faulty]);
  // As Luna did on 21 Dec 2026: the day's first slot is skipped and the others take its place.
  const shifted = write(slots.slice(1)).map((a, i) => ({ ...a, id: slots[i].id }));
  const first = JSON.stringify({ missions, activities: [...write(items(batch.filter((d) => d !== faulty))), ...shifted] });
  const repair = JSON.stringify({ missions: missions.filter((m) => m.date === faulty.dateKey), activities: write(slots) });
  const run = async (replies: string[]) => {
    const prompts: string[] = [];
    const out = await generateValidatedBatch(meta, days, "codex-cli", undefined, async (_, prompt) => {
      prompts.push(prompt);
      return replies[prompts.length - 1] ?? "Je ne peux pas produire un remplacement complet.";
    });
    return { out, prompts };
  };
  const whole = JSON.stringify({ missions, activities: write(items(batch)) });
  const { out, prompts } = await run([first, repair]);
  assert.equal(prompts.length, 2);
  const asked = JSON.parse(/\nSlots: (\[.*\])\n/.exec(prompts[1])![1]) as { date: string }[];
  assert.deepEqual([...new Set(asked.map((a) => a.date))], [faulty.dateKey], "only the faulty day is asked for again");
  assert.equal(asked.length, slots.length, "all of it: its other slots had moved");
  assert.deepEqual(out, (await run([whole])).out, "the same batch as a complete first reply");
  assert.equal(out.length, days.length);
  // A refusal in between costs one more try, not the days already written.
  assert.deepEqual((await run([first, "Je ne peux pas.", repair])).out, out);
  // Still failing: French the learner can read, never the parser's own words.
  await assert.rejects(run([first]), (error: Error) => {
    assert.match(error.message, /illisible ou incomplète.*lots déjà préparés sont conservés/);
    assert.doesNotMatch(error.message, /JSON/);
    return true;
  });
});
