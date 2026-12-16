// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  estimateHours,
  estimateDays,
  schedulePrompt,
} from "../src/lib/ai/schedule-prompt";

test("strict benchmark pools do not depend on sublevels", () => {
  for (const [from, to, hours] of [
    ["A1", "A2", 120],
    ["A2", "B1", 160],
    ["B1", "B2", 240],
    ["A2", "B2", 380],
    ["B2", "C1", 300],
  ] as const) {
    assert.equal(estimateHours(from, to), hours);
    assert.equal(estimateHours(from, to, "mid", "full"), hours);
  }
  assert.throws(() => estimateHours("C1", "C2"));
});

test("estimateDays accurately converts hours and daily commitment", () => {
  // 450 hours at 2h/day = 225 days
  assert.equal(estimateDays(450, 2), 225);

  // 200 hours at 1.5h/day = Math.ceil(133.33) = 134 days
  assert.equal(estimateDays(200, 1.5), 134);

  // 100 hours at 1h/day = 100 days
  assert.equal(estimateDays(100, 1), 100);
});

test("schedulePrompt distinguishes learning track from exam track", () => {
  const learning = schedulePrompt({
    track: "learning",
    currentLevel: "A2",
    targetLevel: "B2",
    hoursPerDay: 2,
    startDate: "2026-10-01",
    totalDays: 60,
  });

  assert.match(learning, /communication and immersion/i);
  assert.match(learning, /six competencies/);
  assert.match(learning, /Grammar uses catalog IDs/);
  assert.match(learning, /recalls approximately 2, 7 and 21/);
  assert.match(learning, /production full situational prompts/);

  const exam = schedulePrompt({
    track: "exam",
    currentLevel: "B1",
    targetLevel: "B2",
    hoursPerDay: 2,
    startDate: "2026-10-01",
    examType: "tcf",
    totalDays: 60,
  });

  assert.match(exam, /exam preparation/i);
  assert.match(exam, /current-to-target CEFR progression/);
  assert.match(exam, /Exam: tcf/);
  assert.match(exam, /engine-owned slots/);
  assert.match(exam, /at most two weeks/);
  assert.match(exam, /never a seven-day sample/);
});

test("schedulePrompt includes all specific target exam configurations", () => {
  const tef = schedulePrompt({
    track: "exam",
    currentLevel: "B1",
    targetLevel: "B2",
    hoursPerDay: 2,
    startDate: "2026-10-01",
    examType: "tef",
    totalDays: 45,
  });
  assert.match(tef, /Exam: tef/);

  const delfB2 = schedulePrompt({
    track: "exam",
    currentLevel: "B1",
    targetLevel: "B2",
    hoursPerDay: 2,
    startDate: "2026-10-01",
    examType: "delf_b2",
    totalDays: 45,
  });
  assert.match(delfB2, /Exam: delf_b2/);
});

test("schedule prompts contain zero emojis", () => {
  const learning = schedulePrompt({
    track: "learning",
    currentLevel: "A2",
    targetLevel: "B1",
    hoursPerDay: 1,
    startDate: "2026-10-01",
    totalDays: 30,
  });

  const exam = schedulePrompt({
    track: "exam",
    currentLevel: "A2",
    targetLevel: "B1",
    hoursPerDay: 1,
    startDate: "2026-10-01",
    examType: "tcf",
    totalDays: 30,
  });

  const emojiRegex =
    /[\p{Extended_Pictographic}\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;
  assert.equal(
    emojiRegex.test(learning),
    false,
    "Learning prompt must not contain emojis",
  );
  assert.equal(
    emojiRegex.test(exam),
    false,
    "Exam prompt must not contain emojis",
  );
});

import { calculateTimeline } from "../src/lib/ai/schedule-prompt";
import { generateFullCurriculum } from "../src/lib/ai/curriculum-generator";
test("pace and goal modes are inverse, without date or hour clamps", () => {
  const config = {
    totalHours: 160,
    startDate: "2026-10-01",
    hoursPerDay: 1,
    weeklyRhythm: 5,
  };
  const pace = calculateTimeline({ ...config, planMode: "pace" });
  assert.equal(pace.totalDays, 224);
  assert.equal(pace.endDate, "2027-05-13");
  assert.equal(
    calculateTimeline({ ...config, planMode: "goal", endDate: pace.endDate })
      .requiredHoursPerDay,
    1,
  );
  const intense = calculateTimeline({
    ...config,
    planMode: "goal",
    endDate: "2026-10-08",
  });
  assert.equal(intense.requiredHoursPerDay, 32);
  assert.equal(intense.scheduledHoursPerDay, 3.5);
  assert.match(intense.warning!, /Rythme intensif.*3h30/);
  assert.throws(() =>
    calculateTimeline({
      ...config,
      planMode: "goal",
      endDate: config.startDate,
    }),
  );
});
test("all generated days respect budgets, task limits and weekly rhythms, including AI days", () => {
  for (const track of ["learning", "exam"] as const)
    for (const weeklyRhythm of [4, 5, 6, 7])
      for (const minutes of [30, 60, 119, 180, 210, 438]) {
        const days = generateFullCurriculum({
          track,
          currentLevel: "A2",
          targetLevel: "B1",
          startDate: "2026-10-01",
          totalDays: 14,
          hoursPerDay: minutes / 60,
          weeklyRhythm,
          aiDays: [
            {
              activities: [
                { skill: "listening", title: "Podcast", minutes: 438 },
              ],
            },
          ],
        });
        assert.equal(days.filter((d) => !d.isRestDay).length, weeklyRhythm * 2);
        for (const day of days) {
          const activities = JSON.parse(day.activitiesJson);
          assert.equal(
            activities.reduce((sum: number, a: any) => sum + a.minutes, 0),
            day.totalMinutes,
          );
          assert.equal(
            day.totalMinutes,
            day.isRestDay ? 0 : Math.min(210, minutes),
          );
          if (!day.isRestDay) {
            assert.ok(activities.length >= 2 && activities.length <= 8);
            assert.ok(
              activities.every((a: any) =>
                [
                  "listening",
                  "reading",
                  "grammar",
                  "vocabulary",
                  "writing",
                  "speaking",
                ].includes(a.skill),
              ),
            );
            assert.ok(
              activities.every(
                (a: any) =>
                  a.minutes > 0 && !a.title.includes("nouveau support"),
              ),
            );
          }
        }
      }
});
