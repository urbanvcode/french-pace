// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Chunk H.1: scores the grammar label the word popup shows (part of speech and form) against
// the label written for each item before any run (a local labels-source.mjs, kept outside the repository).
//   node scripts/h1-label-score.mjs --set sentence-set-labels.json --run <dir> [--phase hover-learner] [--out file]
// Verdicts: right; partly (right part of speech, wrong form; or the label offers several parts of
// speech « … ou … » and one is right; or a « ~ » alternative); wrong; none (no part of speech shown).
import fs from "node:fs";
import path from "node:path";

const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const set = JSON.parse(fs.readFileSync(arg("--set"), "utf8"));
const runDir = arg("--run");
const phase = arg("--phase") ?? "hover-learner";
const byId = Object.fromEntries(set.map((item) => [item.id, item]));
const records = fs
  .readFileSync(path.join(runDir, "records.jsonl"), "utf8")
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line))
  .filter((record) => record.phase === phase && record.pass === 1 && byId[record.id]);

const partsOfSpeech = [
  ["loc", /locution/u],
  ["prep", /préposition/u],
  ["conj", /conjonction/u],
  ["artc", /article contracté|contraction|\bà \+ le|\bde \+ les?\b|\bà \+ les\b/u],
  ["art", /\barticle|partitif/u],
  ["det", /déterminant/u],
  ["pron", /pronom/u],
  ["adv", /adverbe/u],
  ["adj", /adjectif/u],
  ["np", /nom propre/u],
  ["n", /(?:^|[^\p{L}])nom(?![\p{L}])/u],
  ["v", /(?:^|[^\p{L}])verbe|indicatif|subjonctif|conditionnel|impératif|infinitif|participe|gérondif/u],
  ["num", /nombre|numéral/u],
];
/** The parts of speech the label names, earliest first, and the verb's form. */
export function readLabel(shown) {
  if (shown?.source === "number") return { parts: ["num"], text: "nombre" };
  const text = [shown?.partOfSpeech, shown?.formLabel].filter(Boolean).join(" · ").toLocaleLowerCase("fr");
  const found = partsOfSpeech
    .map(([code, pattern]) => ({ code, at: text.search(pattern) }))
    .filter((entry) => entry.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((entry) => entry.code);
  // « article contracté » names one part of speech, not two; « article indéfini … ou contraction » names two.
  const parts = /article contracté/u.test(text) ? found.filter((code) => code !== "art") : found;
  const tense = /gérondif/u.test(text)
    ? "ger"
    : /participe présent/u.test(text)
      ? "ppr"
      : /participe passé|participe/u.test(text)
        ? "pp"
        : /infinitif/u.test(text)
          ? "inf"
          : /subjonctif/u.test(text)
            ? "sp"
            : /conditionnel/u.test(text)
              ? "cp"
              : /impératif/u.test(text)
                ? "imp"
                : /imparfait/u.test(text)
                  ? "ii"
                  : /futur/u.test(text)
                    ? "if"
                    : /passé simple/u.test(text)
                      ? "ps"
                      : /présent/u.test(text)
                        ? "ip"
                        : undefined;
  const person = text.match(/([123])(?:re|e|ᵉ) personne du (singulier|pluriel)/u);
  return { parts, tense, person: person ? `${person[1]}${person[2] === "pluriel" ? "p" : "s"}` : undefined, text, several: /\bou\b/u.test(text) && parts.length > 1 };
}

// H.1 part 5: what a pronoun does. « complément » alone names an object without saying which.
const pronounFunctions = [
  ["pcod", /complément d'objet direct|(?:^|[^\p{L}])cod(?![\p{L}])/u],
  ["pcoi", /complément d'objet indirect|complément indirect|(?:^|[^\p{L}])coi(?![\p{L}])/u],
  ["pcomp", /complément(?! d'objet| indirect)/u],
  ["prefl", /réfléchi/u],
  ["pton", /tonique/u],
  ["padv", /adverbial/u],
  ["psubj", /sujet/u],
];
/** Judges a pronoun's function: alone and right, among others, only « pronom », or not a pronoun. */
function judgeFunction(code, label) {
  const found = pronounFunctions.filter(([, pattern]) => pattern.test(label.text)).map(([name]) => name);
  if (found.length === 1 && found[0] === code) return "right";
  if (found.includes(code)) return "partly";
  if (found.includes("pcomp") && (code === "pcod" || code === "pcoi")) return "partly";
  if (label.parts.includes("pron")) return "partly";
  return "wrong";
}

const rank = { right: 3, partly: 2, wrong: 1, none: 0 };
export function judgeLabel(expected, shown) {
  const label = readLabel(shown);
  if (!label.parts.length) return { verdict: "none", label };
  let best = "wrong";
  for (const raw of expected.split("/")) {
    const partial = raw.startsWith("~");
    const [code, tense, person] = raw.replace(/^~/, "").split(":");
    let verdict = "wrong";
    const primary = label.parts[0];
    if (/^p(?:cod|coi|refl|ton|adv|subj)$/u.test(code)) {
      verdict = judgeFunction(code, label);
    } else if (code === "v") {
      if (label.parts.includes("v")) {
        const formRight = (!tense || tense === label.tense) && (!person || person === label.person);
        verdict = formRight && (primary === "v" || label.parts.length === 1) ? "right" : "partly";
      }
    } else if (code === "adjp") {
      if (primary === "adj") verdict = "right";
      else if (label.parts.includes("adj") || (label.parts.includes("v") && label.tense === "pp")) verdict = "partly";
    } else if (primary === code) verdict = label.several ? "partly" : "right";
    else if (label.parts.includes(code)) verdict = "partly";
    if (partial && verdict === "right") verdict = "partly";
    if (rank[verdict] > rank[best]) best = verdict;
  }
  return { verdict: best, label };
}

const rows = records.map((record) => {
  const item = byId[record.id];
  const { verdict, label } = judgeLabel(item.label, record.shown);
  return { id: item.id, kind: item.labelKind, expected: item.label, word: record.word, shown: label.text, verdict };
});
const kinds = [...new Set(set.map((item) => item.labelKind))];
const table = Object.fromEntries(
  kinds.map((kind) => {
    const of = rows.filter((row) => row.kind === kind);
    return [kind, { items: of.length, ...Object.fromEntries(Object.keys(rank).map((v) => [v, of.filter((row) => row.verdict === v).length])) }];
  }),
);
const total = { items: rows.length, ...Object.fromEntries(Object.keys(rank).map((v) => [v, rows.filter((row) => row.verdict === v).length])) };
if (arg("--out")) fs.writeFileSync(arg("--out"), JSON.stringify({ table, total, rows }, null, 1));
console.log(JSON.stringify({ total, table }, null, 1));
