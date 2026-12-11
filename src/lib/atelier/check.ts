import { explanationContradictions, fillBlank, sentenceErrors } from "@/lib/schedule/french-checks";
import { wordStem } from "@/lib/schedule/vocabulary-ladder";
import { answerText, gradeMove } from "./engine";
import { gameById } from "./games";
import { allSteps, type Atelier, type AtelierStep } from "./schema";

/** What code can prove about a step. An empty list doesn't make it good: the blind solver reads it next. */
export function stepIssues(step: AtelierStep, points: { id: string }[]) {
  const issues: string[] = [];
  const at = (text: string) => issues.push(`${step.id} : ${text}`);
  if (!points.some((point) => point.id === step.point)) at(`point « ${step.point} » inconnu`);
  for (const error of sentenceErrors(step.result)) at(`result : ${error}`);
  step.moves.forEach((move, index) => {
    const name = `moves[${index}]`;
    for (const error of explanationContradictions(move.why)) at(`${name}.why : ${error}`);
    if (move.kind === "choice" || move.kind === "multi") {
      if (new Set(move.options.map((option) => option.trim().toLocaleLowerCase("fr"))).size !== move.options.length) at(`${name}.options a deux choix identiques`);
      const keys = move.kind === "multi" ? move.correct : [move.correct];
      if (keys.some((key) => key >= move.options.length) || new Set(keys).size !== keys.length) at(`${name}.correct ne désigne pas une option`);
      if (move.kind === "multi" && move.correct.length === move.options.length) at(`${name} : toutes les options sont bonnes`);
    }
    if (move.kind === "spot" && move.correct >= move.parts.length) at(`${name}.correct ne désigne pas un morceau`);
    if (move.kind === "type") {
      const right = move.choices.filter((choice) => gradeMove(move, choice).right);
      if (right.length !== 1) at(`${name}.choices doit contenir answer et elle seule comme bonne réponse (trouvé ${right.length})`);
      if (/[/]| ou /u.test(move.answer)) at(`${name}.answer doit être une seule forme`);
    }
    if (/_{2,}/u.test(move.ask) && (move.kind === "type" || move.kind === "choice")) {
      if ((move.ask.match(/_{2,}/gu) || []).length > 1) at("un seul trou ___ par phrase");
      for (const error of sentenceErrors(fillBlank(move.ask, answerText(move)))) at(`${name} rempli : ${error}`);
    }
  });
  // The gap filled with one of the keys must read as the finished sentence.
  const gaps = (step.text.match(/_{2,}/gu) || []).length;
  if (gaps > 1) at("un seul trou ___ par phrase");
  else if (gaps) {
    const letters = (value: string) => value.toLocaleLowerCase("fr").replace(/\([^)]*\)/gu, "").replace(/[^\p{L}\p{N}]+/gu, "");
    const filled = step.moves.flatMap((move) =>
      (move.kind === "type" || move.kind === "choice") && !/_{2,}/u.test(move.ask) ? [fillBlank(step.text, answerText(move))] : [],
    );
    const match = filled.find((text) => letters(text) === letters(step.result));
    if (!match) at(`result (« ${step.result} ») ne correspond pas à text avec la réponse (« ${filled.at(-1) || step.text} »)`);
    else for (const error of sentenceErrors(match)) at(`trou rempli : ${error}`);
  }
  return [...new Set(issues)];
}

/** Round sizes and the rules of the game. `bad` names the steps to write again. */
export function atelierIssues(atelier: Atelier, size: { discover: number; play: number; use: number }) {
  const game = gameById(atelier.game);
  const issues: string[] = [];
  const bad = new Set<string>();
  const ids = allSteps(atelier).map((step) => step.id);
  if (new Set(ids).size !== ids.length) issues.push("chaque step a un id différent dans tout l’atelier");
  if (new Set(atelier.points.map((point) => point.id)).size !== atelier.points.length) issues.push("chaque point a un id différent");
  for (const step of allSteps(atelier)) {
    const found = stepIssues(step, atelier.points);
    if (found.length) bad.add(step.id);
    issues.push(...found);
  }
  for (const step of atelier.play.steps)
    if (game && step.moves.map((move) => move.kind).join() !== game.moves.join()) {
      bad.add(step.id);
      issues.push(`${step.id} : ce jeu demande les moves ${game.moves.join(" puis ")}`);
    }
  for (const step of atelier.use.steps)
    if (step.moves.length !== 1 || step.moves[0].kind !== "type" || !/_{2,}/u.test(step.text)) {
      bad.add(step.id);
      issues.push(`${step.id} : la manche Utiliser demande un seul move type et un trou ___ dans text`);
    }
  for (const step of atelier.discover.steps)
    if (step.moves.length !== 1 || step.moves[0].kind !== "choice") {
      bad.add(step.id);
      issues.push(`${step.id} : la manche Découvrir demande un seul move choice`);
    }
  // The quick check asks about a word the learner must see in use.
  if (atelier.skill === "vocabulary")
    for (const step of atelier.discover.steps) {
      const stem = wordStem(atelier.points.find((point) => point.id === step.point)?.label || "");
      const said = step.text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");
      if (stem.length < 3 || said.includes(stem.slice(0, Math.max(3, stem.length - 1)))) continue;
      bad.add(step.id);
      issues.push(`${step.id} : text doit employer le mot demandé, sans l’expliquer`);
    }
  for (const issue of game?.check?.(atelier) || []) {
    const id = /steps\[([^\]]+)\]/u.exec(issue)?.[1];
    if (id) bad.add(id);
    issues.push(issue);
  }
  for (const round of ["discover", "play", "use"] as const)
    if (atelier[round].steps.length < size[round]) issues.push(`${round} contient ${atelier[round].steps.length} steps, il en faut ${size[round]}`);
  issues.push(...balanceIssues(atelier));
  return { issues, bad };
}

/** A grammar answer that is always the same use can be given without reading: rivals must mix. */
export function balanceIssues(atelier: Atelier) {
  const issues: string[] = [];
  if (atelier.skill === "grammar")
    for (const round of ["play", "use"] as const) {
      const steps = atelier[round].steps;
      const counts = atelier.points.map((point) => steps.filter((step) => step.point === point.id).length);
      const most = Math.max(...counts);
      if (steps.length >= 3 && most / steps.length > 0.7)
        issues.push(`${round} : ${most} steps sur ${steps.length} ont le même point ; mélange les emplois rivaux pour que la réponse ne soit jamais prévisible`);
    }
  else
    for (const point of atelier.points)
      if (![...atelier.play.steps, ...atelier.use.steps].some((step) => step.point === point.id)) issues.push(`le mot « ${point.label} » n’est jamais travaillé`);
  return issues;
}
