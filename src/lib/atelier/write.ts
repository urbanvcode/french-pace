// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { fairGaps } from "./fair-gaps";
import { z } from "zod";
import { NonRetryableValidationError, generateValidatedJson, parseClosedJson } from "@/lib/ai/validated-json";
import { listeningSimilarity } from "@/lib/schedule/listening-quality";
import { atelierIssues, balanceIssues, explanationIssues, stepIssues } from "./check";
import { gradeMove, moveOrder, withoutHints } from "./engine";
import { cutFiner, giveaways, wholeForm } from "./giveaways";
import { guessPrompt } from "./guess";
import { SENTENCE_CHOICES, atelierPlanPrompt, atelierPrompt, atelierRepairPrompt, atelierRewritePrompt, revanchePrompt, solverPrompt, type AtelierRequest, type AtelierSize, type RevancheTarget } from "./prompt";
import { ATELIER_ROUNDS, allSteps, atelierPointSchema, atelierSchema, atelierStepSchema, type Atelier, type AtelierRound, type AtelierStep } from "./schema";

export type AtelierCall = (prompt: string, phase: "writing" | "solving" | "guessing" | "repairing") => Promise<string>;

/** With one bracket forgotten, the answer ends up among the reasons: { why_not: { 1: "…", valid: [0] } }. */
const outOfReasons = (move: unknown) => {
  const found = move as { valid?: unknown; also?: unknown; why_not?: { valid?: unknown; also?: unknown } } | null;
  return found && typeof found === "object" && found.valid === undefined && Array.isArray(found.why_not?.valid) ? { ...found, valid: found.why_not.valid, also: found.also ?? found.why_not.also } : move;
};
const solutionSchema = z.object({
  steps: z.array(
    z.object({
      id: z.string(),
      problem: z.string().max(900).default(""),
      moves: z.array(z.preprocess(outOfReasons, z.object({ valid: z.array(z.number().int().min(0)).max(8), also: z.array(z.string().trim().min(1).max(120)).max(6).default([]) }))),
    }),
  ),
});

const guessSchema = z.object({
  moves: z.array(z.object({ id: z.string(), move: z.number().int().min(0), pick: z.number().int().min(-1), clue: z.string().max(300).default("") })),
});

/**
 * The guess test (the user, 11 Dec 2026: « i can easily do this in seconds »). A test-wise reader
 * sees each question's options without the sentence or the question, plus what was already answered
 * on the same card, and looks only for surface clues. If such a clue leads it to the key, the
 * question is written again.
 */
export async function guessTest(steps: AtelierStep[], call: AtelierCall, order: (step: AtelierStep) => number[] = (step) => step.moves.map((_, index) => index)) {
  const items = steps.flatMap((step) => {
    const sequence = order(step);
    return sequence.flatMap((index, position) => {
      const move = step.moves[index];
      if (move.kind !== "choice" && move.kind !== "type") return [];
      const before = sequence.slice(0, position).flatMap((earlier) => {
        const done = step.moves[earlier];
        return done.kind === "type" ? [done.answer] : done.kind === "choice" ? [done.options[done.correct]] : [];
      });
      return [{ id: step.id, move: index, options: move.kind === "type" ? move.choices : move.options, ...(before.length ? { alreadyAnswered: before } : {}) }];
    });
  });
  if (!items.length) return [];
  const prompt = guessPrompt(items);
  const found = await generateValidatedJson(prompt, (text) => call(text, "guessing"), (value) => guessSchema.parse(value), undefined, { maxAttempts: 2 });
  const issues: { id: string; issue: string }[] = [];
  for (const item of found.moves) {
    const step = steps.find((candidate) => candidate.id === item.id);
    const move = step?.moves[item.move];
    if (!step || !move || item.pick < 0) continue;
    const key = move.kind === "choice" ? move.correct : move.kind === "type" ? move.choices.findIndex((choice) => gradeMove(move, choice).right) : -1;
    if (item.pick === key)
      issues.push({ id: step.id, issue: `${step.id} : moves[${item.move}] se devine sans lire la question (${item.clue.trim() || "indice de surface"}) ; rends les options égales : même longueur, même forme, toutes plausibles` });
  }
  return issues;
}

/**
 * A second reading that never sees the key. Where it finds another answer, or two, the question is
 * not fair and is named. What it also accepts in a typed gap joins the accepted answers.
 */
export async function solveBlind(
  steps: AtelierStep[],
  situation: string,
  call: AtelierCall,
  /** Mend in code what can be: an extra right option leaves when two choices stay; in vocabulary, a typed word that also fits is accepted. */
  mend: { options?: boolean; typedAlso?: boolean } = {},
) {
  // A long list comes back with steps left out: only those are asked again.
  const solved = new Map<string, z.infer<typeof solutionSchema>["steps"][number]>();
  const open = () => steps.filter((step) => !solved.has(step.id));
  for (let turn = 0; turn < 3 && open().length; turn++) {
    const asked = open();
    const solution = await generateValidatedJson(solverPrompt(asked, situation), (prompt) => call(prompt, "solving"), (value) => solutionSchema.parse(value), undefined, { maxAttempts: 2, closeMissing: true });
    for (const step of asked) {
      const found = solution.steps.find((item) => item.id === step.id);
      if (found?.moves.length === step.moves.length) solved.set(step.id, found);
    }
  }
  const issues: { id: string; issue: string }[] = [];
  for (const step of steps) {
    const found = solved.get(step.id);
    const flag = (issue: string) => issues.push({ id: step.id, issue: `${step.id} : ${issue}` });
    if (!found) {
      flag("cette question n’a pas pu être relue ; écris-en une plus simple");
      continue;
    }
    if (found.problem.trim()) flag(found.problem.trim());
    step.moves.forEach((move, index) => {
      const { valid, also } = found.moves[index];
      const list = move.kind === "spot" ? move.parts : move.kind === "type" ? move.choices : move.options;
      const key = move.kind === "multi" ? move.correct : move.kind === "type" ? [move.choices.findIndex((choice) => gradeMove(move, choice).right)] : [move.correct];
      const extra = [...new Set(valid)].filter((item) => !key.includes(item) && item >= 0 && item < list.length);
      const keyFound = key.every((item) => valid.includes(item));
      if (keyFound && extra.length && mend.options && move.kind === "choice" && move.options.length - extra.length >= 2) {
        const right = move.options[move.correct];
        move.options = move.options.filter((_, item) => !extra.includes(item));
        if (move.wrong) move.wrong = move.wrong.filter((_, item) => !extra.includes(item));
        move.correct = move.options.indexOf(right);
        return;
      }
      if (keyFound && extra.length && mend.typedAlso && move.kind === "type") {
        const fits = extra.map((item) => move.choices[item]);
        if (move.choices.length - extra.length >= 2) move.choices = move.choices.filter((_, item) => !extra.includes(item));
        move.accepted = [...new Set([...move.accepted, ...fits])].slice(0, 8);
        return;
      }
      if ([...new Set(valid)].sort().join() !== [...key].sort().join())
        flag(`moves[${index}] : un correcteur sans corrigé accepte ${valid.length ? valid.map((item) => `« ${list[item]?.trim()} »`).join(" et ") : "aucune option"}, la clé dit ${key.map((item) => `« ${list[item]?.trim()} »`).join(" et ")}. ${move.kind === "type" && valid.length > 1 ? "Écris une tout autre phrase : d’abord une phrase qui donne le fait ou son heure, puis la phrase à trou, pour qu’une seule forme soit vraie." : "Rends la phrase décisive ou corrige la clé."}`);
      else if (move.kind === "type")
        move.accepted = [...new Set([...move.accepted, ...also.filter((item) => !move.choices.some((choice) => choice.toLocaleLowerCase("fr") === item.toLocaleLowerCase("fr")))])].slice(0, 8);
    });
  }
  return issues;
}

const hash = (text: string) => [...text].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7);
/** Models put the right option first. Lanes and names keep their order. */
export function mixOptions(step: AtelierStep, fixed: string[], seed: string): AtelierStep {
  return {
    ...step,
    moves: step.moves.map((move, index) => {
      if (move.kind === "spot") return move;
      const items = move.kind === "type" ? move.choices : move.options;
      if (move.kind !== "type" && fixed.length && items.length === fixed.length && items.every((item) => fixed.includes(item))) return move;
      const order = items.map((_, position) => position).sort((a, b) => hash(`${seed}${step.id}${index}${items[a]}`) - hash(`${seed}${step.id}${index}${items[b]}`));
      const mixed = order.map((position) => items[position]);
      if (move.kind === "type") return { ...move, choices: mixed };
      if (move.kind === "multi") return { ...move, options: mixed, correct: move.correct.map((key) => order.indexOf(key)).sort() };
      return { ...move, options: mixed, correct: order.indexOf(move.correct), ...(move.wrong ? { wrong: order.map((position) => move.wrong![position] ?? "") } : {}) };
    }),
  };
}

const repeats = (step: AtelierStep, used: string[]) => used.some((sentence) => listeningSimilarity(step.result, sentence) > 0.85);
/** Turns that say again, almost word for word, what the game before them said. */
export function repeatedSteps(atelier: Pick<Atelier, "play" | "use">) {
  const first = atelier.play.steps.filter((step) => !step.game), second = atelier.play.steps.filter((step) => step.game);
  const again = (steps: AtelierStep[], before: AtelierStep[]) => steps.filter((step) => before.some((old) => listeningSimilarity(step.result, old.result) > 0.7));
  return [...again(second, first), ...again(atelier.use.steps, atelier.play.steps)];
}
/** The schema asks every set for a first round: these two stand in for it while a second half is read, and never leave. */
const noFirstRound = (point: string): AtelierStep[] =>
  ["x1", "x2"].map((id) => ({ id, point, text: "", result: "—", moves: [{ kind: "choice", ask: "—", options: ["—", "–"], correct: 0, why: "—" }] }));
/** What a round may fall to once its unfair steps are out. */
const floors = (size: AtelierSize): AtelierSize => ({ discover: Math.max(2, size.discover - 1), play: Math.max(3, Math.ceil(size.play * 0.7)), use: Math.max(2, Math.ceil(size.use * 0.7)) });
/** Rounds told as one story break if a step leaves; there it is always written again. */
const CHAINED = new Set(["grow", "locks", "case"]);

export const ATELIER_MAX_ROUNDS = 4;
/** Steps with no other fault than « se devine »: fair, with one right answer, only a little easier than they should be. */
export function onlyGuessable(issues: string[]) {
  const faults = new Map<string, boolean>();
  for (const issue of issues) {
    const id = /^([a-z]\d+) : /u.exec(issue)?.[1];
    if (id) faults.set(id, (faults.get(id) ?? true) && issue.includes("se devine sans lire la question"));
  }
  return [...faults].filter(([, only]) => only).map(([id]) => id);
}
/** Do the gaps still offer words that serve nowhere? Then no answer is found by elimination, even if each word comes once. */
export function spareWords(atelier: Pick<Atelier, "use">) {
  const moves = atelier.use.steps.flatMap((step) => step.moves.flatMap((move) => (move.kind === "type" ? [move] : [])));
  const answers = new Set(moves.map(({ answer }) => answer.trim().toLocaleLowerCase("fr")));
  return moves.length > 0 && moves.every(({ choices }) => choices.filter((choice) => !answers.has(choice.trim().toLocaleLowerCase("fr"))).length >= 2);
}
/** What a set must still hold once its repairs are spent. */
export function lastResort(request: Pick<AtelierRequest, "skill" | "size" | "extra">, least: Record<AtelierRound, number>): Record<AtelierRound, number> {
  // A word without its first question still comes in the game and from memory (25 Dec 2026: one bad line out of eight cost whole sets).
  return { discover: request.skill === "vocabulary" && !request.extra ? Math.max(3, request.size.discover - (request.size.discover >= 8 ? 2 : 1)) : least.discover, play: Math.max(3, Math.ceil(request.size.play / 2)), use: Math.max(2, Math.ceil(request.size.use / 2)) };
}
export async function writeAtelier(request: AtelierRequest, call: AtelierCall, seed: string, maxRounds = ATELIER_MAX_ROUNDS): Promise<Atelier> {
  const prompt = atelierPrompt(request);
  const least = floors(request.size);
  if (request.skill === "vocabulary" || request.extra) least.discover = request.size.discover;
  // After two repairs, a shorter atelier whose questions are all fair beats more waiting, or none.
  const last = lastResort(request, least);
  let draft: Atelier | null = null;
  let issues: string[] = [];
  /** Steps whose question is fair and whose explanation isn't: only the explanation may change. */
  let explainOnly = new Set<string>();
  const solved = new Map<string, string[]>();
  let rounds = maxRounds;
  for (let round = 0; round < rounds; round++) {
    let value: unknown;
    const reply = await call(!round ? prompt : draft ? atelierRepairPrompt(prompt, draft, issues) : atelierRewritePrompt(prompt, issues), round ? "repairing" : "writing");
    try {
      value = liftRounds(parseClosedJson(reply));
    } catch {
      if (!draft) issues = ["le JSON était incomplet ou invalide"];
      continue;
    }
    const written = draft ? mergeRepair(draft, value, explainOnly) : value && typeof value === "object" ? { ...value, format: "atelier", skill: request.skill, game: request.game.id } : value;
    // What the two halves of a long set share was decided before them.
    const whole = request.plan && isObject(written) ? { ...written, ...request.plan, ...(request.extra ? { discover: { steps: noFirstRound(request.plan.points[0].id) } } : {}) } : written;
    let parsed = atelierSchema.safeParse(whole);
    // One bad piece doesn't cost the rest: it leaves, and is asked for again by name.
    let missing: string[] = [];
    if (!parsed.success) {
      const rescued = withoutBadPieces(whole, CHAINED.has(request.game.board));
      if (rescued) {
        const again = atelierSchema.safeParse(rescued.value);
        if (again.success) {
          parsed = again;
          missing = rescued.missing;
        }
      }
    }
    if (!parsed.success) {
      const found = parsed.error.issues.slice(0, 12).map((issue) => `${issue.path.join(".")} : ${issue.message}`);
      issues = draft ? [...new Set([...issues, ...found])] : found;
      continue;
    }
    const atelier = parsed.data;
    // The app says what the set is for, never the writer.
    if (request.stage) atelier.stage = request.stage;
    else delete atelier.stage;
    for (const step of allSteps(atelier)) delete step.game;
    // The first half presents the points: a second one has no first round.
    if (request.extra) atelier.discover = { steps: [], summary: "", trap: "" };
    // The cheat sheet's self-check: never counted, so a doubtful one is dropped, not written again.
    const checks = atelier.discover.checks || [];
    checks.forEach((step, index) => (step.id = `c${index + 1}`));
    for (const point of atelier.points) if (point.highlight && !point.example.includes(point.highlight)) delete point.highlight;
    for (const { id: round } of ATELIER_ROUNDS)
      atelier[round].steps.forEach((step, index) => {
        // Ids the app gives are never doubled, and a repair names them back.
        if (!draft || allSteps(atelier).filter((item) => item.id === step.id).length > 1) step.id = `${round[0]}${index + 1}`;
        // A card named after its rule would give its answer away.
        if (request.skill === "grammar" && (round !== "play" || atelier.points.some((point) => point.label === step.label))) delete step.label;
      });
    for (const step of allSteps(atelier)) for (const move of step.moves) if (move.kind === "type") {
      move.choices = move.choices.map(wholeForm);
      move.answer = wholeForm(move.answer);
    }
    // A mistake to find among three pieces is always the middle one: every piece is cut as small.
    for (const step of atelier.play.steps) for (const move of step.moves) if (move.kind === "spot" && move.correct < move.parts.length) {
      // Asked for twice and still offered: the mistake itself leaves the choices.
      const mistake = move.parts[move.correct].trim().toLocaleLowerCase("fr");
      if (round >= 2) for (const fix of step.moves) if (fix.kind === "type" && fix.choices.length > 2) fix.choices = fix.choices.filter((choice) => choice.trim().toLocaleLowerCase("fr") !== mistake);
      const finer = cutFiner(move.parts, move.correct);
      move.parts = finer.parts;
      move.correct = finer.wrong;
    }
    // A gap of « Utiliser » written as a plain choice is the same question under another name.
    for (const step of atelier.use.steps) {
      const [move] = step.moves;
      if (step.moves.length === 1 && move.kind === "choice" && move.correct < move.options.length && move.options.every((option) => option.length <= 120) && /_{2,}/u.test(step.text))
        step.moves = [{ kind: "type", ask: move.ask, answer: move.options[move.correct], accepted: [], choices: move.options, why: move.why }];
    }
    // A typed question's wording can give the form away, so the app writes it.
    for (const step of atelier.use.steps)
      for (const move of step.moves) if (move.kind === "type") move.ask = request.skill === "grammar" ? "Choisissez la forme qui convient." : "Choisissez le mot qui manque. Un mot peut revenir ; certains ne servent pas.";
    if (request.skill === "vocabulary") {
      shareBank(atelier);
      atelier.use.steps = fairGaps(atelier).use.steps;
      // Before the two readings, so they judge the sentence as the learner will see it.
      for (const step of allSteps(atelier)) step.text = withoutHints(step);
    }
    const checked = atelierIssues(atelier, request.size);
    checked.issues.push(...missing);
    // « avait acheté / avait achetés » under a rule about tenses asks nothing about the rule.
    if (request.skill === "grammar" && !/accord/iu.test(request.topic))
      for (const step of [...atelier.use.steps, ...(request.game.id === "dictee" ? atelier.play.steps : [])])
        if (step.moves.some((move) => move.kind === "type" && onlyAgreementDiffers(move.choices))) {
          checked.bad.add(step.id);
          checked.issues.push(`${step.id} : les choix ne diffèrent que par l’accord ; propose les formes des emplois RIVAUX (un autre temps, un autre mode), dans une phrase où une seule convient`);
        }
    for (const step of allSteps(atelier))
      if (repeats(step, request.used)) {
        checked.bad.add(step.id);
        checked.issues.push(`${step.id} : cette phrase a déjà été vue, écris-en une autre`);
      }
    // The same sentence in the game and in « De mémoire » only asks to remember it (a real recall, 24 Dec 2026).
    for (const step of repeatedSteps(atelier)) {
      checked.bad.add(step.id);
      checked.issues.push(`${step.id} : cette phrase reprend celle d’une manche précédente ; garde le même point dans une tout autre situation`);
    }
    if (request.skill === "vocabulary") {
      const labels = new Set(atelier.points.map((point) => point.label.toLocaleLowerCase("fr")));
      const lost = [...request.words.theme, ...(request.words.cards ?? [])].filter((word) => !labels.has(word.toLocaleLowerCase("fr")));
      if (lost.length) checked.issues.push(`points : il manque ${lost.join(", ")}`);
    }
    // Only steps that are new or rewritten are read again.
    const fingerprint = (step: AtelierStep) => JSON.stringify([step.text, step.audio, step.moves.map((move) => ({ ...move, why: "", wrong: undefined, accepted: [] }))]);
    const toSolve = [...allSteps(atelier), ...checks].filter((step) => !checked.bad.has(step.id) && !solved.has(fingerprint(step)));
    if (toSolve.length) {
      const before = toSolve.map((step) => ({ step, print: fingerprint(step) }));
      // The two readings know nothing of each other, so they run together. The guess test reads the steps
      // as written, because the solver mends its own; the self-check, never counted, is left to the solver.
      const written = structuredClone(toSolve.filter((step) => !/^c\d+$/u.test(step.id)));
      const { checkpointGroup } = await import("@/lib/ai/request-queue");
      const [found, guessed] = await checkpointGroup(() =>
        Promise.all([
          solveBlind(toSolve, atelier.instructions, call, { options: true, typedAlso: request.skill === "vocabulary" }),
          guessTest(written, call, moveOrder).catch(() => []),
        ]),
      );
      found.push(...guessed);
      for (const { step, print } of before) {
        const own = found.filter((item) => item.id === step.id).map((item) => item.issue);
        solved.set(print, own);
        // A step mended in code is read as it now stands.
        solved.set(fingerprint(step), own);
      }
    }
    for (const step of allSteps(atelier))
      for (const issue of solved.get(fingerprint(step)) || []) {
        checked.bad.add(step.id);
        checked.issues.push(issue);
      }
    if (checks.length)
      atelier.discover.checks = checks.filter(
        (step) => step.moves.length === 1 && step.moves[0].kind === "choice" && !stepIssues(step, atelier.points).length && !(solved.get(fingerprint(step)) || []).length,
      );
    // A question that can be guessed is written again twice at most: past that a small clue costs nobody the whole set.
    if (request.skill === "grammar" && round < 2)
      for (const { id, text } of giveaways(atelier)) {
        checked.bad.add(id);
        checked.issues.push(text);
      }
    // An explanation that explains nothing is written again, but never costs a fair question.
    explainOnly = new Set();
    if (round < 2)
      for (const step of allSteps(atelier)) {
        const weak = explanationIssues(step);
        if (!weak.length) continue;
        if (!checked.bad.has(step.id) && !checked.issues.some((issue) => issue.includes(step.id))) explainOnly.add(step.id);
        checked.bad.add(step.id);
        checked.issues.push(...weak);
      }
    const holds = (set: Atelier) => (["discover", "play", "use"] as AtelierRound[]).every((id) => set[id].steps.length >= (round >= 2 ? last[id] : round === 1 ? least[id] : request.size[id]));
    // On the last try, a question whose only fault is a small clue comes back rather than losing the whole set.
    if (round >= maxRounds - 1 && !holds(withoutSteps(atelier, checked.bad))) for (const id of onlyGuessable(checked.issues)) checked.bad.delete(id);
    const kept = withoutSteps(atelier, checked.bad);
    const enough = holds(kept);
    const chainBroken = CHAINED.has(request.game.board) && atelier.play.steps.some((step) => !step.game && checked.bad.has(step.id));
    const structural = checked.issues.filter((issue) => /^(?:chaque|points|play\.(?:lanes|start))/u.test(issue));
    // A cheat sheet that came out wrong is asked for again, and only the last round goes without it.
    const sheetMissing = round < maxRounds - 1 && missing.some((issue) => SHEET.test(issue));
    if (enough && !chainBroken && !structural.length && !sheetMissing && !balanceIssues(kept).some((issue) => !(round >= 2 && issue.startsWith("use : ") && spareWords(kept)))) {
      const fixed = kept.play.lanes || (request.game.board === "witnesses" ? (kept.play.start || "").split("|").map((name) => name.trim()) : []);
      const mix = (steps: AtelierStep[]) => steps.map((step) => mixOptions(step, fixed, seed));
      const ready = {
        ...kept,
        explains: true as const,
        discover: { ...kept.discover, steps: kept.discover.steps.map((step) => mixOptions(step, SENTENCE_CHOICES, seed)), ...(kept.discover.checks ? { checks: mix(kept.discover.checks) } : {}) },
        play: { ...kept.play, steps: mix(kept.play.steps) },
        // The shared bank keeps one order for every gap.
        // Vocabulary gaps come in a mixed order, never the order of the words (the user, 11 Dec 2026).
        use: { ...kept.use, steps: request.skill === "vocabulary" ? [...kept.use.steps].sort((a, b) => hash(`${seed}${a.id}`) - hash(`${seed}${b.id}`)) : mix(kept.use.steps) },
      };
      return request.extra ? (ready as Atelier) : atelierSchema.parse(ready);
    }
    // A story can't lose a step, so one or two left to fix get one more short repair, not a failure.
    if (round === maxRounds - 1 && rounds === maxRounds && chainBroken && checked.bad.size <= 2) rounds++;
    // The accepted answers the reader added go with it.
    draft = atelier;
    issues = checked.issues.length ? checked.issues : balanceIssues(kept);
  }
  throw new NonRetryableValidationError(`L’activité n’a pas pu être validée : ${issues.slice(0, 4).join(" ; ")}`);
}

/**
 * Vocabulary « De mémoire »: every gap draws from one bank, the round's answers and the writer's two or
 * three near words, in a fixed order (DELF style). Picking from it tells nothing about any one gap.
 */
export function shareBank(atelier: Atelier) {
  const answers = atelier.use.steps.flatMap((step) => step.moves.flatMap((move) => (move.kind === "type" ? [move.answer] : [])));
  const seen = new Set<string>();
  const bank = [...answers, ...(atelier.use.bank || [])].filter((word) => {
    const key = word.trim().toLocaleLowerCase("fr");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  // The extra words take the answers' form: an article only they carry would mark them (the user, 11 Dec 2026).
  const ARTICLE = /^(?:(?:les|la|le|une|un|des|du)\s+|l[’'])/iu;
  const bare = !answers.some((answer) => ARTICLE.test(answer.trim()));
  const answerKeys = new Set(answers.map((answer) => answer.trim().toLocaleLowerCase("fr")));
  const even = bank.map((word) => (bare && !answerKeys.has(word.trim().toLocaleLowerCase("fr")) ? word.trim().replace(ARTICLE, "") : word.trim()));
  // Ten words at most: eight answers leave room for two that never serve.
  bank.splice(0, bank.length, ...[...new Set(even)].slice(0, Math.max(10, answerKeys.size)));
  const sorted = [...bank].sort((a, b) => a.replace(/^(?:les?|la|l[’']|une?|des|se|s[’'])\s*/iu, "").localeCompare(b.replace(/^(?:les?|la|l[’']|une?|des|se|s[’'])\s*/iu, ""), "fr"));
  if (sorted.length > 10) return;
  for (const step of atelier.use.steps) for (const move of step.moves) if (move.kind === "type") {
    // A word the solver found right too is accepted, so it leaves this gap's choices, as it did when mended.
    const answer = move.answer.trim().toLocaleLowerCase("fr");
    move.choices = sorted.filter((word) => word.toLocaleLowerCase("fr") === answer || !gradeMove(move, word).right);
  }
}

/** The same tense in every choice, once number and gender are taken off. */
export function onlyAgreementDiffers(choices: string[]) {
  const bare = (form: string) =>
    form
      .trim()
      .toLocaleLowerCase("fr")
      .split(/\s+/u)
      .map((word, index, words) => {
        const plain = word.replace(/aient$/u, "ait").replace(/^ont$/u, "a").replace(/^sont$/u, "est").replace(/^auront$/u, "aura").replace(/^seront$/u, "sera");
        return words.length > 1 && index === words.length - 1 ? plain.replace(/e?s?$/u, "") : plain;
      })
      .join(" ");
  return choices.length > 1 && new Set(choices.map(bare)).size === 1;
}

const SHEET = /^(?:formula|trapPair) : /u;
type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose => !!value && typeof value === "object" && !Array.isArray(value);

/** A bracket put back too late leaves « play » inside « discover »: each round goes back to its place. */
export function liftRounds(value: unknown) {
  if (!isObject(value)) return value;
  const atelier: Loose = { ...value };
  for (const [outer, inner] of [["discover", "play"], ["discover", "use"], ["play", "use"]]) {
    const holder = atelier[outer];
    if (atelier[inner] || !isObject(holder) || !isObject(holder[inner])) continue;
    const { [inner]: round, ...rest } = holder;
    atelier[outer] = rest;
    atelier[inner] = round;
  }
  // One bracket too many closes the last round before its own pieces.
  if (isObject(atelier.use)) {
    const use: Loose = { ...atelier.use };
    for (const key of ["bank", "production"])
      if (use[key] === undefined && atelier[key] !== undefined) {
        use[key] = atelier[key];
        delete atelier[key];
      }
    atelier.use = use;
  }
  // The same slip, one list earlier: the game's questions sit after the self-checks.
  const discover = atelier.discover;
  if (!atelier.play && isObject(discover) && Array.isArray(discover.checks)) {
    const own = (step: unknown) => isObject(step) && /^p\d+$/u.test(String(step.id));
    const steps = discover.checks.filter(own);
    if (steps.length) {
      atelier.discover = { ...discover, checks: discover.checks.filter((step) => !own(step)) };
      atelier.play = { steps };
    }
  }
  return atelier;
}

/**
 * An atelier the schema refuses, without the pieces it refuses, and what to ask for again. Whole
 * drafts of good questions used to be thrown away for one label over 30 characters (22 Dec 2026).
 * Everything left still goes through every check. A story whose steps follow each other can't lose one.
 */
export function withoutBadPieces(value: unknown, chained: boolean) {
  if (!isObject(value) || !isObject(value.discover) || !isObject(value.play) || !isObject(value.use)) return null;
  const missing: string[] = [];
  const reason = (error: z.ZodError) => error.issues.slice(0, 2).map((issue) => `${issue.path.join(".")} ${issue.message}`).join(", ");
  const discover: Loose = { ...value.discover };
  for (const key of ["formula", "trapPair"] as const) {
    if (discover[key] === undefined) continue;
    const read = atelierSchema.shape.discover.shape[key].safeParse(discover[key]);
    if (read.success) continue;
    delete discover[key];
    missing.push(`${key} : mal formé (${reason(read.error)}), redonne-le plus court`);
  }
  // The self-check is never counted and may be shorter.
  if (Array.isArray(discover.checks)) discover.checks = discover.checks.filter((step) => atelierStepSchema.safeParse(step).success).slice(0, 4);
  const rounds: Record<string, Loose> = { discover, play: { ...value.play }, use: { ...value.use } };
  // Vocabulary gaps draw from one bank, which the app fills in: a gap without its own choices is whole.
  if (value.skill === "vocabulary" && Array.isArray(rounds.use.steps)) {
    const moves = rounds.use.steps.flatMap((step) => (isObject(step) && Array.isArray(step.moves) ? step.moves.filter(isObject) : []));
    const words = [...new Set([...moves.map((move) => move.answer), ...(Array.isArray(rounds.use.bank) ? rounds.use.bank : [])].filter((word): word is string => typeof word === "string" && !!word.trim()))].slice(0, 10);
    rounds.use.steps = rounds.use.steps.map((step) =>
      isObject(step) && Array.isArray(step.moves) ? { ...step, moves: step.moves.map((move) => (isObject(move) && move.kind === "type" && move.choices === undefined ? { ...move, choices: words } : move)) } : step,
    );
  }
  for (const { id: round } of ATELIER_ROUNDS) {
    const steps = rounds[round].steps;
    if (!Array.isArray(steps)) return null;
    rounds[round].steps = steps.filter((step) => {
      const read = atelierStepSchema.safeParse(step);
      if (!read.success) missing.push(`${round} : un step mal formé a été retiré (${reason(read.error)}) ; écris-en un nouveau`);
      return read.success;
    });
    if (round === "play" && chained && (rounds.play.steps as unknown[]).length !== steps.length) return null;
  }
  return { value: { ...value, ...rounds }, missing };
}

/** The question as it was, with the explanation of the reply. Its notes follow the options' own order. */
export function withNewExplanation(old: AtelierStep, reply: unknown): AtelierStep {
  const moves = isObject(reply) && Array.isArray(reply.moves) ? reply.moves : [];
  const same = (text: unknown) => (typeof text === "string" ? text.trim().toLocaleLowerCase("fr") : null);
  return {
    ...old,
    moves: old.moves.map((move, index) => {
      const given = moves[index];
      if (!isObject(given)) return move;
      const why = typeof given.why === "string" && given.why.trim() ? given.why : move.why;
      if (move.kind !== "choice" || !Array.isArray(given.wrong)) return { ...move, why };
      const notes = given.wrong as unknown[];
      const options = Array.isArray(given.options) ? given.options.map(same) : null;
      const wrong = move.options.map((option, item) => {
        const at = options ? options.indexOf(same(option)) : item;
        const note = item === move.correct || at < 0 ? "" : notes[at];
        return typeof note === "string" ? note : "";
      });
      return { ...move, why, ...(wrong.some(Boolean) ? { wrong } : {}) };
    }),
  };
}

/** A step sent back with only the fields that change: the rest of it stays. A step sent whole replaces it. */
export function laidOver(old: AtelierStep, given: Loose): Loose {
  if (typeof given.text === "string" && typeof given.result === "string" && Array.isArray(given.moves)) return { point: old.point, ...(old.game ? { game: old.game } : {}), ...given };
  const moves = Array.isArray(given.moves) ? given.moves : [];
  return { ...old, ...given, moves: old.moves.map((move, index) => (isObject(moves[index]) && (moves[index].kind ?? move.kind) === move.kind ? { ...move, ...moves[index] } : move)) };
}

/** Puts rewritten steps in their places; a new id goes at the end of its round. */
function mergeRepair(draft: Atelier, value: unknown, explainOnly: Set<string> = new Set()) {
  const reply = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const sheet = (key: "formula" | "trapPair") => reply[key] ?? (isObject(reply.discover) ? reply.discover[key] : undefined);
  const given = ATELIER_ROUNDS.flatMap(({ id: round }) => {
    // Some replies keep the shape of the whole atelier.
    const value = reply[round] as { steps?: unknown } | unknown[] | undefined;
    const list = (Array.isArray(value) ? value : Array.isArray(value?.steps) ? value.steps : []) as { id?: string }[];
    return list.filter((step) => step?.id).map((step) => ({ round, step }));
  });
  const ids = new Set(allSteps(draft).map((step) => step.id));
  // A step keeps its own round, whichever one the reply puts it in.
  const steps = (round: AtelierRound) => [
    ...draft[round].steps.map((step) => {
      const rewritten = given.find((item) => item.step.id === step.id)?.step;
      return rewritten && explainOnly.has(step.id) ? withNewExplanation(step, rewritten) : rewritten ? laidOver(step, rewritten) : step;
    }),
    ...given.filter((item) => item.round === round && !ids.has(item.step.id!)).map((item) => item.step),
  ];
  return {
    ...draft,
    ...(Array.isArray(reply.points) ? { points: reply.points } : {}),
    discover: {
      ...draft.discover,
      ...(sheet("formula") ? { formula: sheet("formula") } : {}),
      ...(sheet("trapPair") ? { trapPair: sheet("trapPair") } : {}),
      steps: steps("discover"),
    },
    play: {
      ...draft.play,
      ...(Array.isArray(reply.lanes) ? { lanes: reply.lanes } : {}),
      ...(typeof reply.start === "string" ? { start: reply.start } : {}),
      steps: steps("play"),
    },
    use: { ...draft.use, steps: steps("use") },
  };
}

function withoutSteps(atelier: Atelier, bad: Set<string>): Atelier {
  const keep = <T extends { steps: AtelierStep[] }>(round: T) => ({ ...round, steps: round.steps.filter((step) => !bad.has(step.id)) });
  return { ...atelier, discover: keep(atelier.discover), play: keep(atelier.play), use: keep(atelier.use) };
}

/** New sentences on weak points. A point that can't get its fair share of them waits for another day. */
export async function writeRevanche(targets: RevancheTarget[], level: string, used: string[], call: AtelierCall, seed: string, perPoint = 3) {
  const kept: AtelierStep[] = [];
  // Two fair sentences are enough to play a point: waiting minutes for a third is not worth it.
  const missing = () => targets.filter((target) => kept.filter((step) => step.point === target.id).length < 2);
  let refused: { phrase: string; problème: string }[] = [];
  for (let round = 0; round < 3 && missing().length; round++) {
    const wanted = missing();
    const steps = await generateValidatedJson(
      revanchePrompt(wanted, perPoint + 2, level, [...used, ...kept.map((step) => step.result)], refused),
      (prompt) => call(prompt, round ? "repairing" : "writing"),
      (value) => z.object({ steps: z.array(atelierStepSchema).min(1).max(20) }).parse(value).steps,
    );
    const read = steps
      .map((step, index) => ({ ...step, id: `r${round}-${index}` }))
      .map((step) => ({
        step,
        issues: [
          ...(step.moves.length === 1 && ["choice", "type"].includes(step.moves[0].kind) ? [] : ["un seul move, choice ou type"]),
          ...stepIssues(step, wanted),
          ...(repeats(step, used) ? ["phrase déjà vue"] : []),
        ].map(String),
      }));
    const fair = read.filter((item) => !item.issues.length).map((item) => item.step);
    const doubts = fair.length ? await solveBlind(fair, "Phrases indépendantes.", call) : [];
    const unfair = new Set(doubts.map((item) => item.id));
    // The writer is told why, or it writes the same fault again.
    refused = read.flatMap(({ step, issues }) => {
      const why = [...issues, ...doubts.filter((item) => item.id === step.id).map((item) => item.issue)];
      return why.length ? [{ phrase: step.text, problème: why.join(" ; ").slice(0, 400) }] : [];
    });
    for (const step of fair)
      if (!unfair.has(step.id) && kept.filter((item) => item.point === step.point).length < perPoint) kept.push(mixOptions(step, [], seed));
  }
  const ready = targets.filter((target) => kept.filter((step) => step.point === target.id).length >= 2);
  if (!ready.length) throw new NonRetryableValidationError("Les nouvelles phrases n’ont pas pu être validées. Réessayez dans un instant.");
  // One sentence of each point in turn, so nothing announces the answer.
  return Array.from({ length: perPoint }, (_, turn) => ready.flatMap((target) => kept.filter((step) => step.point === target.id)[turn] ?? [])).flat();
}

const planSchema = z.object({ title: z.string().trim().min(3).max(180), instructions: z.string().trim().min(20).max(900), points: z.array(atelierPointSchema).min(2).max(9) });
/** The most a set may hold in its game and its gaps. */
const MOST = { play: 18, use: 12 };
/**
 * A long set, in two halves written side by side (the user, 24 Dec 2026: « very short for 34 mins »): a whole
 * set, then another game and more gaps on the same points. One request for both lost up to half its turns,
 * and they were not replaced. A second half that can't be made fair costs nothing but itself.
 */
export async function writeLongAtelier(request: AtelierRequest, more: { game: AtelierRequest["game"]; play: number; use: number }, call: AtelierCall, seed: string): Promise<Atelier> {
  const labels = [...request.words.theme, ...(request.words.cards ?? [])].map((word) => word.toLocaleLowerCase("fr"));
  const plan = await generateValidatedJson(atelierPlanPrompt(request), (prompt) => call(prompt, "writing"), (value) => {
    const read = planSchema.parse(value);
    if (new Set(read.points.map(({ id }) => id)).size !== read.points.length) throw new Error("Chaque point a un id différent.");
    const lost = request.skill === "vocabulary" ? labels.filter((word) => !read.points.some(({ label }) => label.toLocaleLowerCase("fr") === word)) : [];
    if (lost.length) throw new Error(`Il manque des mots, à recopier exactement : ${lost.join(", ")}`);
    for (const point of read.points) if (point.highlight && !point.example.includes(point.highlight)) delete point.highlight;
    return read;
  });
  const [first, second] = await Promise.allSettled([
    writeAtelier({ ...request, plan }, call, seed),
    writeAtelier({ ...request, plan, extra: true, game: more.game, size: { discover: 0, play: more.play, use: more.use } }, call, `${seed}+`),
  ]);
  if (first.status === "rejected") throw first.reason;
  if (second.status === "rejected") {
    if (!(second.reason instanceof NonRetryableValidationError)) throw second.reason;
    return first.value;
  }
  return joinHalves(first.value, second.value, more.game.id);
}
export function joinHalves(first: Atelier, second: Atelier, game: string): Atelier {
  const play = [...first.play.steps, ...second.play.steps.map((step, index) => ({ ...step, id: `q${index + 1}`, game }))];
  const use = [...first.use.steps, ...second.use.steps.map((step, index) => ({ ...step, id: `v${index + 1}` }))];
  // Written apart, the halves may have had the same idea: the later one goes.
  const again = new Set(repeatedSteps({ play: { steps: play }, use: { steps: use } } as Pick<Atelier, "play" | "use">).map(({ id }) => id));
  const kept = (steps: AtelierStep[], most: number) => steps.filter(({ id }, index) => !again.has(id) && !steps.slice(0, index).some((old) => listeningSimilarity(old.result, steps[index].result) > 0.85)).slice(0, most);
  return atelierSchema.parse({ ...first, play: { ...first.play, steps: kept(play, MOST.play) }, use: { ...first.use, steps: kept(use, MOST.use) } });
}
