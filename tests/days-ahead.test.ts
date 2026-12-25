// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { generateFullCurriculum } from "../src/lib/ai/curriculum-generator";
import { db } from "../src/lib/db";
import type { DayFrame } from "../src/lib/schedule/engine";
import { firstWeekOf } from "../src/lib/schedule/first-week";
import { advanceGeneration, changePreparedDay, createGeneration, type GenerationMeta } from "../src/lib/schedule/generation";
import { isWritten, storyOf } from "../src/lib/schedule/plan-days";
import { addDays, localDate, type Activity } from "../src/lib/schedule/planner";
import { DAYS_BEFORE, keepDaysWritten, nextToWrite, writeProgrammeDays } from "../src/lib/server/plan-days";

const today = localDate(), base = { track: "exam" as const, examType: "tcf", currentLevel: "B1", targetLevel: "B2", hoursPerDay: 3.5, startDate: today, selectedWeekdays: [1, 2, 3, 4, 5, 6, 7] };
const acts = (day: { activitiesJson: string }) => JSON.parse(day.activitiesJson) as Activity[];
const ones = ["gare", "marché", "piscine", "chantier", "valise", "vélo", "crèche", "permis", "concert", "fuite", "stage", "amende", "jardin", "clé", "colis", "facture", "chien", "four", "camion", "photo", "guitare", "manteau", "régime", "voyage", "banque", "forêt", "église", "bateau"];
/** A model that answers every day it is asked for. */
function writer() {
  const asked: string[][] = [];
  const call = async (prompt: string) => {
    const frames = JSON.parse(/« tâche » est imposée : (\[.*?\])\n/su.exec(prompt)![1]) as { date: string; document: string }[];
    asked.push(frames.map(({ date }) => date));
    const points = JSON.parse(/NOTIONS : (\[.*?\])\n/su.exec(prompt)![1]) as { id: string }[];
    return JSON.stringify({ days: frames.map(({ date, document }) => {
      const n = Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000), one = ones[Math.abs(n) % ones.length];
      return { date, topic: `Histoire ${one} ${n}x`, setting: "quartier", situation: `Vous aviez tout prévu pour ce soir, mais ${one} change vos plans et quelqu’un vous attend.`,
        document: { kind: document === "à lire" ? "courriel" : "appel", who: "Nadia, votre voisine, un peu gênée", facts: ["Le train est supprimé", "Il reste une place", "Marc part plus tôt"] },
        task: "Trouvez avec Marc une solution qui convienne à tout le monde.", twist: null, words: Array.from({ length: 8 }, (_, w) => `faire ${one} ${n}x ${String.fromCharCode(97 + w)}`), grammar: points[Math.abs(n) % points.length].id, link: null, titles: {} };
    }) });
  };
  return { asked, call };
}
async function programme(days: ReturnType<typeof generateFullCurriculum>, active = true) {
  await db.studySchedule.updateMany({ data: { active: false } });
  return db.studySchedule.create({ data: { title: "t", track: "exam", currentLevel: "B1", targetLevel: "B2", planMode: "pace", hoursPerDay: 3.5, startDate: base.startDate, endDate: days.at(-1)!.dateKey, examType: "tcf", profileJson: JSON.stringify({ selectedWeekdays: base.selectedWeekdays }), summaryJson: "{}", active, days: { create: days } }, include: { days: { orderBy: { dateKey: "asc" } } } });
}

test("a new programme gets its first two weeks written in one go, and its dates and minutes", async () => {
  const config = { ...base, totalDays: 40, idPrefix: "v5-new" }, outline = generateFullCurriculum(config), { asked, call } = writer();
  const meta: GenerationMeta = { version: 4, config, title: "t", summary: {}, profile: {}, cursor: 0, today, preservedDates: [] };
  const draft = await createGeneration(meta, outline), result = await advanceGeneration(draft.id, "codex-cli", undefined, call);
  assert.equal(result.ready, true);
  assert.equal(asked.length, 1);
  assert.equal(result.days!.filter((day) => isWritten(day.activitiesJson)).length, 14);
  assert.deepEqual(result.days!.map((day) => day.totalMinutes), outline.map((day) => day.totalMinutes));
});

test("when nothing can be written the programme isn't touched", async () => {
  const config = { ...base, totalDays: 10, idPrefix: "v5-none" }, meta: GenerationMeta = { version: 4, config, title: "t", summary: {}, profile: {}, cursor: 0, today, preservedDates: [] };
  const draft = await createGeneration(meta, generateFullCurriculum(config));
  await assert.rejects(advanceGeneration(draft.id, "codex-cli", undefined, async () => "{}"), /Rien n’a changé/u);
});

test("the next days are written four days ahead, once, and what is begun or written stays", async () => {
  const schedule = await programme(generateFullCurriculum({ ...base, totalDays: 40, idPrefix: "v5-ahead" })), { asked, call } = writer();
  assert.equal(nextToWrite(schedule.days, today), null, "a programme made before days were written is left alone");
  await writeProgrammeDays(schedule.id, { from: today, days: 4, call });
  const read = () => db.scheduleDay.findMany({ where: { scheduleId: schedule.id }, orderBy: { dateKey: "asc" } });
  const first = await read();
  assert.equal(nextToWrite(first, today), addDays(today, 4));
  assert.equal(nextToWrite(first, addDays(today, 3 - DAYS_BEFORE)), null, "not before it is time");
  // One made in advance, one ticked: both days are the learner's.
  const made = acts(first[1])[0], waiting = acts(first[6])[0];
  await db.scheduledActivityAttempt.create({ data: { requestId: "r-ahead-1", scheduleId: schedule.id, activityId: made.id, activityJson: JSON.stringify(made), format: "atelier", status: "in_progress", provider: "codex-cli" } });
  await db.scheduledActivityAttempt.create({ data: { requestId: "r-ahead-2", scheduleId: schedule.id, activityId: waiting.id, activityJson: JSON.stringify(waiting), format: "atelier", status: "in_progress", provider: "codex-cli" } });
  asked.length = 0;
  const [one, two] = await Promise.all([keepDaysWritten(call), keepDaysWritten(call)]);
  assert.equal(one, two, "asked twice at once, it works once");
  assert.equal(asked.length, 1);
  assert.equal(asked[0][0], addDays(today, 4));
  assert.ok(!asked[0].includes(addDays(today, 6)));
  const after = await read();
  assert.equal(after[1].activitiesJson, first[1].activitiesJson);
  assert.equal(after[6].activitiesJson, first[6].activitiesJson);
  const subject = (day: { activitiesJson: string }) => acts(day).find((a) => a.brief?.mission)?.brief?.mission?.topic;
  assert.deepEqual(after.slice(0, 4).map(subject), first.slice(0, 4).map(subject));
  assert.deepEqual(after.map((day) => [day.dateKey, day.totalMinutes]), first.map((day) => [day.dateKey, day.totalMinutes]));
  assert.equal(await keepDaysWritten(call), null, "nothing more to write yet");
});

test("weeks added at the end cost no request: they are written when their turn comes", async () => {
  const config = { ...base, totalDays: 28, idPrefix: "v5-more" }, days = generateFullCurriculum(config);
  const draft = await createGeneration({ version: 4, config, title: "t", summary: {}, profile: {}, cursor: 0, today, preservedDates: days.slice(0, 14).map((d) => d.dateKey), extension: true }, days);
  const result = await advanceGeneration(draft.id, "codex-cli", undefined, async () => { throw new Error("no request"); });
  assert.equal(result.ready, true);
  assert.equal(result.days!.length, 28);
});

test("before a programme is kept, its first week can be read and one day told differently", async () => {
  const config = { ...base, totalDays: 21, idPrefix: "v5-hold" }, { asked, call } = writer();
  const meta: GenerationMeta = { version: 4, config, title: "t", summary: {}, profile: { subjects: ["Cuisine"], avoid: ["Sport"], situations: "je travaille dans un entrepôt" }, cursor: 0, today, preservedDates: [] };
  const draft = await createGeneration(meta, generateFullCurriculum(config)), prompts: string[] = [];
  const first = await advanceGeneration(draft.id, "codex-cli", undefined, (prompt) => { prompts.push(prompt); return call(prompt); });
  assert.match(prompts[0], /Cuisine[\s\S]*entrepôt[\s\S]*Sport/u, "what the learner said reaches the writer");
  const week = firstWeekOf(first.days!);
  assert.equal(week.length, 7);
  assert.ok(week.every((day) => day.written && day.input && day.output && day.words.length === 6));
  asked.length = 0;
  const changed = await changePreparedDay(draft.id, week[2].date, "codex-cli", async (prompt) => { prompts.push(prompt); return (await call(prompt)).replace(/"topic":"[^"]*"/u, '"topic":"Un tout autre sujet"').replace(/faire \S+/gu, "tenter chose"); });
  assert.deepEqual(asked, [[week[2].date]]);
  assert.ok(prompts.at(-1)!.includes(week[2].topic), "the story turned down isn't told again");
  const after = firstWeekOf(changed);
  assert.equal(after[2].topic, "Un tout autre sujet");
  assert.deepEqual(after.filter((_, n) => n !== 2).map((day) => day.topic), week.filter((_, n) => n !== 2).map((day) => day.topic));
  await assert.rejects(changePreparedDay(draft.id, addDays(today, 90), "codex-cli", call), /ne peut pas être changé/u);
  await assert.rejects(changePreparedDay(draft.id, week[3].date, "codex-cli", async () => "{}"), /reste comme elle était/u);
});

test("a light day with no vocabulary activity is still a written day, and stays as it is when another changes", async () => {
  const sessionMinutes = Object.fromEntries(Array.from({ length: 14 }, (_, at) => [addDays(today, at), at % 7 === 1 ? 45 : 210]));
  const config = { ...base, totalDays: 14, idPrefix: "v5-light", sessionMinutes }, { call } = writer();
  const meta: GenerationMeta = { version: 4, config, title: "t", summary: {}, profile: {}, cursor: 0, today, preservedDates: [] };
  const draft = await createGeneration(meta, generateFullCurriculum(config)), first = await advanceGeneration(draft.id, "codex-cli", undefined, call);
  const light = first.days!.filter((day) => day.totalMinutes === 45);
  assert.ok(light.length > 1 && light.some((day) => !acts(day).some((a) => a.brief?.dayRole === "vocabulary")), "some light day has no vocabulary activity");
  for (const day of first.days!) assert.ok(storyOf(day.dateKey, day.activitiesJson), day.dateKey);
  const changed = await changePreparedDay(draft.id, first.days![4].dateKey, "codex-cli", async (prompt) => (await call(prompt)).replace(/"topic":"[^"]*"/u, '"topic":"Un tout autre sujet"').replace(/faire \S+/gu, "tenter chose"));
  const topics = (days: { activitiesJson: string }[]) => days.map((day) => acts(day).find((a) => a.brief?.mission)?.brief?.mission?.topic);
  assert.deepEqual(topics(changed).filter((_, at) => at !== 4), topics(first.days!).filter((_, at) => at !== 4));
});
