// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { test } from "node:test";
import assert from "node:assert/strict";
import { modernListeningExercise as exercise, approvedListeningReview } from "./fixtures/listening-modern";
import { listeningActivity } from "./fixtures/listening-activity";
import { reviewListeningExercise, reviewSchema } from "../src/lib/schedule/listening-quality";
import { QualityReviewError } from "../src/lib/ai/validated-json";

// Live probe of 6 Nov: the review prompt asks for the question or passage, the clues, the reasoning
// and the correction of each defect, and the model answered with one object per defect with exactly
// those fields. The schema wanted strings, so the whole verdict was thrown away and the review asked
// again; in the probe the second answer was a clean pass that dropped the defects. (23 of 61
// review replies of the 5 Nov measure were discarded this way; 19 of the 20 activities that were
// reviewed had at least one.)
const objectIssue = (id: string) => ({
  id,
  passage: "Les questions couvrent l’avis, mais aucun exercice ne fait remettre dans l’ordre.",
  indices: "La mission demande d’associer chaque raison à l’idée.",
  raisonnement: "Rien ne vérifie cette association.",
  correction: "Ajouter une question qui fait associer raison et idée.",
});
const withObjects = JSON.stringify({
  ...approvedListeningReview,
  missionFit: false,
  answerSupport: false,
  issues: [objectIssue("missionFit"), objectIssue("answerSupport")],
});

test("an issue written as an object is one remark, not an unreadable reply", () => {
  const parsed = reviewSchema.parse(JSON.parse(withObjects));
  assert.equal(parsed.issues.length, 2);
  assert.ok(parsed.issues.every((issue) => typeof issue === "string"));
  assert.match(parsed.issues[0], /^missionFit — Les questions couvrent/);
  assert.match(parsed.issues[0], /Ajouter une question/);
  assert.equal(parsed.missionFit, false);
  // Plain strings and the minimum length are unchanged. A long list is read, up to twelve, not asked for again (22 Dec 2026).
  assert.deepEqual(reviewSchema.parse({ ...approvedListeningReview, issues: ["q2 : ambiguë"] }).issues, ["q2 : ambiguë"]);
  assert.equal(reviewSchema.parse({ ...approvedListeningReview, issues: Array(14).fill("q2 : ambiguë") }).issues.length, 12);
  assert.throws(() => reviewSchema.parse({ ...approvedListeningReview, issues: [{ id: "" }] }));
  assert.throws(() => reviewSchema.parse({ ...approvedListeningReview, issues: [42] }));
});

test("a review with object issues rejects at once: no second question, so no clean pass can replace it", async () => {
  let calls = 0;
  await assert.rejects(
    reviewListeningExercise(exercise, listeningActivity, [], async () => {
      calls++;
      return calls === 1 ? withObjects : JSON.stringify(approvedListeningReview);
    }),
    (error: unknown) =>
      error instanceof QualityReviewError &&
      error.critical === true &&
      /\(missionFit, answerSupport\)/.test(error.message) &&
      /Ajouter une question/.test(error.message),
  );
  assert.equal(calls, 1);
});

test("the review prompt asks for text issues and explains how an ordering task is stored", async () => {
  let prompt = "";
  await reviewListeningExercise(exercise, listeningActivity, [], async (p) => {
    prompt = p;
    return JSON.stringify(approvedListeningReview);
  });
  assert.match(prompt, /une seule chaîne de texte \(jamais un objet\)/);
  assert.match(prompt, /qui porte un task \(chronology : remise en ordre, classification : classement\) est cliquée/);
  // The reviewer still has to refuse a real typed answer.
  assert.match(prompt, /Sans task, une question typed_gap est bien une réponse à saisir et reste un défaut/);
});
