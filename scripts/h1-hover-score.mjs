// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Chunk H.1: scores a word-hover run against the fixed sentence set (scripts/live-eval-word-hover.mts).
//   node scripts/h1-hover-score.mjs --set sentence-set.json --run <dir> [--manual manual.json] [--review review.json]
// Each shown meaning is judged by the set's own patterns, written before any run: right, acceptable,
// wrong for context. What no pattern settles (or two settle differently) goes to --review, to be judged by hand
// into --manual as { "<id>|<text>": "right" | "acceptable" | "wrong-context" | "wrong" | "empty" }.
import fs from "node:fs";
import path from "node:path";

const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const set = JSON.parse(fs.readFileSync(arg("--set"), "utf8"));
const runDir = arg("--run");
const manual = arg("--manual") && fs.existsSync(arg("--manual")) ? JSON.parse(fs.readFileSync(arg("--manual"), "utf8")) : {};
const records = fs.readFileSync(path.join(runDir, "records.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
const byId = Object.fromEntries(set.map((item) => [item.id, item]));
// No meaning shown: the line before H.1 part 2, and the one after it.
const NONE = new Set(["Sens non disponible dans le dictionnaire local.", "Pas encore dans votre dictionnaire"]);
const clean = (text) => String(text ?? "").replace(/\s+/g, " ").trim();
const test = (pattern, text) => !!pattern && new RegExp(pattern, "iu").test(text);

export function judge(item, text, error) {
  text = clean(text);
  if (error) return { verdict: "error", by: "rule" };
  if (!text || NONE.has(text)) return { verdict: "empty", by: "rule" };
  const key = `${item.id}|${text}`;
  if (manual[key]) return { verdict: manual[key], by: "hand" };
  // A card's English is often a list of senses. The first sense is what a learner reads as the meaning:
  // it decides "right"; the right sense later in the list is "acceptable" (rule set while hand-judging run 1).
  const first = text.split(/\s*(?:;|\/|·|\(|\)|,)\s*/u).filter(Boolean)[0] ?? text;
  if (test(item.accept, first) && !test(item.wrong, first)) return { verdict: "right", by: "pattern" };
  if (test(item.accept, text)) return { verdict: "acceptable", by: "pattern" };
  if (test(item.ok, first) || (test(item.ok, text) && !test(item.wrong, first))) return { verdict: "acceptable", by: "pattern" };
  if (test(item.wrong, text)) return { verdict: "wrong-context", by: "pattern" };
  return { verdict: "review", by: "pattern", key };
}

const pct = (values, p) => {
  const sorted = values.filter((v) => typeof v === "number").sort((a, b) => a - b);
  if (!sorted.length) return null;
  return Math.round(sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]);
};
const share = (n, d) => (d ? `${n} of ${d} (${Math.round((100 * n) / d)}%)` : "none");
const review = new Map();
const judged = records.map((record) => {
  const item = byId[record.id];
  const text = record.phase === "model" ? record.help?.meaning : record.shown?.translation;
  const result = judge(item, text, record.phase === "model" ? record.error || (!record.help && "no help") : record.error);
  if (result.verdict === "review") review.set(result.key, { id: item.id, word: record.word, target: item.target, sentence: item.sentence, expected: item.expected, text: clean(text), phase: record.phase });
  return { ...record, text: clean(text), ...result, category: item.category };
});

const verdicts = ["right", "acceptable", "wrong-context", "wrong", "empty", "error", "review"];
function hoverSummary(phase, pass) {
  const rows = judged.filter((r) => r.phase === phase && r.pass === pass);
  if (!rows.length) return null;
  const count = Object.fromEntries(verdicts.map((v) => [v, rows.filter((r) => r.verdict === v).length]));
  return {
    phase,
    pass,
    items: rows.length,
    ...count,
    renderReadyMs: { median: pct(rows.map((r) => r.renderReadyMs), 50), p95: pct(rows.map((r) => r.renderReadyMs), 95), max: pct(rows.map((r) => r.renderReadyMs), 100) },
    getMs: { median: pct(rows.map((r) => r.getMs), 50), p95: pct(rows.map((r) => r.getMs), 95), max: pct(rows.map((r) => r.getMs), 100) },
    sources: rows.reduce((acc, r) => ((acc[r.shown?.source] = (acc[r.shown?.source] || 0) + 1), acc), {}),
    wrongSentence: rows.filter((r) => !r.sentenceOk).length,
  };
}
const model = judged.filter((r) => r.phase === "model");
const lemma = (r) => String(r.help?.grammar?.canonical ?? "").toLocaleLowerCase("fr").replace(/^(se |s'|s’)/, "").trim();
const steadiness = set
  .map((item) => {
    const asks = model.filter((r) => r.id === item.id).sort((a, b) => a.ask - b.ask);
    if (asks.length < 3) return null;
    const sameVerdict = new Set(asks.map((r) => r.verdict)).size === 1;
    const sameLemma = new Set(asks.map(lemma)).size === 1;
    return { id: item.id, steady: sameVerdict && sameLemma, sameVerdict, sameLemma, verdicts: asks.map((r) => r.verdict), lemmas: asks.map(lemma), texts: asks.map((r) => r.text) };
  })
  .filter(Boolean);
const modelSummary = (ask) => {
  const rows = model.filter((r) => !ask || r.ask === ask);
  return {
    ask: ask || "all",
    asks: rows.length,
    ...Object.fromEntries(verdicts.map((v) => [v, rows.filter((r) => r.verdict === v).length])),
    ms: { median: pct(rows.map((r) => r.ms), 50), p95: pct(rows.map((r) => r.ms), 95), max: pct(rows.map((r) => r.ms), 100) },
    failures: rows.filter((r) => r.status !== 200 || !r.help).length,
  };
};
const byCategory = (phase, pass) => {
  const out = {};
  for (const r of judged.filter((x) => x.phase === phase && (pass ? x.pass === pass : x.ask === 1))) {
    out[r.category] ??= { items: 0, right: 0, acceptable: 0, "wrong-context": 0, wrong: 0, empty: 0, error: 0, review: 0 };
    out[r.category].items++;
    out[r.category][r.verdict]++;
  }
  return out;
};
const summary = {
  run: JSON.parse(fs.readFileSync(path.join(runDir, "run.json"), "utf8")),
  hover: ["hover-new", "hover-learner", "hover-after"].flatMap((phase) => [1, 2].map((pass) => hoverSummary(phase, pass))).filter(Boolean),
  model: [modelSummary(1), modelSummary(2), modelSummary(3), modelSummary(0)],
  steadiness: { items: steadiness.length, steady: steadiness.filter((s) => s.steady).length, sameVerdict: steadiness.filter((s) => s.sameVerdict).length, sameLemma: steadiness.filter((s) => s.sameLemma).length, unsteady: steadiness.filter((s) => !s.steady) },
  categories: { "hover-new": byCategory("hover-new", 1), "hover-learner": byCategory("hover-learner", 1), "hover-after": byCategory("hover-after", 1), model: byCategory("model") },
  reviewLeft: review.size,
};
fs.writeFileSync(path.join(runDir, "judged.jsonl"), judged.map((r) => JSON.stringify(r)).join("\n") + "\n");
fs.writeFileSync(path.join(runDir, "summary.json"), JSON.stringify(summary, null, 1));
if (arg("--review")) fs.writeFileSync(arg("--review"), JSON.stringify([...review.values()], null, 1));
console.log(JSON.stringify({ hover: summary.hover, model: summary.model, steadiness: { ...summary.steadiness, unsteady: summary.steadiness.unsteady.length }, reviewLeft: review.size }, null, 1));
