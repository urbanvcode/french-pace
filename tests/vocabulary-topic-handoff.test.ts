// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  vocabularyLaunchLink,
  vocabularyDraftFor,
} from "../src/lib/schedule/vocabulary-draft";

test("schedule vocabulary launch separates the topic from instructions and words", () => {
  const activity = {
    title: "Découverte · Découvrir les expressions · Culture et loisirs",
    minutes: 33,
    guidance: "Associez les termes à leurs définitions.",
    focusItems: ["une exposition", "un spectacle", "le patrimoine"],
    vocabularyDraft: {
      theme: "Découverte · Découvrir les expressions · Culture et loisirs",
      focus: "balanced" as const,
      count: 3,
    },
  };
  const url = new URL(vocabularyLaunchLink(activity), "http://localhost");
  assert.equal(url.searchParams.get("theme"), "Culture et loisirs");
  assert.match(url.searchParams.get("instructions")!, /Associez les termes/);
  assert.match(
    url.searchParams.get("instructions")!,
    /une exposition, un spectacle, le patrimoine/,
  );
  assert.equal(url.searchParams.get("count"), "3");
  assert.equal(url.searchParams.get("schedule"), "1");
  assert.equal(url.searchParams.get("stage"), "discovery");
  const recall = new URL(vocabularyLaunchLink({ ...activity, learningStage: "recall" }), "http://localhost");
  assert.equal(recall.searchParams.get("stage"), "recall");
  assert.equal(
    vocabularyDraftFor({
      ...activity,
      title:
        "Rappel espacé · Rappeler sans notes après 7 jours · Mobilité et environnement : un trajet, les émissions — en comparant deux solutions",
      vocabularyDraft: undefined,
    }).theme,
    "Mobilité et environnement",
  );
  assert.equal(
    vocabularyDraftFor({
      ...activity,
      vocabularyDraft: {
        ...activity.vocabularyDraft,
        theme: "Organiser une exposition",
      },
    }).theme,
    "Organiser une exposition",
  );
});
