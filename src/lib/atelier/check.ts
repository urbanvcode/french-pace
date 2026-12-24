// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { explanationContradictions, fillBlank, sentenceErrors } from "@/lib/schedule/french-checks";
import { isExpression, usesWord, wordStem } from "@/lib/schedule/vocabulary-ladder";
import { answerText, gradeMove } from "./engine";
import { gameById, gameOf } from "./games";
import { SENTENCE_CHOICES } from "./prompt";
import { listeningSimilarity } from "@/lib/schedule/listening-quality";
import { allSteps, type Atelier, type AtelierStep } from "./schema";

/** A form of the future (futur simple, futur antérieur, aller + infinitif); « Clara » and « Laura » are names. */
const FUTURE = /(?:^|\s)\p{Ll}\p{L}*(?:rai|ras|ra|rons|rez|ront)(?=\s|$)|(?:^|\s)(?:vais|vas|va|allons|allez|vont)\s/u;
/** An imperfect or a pluperfect: never a fair rival in a sentence about the future. */
const PAST = /(?:^|\s)\p{L}*(?:ais|ait|ions|iez|aient)(?:\s|$)/u;

/**
 * The options a learner could rule out without knowing the point (the user, 11 Dec 2026): fewer than
 * three, a past form among future ones, an adverb in the brackets, a meaning copied from the definition
 * or longer than the others.
 */
export function eliminationIssues(atelier: Atelier) {
  const issues: { id: string; text: string }[] = [];
  for (const [round, steps] of [["discover", atelier.discover.steps], ["play", atelier.play.steps], ["use", atelier.use.steps]] as const)
    for (const step of steps) {
      const at = (text: string) => issues.push({ id: step.id, text: `${step.id} : ${text}` });
      if (/\(\s*(?:déjà|encore|bientôt|toujours|jamais)(?=[\s,)])/iu.test(step.text)) at("la parenthèse ne contient que l’infinitif : pas d’adverbe qui souffle la forme");
      step.moves.forEach((move, index) => {
        // Games built on two rivals keep two; the gaps and the meanings, where guessing bit, take three.
        const options = move.kind === "choice" ? move.options : move.kind === "type" ? move.choices : [];
        const wide = round === "use" || (round === "discover" && atelier.skill === "vocabulary");
        if ((move.kind === "choice" || move.kind === "type") && wide && options.length < 3) at(`moves[${index}] : il faut 3 ou 4 options plausibles, pas ${options.length}`);
        if (atelier.skill === "grammar" && (move.kind === "choice" || move.kind === "type")) {
          const key = move.kind === "type" ? move.answer : move.options[move.correct];
          if (FUTURE.test(` ${key} `) && options.some((option) => option !== key && PAST.test(` ${option} `)))
            at(`moves[${index}] : une option au passé s’écarte d’un coup d’œil dans une phrase au futur ; propose une autre forme du futur`);
        }
        if (atelier.skill === "vocabulary" && !atelier.stage && round === "discover" && move.kind === "choice") {
          const rule = atelier.points.find((point) => point.id === step.point)?.rule || "";
          const key = move.options[move.correct];
          const others = move.options.filter((_, at2) => at2 !== move.correct);
          const mean = others.reduce((sum, option) => sum + option.length, 0) / Math.max(1, others.length);
          if (rule && listeningSimilarity(key, rule) > 0.6) at("le bon sens recopie la définition : reformule-le autrement que rule");
          if (others.length && key.length > mean * 1.3 && key.length - mean > 12) at("le bon sens est nettement le plus long : égalise les longueurs");
        }
      });
    }
  // A card's gap and its sentence choice share a word: if only some options show it, the gap gives
  // the choice away (the user, 11 Dec 2026: « only the sentence with supprimer is correct »).
  const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");
  for (const step of allSteps(atelier)) {
    const typed = step.moves.find((move) => move.kind === "type");
    if (!typed || typed.kind !== "type") continue;
    const core = fold(typed.answer).replace(/^(?:(?:les|la|le|une|un|des|du)\s+|l[’'])/u, "").trim();
    const stem = core.slice(0, Math.max(4, core.length - 2));
    if (stem.length < 4) continue;
    // A whole expression changes shape around its words: « tient compte sur » still shows « tenir compte de ».
    const label = atelier.skill === "vocabulary" ? atelier.points.find((point) => point.id === step.point)?.label ?? "" : "", whole = isExpression(label) ? label : "";
    step.moves.forEach((move, index) => {
      if (move.kind !== "choice" && move.kind !== "multi") return;
      const showing = move.options.filter((option) => (whole ? usesWord(option, whole) : fold(option).includes(stem))).length;
      if (showing && showing < move.options.length)
        issues.push({ id: step.id, text: `${step.id} : moves[${index}] : le trou donne « ${typed.answer} », donc seules les options qui l’emploient restent ; fais employer le mot visé par TOUTES les options, une seule bien` });
    });
  }
  if (atelier.skill === "vocabulary") {
    const answers = new Set(atelier.use.steps.flatMap((step) => step.moves.flatMap((move) => (move.kind === "type" ? [move.answer.toLocaleLowerCase("fr")] : []))));
    const extra = (atelier.use.bank || []).filter((word) => !answers.has(word.toLocaleLowerCase("fr")));
    if (extra.length < 2) issues.push({ id: "", text: "use.bank : donne 2 ou 3 vrais mots proches qui ne conviennent à aucun trou" });
  }
  return issues;
}

const FILLER = new Set("avec dans pour mais donc elle elles vous nous leur leurs cette cela ceci être avoir sont était avait fait plus tout toute tous toutes quand comme aussi très bien sans sous entre après avant pendant peut".split(" "));
const stems = (text: string) => [...new Set((text.toLocaleLowerCase("fr").match(/[\p{L}]{4,}/gu) ?? []).filter((word) => !FILLER.has(word)).map((word) => word.slice(0, 5)))];
/**
 * An explanation that only retells its sentence (the user, 21 Dec 2026: « Louise peut utiliser les
 * machines régulièrement » for « un abonnement »), or a wrong choice left without a word.
 */
export function explanationIssues(step: AtelierStep) {
  const sentence = new Set(stems(`${step.text} ${step.result}`));
  return step.moves.flatMap((move, index) => {
    const issues: string[] = [];
    // What is quoted is the clue; the rest has to bring something the sentence didn't say.
    const said = stems(move.why.replace(/[«"“][^»"”]*[»"”]/gu, " "));
    if (said.length < 2 || said.filter((word) => sentence.has(word)).length / said.length >= 0.6)
      issues.push(`${step.id} : moves[${index}].why redit la phrase sans rien expliquer (« ${move.why} ») ; donne d’abord la raison générale, puis cite l’indice`);
    if (move.kind === "choice" && move.options.some((_, item) => item !== move.correct && !move.wrong?.[item]?.trim()))
      issues.push(`${step.id} : moves[${index}].wrong : donne une note par option, dans l’ordre, "" pour la bonne`);
    return issues;
  });
}

/** What code can prove about a step. An empty list doesn't make it good: the blind solver reads it next. */
export function stepIssues(step: AtelierStep, points: { id: string }[]) {
  const issues: string[] = [];
  const at = (text: string) => issues.push(`${step.id} : ${text}`);
  if (!points.some((point) => point.id === step.point)) at(`point « ${step.point} » inconnu`);
  for (const error of sentenceErrors(step.result)) at(`result : ${error}`);
  step.moves.forEach((move, index) => {
    const name = `moves[${index}]`;
    for (const error of explanationContradictions(move.why))
      // Several answers are right there: « on peut aussi dire » is what it has to explain.
      if (move.kind !== "multi" || !/accepte/u.test(error)) at(`${name}.why : ${error}`);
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
    if (game && step.moves.map((move) => move.kind).join() !== gameOf(atelier, step).moves.join()) {
      bad.add(step.id);
      issues.push(`${step.id} : ce jeu demande les moves ${gameOf(atelier, step).moves.join(" puis ")}`);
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
  // Two sentences and a meaning that belongs to one of them: an answer that names neither can only be guessed.
  if (atelier.skill === "grammar" && !atelier.stage) {
    const pairs = atelier.discover.steps.filter((step) => step.text.trim().split(/\n+/u).length === 2);
    const words = (text: string) => new Set((text.toLocaleLowerCase("fr").match(/\p{L}+/gu) ?? []).filter((word) => word.length > 3));
    for (const step of pairs) {
      const [move] = step.moves;
      // « Quelle phrase dit qu’ils parlaient ? » over « parlaient » and « ont parlé »: matching the word is enough (24 Dec 2026).
      const [first, second] = step.text.trim().split(/\n+/u).map(words);
      const shown = [...words(move.ask)].find((word) => first.has(word) !== second.has(word));
      if (shown) {
        bad.add(step.id);
        issues.push(`${step.id} : ask reprend « ${shown} », écrit dans une seule des deux phrases, ce qui donne la réponse ; dis ce sens avec un autre verbe`);
      }
      if (move.kind !== "choice" || (move.options.join() === SENTENCE_CHOICES.join() && !/qu[’']est-ce qui change/iu.test(move.ask))) continue;
      bad.add(step.id);
      issues.push(`${step.id} : ask dit un seul sens, en mots simples : « Quelle phrase dit que … ? » ; options = exactement ${SENTENCE_CHOICES.join(" / ")}`);
    }
    const places = pairs.flatMap(({ moves: [move] }) => (move.kind === "choice" ? [move.correct] : []));
    const last = pairs.at(-1);
    if (last && places.length > 1 && new Set(places).size === 1) {
      bad.add(last.id);
      issues.push(`${last.id} : la bonne réponse est toujours au même endroit ; demande ici le sens de l’autre phrase`);
    }
  }
  // Printed above its choices, the right sentence only has to be copied (live runs, 24 Dec 2026).
  if (atelier.skill === "grammar" && (atelier.stage === "practice" || atelier.stage === "correction"))
    for (const step of atelier.discover.steps) {
      const [move] = step.moves;
      if (move.kind !== "choice") continue;
      const words = (text: string) => text.toLocaleLowerCase("fr").match(/[\p{L}\p{N}]+/gu) ?? [];
      const text = ` ${words(step.text).join(" ")} `, key = words(move.options[move.correct] ?? "");
      if (!key.some((_, at) => at + 4 <= key.length && text.includes(` ${key.slice(at, at + 4).join(" ")} `))) continue;
      bad.add(step.id);
      issues.push(`${step.id} : text contient déjà la bonne réponse ; remplace-le par deux ou trois notes brèves sans verbe conjugué`);
    }
  // The quick check asks about a word the learner must see in use; a recall never shows it first, and
  // a set that uses the words again asks how each one is built, not what it means.
  if (atelier.skill === "vocabulary")
    for (const step of atelier.discover.steps) {
      const label = atelier.points.find((point) => point.id === step.point)?.label || "", stem = wordStem(label);
      if (stem.length < 3) continue;
      const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");
      const uses = (text: string) => usesWord(text, label, 1);
      // « équipement » is not « équipe » said aloud: only the word itself, or its own endings, gives it away.
      const says = (text: string) => isExpression(label) ? plain(text).includes(stem) : (plain(text).match(/[\p{L}-]+/gu) ?? []).some((word) => word.startsWith(stem) && word.length <= stem.length + 3);
      const [move] = step.moves;
      const flag = (text: string) => {
        bad.add(step.id);
        issues.push(`${step.id} : ${text}`);
      };
      if (atelier.stage && /que veut dire/iu.test(move.ask)) flag("ne demande pas le sens du mot : l’élève l’a déjà appris");
      if (atelier.stage === "recall") {
        if (says(`${step.text} ${move.ask}`)) flag("text et ask montrent le mot à retrouver ; fais-le deviner sans l’écrire");
        if (move.kind === "choice" && !uses(move.options[move.correct] ?? "")) flag("la bonne option doit être le mot à retrouver");
      } else if (atelier.stage === "practice") {
        if (move.kind === "choice" && !move.options.every(uses)) flag("toutes les options doivent employer le mot visé, une seule bien construite");
      } else if (!uses(step.text)) flag("text doit employer le mot demandé, sans l’expliquer");
    }
  // Each game of a long set checks its own turns.
  const second = gameById(atelier.play.steps.find((step) => step.game)?.game ?? "");
  const turns = (own: boolean) => ({ ...atelier, play: { ...atelier.play, steps: atelier.play.steps.filter((step) => !step.game === own) } });
  for (const issue of [...(game?.check?.(turns(true)) || []), ...(second?.check?.(turns(false)) || [])]) {
    const id = /steps\[([^\]]+)\]/u.exec(issue)?.[1];
    if (id) bad.add(id);
    issues.push(issue);
  }
  for (const round of ["discover", "play", "use"] as const)
    if (atelier[round].steps.length < size[round]) issues.push(`${round} contient ${atelier[round].steps.length} steps, il en faut ${size[round]}`);
  for (const issue of eliminationIssues(atelier)) {
    if (issue.id) bad.add(issue.id);
    issues.push(issue.text);
  }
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
  else {
    for (const point of atelier.points)
      if (![...atelier.play.steps, ...atelier.use.steps].some((step) => step.point === point.id)) issues.push(`le mot « ${point.label} » n’est jamais travaillé`);
    // Each word once, in turn, lets the last gaps be answered by elimination (the user, 11 Dec 2026).
    const words = atelier.use.steps.map((step) => step.point);
    if (words.length >= 3 && new Set(words).size === words.length)
      issues.push("use : chaque mot ne sert qu’une fois, on peut répondre par élimination ; fais revenir au moins un mot dans un deuxième trou (réécris un step avec ce mot)");
  }
  return issues;
}
