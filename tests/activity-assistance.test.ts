// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import { activityAssistancePrompt } from "../src/lib/writing/activity-assistance";
import { assistResultSchema } from "../src/lib/writing/assistance";

test("all activity help tabs target the mission and its learning objective", () => {
  const activity = {
    id: "mission",
    title: "Négociation d’un projet de groupe",
    skill: "grammar",
    minutes: 15,
    cefrLevel: "B2",
    learningStage: "recall" as const,
    focusItems: ["il faut que", "vouloir que"],
    guidance: "Écrire un dialogue au subjonctif sans notes.",
  };
  for (const action of [
    "ideas",
    "outline",
    "model_answer",
    "formulas",
  ] as const) {
    const prompt = activityAssistancePrompt(
      action,
      activity,
      "Écrivez cinq répliques.",
      "Il faut que nous soyons prêts.",
    );
    assert.match(prompt, /Écrivez cinq répliques/);
    assert.match(prompt, /il faut que/);
    assert.match(prompt, /sans notes/);
    assert.match(prompt, /aucune exigence de rédaction d'examen/);
  }
  assert.match(
    activityAssistancePrompt("outline", activity, "", ""),
    /intentions et tours de parole/,
  );
  assert.match(
    activityAssistancePrompt("model_answer", activity, "", ""),
    /extraits EXACTS/,
  );
  assert.match(
    activityAssistancePrompt(
      "formulas",
      { ...activity, skill: "vocabulary", focusItems: ["renouvelable"] },
      "Reformulez un plan de projet.",
      "",
    ),
    /collocations, substitutions/,
  );
  const oldAid = assistResultSchema.parse({
    title: "Une aide enregistrée",
    content:
      "Une ancienne aide reste disponible dans les versions sauvegardées.",
  });
  assert.equal(oldAid.activityContextVersion, undefined);
  assert.equal(
    assistResultSchema.parse({
      ...oldAid,
      activityContextVersion: "activity-v1",
    }).activityContextVersion,
    "activity-v1",
  );
});
