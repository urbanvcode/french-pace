// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { STUDIO_LESSONS } from "../../src/lib/grammar-lab/studio-fixtures";
import { studioQuizSnapshot } from "../../src/lib/grammar-lab/studio-practice";
import { initialStudioExamples } from "../../src/lib/grammar-lab/studio-examples";
export function generatedStudioFixture(id = "g-test") {
  const lesson = structuredClone(STUDIO_LESSONS[1]);
  lesson.workedExamples = initialStudioExamples(lesson);
  lesson.id = id;
  lesson.category = "pronoms";
  lesson.situation.graphic = {
    type: "flow",
    title: "Remplacer sans répéter",
    nodes: [
      { label: "Au marché", detail: "Le lieu déjà connu", concept: "y" },
      { label: "J’y vais", detail: "Le pronom reprend le lieu", concept: "y" },
    ],
    caption: "Le lieu reste compris.",
  };
  // Generated lessons since 28 October 2026: introduction key ideas and visual,
  // a four-line situation, and no authored paradigm.
  lesson.introduction.focus = lesson.concepts.slice(0, 2).map((c) => c.id);
  lesson.introduction.prerequisites = ["les compléments introduits par à"];
  lesson.introduction.visual = lesson.situation.graphic;
  lesson.introduction.pointers = lesson.introduction.pointers.slice(0, 3);
  delete lesson.situation.graphic;
  delete lesson.construction.paradigm;
  lesson.situation.dialogue = [
    ...lesson.situation.dialogue,
    ...lesson.situation.dialogue,
  ].slice(0, 4);
  lesson.practice.questions = [
    ...studioQuizSnapshot(STUDIO_LESSONS[1]).full.values(),
  ].map((q) => ({
    ...q,
    explanationEnglish:
      q.explanationEnglish || "Choose the pronoun that matches the complement.",
    feedbackRules: q.feedbackRules?.map((r) => ({
      ...r,
      explanationEnglish:
        r.explanationEnglish ||
        "Identify the complement replaced by the pronoun.",
    })),
  }));
  return lesson;
}
