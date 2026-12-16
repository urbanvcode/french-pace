// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { activitiesFor } from "../src/lib/schedule/planner";
import test from "node:test";
import assert from "node:assert/strict";
import {
  generateFullCurriculum,
  type DayActivity,
} from "../src/lib/ai/curriculum-generator";
import { sustainableActivities } from "../src/lib/schedule/daily-blocks";

test("AI assignments survive normalization while timing and destinations stay controlled", () => {
  const seeds = [
    {
      skill: "reading",
      title: "Comparer deux offres de logement",
      guidance: "Relevez le loyer, les charges et les conditions du bail.",
      appLink: "/invented",
    },
    {
      skill: "grammar",
      title: "Les pronoms relatifs qui et que",
      guidance: "Reliez six phrases décrivant votre logement idéal.",
      grammarTopicId: "unknown",
      appLink: "/grammar/unknown",
    },
    {
      skill: "writing",
      title: "Contester une retenue sur la caution",
      guidance:
        "Écrivez au propriétaire pour demander le détail des frais et proposer une solution.",
      steps: [
        "Présentez les faits.",
        "Justifiez la demande.",
        "Proposez une solution.",
      ],
    },
  ] as DayActivity[];
  const blocks = sustainableActivities(seeds, 3.5, "B2", 1);
  const supplied = seeds.map((seed) =>
    blocks.find((a) => a.title === seed.title)!,
  );
  assert.deepEqual(
    supplied.map((a) => a.guidance),
    seeds.map((a) => a.guidance),
  );
  assert.equal(
    blocks.reduce((sum, a) => sum + a.minutes, 0),
    210,
  );
  assert.match(supplied[1].appLink!, /^\/grammar\?q=/);
  assert.equal(supplied[2].lessonDraft?.skill, "writing");
  assert.ok(supplied[2].lessonDraft?.theme.includes("caution"));
  assert.deepEqual(supplied[2].steps, seeds[2].steps);
});

test("legacy plans remain readable; weekly AI templates no longer drive repeated new assignments", () => {
  const config = {
    track: "exam" as const,
    examType: "tcf",
    currentLevel: "A2",
    targetLevel: "B1",
    hoursPerDay: 1,
    startDate: "2026-10-01",
    totalDays: 36,
    weeklyRhythm: 7,
  };
  const days = generateFullCurriculum({
    ...config,
    aiDays: [
      {
        dateKey: "2026-10-02",
        activities: [
          {
            skill: "writing",
            title: "Repeated old preview",
            guidance: "Repeated old instruction",
          },
        ],
      },
    ],
  });
  assert.deepEqual(days, generateFullCurriculum(config));
  const original = {
    dateKey: "2026-10-02",
    activitiesJson: JSON.stringify([
      {
        id: "old",
        skill: "grammar",
        title: "Subjonctif",
        minutes: 65,
        checked: true,
      },
    ]),
    completed: false,
    totalMinutes: 65,
    isRestDay: false,
    weekNumber: 1,
  };
  assert.equal(activitiesFor(original)[0].id, "old");
  assert.equal(activitiesFor(original)[0].checked, true);
});
