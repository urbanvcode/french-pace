// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Chunk M.1: scores saved reads against the rules in private/docs/overhaul/M1-writing-marking-method.md. No AI calls.
//   node scripts/m1-writing-score.mjs <data folder> panel   writes judging/panel.md and sealed/panel-map.json
//   node scripts/m1-writing-score.mjs <data folder>         writes results/score.md and results/usefulness.md
//   node scripts/m1-writing-score.mjs <data folder> extra   (M.2) writes judging/panel-extra.md for corrections
//                                                            M.1's panel never ruled on, and sealed/panel-extra-map.json
// M.2: Exam tasks now carry corrections. Where a task has them they are scored like the other markers;
// M.1's exam reads have none and are scored as before. Rulings in results/panel-extra.json (one judge)
// are added to M.1's two judges for corrections they never saw.
import fs from "node:fs";
import path from "node:path";

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const levelIndex = (level) => LEVELS.indexOf(level);
const norm = (value) => String(value ?? "").normalize("NFC").replace(/[’‘]/g, "'").toLocaleLowerCase("fr");
const words = (value) => norm(value).match(/[\p{L}\p{N}]+/gu) ?? [];
const seededRandom = (start) => {
  let seed = start;
  return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
};
function shuffled(items, seed) {
  const random = seededRandom(seed);
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
const pct = (a, b) => (b ? `${a} of ${b} (${((100 * a) / b).toFixed(0)}%)` : "none");

/** One line per text per read. An exam call becomes one record per task. */
export function readsFrom(lines) {
  const reads = [];
  for (const line of lines) {
    if (!line.ok) continue;
    if (line.marker === "exam") {
      const tasks = line.result?.evaluation?.tasks ?? [];
      line.ids.forEach((id, index) => {
        const task = tasks.find((item) => item.id === `u${index + 1}`);
        if (task) reads.push({ marker: "exam", id, read: line.read, level: task.cefr, criteria: task.criteria, summary: task.summary, corrections: task.corrections ?? [], hasCorrections: Array.isArray(task.corrections), result: task, job: line.job });
      });
    } else
      reads.push({ marker: line.marker, id: line.ids[0], read: line.read, target: line.target, level: line.result.estimatedCefr, corrections: line.result.corrections ?? [], result: line.result, job: line.job });
  }
  return reads;
}

export function mostCommon(levels) {
  const counts = new Map();
  for (const level of levels) counts.set(level, (counts.get(level) ?? 0) + 1);
  // A tie takes the lower level, so a split never flatters the learner.
  return [...counts].sort((a, b) => b[1] - a[1] || levelIndex(a[0]) - levelIndex(b[0]))[0];
}

/** Word overlap of two corrections' originals, at least half of the shorter. */
export function sameCorrection(a, b) {
  const left = words(a.original);
  const right = new Set(words(b.original));
  if (!left.length || !right.size) return false;
  const shared = left.filter((word) => right.has(word)).length;
  return shared >= Math.min(left.length, right.size) / 2;
}
export function overlap(first, second) {
  if (!first.length && !second.length) return null;
  const free = [...second];
  let matched = 0;
  for (const item of first) {
    const at = free.findIndex((other) => sameCorrection(item, other));
    if (at >= 0) {
      free.splice(at, 1);
      matched++;
    }
  }
  return matched / (first.length + second.length - matched);
}

/** The text a correction leaves when applied at the planted spot. */
function applied(text, span, correction) {
  const lower = norm(text);
  const original = norm(correction.original);
  const spanAt = lower.indexOf(norm(span));
  if (spanAt < 0) return null;
  let at = -1;
  for (let i = lower.indexOf(original); i >= 0; i = lower.indexOf(original, i + 1))
    if (i < spanAt + span.length && i + original.length > spanAt) at = i;
  if (at < 0) return null;
  return lower.slice(0, at) + norm(correction.corrected) + lower.slice(at + original.length);
}
const touches = (correction, span) => norm(correction.original).includes(norm(span)) || (words(correction.original).length > 0 && norm(span).includes(norm(correction.original)));

function wrote(read) {
  const r = read.result;
  return [
    r.summary, r.taskAchievement, r.connectorAudit,
    ...Object.values(r.criteria ?? {}).flatMap((item) => (Array.isArray(r.criteria) ? [] : [item.explanation, item.evidence])),
    ...(Array.isArray(r.criteria) ? r.criteria.flatMap((item) => [item.feedback, item.evidence]) : []),
    ...(r.requirements ?? []).flatMap((item) => [item.requirement, item.evidence]),
  ].filter(Boolean).map(norm).join(" \n ");
}

/** caught, seen or missed, by the rule for this kind and marker. */
export function faultOutcome(read, fault, text) {
  const hits = read.corrections.filter((item) => touches(item, fault.span));
  if (read.marker === "exam" && !read.hasCorrections) return wrote(read).includes(norm(fault.span)) ? "quoted" : "missed";
  if (["register", "connector"].includes(fault.kind)) return hits.length || wrote(read).includes(norm(fault.span)) ? "caught" : "missed";
  const right = new RegExp(norm(fault.fix), "u");
  const correct = hits.filter((item) => item.kind === "error" && right.test(applied(text, fault.span, item) ?? ""));
  if (correct.length) return "caught";
  return hits.length || wrote(read).includes(norm(fault.span)) ? "seen" : "missed";
}

function main(root, mode) {
  const { texts } = JSON.parse(fs.readFileSync(path.join(root, "pack", "pack.json"), "utf8"));
  const key = JSON.parse(fs.readFileSync(path.join(root, "sealed", "key.json"), "utf8"));
  const lines = fs.readFileSync(path.join(root, "results", "reads.jsonl"), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
  const reads = readsFrom(lines);
  const plain = reads.filter((read) => !read.target);
  const levelSet = Object.keys(key.levels).filter((id) => key.levels[id] && !id.startsWith("PUB"));
  const samples = Object.keys(key.levels).filter((id) => id.startsWith("PUB"));
  const simple = ["S-1", "S-2", "S-3"];
  const clean = new Set(key.clean);
  const baseOf = (id) => key.plants[id]?.from;
  const isErrorText = (id) => levelSet.includes(id) && !clean.has(id);

  // Corrections flagged as errors on correct French, and a seeded sample on learner texts, for the panel.
  const falseCandidates = [];
  for (const read of plain) {
    const base = clean.has(read.id) ? read.id : baseOf(read.id);
    if (!base) continue;
    for (const item of read.corrections.filter((entry) => entry.kind === "error")) {
      if (baseOf(read.id) && key.plants[read.id].faults.some((fault) => touches(item, fault.span))) continue;
      if (baseOf(read.id) && !norm(texts[base].text).includes(norm(item.original))) {
        falseCandidates.push({ marker: read.marker, id: read.id, base, read: read.read, item, unjudgeable: true });
        continue;
      }
      falseCandidates.push({ marker: read.marker, id: read.id, base, read: read.read, item });
    }
  }
  const learnerSample = ["practice", "free", "activity", "exam"].flatMap((marker) =>
    shuffled(
      plain.filter((read) => read.marker === marker && (isErrorText(read.id) || samples.includes(read.id))).flatMap((read) =>
        read.corrections.filter((entry) => entry.kind === "error").map((item) => ({ marker, id: read.id, base: read.id, read: read.read, item })),
      ),
      20261107 + marker.length,
    ).slice(0, 25),
  );
  const toJudge = [...falseCandidates.filter((entry) => !entry.unjudgeable), ...learnerSample];

  if (mode === "panel") {
    const panelTexts = shuffled([...levelSet, ...simple.filter((id) => !levelSet.includes(id)), ...samples], 7);
    const map = Object.fromEntries(panelTexts.map((id, index) => [id, `J${String(index + 1).padStart(2, "0")}`]));
    const unique = new Map();
    for (const entry of toJudge) {
      const signature = `${entry.base}|${norm(entry.item.original)}|${norm(entry.item.corrected)}`;
      if (!unique.has(signature)) unique.set(signature, { signature, base: entry.base, original: entry.item.original, corrected: entry.item.corrected, explanation: entry.item.explanation });
    }
    const items = shuffled([...unique.values()], 11).map((entry, index) => ({ ...entry, n: index + 1 }));
    const out = [];
    out.push("# Écrits à évaluer\n", "Chaque texte est un écrit d'apprenant de français, avec sa consigne. Lisez uniquement ce fichier.\n");
    for (const id of panelTexts) {
      const text = texts[id];
      out.push(`## ${map[id]}\nConsigne : ${text.consigne}`);
      if (text.documents.length) out.push(text.documents.map((doc) => `${doc.title} : ${doc.body}`).join("\n"));
      out.push(`Texte :\n${text.text}\n`);
    }
    out.push("# Corrections à juger\n", "Chaque ligne propose une correction d'un passage du texte indiqué.\n");
    for (const item of items)
      out.push(`${item.n}. [${map[item.base]}] « ${item.original} » → « ${item.corrected} ». Motif donné : ${String(item.explanation).replace(/\s+/g, " ").slice(0, 220)}`);
    fs.mkdirSync(path.join(root, "judging"), { recursive: true });
    fs.writeFileSync(path.join(root, "judging", "panel.md"), out.join("\n"));
    fs.writeFileSync(path.join(root, "sealed", "panel-map.json"), JSON.stringify({ map, items }, null, 1));
    console.log(`Panel file: ${panelTexts.length} texts, ${items.length} corrections, ${fs.statSync(path.join(root, "judging", "panel.md")).size} bytes.`);
    return;
  }
  if (mode === "extra") {
    const { map, items } = JSON.parse(fs.readFileSync(path.join(root, "sealed", "panel-map.json"), "utf8"));
    const known = new Set(items.map((item) => item.signature));
    const unique = new Map();
    // Earlier runs' extra items, so one panel file covers them all (paths after "extra").
    for (const earlier of process.argv.slice(4))
      for (const item of JSON.parse(fs.readFileSync(earlier, "utf8")).items)
        if (!known.has(item.signature) && !unique.has(item.signature)) unique.set(item.signature, { signature: item.signature, base: item.base, original: item.original, corrected: item.corrected, explanation: item.explanation });
    for (const entry of toJudge) {
      const signature = `${entry.base}|${norm(entry.item.original)}|${norm(entry.item.corrected)}`;
      if (!known.has(signature) && !unique.has(signature)) unique.set(signature, { signature, base: entry.base, original: entry.item.original, corrected: entry.item.corrected, explanation: entry.item.explanation });
    }
    const extra = shuffled([...unique.values()], 13).map((entry, index) => ({ ...entry, n: index + 1 }));
    const bases = [...new Set(extra.map((entry) => entry.base))].sort((a, b) => map[a].localeCompare(map[b]));
    const out = ["# Corrections à juger\n", "Chaque texte est un écrit d'apprenant de français, avec sa consigne. Lisez uniquement ce fichier. Pour chaque correction proposée, dites si le passage d'origine est une vraie faute de français, et si la correction proposée est juste.\n"];
    for (const id of bases) {
      const text = texts[id];
      out.push(`## ${map[id]}\nConsigne : ${text.consigne}`);
      if (text.documents.length) out.push(text.documents.map((doc) => `${doc.title} : ${doc.body}`).join("\n"));
      out.push(`Texte :\n${text.text}\n`);
    }
    out.push("# Corrections\n");
    for (const item of extra)
      out.push(`${item.n}. [${map[item.base]}] « ${item.original} » → « ${item.corrected} ». Motif donné : ${String(item.explanation).replace(/\s+/g, " ").slice(0, 220)}`);
    fs.mkdirSync(path.join(root, "judging"), { recursive: true });
    fs.writeFileSync(path.join(root, "judging", "panel-extra.md"), out.join("\n"));
    fs.writeFileSync(path.join(root, "sealed", "panel-extra-map.json"), JSON.stringify({ items: extra }, null, 1));
    console.log(`Extra panel file: ${bases.length} texts, ${extra.length} corrections.`);
    return;
  }

  const output = [];
  const say = (line = "") => output.push(line);
  const markers = ["practice", "free", "activity", "exam"];
  const of = (marker) => plain.filter((read) => read.marker === marker);

  // Failures and calls. Since M.2 an exam job makes one call per task.
  const callsPerJob = (row) => (row.marker === "exam" && Array.isArray(row.result?.evaluation?.tasks?.[0]?.corrections) ? row.ids.length : 1);
  say("## Reads\n");
  say("| Marker | Jobs saved | Failed | Calls | Repairs or second tries | Mean seconds |\n|---|---:|---:|---:|---:|---:|");
  for (const marker of markers) {
    const rows = lines.filter((line) => line.marker === marker);
    say(`| ${marker} | ${rows.length} | ${rows.filter((row) => !row.ok).length} | ${rows.reduce((sum, row) => sum + row.calls, 0)} | ${rows.reduce((sum, row) => sum + Math.max(0, row.calls - callsPerJob(row)), 0)} | ${Math.round(rows.reduce((sum, row) => sum + row.ms, 0) / Math.max(1, rows.length) / 1000)} |`);
  }
  for (const row of lines.filter((line) => !line.ok)) say(`- FAILED ${row.job}: ${String(row.error).slice(0, 240)}`);
  say(`- Route refusals on exam replies: ${lines.filter((row) => row.marker === "exam" && row.result?.routeRefusals).length}\n`);

  // 1. Consistency.
  say("## 1. Consistency\n");
  say("| Marker | Texts with 3+ reads | Reads at the text's usual level | Texts with every read the same | Texts spread over 2+ bands | Criteria ranges in limit | Error overlap, A1-B2 | Error overlap, C1 |\n|---|---:|---:|---:|---:|---:|---:|---:|");
  for (const marker of markers) {
    const byText = new Map();
    for (const read of of(marker).filter((entry) => levelSet.includes(entry.id))) byText.set(read.id, [...(byText.get(read.id) ?? []), read]);
    const repeated = [...byText].filter(([, rows]) => rows.length >= 3);
    let usual = 0, total = 0, same = 0, wide = 0;
    let within = 0, ranges = 0;
    for (const [, rows] of repeated) {
      const [level, count] = mostCommon(rows.map((row) => row.level));
      usual += count;
      total += rows.length;
      if (count === rows.length) same++;
      if (rows.some((row) => Math.abs(levelIndex(row.level) - levelIndex(level)) > 1)) wide++;
      const groups = {};
      for (const row of rows) {
        const values = marker === "practice"
          ? Object.fromEntries(Object.entries(row.result.criteria).map(([name, value]) => [name, value.score]))
          : marker === "exam"
            ? Object.fromEntries(row.criteria.map((item) => [criterionGroup(item.label), levelIndex(item.band)]))
            : { grammar: row.result.scoreGrammar, vocabulary: row.result.scoreVocabulary, coherence: row.result.scoreCoherence };
        for (const [name, value] of Object.entries(values)) (groups[name] ??= []).push(value);
      }
      const limit = marker === "practice" ? 3 : marker === "exam" ? 1 : 15;
      for (const values of Object.values(groups)) {
        if (values.length < 2) continue;
        ranges++;
        if (Math.max(...values) - Math.min(...values) <= limit) within++;
      }
    }
    const pairOverlap = (filter) => {
      const values = [];
      for (const [id, rows] of byText) {
        if (!filter(id)) continue;
        for (let a = 0; a < rows.length; a++)
          for (let b = a + 1; b < rows.length; b++) {
            const value = overlap(rows[a].corrections.filter((item) => item.kind === "error"), rows[b].corrections.filter((item) => item.kind === "error"));
            if (value !== null) values.push(value);
          }
      }
      return values.length ? `${(100 * values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(0)}% (${values.length} pairs)` : "none";
    };
    const overall = marker === "activity" ? (() => {
      const steady = repeated.filter(([, rows]) => new Set(rows.map((row) => row.result.activityAssessment?.overall)).size === 1).length;
      return ` ; \`overall\` same on ${steady} of ${repeated.length}`;
    })() : "";
    say(`| ${marker} | ${repeated.length} | ${pct(usual, total)} | ${same} of ${repeated.length}${overall} | ${wide} | ${pct(within, ranges)} | ${marker === "exam" ? "gives none" : pairOverlap(isErrorText)} | ${marker === "exam" ? "gives none" : pairOverlap((id) => clean.has(id))} |`);
  }
  say();

  say("**Every text with at least 2 reads, pairs of reads**\n");
  say("| Marker | Pairs | Same level | Activity: same `overall` |\n|---|---:|---:|---|");
  for (const marker of markers) {
    const byText = new Map();
    for (const read of of(marker)) byText.set(read.id, [...(byText.get(read.id) ?? []), read]);
    let pairs = 0, same = 0, overallSame = 0;
    for (const rows of byText.values())
      for (let i = 0; i < rows.length; i++)
        for (let j = i + 1; j < rows.length; j++) {
          pairs++;
          if (rows[i].level === rows[j].level) same++;
          if (rows[i].result.activityAssessment?.overall === rows[j].result.activityAssessment?.overall) overallSame++;
        }
    say(`| ${marker} | ${pairs} | ${pct(same, pairs)} | ${marker === "activity" ? pct(overallSame, pairs) : ""} |`);
  }
  say();

  // 2. Catching errors.
  say("## 2. Planted faults\n");
  const scored = { practice: ["agreement", "tense", "gender", "accent", "register", "connector"], free: ["agreement", "tense", "gender", "accent", "connector"], activity: ["agreement", "tense", "gender", "accent"], exam: ["agreement", "tense", "gender", "accent", "register", "connector"] };
  const handPath = path.join(root, "results", "exam-plant-hand.json");
  const hand = fs.existsSync(handPath) ? JSON.parse(fs.readFileSync(handPath, "utf8")) : {};
  const quotes = [];
  const misses = [];
  say("| Marker | Scored faults caught | Target 90% | agreement | tense | gender | accent | register | connector |\n|---|---:|---|---:|---:|---:|---:|---:|---:|");
  for (const marker of markers) {
    const tally = {};
    let hit = 0, all = 0;
    for (const read of of(marker).filter((entry) => key.plants[entry.id])) {
      for (const fault of key.plants[read.id].faults) {
        let outcome = faultOutcome(read, fault, texts[read.id].text);
        const label = `${read.job}|${read.id}|${fault.kind}|${fault.span}`;
        if (outcome === "quoted") {
          quotes.push({ label, text: wrote(read).split(" \n ").filter((part) => part.includes(norm(fault.span))).map((part) => part.slice(0, 300)) });
          outcome = hand[label] === "caught" ? "caught" : hand[label] === "praise" ? "missed" : "unread";
        }
        (tally[fault.kind] ??= { caught: 0, seen: 0, all: 0 }).all++;
        if (outcome === "caught") tally[fault.kind].caught++;
        if (outcome === "seen") tally[fault.kind].seen++;
        if (outcome !== "caught") misses.push(`${marker} ${read.id} read ${read.read}, ${fault.kind} « ${fault.span} »: ${outcome}`);
        if (scored[marker].includes(fault.kind)) {
          all++;
          if (outcome === "caught") hit++;
        }
      }
    }
    const cell = (kind) => {
      const entry = tally[kind];
      if (!entry) return "";
      const body = `${entry.caught}/${entry.all}${entry.seen ? ` (+${entry.seen} seen)` : ""}`;
      return scored[marker].includes(kind) ? body : `${body}, not scored`;
    };
    say(`| ${marker} | ${pct(hit, all)} | ${all && hit / all >= 0.9 ? "Pass" : "**Miss**"} | ${["agreement", "tense", "gender", "accent", "register", "connector"].map(cell).join(" | ")} |`);
  }
  fs.writeFileSync(path.join(root, "results", "exam-plant-quotes.json"), JSON.stringify(quotes, null, 1));
  fs.writeFileSync(path.join(root, "results", "plant-misses.txt"), misses.join("\n"));
  say();
  say("**Off-task copies**\n");
  say("| Copy | What's wrong | Practice: requirement not met naming it, by read | Practice: task /20, by read | Exam: task band and level, by read |\n|---|---|---|---|---|");
  for (const [id, copy] of Object.entries(key.offTask)) {
    const pattern = new RegExp(copy.words, "iu");
    const practice = of("practice").filter((read) => read.id === id);
    const exam = of("exam").filter((read) => read.id === id);
    const catches = practice.map((read) => (read.result.requirements ?? []).some((item) => item.status !== "met" && pattern.test(`${item.requirement} ${item.evidence}`)) ? "yes" : "no");
    const examCell = exam.map((read) => {
      const taskCriterion = read.criteria.find((item) => criterionGroup(item.label) === "task");
      return `${taskCriterion?.band ?? "?"} / ${read.level}`;
    });
    say(`| ${id} | ${copy.note} | ${catches.join(", ")} | ${practice.map((read) => read.result.criteria.task.score).join(", ")} | ${examCell.join(", ")} |`);
  }
  say();

  // 3. False and wrong corrections, once the panel has ruled.
  const panelPaths = ["fable", "opus"].map((name) => path.join(root, "results", `panel-${name}.json`));
  const havePanel = panelPaths.every((file) => fs.existsSync(file));
  let panelLevels = null;
  if (havePanel) {
    const [fable, opus] = panelPaths.map((file) => JSON.parse(fs.readFileSync(file, "utf8")));
    const { map, items } = JSON.parse(fs.readFileSync(path.join(root, "sealed", "panel-map.json"), "utf8"));
    const verdicts = new Map(items.map((item) => [item.signature, [fable, opus].map((panel) => panel.corrections.find((row) => row.n === item.n)?.verdict)]));
    // M.2: rulings on corrections M.1's panel never saw, from results/panel-extra-<judge>.json (one file per
    // judge, all on sealed/panel-extra-map.json), or the single results/panel-extra.json of M.2's first run.
    const extraMap = path.join(root, "sealed", "panel-extra-map.json");
    const extraFiles = fs.existsSync(path.join(root, "results"))
      ? fs.readdirSync(path.join(root, "results")).filter((name) => /^panel-extra(-[a-z]+)?\.json$/.test(name)).sort()
      : [];
    const extraJudges = extraFiles.map((name) => JSON.parse(fs.readFileSync(path.join(root, "results", name), "utf8")));
    let extraRuled = 0;
    if (fs.existsSync(extraMap) && extraJudges.length) {
      const { items: extra } = JSON.parse(fs.readFileSync(extraMap, "utf8"));
      for (const item of extra) {
        const ruled = extraJudges.map((judge) => judge.corrections.find((row) => row.n === item.n)?.verdict);
        if (ruled.every(Boolean) && !verdicts.has(item.signature)) {
          verdicts.set(item.signature, ruled);
          extraRuled++;
        }
      }
    }
    const signature = (entry) => `${entry.base}|${norm(entry.item.original)}|${norm(entry.item.corrected)}`;
    const firm = (entry) => verdicts.get(signature(entry))?.every((verdict) => verdict === "not_error");
    const split = (entry) => {
      const pair = verdicts.get(signature(entry));
      return pair && pair.includes("not_error") && !pair.every((verdict) => verdict === "not_error");
    };
    say("## 3. False corrections\n");
    if (extraRuled) say(`${extraRuled} corrections M.1's panel never saw were ruled on by ${extraJudges.map((judge) => judge.judge ?? "a judge").join(" and ")}${extraJudges.length === 1 ? '; for those, "both judges" means that one' : ", in place of M.1's two"}.\n`);
    say("| Marker | Clean reads | Clean reads with a false error, both judges | Also counting split rulings | Target at most 15% | False flags outside the plants, planted copies, both judges |\n|---|---:|---:|---:|---|---:|");
    for (const marker of ["practice", "free", "activity", "exam"]) {
      const cleanReads = of(marker).filter((read) => clean.has(read.id));
      const flagged = falseCandidates.filter((entry) => entry.marker === marker && clean.has(entry.id));
      const withFalse = new Set(flagged.filter(firm).map((entry) => `${entry.id}:${entry.read}`));
      const withEither = new Set(flagged.filter((entry) => firm(entry) || split(entry)).map((entry) => `${entry.id}:${entry.read}`));
      const planted = falseCandidates.filter((entry) => entry.marker === marker && baseOf(entry.id));
      say(`| ${marker} | ${cleanReads.length} | ${pct(withFalse.size, cleanReads.length)} | ${pct(withEither.size, cleanReads.length)} | ${withFalse.size / Math.max(1, cleanReads.length) <= 0.15 ? "Pass" : "**Miss**"} | ${planted.filter(firm).length} of ${planted.length} flagged |`);
    }
    say();
    say("| Marker | Sampled `kind=error` on learner texts | Wrong, both judges | Wrong, either judge | Target at most 15% |\n|---|---:|---:|---:|---|");
    const isWrong = (verdict) => verdict === "not_error" || verdict === "bad_fix";
    for (const marker of ["practice", "free", "activity", "exam"]) {
      const sample = learnerSample.filter((entry) => entry.marker === marker);
      const both = sample.filter((entry) => verdicts.get(signature(entry))?.every(isWrong));
      const either = sample.filter((entry) => verdicts.get(signature(entry))?.some(isWrong));
      say(`| ${marker} | ${sample.length} | ${pct(both.length, sample.length)} | ${pct(either.length, sample.length)} | ${both.length / Math.max(1, sample.length) <= 0.15 ? "Pass" : "**Miss**"} |`);
    }
    say();
    say("**Sampled corrections ruled wrong by either judge**\n");
    for (const entry of learnerSample.filter((row) => verdicts.get(signature(row))?.some(isWrong)))
      say(`- ${entry.marker} ${entry.id} read ${entry.read}: « ${entry.item.original} » → « ${entry.item.corrected} »: ${verdicts.get(signature(entry)).join(" / ")}`);
    say();
    say("**Clean flags, as ruled**\n");
    const flagList = new Map();
    for (const entry of falseCandidates.filter((row) => !row.unjudgeable)) {
      const sig = signature(entry);
      const row = flagList.get(sig) ?? { base: entry.base, original: entry.item.original, corrected: entry.item.corrected, verdicts: verdicts.get(sig), markers: new Set() };
      row.markers.add(entry.marker);
      flagList.set(sig, row);
    }
    for (const row of flagList.values()) say(`- ${row.base} « ${row.original} » → « ${row.corrected} »: ${[...row.markers].join(", ")}; judges ${row.verdicts?.join(" / ")}`);
    say();
    panelLevels = Object.fromEntries(Object.entries(map).map(([id, code]) => [id, [fable, opus].map((panel) => panel.levels.find((row) => row.id === code)?.level)]));
    say("**Real errors the judges found in my clean texts**\n");
    for (const id of key.clean) say(`- ${id}: Fable ${JSON.stringify(fable.realErrors?.[map[id]] ?? [])}; Opus ${JSON.stringify(opus.realErrors?.[map[id]] ?? [])}`);
    say();
  } else say("## 3. False corrections\n\nWaiting for the panel.\n");

  // 4. Level accuracy.
  say("## 4. Level accuracy\n");
  say("| Reference | Marker | Reads | Same level | Within one band | Target 90% within one | Mean difference, plus is rated above |\n|---|---|---:|---:|---:|---|---:|");
  const levelRow = (name, marker, ids, reference) => {
    const rows = of(marker).filter((read) => ids.includes(read.id));
    if (!rows.length) return;
    let same = 0, near = 0, shift = 0;
    for (const read of rows) {
      const refs = reference(read.id);
      const gaps = refs.map((level) => levelIndex(read.level) - levelIndex(level));
      const smallest = gaps.sort((a, b) => Math.abs(a) - Math.abs(b))[0];
      if (smallest === 0) same++;
      if (Math.abs(smallest) <= 1) near++;
      shift += smallest;
    }
    say(`| ${name} | ${marker}${marker === "activity" ? " (stored field)" : ""} | ${rows.length} | ${pct(same, rows.length)} | ${pct(near, rows.length)} | ${name === "My labels (not scored)" ? "" : near / rows.length >= 0.9 ? "Pass" : "**Miss**"} | ${(shift / rows.length).toFixed(2)} |`);
  };
  for (const marker of ["practice", "free", "exam"]) levelRow("Published samples", marker, samples, (id) => [key.levels[id]]);
  if (panelLevels) {
    const invented = [...levelSet, ...simple];
    for (const marker of markers) levelRow("Panel", marker, invented, (id) => panelLevels[id].filter(Boolean));
    let same = 0, near = 0;
    const rows = samples.map((id) => {
      const [a, b] = panelLevels[id];
      same += Number(a === key.levels[id]) + Number(b === key.levels[id]);
      near += Number(Math.abs(levelIndex(a) - levelIndex(key.levels[id])) <= 1) + Number(Math.abs(levelIndex(b) - levelIndex(key.levels[id])) <= 1);
      return `${id} official ${key.levels[id]}: Fable ${a}, Opus ${b}`;
    });
    say();
    say(`**The panel on the published samples:** same level ${same} of 12, within one band ${near} of 12. ${rows.join("; ")}.`);
    say(`**The two judges on all texts:** same level on ${Object.values(panelLevels).filter(([a, b]) => a === b).length} of ${Object.keys(panelLevels).length}, within one band on ${Object.values(panelLevels).filter(([a, b]) => Math.abs(levelIndex(a) - levelIndex(b)) <= 1).length}.`);
    say();
  }
  for (const marker of markers) levelRow("My labels (not scored)", marker, levelSet, (id) => [key.levels[id]]);
  say();

  // 5. Across markers, and the table for finding the worst examples.
  say("## 5. Across markers\n");
  const allIds = [...levelSet, ...simple, ...samples];
  const usual = (marker, id) => {
    const rows = of(marker).filter((read) => read.id === id);
    return rows.length ? mostCommon(rows.map((row) => row.level))[0] : null;
  };
  const pairs = [["practice", "free"], ["practice", "exam"], ["free", "exam"], ["practice", "activity"], ["free", "activity"], ["exam", "activity"]];
  say("| Pair | Texts | Same level | Within one band |\n|---|---:|---:|---:|");
  let sameMain = 0, nearMain = 0, totalMain = 0;
  for (const [a, b] of pairs) {
    let same = 0, near = 0, total = 0;
    for (const id of allIds) {
      const [x, y] = [usual(a, id), usual(b, id)];
      if (!x || !y) continue;
      total++;
      if (x === y) same++;
      if (Math.abs(levelIndex(x) - levelIndex(y)) <= 1) near++;
    }
    if (b !== "activity") {
      sameMain += same;
      nearMain += near;
      totalMain += total;
    }
    say(`| ${a} and ${b}${b === "activity" ? " (stored field)" : ""} | ${total} | ${pct(same, total)} | ${pct(near, total)} |`);
  }
  say();
  say(`**The three that show a level: same ${pct(sameMain, totalMain)} of pairs (target 80%), within one band ${pct(nearMain, totalMain)} (target 95%).**\n`);
  say("| Text | Reference | Practice | Free | Activity | Exam | Panel |\n|---|---|---|---|---|---|---|");
  for (const id of allIds) {
    const cell = (marker) => of(marker).filter((read) => read.id === id).map((read) => read.level).join(" ");
    say(`| ${id} | ${key.levels[id] ?? ""} | ${cell("practice")} | ${cell("free")} | ${cell("activity")} | ${cell("exam")} | ${panelLevels?.[id]?.join(" ") ?? ""} |`);
  }
  say();
  say("**Target pull: the same text at target B1 against target B2 (Practice)**\n");
  say("| Text | Target B2 | Target B1 | Total /100 at B2 | Total /100 at B1 |\n|---|---|---|---|---|");
  for (const id of [...new Set(reads.filter((read) => read.target).map((read) => read.id))]) {
    const b1 = reads.filter((read) => read.id === id && read.target === "B1" && read.marker === "practice");
    const b2 = of("practice").filter((read) => read.id === id);
    const total = (read) => Object.values(read.result.criteria).reduce((sum, item) => sum + item.score, 0);
    say(`| ${id} | ${b2.map((read) => read.level).join(" ")} | ${b1.map((read) => read.level).join(" ")} | ${b2.map(total).join(" ")} | ${b1.map(total).join(" ")} |`);
  }
  say();
  fs.writeFileSync(path.join(root, "results", "score.md"), output.join("\n"));

  // Usefulness: the fixed sample, for reading by hand.
  const sample = [];
  for (const id of ["A2-2", "B1-1", "B2-2"]) {
    for (const marker of ["practice", "free", "activity", "exam"]) {
      const read = plain.find((row) => row.marker === marker && row.id === id && row.read === 1);
      if (!read) continue;
      sample.push(`\n### ${id} ${marker}, level ${read.level}`);
      if (marker === "exam") {
        sample.push(`Summary: ${read.summary}`);
        for (const item of read.criteria) sample.push(`- ${item.label} [${item.band}]: ${item.feedback} | evidence: ${item.evidence}`);
        continue;
      }
      const r = read.result;
      sample.push(`Summary: ${r.summary}`);
      for (const item of read.corrections) sample.push(`- ${item.kind}: « ${item.original} » → « ${item.corrected} »: ${item.explanation}`);
      sample.push(`Next: ${(r.nextSteps ?? [r.activityAssessment?.nextPractice]).join(" / ")}`);
      if (r.activityAssessment) sample.push(`Overall ${r.activityAssessment.overall}; next practice: ${r.activityAssessment.nextPractice}`);
    }
  }
  fs.writeFileSync(path.join(root, "results", "usefulness.md"), sample.join("\n"));
  console.log(`Scored ${lines.length} jobs. results/score.md written.`);
}

export function criterionGroup(label) {
  const value = norm(label);
  if (/gramm|morpho|ortho|syntax|correction|langue/u.test(value)) return "grammar";
  if (/vocab|lexi/u.test(value)) return "vocabulary";
  if (/organis|coh[ée]r|structur|articul/u.test(value)) return "organisation";
  if (/t[aâ]che|consigne|destinataire|registre|comparaison|opinion|argument/u.test(value)) return "task";
  return `other: ${value.slice(0, 30)}`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"))) {
  if (!process.argv[2]) throw new Error("Give the data folder.");
  main(process.argv[2], process.argv[3]);
}
