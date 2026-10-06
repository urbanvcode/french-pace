import test from "node:test";
import assert from "node:assert/strict";
import { generateFullCurriculum, type DayActivity } from "../src/lib/ai/curriculum-generator";
import { sustainableActivities } from "../src/lib/schedule/daily-blocks";

test("AI assignments survive normalization while timing and destinations stay controlled", () => {
  const seeds = [
    { skill: "reading", title: "Comparer deux offres de logement", guidance: "Relevez le loyer, les charges et les conditions du bail.", appLink: "/invented" },
    { skill: "grammar", title: "Les pronoms relatifs qui et que", guidance: "Reliez six phrases décrivant votre logement idéal.", grammarTopicId: "unknown", appLink: "/grammar/unknown" },
    { skill: "writing", title: "Contester une retenue sur la caution", guidance: "Écrivez au propriétaire pour demander le détail des frais et proposer une solution.", steps: ["Présentez les faits.", "Justifiez la demande.", "Proposez une solution."] },
  ] as DayActivity[];
  const blocks = sustainableActivities(seeds, 3.5, "B2", 1);
  assert.deepEqual(blocks.map((a) => a.title), seeds.map((a) => a.title));
  assert.deepEqual(blocks.map((a) => a.guidance), seeds.map((a) => a.guidance));
  assert.equal(blocks.reduce((sum, a) => sum + a.minutes, 0), 210);
  assert.match(blocks[1].appLink!, /^\/grammar\?q=/);
  assert.equal(blocks[2].lessonDraft?.skill, "writing");
  assert.ok(blocks[2].lessonDraft?.theme.includes("caution"));
  assert.deepEqual(blocks[2].steps, seeds[2].steps);
});

test("AI calendar dates are matched explicitly and weekly curriculum drives later days", () => {
  const days = generateFullCurriculum({ track: "exam", examType: "tcf", currentLevel: "A2", targetLevel: "B1", hoursPerDay: 1, startDate: "2026-10-01", totalDays: 36, weeklyRhythm: 7,
    aiDays: [{ dateKey: "2026-10-02", activities: [{ skill: "writing", title: "Réclamer un remboursement", guidance: "Écrivez au vendeur après réception d’un produit endommagé." }] }],
    aiCurriculum: [{ week: 5, theme: "Logement étudiant", vocabulary: ["le bail", "le garant", "la caution"], grammarTopicId: "present", inputTopics: ["Comprendre une annonce de colocation"], writingPrompts: ["Écrivez au bailleur pour demander une visite."], speakingPrompts: ["Demandez les conditions de location au propriétaire."] }],
  });
  assert.ok(!days[0].activitiesJson.includes("Réclamer un remboursement"));
  assert.ok(days[1].activitiesJson.includes("Réclamer un remboursement"));
  const later = JSON.parse(days[28].activitiesJson);
  assert.ok(later[1].guidance.includes("le garant"));
  assert.equal(later[2].guidance, "Écrivez au bailleur pour demander une visite.");
  assert.equal(later[2].lessonDraft.exam, "tcf");
});
