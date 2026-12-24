// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Activity } from "./planner";
import { speakingWorkshopDeliverable, speakingWorkshopSteps } from "./speaking-task";

/**
 * Format contract (chunk 5.8). A mission is written for the whole study day,
 * but each activity of that day only accepts one kind of answer. The contract
 * is fixed when the plan is made, so a mission can never ask an activity for
 * something its format cannot take (a written note on a click-only activity).
 * Mission fit is then judged once, on the plan, and not again on every draft.
 *
 * - click: listening, reading, grammar, vocabulary. Choices, matching, tiles,
 *   ordering and classification. The learner never types or writes anything.
 * - written: the writing workshop (a message the learner types, then corrects).
 * - workshop: the speaking workshop (learn, repeat, play the scene). Nothing
 *   is recorded and nothing is scored by an AI.
 */
export type ContractFormat = "click" | "written" | "workshop";
export type FormatContract = {
  format: ContractFormat;
  accepts: string;
  forbids: string;
  /** What the day's mission asks of this activity. Click activities never
   * carry the written output task of the day. */
  missionTask: string;
  /** Fields of a generated draft replaced because they broke the contract. */
  repaired?: string[];
};

const CLICK_SKILLS = ["listening", "reading", "grammar", "vocabulary"];
export const contractFormatOf = (skill: string): ContractFormat =>
  CLICK_SKILLS.includes(skill) ? "click" : skill === "speaking" ? "workshop" : "written";

export const clickDeliverables: Record<string, string> = {
  listening: "Un quiz d’écoute corrigé : les réponses justifiées par le dialogue et les mots du jour repérés.",
  reading: "Un quiz de lecture corrigé : les réponses justifiées par le texte et les mots du jour repérés.",
  grammar: "Des formes justes choisies sans modèle et la règle reconnue dans chaque correction.",
  vocabulary: "Les mots du jour compris, distingués d’un mot proche et retrouvés sans aide.",
};
export const clickSteps: Record<string, string[]> = {
  listening: [
    "Écoutez une première fois pour la situation générale.",
    "Répondez aux questions en vous appuyant sur le dialogue.",
    "Relisez la correction de chaque erreur.",
  ],
  reading: [
    "Lisez une première fois pour la situation générale.",
    "Répondez aux questions en vous appuyant sur le texte.",
    "Relisez la correction de chaque erreur.",
  ],
  grammar: [
    "Observez la structure en contexte.",
    "Choisissez les formes justes sans modèle.",
    "Relisez l’explication de chaque erreur.",
  ],
  vocabulary: [
    "Comprenez chaque mot en contexte.",
    "Choisissez le mot juste parmi des mots proches.",
    "Retrouvez les mots sans liste visible.",
  ],
};

/** JavaScript's \b ignores accented letters, so "synthèse" and "résumé" never
 * end a word. This swaps each \b for a letter-aware boundary. */
function boundaries(re: RegExp) {
  return new RegExp(
    re.source.replace(/\\b(\(\?:)?/g, (_m, group) => (group ? "(?<!\\p{L})(?:" : "(?!\\p{L})")),
    re.flags,
  );
}
// Production the learner would have to write or compose: never in a click activity.
const PRODUCTION_VERB =
  boundaries(/\b(?:r[ée]dig\w*|[ée]cri(?:re|s|vez|vons)|compos(?:er|ez)|cr[ée]{1,2}(?:r|z|er)\b|produi(?:re|sez|s)|reformul\w*|formul(?:er|ez)|synth[ée]tis\w*|r[ée]sum(?:er|ez)\w*|lister|listez|dresser|dressez|[ée]labor\w*|noter|notez|prendre (?:des )?notes?|prenez (?:des )?notes?|prise de notes)\b/iu);
// Written products named as the deliverable or a step.
const WRITTEN_PRODUCT =
  boundaries(/\b(?:notes? de synth[èe]se|synth[èe]se|r[ée]sum[ée]s?|compte[- ]rendu|rapport|paragraphes?|messages?|mails?|courriels?|lettres?|tableaux?|fiches?|plans? (?:de|d’|d')|r[ée]cits?|conseils?|argumentaire|texte (?:de|d’|d')|(?:cinq|quatre|trois|six|huit|dix|deux|\d+) phrases?|phrases? (?:r[ée]dig|[ée]crites?|argument))\b/iu);
const SELECTION = boundaries(/\b(?:chois\w*|s[ée]lectionn(?:er|ez)|reconna[iîâ]\w*|identifi(?:er|ez)|rep[ée]r(?:er|ez)|associ(?:er|ez)|class(?:er|ez)|ordonn(?:er|ez)|remett(?:re|ez)|reli(?:er|ez|e)|coch(?:er|ez)|tri(?:er|ez))\b/iu);
const WRITTEN_ADJECTIVE = boundaries(/\b(?:par écrit|écrit(?:e|s|es)?)\b/iu);

/** What a click-only text asks the learner to write, or null when it is clean.
 * `strict` also checks written nouns (deliverables, steps, titles); guidance
 * and titles use verbs only, because they describe documents ("un message de
 * l’agence") without asking for one. */
export function writtenDemand(text: string, strict: boolean): string | null {
  const clean = text.replace(/compr[ée]hension (?:de l[’']|d[’'])?[ée]crit(?:e)?/giu, "");
  const verb = clean.match(PRODUCTION_VERB);
  if (verb) return verb[0];
  if (!strict) return null;
  const adjective = clean.match(WRITTEN_ADJECTIVE);
  if (adjective) return adjective[0];
  const noun = clean.match(WRITTEN_PRODUCT);
  if (noun && !SELECTION.test(clean)) return noun[0];
  return null;
}

const SPEAKING_FORBIDDEN =
  /enregistr|r[ée][ée]cout|deuxi[èe]me prise|seconde prise|note(?:z)? de l[’']ia|score|[ée]valu\w* par l[’']ia/iu;

/** The contract of a planned activity. */
export function formatContractFor(
  activity: Pick<Activity, "skill" | "brief">,
): FormatContract {
  const format = contractFormatOf(activity.skill);
  const task = activity.brief?.mission?.task;
  if (format === "click")
    return {
      format,
      accepts: "choix (QCM), association, remise en ordre, classement",
      forbids: "toute rédaction, note, résumé écrit, message ou réponse à saisir",
      missionTask: clickMissionTask(activity.skill, activity.brief?.dayRole),
    };
  if (format === "workshop")
    return {
      format,
      accepts: "apprendre quoi dire, répéter à voix haute, jouer la scène",
      forbids: "enregistrement, seconde écoute de soi, notation par une IA",
      missionTask: task || "Dire à l’oral ce que la situation demande.",
    };
  return {
    format,
    accepts: "un message écrit par l’élève, puis corrigé",
    forbids: "questions à choix à la place de la rédaction",
    missionTask: task || "Écrire le message que la situation demande.",
  };
}

/** What a listening or reading step asks of the learner: only what its format takes. « citer »
 * and « justifier » stay out of it. A click quiz cannot ask for a quotation, and the quality
 * reviewer reads such a demand as a contradiction (live measure of 5 Nov: 5 of the 20
 * missionFit rejections came from « en le citant »). */
export const CLICK_INPUT_TASK =
  "Comprendre le document et choisir, remettre dans l’ordre ou classer les réponses qu’il permet de retrouver ; rien à rédiger ni à saisir : la production de fin de journée vient plus tard, dans un autre exercice.";

/** The part of the day's mission a click activity serves. */
export function clickMissionTask(skill: string, dayRole?: string) {
  if (dayRole === "input" || skill === "listening" || skill === "reading")
    return CLICK_INPUT_TASK;
  return "Choisir, associer ou remettre dans l’ordre les mots et formes du jour en contexte ; rien à rédiger.";
}

/** The mission of an activity as prompts may show it: a click activity never
 * sees the day's written output task, only its own click version. Works on
 * plans saved before the contract existed. */
export function missionForPrompt<T extends Pick<Activity, "skill" | "brief">>(
  activity: T,
): T {
  const mission = activity.brief?.mission;
  if (!mission || contractFormatOf(activity.skill) !== "click") return activity;
  const { twist: _surprise, ...shown } = mission;
  return {
    ...activity,
    brief: {
      ...activity.brief!,
      mission: {
        ...shown,
        task: clickMissionTask(activity.skill, activity.brief!.dayRole),
      },
    },
  };
}

/** Violations of the contract in a planned activity's text fields. */
export function contractViolations(
  activity: Pick<Activity, "skill" | "title" | "guidance" | "steps" | "deliverable" | "brief">,
): string[] {
  const format = contractFormatOf(activity.skill);
  const found: string[] = [];
  if (activity.brief?.dayRole === "simulation-feedback") return found;
  if (format === "click") {
    if (activity.deliverable && writtenDemand(activity.deliverable, true))
      found.push("deliverable");
    if ((activity.steps || []).some((step) => writtenDemand(step, true)))
      found.push("steps");
    if (activity.guidance && writtenDemand(activity.guidance, false))
      found.push("guidance");
    if (writtenDemand(activity.title || "", false)) found.push("title");
  } else if (format === "workshop") {
    const text = [activity.deliverable, ...(activity.steps || [])].join(" ");
    if (SPEAKING_FORBIDDEN.test(text)) found.push("steps");
  }
  return found;
}

/** Replace the fields of an AI-written assignment that break the contract with
 * the engine's own format-true ones. Never asks the AI again. */
export function enforceContract<
  T extends { skill: string; title: string; guidance: string; steps: string[]; deliverable: string },
>(item: T, slot: Partial<Activity> | undefined): { item: T; repaired: string[] } {
  const format = contractFormatOf(item.skill);
  const violations = contractViolations({ ...item, brief: slot?.brief });
  if (!violations.length) return { item, repaired: [] };
  const next = { ...item };
  const clean = (value: string | undefined, strict: boolean) =>
    !!value && !writtenDemand(value, strict);
  if (format === "workshop") {
    next.steps = [...speakingWorkshopSteps];
    next.deliverable = speakingWorkshopDeliverable;
    return { item: next, repaired: violations };
  }
  if (violations.includes("deliverable"))
    next.deliverable =
      slot?.deliverable && slot.deliverable.length >= 20 && clean(slot.deliverable, true)
        ? slot.deliverable
        : clickDeliverables[item.skill];
  if (violations.includes("steps"))
    next.steps =
      slot?.steps && slot.steps.length >= 3 && slot.steps.every((s) => clean(s, true))
        ? slot.steps
        : clickSteps[item.skill];
  if (violations.includes("title"))
    next.title = slot?.title && clean(slot.title, false) ? slot.title : next.title.replace(PRODUCTION_VERB, "Comprendre");
  if (violations.includes("guidance")) {
    const sentences = item.guidance.match(/[^.!?]+[.!?]*\s*/gu) || [item.guidance];
    const kept = sentences.filter((s) => !writtenDemand(s, false)).join("").trim();
    next.guidance =
      kept.length >= 60
        ? kept
        : slot?.guidance && slot.guidance.length >= 60 && clean(slot.guidance, false)
          ? slot.guidance
          : kept.length >= 60
            ? kept
            : `${kept} Répondez aux questions en choisissant, en associant ou en remettant dans l’ordre.`.trim();
  }
  return { item: next, repaired: violations };
}
