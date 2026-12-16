// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { activitiesFor, addDays, dateOrdinal, inferWeekdays, plannerPreview, rescheduleRemaining, updateCompletion, validatedMinutes, weekday, type PlannerDay } from "../src/lib/schedule/planner";
import { generateFullCurriculum } from "../src/lib/ai/curriculum-generator";

const config = { currentLevel: "A2", targetLevel: "B1", planMode: "pace" as const, hoursPerDay: 1, startDate: "2026-10-01", selectedWeekdays: [1,2,3,4,5] };
const activity = (id: string, minutes = 20, checked = false) => ({ id, skill: "grammar", title: id, minutes, checked });
const day = (dateKey: string, acts = [activity(dateKey)], extra: Partial<PlannerDay> = {}): PlannerDay => ({ dateKey, activitiesJson: JSON.stringify(acts), totalMinutes: acts.reduce((n,a)=>n+a.minutes,0), completed: false, isRestDay: false, notesJson: '{"text":"Garder cette note"}', weekNumber: 1, ...extra });

test("weekday-aware pace covers exactly the benchmark and separates the estimate", () => {
  const result = plannerPreview(config);
  assert.equal(result.endDate, "2027-05-13");
  assert.equal(result.actualEndDate, "2027-05-12");
  assert.equal(result.sessions.length,160);
  assert.equal(result.scheduledMinutes,9600);
  assert.ok(result.sessions.every(s=>config.selectedWeekdays.includes(weekday(s.dateKey))));
  const long = plannerPreview({...config,hoursPerDay:.5,selectedWeekdays:[2]});
  assert.ok(long.calendarDays>365);
  assert.equal(long.uncoveredMinutes,0);
});
test("goal keeps exact math, caps sessions and preserves the deadline", () => {
  const result = plannerPreview({...config,planMode:"goal",endDate:"2026-10-08"});
  assert.equal(result.requiredHoursPerDay,32);
  assert.equal(result.endDate,"2026-10-08");
  assert.equal(result.scheduledMinutes,1050);
  assert.equal(result.uncoveredMinutes,8550);
  assert.ok(result.sessions.every(s=>s.minutes===210));
  assert.match(result.warning!,/Rythme intensif.*3h30/);
});
test("calendar validation handles leap days, DST-independent dates and selected weekdays", () => {
  assert.equal(addDays("2028-02-28",1),"2028-02-29");
  assert.equal(addDays("2026-03-29",1),"2026-03-30");
  assert.throws(()=>dateOrdinal("2026-02-30"));
  assert.throws(()=>plannerPreview({...config,selectedWeekdays:[]}));
  assert.throws(()=>plannerPreview({...config,selectedWeekdays:[1,1]}));
  assert.throws(()=>plannerPreview({...config,planMode:"goal",endDate:config.startDate}));
});
test("generated curriculum honors exact session budgets including the last partial session", () => {
  const plan=plannerPreview({...config,hoursPerDay:1.7});
  const days=generateFullCurriculum({...config,track:"learning",totalDays:plan.calendarDays,sessionMinutes:Object.fromEntries(plan.sessions.map(s=>[s.dateKey,s.minutes]))});
  assert.equal(days.reduce((n,d)=>n+d.totalMinutes,0),9600);
  assert.equal(days.filter(d=>!d.isRestDay).at(-1)?.dateKey,plan.actualEndDate);
  assert.ok(days.every(d=>JSON.parse(d.activitiesJson).reduce((n:number,a:any)=>n+a.minutes,0)===d.totalMinutes));
});
test("activity completion derives day state and preserves legacy day credit", () => {
  const original=day("2026-10-01",[activity("a"),activity("b")]);
  const partial={...original,...updateCompletion(original,{activityId:"a",checked:true})};
  assert.equal(partial.completed,false);
  assert.equal(validatedMinutes(partial),20);
  const complete={...partial,...updateCompletion(partial,{activityId:"b",checked:true})};
  assert.equal(complete.completed,true);
  const reopened={...complete,...updateCompletion(complete,{completed:false})};
  assert.equal(validatedMinutes(reopened),0);
  assert.equal(validatedMinutes({...original,completed:true}),40);
  assert.throws(()=>updateCompletion(original,{activityId:"missing",checked:true}));
  assert.throws(()=>updateCompletion({...original,isRestDay:true},{completed:true}));
});
test("rescheduling preserves checked work and notes and moves each unfinished activity once", () => {
  const days=[day("2026-10-01",[activity("checked",20,true),activity("missed")]),day("2026-10-02",[activity("future-a"),activity("future-b")]),day("2026-10-03",[activity("done")],{completed:true})];
  const result=rescheduleRemaining(days,{today:"2026-10-05",startDate:"2026-10-01",endDate:"2026-10-03",hoursPerDay:.5,selectedWeekdays:[1,3]});
  assert.equal(result.endDate,"2026-10-12");
  assert.deepEqual(result.days.find(d=>d.dateKey==="2026-10-03"),days[2]);
  assert.equal(result.days[0].notesJson,days[0].notesJson);
  assert.equal(result.days[0].completed,false);
  assert.equal(result.days[0].isRestDay,false);
  assert.deepEqual(result.days.flatMap(activitiesFor).map(a=>a.id),["checked","done","missed","future-a","future-b"]);
  assert.equal(result.movedActivities,3);
  assert.equal(result.movedMinutes,60);
  assert.ok(result.days.filter(d=>d.dateKey>="2026-10-05"&&!d.isRestDay).every(d=>d.totalMinutes<=30&&[1,3].includes(weekday(d.dateKey))));
});
test("rescheduling accounts for partially completed current-day budget", () => {
  const days=[day("2026-10-05",[activity("kept",20,true),activity("move")])];
  const result=rescheduleRemaining(days,{today:"2026-10-05",startDate:"2026-10-05",endDate:"2026-10-05",hoursPerDay:.5,selectedWeekdays:[1,2]});
  assert.equal(result.days[0].totalMinutes,20);
  assert.equal(result.endDate,"2026-10-06");
  assert.equal(validatedMinutes(result.days[0]),20);
  assert.deepEqual(inferWeekdays(undefined,[day("2026-10-01"),day("2026-10-02"),day("2026-10-03",[],{isRestDay:true})]),[4,5]);
});
