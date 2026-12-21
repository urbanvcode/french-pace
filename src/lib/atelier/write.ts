// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { NonRetryableValidationError, generateValidatedJson, parseGeneratedJson } from "@/lib/ai/validated-json";
import { listeningSimilarity } from "@/lib/schedule/listening-quality";
import { atelierIssues, balanceIssues, explanationIssues, stepIssues } from "./check";
import { gradeMove, moveOrder } from "./engine";
import { guessPrompt } from "./guess";
import { atelierPrompt, atelierRepairPrompt, atelierRewritePrompt, revanchePrompt, solverPrompt, type AtelierRequest, type AtelierSize, type RevancheTarget } from "./prompt";
import { ATELIER_ROUNDS, allSteps, atelierSchema, atelierStepSchema, type Atelier, type AtelierRound, type AtelierStep } from "./schema";

export type AtelierCall = (prompt: string, phase: "writing" | "solving" | "guessing" | "repairing") => Promise<string>;

const solutionSchema = z.object({
  steps: z.array(
    z.object({
      id: z.string(),
      problem: z.string().max(900).default(""),
      moves: z.array(z.object({ valid: z.array(z.number().int().min(0)).max(8), also: z.array(z.string().trim().min(1).max(120)).max(6).default([]) })),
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
    const solution = await generateValidatedJson(solverPrompt(asked, situation), (prompt) => call(prompt, "solving"), (value) => solutionSchema.parse(value), undefined, { maxAttempts: 2 });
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
/** What a round may fall to once its unfair steps are out. */
const floors = (size: AtelierSize): AtelierSize => ({ discover: Math.max(2, size.discover - 1), play: Math.max(3, Math.ceil(size.play * 0.7)), use: Math.max(2, Math.ceil(size.use * 0.7)) });
/** Rounds told as one story break if a step leaves; there it is always written again. */
const CHAINED = new Set(["grow", "locks", "case"]);

export async function writeAtelier(request: AtelierRequest, call: AtelierCall, seed: string, maxRounds = 4): Promise<Atelier> {
  const prompt = atelierPrompt(request);
  const least = floors(request.size);
  if (request.skill === "vocabulary") least.discover = request.size.discover;
  // After two repairs, a shorter atelier whose questions are all fair beats more waiting, or none.
  const last = { discover: least.discover, play: Math.max(3, Math.ceil(request.size.play / 2)), use: Math.max(2, Math.ceil(request.size.use / 2)) };
  let draft: Atelier | null = null;
  let issues: string[] = [];
  const solved = new Map<string, string[]>();
  for (let round = 0; round < maxRounds; round++) {
    let value: unknown;
    const reply = await call(!round ? prompt : draft ? atelierRepairPrompt(prompt, draft, issues) : atelierRewritePrompt(prompt, issues), round ? "repairing" : "writing");
    try {
      value = parseGeneratedJson(reply);
    } catch {
      if (!draft) issues = ["le JSON était incomplet ou invalide"];
      continue;
    }
    const parsed = atelierSchema.safeParse(draft ? mergeRepair(draft, value) : value && typeof value === "object" ? { ...value, format: "atelier", skill: request.skill, game: request.game.id } : value);
    if (!parsed.success) {
      const found = parsed.error.issues.slice(0, 12).map((issue) => `${issue.path.join(".")} : ${issue.message}`);
      issues = draft ? [...new Set([...issues, ...found])] : found;
      continue;
    }
    const atelier = parsed.data;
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
    // A typed question's wording can give the form away, so the app writes it.
    for (const step of atelier.use.steps)
      for (const move of step.moves) if (move.kind === "type") move.ask = request.skill === "grammar" ? "Choisissez la forme qui convient." : "Choisissez le mot qui manque. Un mot peut revenir ; certains ne servent pas.";
    if (request.skill === "vocabulary") shareBank(atelier);
    const checked = atelierIssues(atelier, request.size);
    for (const step of allSteps(atelier))
      if (repeats(step, request.used)) {
        checked.bad.add(step.id);
        checked.issues.push(`${step.id} : cette phrase a déjà été vue, écris-en une autre`);
      }
    if (request.skill === "vocabulary") {
      const labels = new Set(atelier.points.map((point) => point.label.toLocaleLowerCase("fr")));
      const lost = request.words.theme.filter((word) => !labels.has(word.toLocaleLowerCase("fr")));
      if (lost.length) checked.issues.push(`points : il manque ${lost.join(", ")}`);
    }
    // Only steps that are new or rewritten are read again.
    const fingerprint = (step: AtelierStep) => JSON.stringify([step.text, step.audio, step.moves.map((move) => ({ ...move, why: "", wrong: undefined, accepted: [] }))]);
    const toSolve = [...allSteps(atelier), ...checks].filter((step) => !checked.bad.has(step.id) && !solved.has(fingerprint(step)));
    if (toSolve.length) {
      const before = toSolve.map((step) => ({ step, print: fingerprint(step) }));
      const found = await solveBlind(toSolve, atelier.instructions, call, { options: true, typedAlso: request.skill === "vocabulary" });
      // The guess test reads the same steps; the self-check, never counted, is left to the solver.
      found.push(...(await guessTest(toSolve.filter((step) => !/^c\d+$/u.test(step.id)), call, moveOrder).catch(() => [])));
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
    // An explanation that explains nothing is written again, but never costs a fair question.
    if (round < 2)
      for (const step of allSteps(atelier))
        for (const issue of explanationIssues(step)) {
          checked.bad.add(step.id);
          checked.issues.push(issue);
        }
    const kept = withoutSteps(atelier, checked.bad);
    const enough = (["discover", "play", "use"] as AtelierRound[]).every((id) => kept[id].steps.length >= (round >= 2 ? last[id] : round === 1 ? least[id] : request.size[id]));
    const chainBroken = CHAINED.has(request.game.board) && atelier.play.steps.some((step) => checked.bad.has(step.id));
    const structural = checked.issues.filter((issue) => /^(?:chaque|points|play\.(?:lanes|start))/u.test(issue));
    if (enough && !chainBroken && !structural.length && !balanceIssues(kept).length) {
      const fixed = kept.play.lanes || (request.game.board === "witnesses" ? (kept.play.start || "").split("|").map((name) => name.trim()) : []);
      const mix = (steps: AtelierStep[]) => steps.map((step) => mixOptions(step, fixed, seed));
      return atelierSchema.parse({
        ...kept,
        explains: true,
        discover: { ...kept.discover, steps: mix(kept.discover.steps), ...(kept.discover.checks ? { checks: mix(kept.discover.checks) } : {}) },
        play: { ...kept.play, steps: mix(kept.play.steps) },
        // The shared bank keeps one order for every gap.
        // Vocabulary gaps come in a mixed order, never the order of the words (the user, 11 Dec 2026).
        use: { ...kept.use, steps: request.skill === "vocabulary" ? [...kept.use.steps].sort((a, b) => hash(`${seed}${a.id}`) - hash(`${seed}${b.id}`)) : mix(kept.use.steps) },
      });
    }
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
  bank.splice(0, bank.length, ...new Set(even));
  const sorted = [...bank].sort((a, b) => a.replace(/^(?:les?|la|l[’']|une?|des|se|s[’'])\s*/iu, "").localeCompare(b.replace(/^(?:les?|la|l[’']|une?|des|se|s[’'])\s*/iu, ""), "fr"));
  if (sorted.length > 10) return;
  for (const step of atelier.use.steps) for (const move of step.moves) if (move.kind === "type") move.choices = sorted;
}

/** Puts rewritten steps in their places; a new id goes at the end of its round. */
function mergeRepair(draft: Atelier, value: unknown) {
  const reply = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const given = ATELIER_ROUNDS.flatMap(({ id: round }) => {
    // Some replies keep the shape of the whole atelier.
    const value = reply[round] as { steps?: unknown } | unknown[] | undefined;
    const list = (Array.isArray(value) ? value : Array.isArray(value?.steps) ? value.steps : []) as { id?: string }[];
    return list.filter((step) => step?.id).map((step) => ({ round, step }));
  });
  const ids = new Set(allSteps(draft).map((step) => step.id));
  // A step keeps its own round, whichever one the reply puts it in.
  const steps = (round: AtelierRound) => [
    ...draft[round].steps.map((step) => given.find((item) => item.step.id === step.id)?.step ?? step),
    ...given.filter((item) => item.round === round && !ids.has(item.step.id!)).map((item) => item.step),
  ];
  return {
    ...draft,
    ...(Array.isArray(reply.points) ? { points: reply.points } : {}),
    discover: { ...draft.discover, steps: steps("discover") },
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
