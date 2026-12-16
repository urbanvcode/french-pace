// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { describeJob } from "../src/lib/generation/api/jobs";
import type { ApiRecipe } from "../src/lib/generation/api/recipes";
import {
  currentStageIndex,
  isRunning,
  learnerStageLabels,
  partialCopy,
  partialKind,
  progressNote,
  stageLabel,
  stageParts,
  stageSteps,
} from "../src/components/competence/shell-logic";

/* The shared shell (Chunk 9.4): its logic runs on the real 4.4 job view, and its files follow the design rules. */

const folder = "src/components/competence";
const read = (file: string) => fs.readFileSync(file, "utf8").replaceAll(String.fromCharCode(13), "");
const own = fs.readdirSync(folder).filter((name) => /\.(tsx?|css)$/.test(name));
const css = own.filter((name) => name.endsWith(".css"));
const tsx = own.filter((name) => name.endsWith(".tsx"));

const recipe: ApiRecipe = {
  input: z.object({}) as never,
  stages: [
    { key: "plan", label: "Plan" },
    { key: "document", label: "Document" },
    { key: "questions", label: "Questions" },
    { key: "assemble", label: "Assemblage" },
  ],
  title: () => "Une lecture",
  source: "test",
};
const row = (status: string) => ({ id: "j", recipe: "r", status, telemetryJson: "{}", updatedAt: new Date() });
const saved = JSON.stringify({ ok: true, value: "x", defects: [] });
const done = (key: string) => ({ key, status: "completed", outputJson: saved, defectsJson: "[]" });

test("progress reads the 4.4 job view and shows the learner's words, not the job's labels", () => {
  const view = describeJob(
    row("processing"),
    [done("plan"), { key: "document", status: "running", outputJson: null, defectsJson: "[]" }],
    recipe,
    null,
  );
  assert.deepEqual(
    stageSteps(view.stages).map((step) => step.label),
    ["Préparation du plan", "Écriture du texte", "Préparation des questions", "Mise en forme"],
  );
  assert.equal(currentStageIndex(view.stages), 1);
  assert.equal(progressNote("processing", 1, 4), "Étape 2 sur 4");
});

test("a caller's own labels beat the shared ones, and an unknown key keeps the job's label", () => {
  assert.equal(stageLabel({ key: "document", label: "Document" }, { document: "Rédaction" }), "Rédaction");
  assert.equal(stageLabel({ key: "outline", label: "Plan" }), "Plan");
  assert.equal(stageLabel({ key: "document", label: "Document" }), "Écriture du texte");
});

test("a job that failed halfway becomes ready and missing parts, in order", () => {
  const view = describeJob(
    row("failed"),
    [done("plan"), done("document"), { key: "questions", status: "failed", outputJson: null, defectsJson: "[]" }],
    recipe,
    null,
  );
  const parts = stageParts(view.stages);
  assert.deepEqual(
    parts.map((part) => part.status),
    ["ready", "ready", "missing", "missing"],
  );
  assert.equal(partialKind(parts), "some");
  assert.equal(partialCopy(parts).title, "Une partie du travail est prête");
  assert.match(partialCopy(parts).note, /gardé/);
});

test("nothing ready, and everything ready, each get their own words", () => {
  const none = stageParts(describeJob(row("failed"), [], recipe, null).stages);
  assert.equal(partialKind(none), "none");
  assert.equal(partialCopy(none).title, "Rien n’est encore prêt");
  const all = stageParts(describeJob(row("completed"), [], recipe, "x").stages);
  assert.equal(partialKind(all), "complete");
  assert.equal(partialKind([]), "none");
});

test("part-by-part lessons fit the same shape, so no lesson logic is needed here", () => {
  const lesson = [
    { id: "intro", label: "Introduction", status: "ready" as const },
    { id: "practice", label: "Exercices", status: "missing" as const },
  ];
  assert.equal(partialKind(lesson), "some");
});

test("waiting and pausing have a line; a finished job has none", () => {
  assert.equal(progressNote("queued", 0, 4), "En attente de son tour");
  assert.match(progressNote("paused", 0, 4)!, /En pause/);
  assert.equal(progressNote("completed", 4, 4), undefined);
  assert.ok(isRunning("queued") && isRunning("processing") && !isRunning("completed") && !isRunning("failed"));
});

test("learner stage names are plain French, with the two the user chose", () => {
  assert.equal(learnerStageLabels.document, "Écriture du texte");
  assert.equal(learnerStageLabels.questions, "Préparation des questions");
  for (const label of Object.values(learnerStageLabels))
    assert.doesNotMatch(label, /fournisseur|modèle|\bIA\b|API|JSON|erreur|assemble|document$/i, label);
});

test("the progress keeps no second copy of the job: it reads status and stages and polls nothing", () => {
  const source = read(path.join(folder, "GenerationProgress.tsx"));
  assert.match(source, /import type \{ JobView \} from "@\/lib\/generation\/api\/client"/);
  assert.doesNotMatch(source, /fetch\(|setInterval|setTimeout|useState|useEffect/);
});

test("the shell's styles take colour, type, corners and motion from tokens", () => {
  assert.ok(css.length >= 4);
  for (const name of css) {
    const source = read(path.join(folder, name));
    assert.doesNotMatch(source, /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(/i, `${name}: colour literal`);
    assert.doesNotMatch(source, /gradient/i, `${name}: gradient`);
    assert.doesNotMatch(source, /font-size:\s*\d|border-radius:\s*[1-9]|font-family|--serif/, `${name}: type or corner`);
    assert.doesNotMatch(
      source,
      /border-(?:left|right|inline-start|inline-end):[^;]*var\(--(?:skill|state)/,
      `${name}: coloured side border`,
    );
    assert.doesNotMatch(source, /\bgreen\b|state-correct/i, `${name}: green`);
    // Durations come from --motion-* (zero under reduced motion); nothing here defines its own keyframes.
    assert.doesNotMatch(source, /transition[^;{}]*\b\d+(?:\.\d+)?m?s\b/, `${name}: literal duration`);
    assert.doesNotMatch(source, /@keyframes|animation:/, `${name}: own animation`);
    // A hover lift or nudge scales --motion-shift, which reduced motion sets to 0px.
    for (const [, value] of source.matchAll(/transform:\s*([^;]+);/g))
      if (/translate/.test(value)) assert.match(value, /--motion-shift/, `${name}: ${value}`);
  }
});

test("the shell's components use only the shared parts", () => {
  assert.ok(tsx.length >= 5);
  for (const name of tsx) {
    const source = read(path.join(folder, name));
    assert.doesNotMatch(source, /<button\b/, `${name}: raw button`);
    assert.doesNotMatch(source, /from "lucide-react"/, `${name}: direct icon import`);
    assert.doesNotMatch(source, /style=\{\{[^}]*(?:color|background)\s*:\s*["'`#]/, `${name}: inline colour`);
    assert.doesNotMatch(source, /<(?:input|textarea)\b/, `${name}: typed input`);
    // What a learner could read: the code with its comments taken out.
    const shown = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    assert.doesNotMatch(shown, /fournisseur|provider|modèle IA/i, `${name}: technical wording`);
    // Capitals only, and not in import paths ("@/lib/generation/api/client").
    assert.doesNotMatch(shown.replace(/^import .*$/gm, ""), /\bAPI\b|\bJSON\b/, `${name}: technical wording`);
  }
});

test("the setup's main action is the AI action unless the caller says otherwise", () => {
  const source = read(path.join(folder, "SkillSetup.tsx"));
  assert.match(source, /submitIcon \?\? <AiIcon/);
  assert.match(source, /AiIcon[\s\S]*from "@\/components\/ui\/icons"/);
});

test("competence colour, icon and name come from the one source", () => {
  const landing = read(path.join(folder, "SkillLanding.tsx"));
  assert.match(landing, /skills\[skill\]\.label/);
  assert.match(landing, /skillIcons\[skill\]/);
  assert.match(landing, /var\(--skill-\$\{skill\}\)/);
  const history = read(path.join(folder, "HistoryList.tsx"));
  assert.match(history, /<SkillMark skill=/);
});
