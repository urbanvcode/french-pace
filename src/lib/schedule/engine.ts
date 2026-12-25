// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { speakingWorkshopDeliverable, speakingWorkshopSteps } from "./speaking-task";
import { duration as examDuration } from "../competency-exam";
import { publicExam } from "../reading-exam";
import { GRAMMAR_TOPICS } from "../grammar-topics";

import { addDays, dateOrdinal, type Activity } from "./planner";

import { vocabularyDraftFor, vocabularyLaunchLink } from "./vocabulary-draft";

import {
  plannerSpeakingTask,
  plannerWritingTask,
  grammarLaunchLink,
} from "./lesson-draft";
import { examTaskFor, missionFromBank, purposeFor, type Mission, type MissionPurpose } from "./missions";
import { storyMission, wordKey, type DayStory } from "./day-story";
import { GRAMMAR_PATH, RECOGNISE_ONLY, stepsOf } from "./grammar-path";
import { contractViolations, enforceContract, formatContractFor, missionForPrompt } from "./format-contract";

export const competencies = [
  "listening",
  "reading",
  "grammar",
  "vocabulary",
  "speaking",
  "writing",
] as const;

export type Competency = (typeof competencies)[number];

export type LearningStage =
  | "discovery"
  | "recognition"
  | "application"
  | "correction"
  | "recall"
  | "simulation";

export const stageLabels: Record<LearningStage, string> = {
  discovery: "Découverte",
  recognition: "Repérage",
  application: "Mise en pratique",
  correction: "Correction",
  recall: "De mémoire",
  simulation: "Simulation chronométrée",
};

const levels = ["A1", "A2", "B1", "B2", "C1", "C2"];

const lexicalSets = [
  "un contrat, un entretien, une compétence, un salaire, postuler, se former, négocier, recruter, les horaires, une mission, la reconversion, une équipe",
  "un trajet, les émissions, une piste cyclable, le covoiturage, recycler, préserver, réduire, économiser, durable, renouvelable, les déchets, la biodiversité",
  "une exposition, un spectacle, le patrimoine, un billet, réserver, découvrir, apprécier, interpréter, une œuvre, un festival, la francophonie, une séance",
  "un bail, un loyer, les charges, une caution, déménager, louer, réparer, aménager, un voisin, une résidence, un quartier, le propriétaire",
  "un rendez-vous, les soins, la prévention, une ordonnance, consulter, se reposer, équilibrer, soigner, une habitude, une portion, le bien-être, une allergie",
  "une source, les données, un réseau, un mot de passe, vérifier, publier, protéger, télécharger, fiable, connecté, la désinformation, la confidentialité",
  "une facture, une garantie, un remboursement, une commande, réclamer, comparer, échanger, livrer, le prix, un achat, une remise, le service client",
  "une association, le bénévolat, l'entraide, un engagement, soutenir, participer, partager, accueillir, solidaire, accessible, une collecte, les droits",
].map((row) => row.split(", "));
const themes = [
  "Travail et formation",
  "Mobilité et environnement",
  "Culture et loisirs",
  "Vie quotidienne et logement",
  "Santé et alimentation",
  "Technologies et médias",
  "Consommation et services",
  "Solidarité et vie citoyenne",
];

// Second pass through a theme introduces new, more demanding words rather than
// re-teaching the first set (the first set is then only reviewed).
const advancedLexicalSets = [
  "une candidature, un préavis, une promotion, la formation continue, déléguer, encadrer, démissionner, s'adapter, polyvalent, un objectif, la charge de travail, un bilan",
  "la pollution, un aménagement, la circulation, un transport en commun, limiter, encourager, sensibiliser, privilégier, polluant, écologique, une mesure, le réchauffement",
  "une représentation, un musée, une critique, un abonnement, assister, accueillir, valoriser, se divertir, culturel, gratuit, une tradition, le public",
  "un état des lieux, un locataire, un immeuble, des travaux, résilier, signaler, entretenir, partager, insalubre, meublé, une colocation, un dépôt de garantie",
  "un dépistage, une mutuelle, un traitement, un régime, prévenir, diminuer, consommer, rembourser, équilibré, nocif, un symptôme, la sédentarité",
  "un abonnement, une application, un écran, une rumeur, partager, signaler, sauvegarder, pirater, numérique, addictif, un algorithme, la vie privée",
  "un litige, une réclamation, un devis, une facture détaillée, contester, résilier, négocier, rembourser, défectueux, abusif, un délai, un avoir",
  "un bénévole, une pétition, un don, l'inclusion, s'engager, militer, sensibiliser, collecter, citoyen, associatif, une manifestation, l'égalité",
].map((row) => row.split(", "));

export type EngineConfig = {
  currentLevel: string;
  targetLevel: string;
  currentSubLevel?: "start" | "mid" | "full";
  targetSubLevel?: "start" | "mid" | "full";
  track: "learning" | "exam";
  examType?: string;
  priorityFocus?: string;
  thematicFocus?: string[];
  idPrefix?: string;
  /** Days already written, by date. The others get a situation of the bank until their turn comes. */
  stories?: Record<string, DayStory>;
  /** Study days done in earlier programmes: the themes go on from there. */
  earlierSessions?: number;
  /** A full mock exam in place of a day's work. Off: the learner wants activities, and exams only suggested. */
  simulations?: boolean;
  /** Hears what each day is before it is planned. */
  onFrame?: (frame: DayFrame, state: EngineState) => void;
};

export type EngineState = {
  counts: Record<string, number>;
  introductions: Map<
    string,
    {
      id: string;
      date: string;
      level: string;
      skill: Competency;
      title: string;
      focusItems: string[];
    }
  >;
  reviews: { concept: string; due: string; interval: number }[];
  slot: number;
  lastSessions: Record<string, number>;
  /** How many steps of each grammar topic are done, latest topic last. */
  ladders: Map<string, number>;
  /** Every word taught as new so far, whatever the programme. */
  words: Set<string>;
  /** How often each day's subject came. */
  missions: Map<string, number>;
};
/** What the engine has decided about a day, for whoever writes it. */
export type DayFrame = {
  date: string;
  theme: string;
  purpose: MissionPurpose;
  inputSkill: "reading" | "listening";
  outputSkill: "writing" | "speaking";
  level: string;
  exam?: "tcf" | "tef";
  task?: string;
  minutes: number;
  /** The points this day may work on, those begun first, and how many days each still needs. */
  grammar: { id: string; title: string; left: number; begun: boolean }[];
};

export type DayRole =
  | "review"
  | "input"
  | "vocabulary"
  | "grammar"
  | "output"
  | "exit"
  | "simulation"
  | "simulation-feedback";

/**
 * The teaching contract for one activity. Activities that share a threadId form
 * one study day: later steps build on the earlier activities they cite.
 */
export type ActivityBrief = {
  version: "brief-v1";
  threadId: string;
  dayRole: DayRole;
  theme: string;
  mission?: Mission;
  targets: { words: string[]; grammarTopicId?: string; grammarTitle?: string };
  operation: "recognise" | "discover" | "retrieve" | "apply" | "produce" | "correct";
  /** Earlier activities of the day whose content this one must reuse. */
  sourceActivityIds: string[];
  successEvidence: string;
  reviewOf?: {
    conceptId: string;
    sourceId: string;
    introducedOn: string;
    daysSince: number;
  }[];
};

export function engineState(): EngineState {
  return {
    counts: {},
    introductions: new Map(),
    reviews: [],
    slot: 0,
    lastSessions: {},
    ladders: new Map(),
    words: new Set(),
    missions: new Map(),
  };
}

/** One more step on a grammar topic, which becomes the latest. */
function climb(state: EngineState, topicId: string) {
  const step = (state.ladders.get(topicId) ?? 0) + 1;
  state.ladders.delete(topicId);
  state.ladders.set(topicId, step);
}

export function seedHistory(
  state: EngineState,
  date: string,
  activities: Activity[],
  session = 0,
) {
  const topic = activities.find((a) => a.brief?.mission)?.brief?.mission?.topic;
  if (topic) state.missions.set(topic, (state.missions.get(topic) ?? 0) + 1);
  for (const a of activities) {
    const skill = a.skill === "immersion" ? "listening" : a.skill;

    state.counts[skill] = (state.counts[skill] || 0) + 1;

    state.slot++;
    state.lastSessions[skill] = session;

    const concept =
      a.conceptId ||
      a.grammarTopicId ||
      (skill === "grammar"
        ? GRAMMAR_TOPICS.find(
            (t) => a.appLink?.includes(`topic=${t.id}`) || a.title === t.title,
          )?.id
        : undefined);

    if (concept && !state.introductions.has(concept)) {
      state.introductions.set(concept, {
        id: a.id,
        date,
        level: a.cefrLevel || "B1",
        skill: skill as Competency,
        title: a.title,
        focusItems: a.focusItems || [],
      });

      // A tense one only meets in books is recognised once, never drilled again.
      if (!RECOGNISE_ONLY.includes(concept)) for (const interval of [2, 7, 21])
        state.reviews.push({ concept, due: addDays(date, interval), interval });
    }

    if (a.brief?.dayRole === "grammar" && a.grammarTopicId) climb(state, a.grammarTopicId);
    if (skill === "vocabulary" && a.learningStage !== "recall") for (const word of a.focusItems || []) state.words.add(wordKey(word));

    // A consolidated review covers every due interval of each concept it lists.
    for (const item of a.brief?.reviewOf || [])
      state.reviews = state.reviews.filter(
        (r) => !(r.concept === item.conceptId && r.due <= date),
      );

    if (a.reviewSourceId)
      state.reviews = state.reviews.filter(
        (r) =>
          !(
            state.introductions.get(r.concept)?.id === a.reviewSourceId &&
            r.interval === a.reviewInterval
          ),
      );
  }
}

export function activityDurations(budget: number, review: boolean): number[] {
  if (budget < 20) return [budget];

  const reviewMinutes = review
    ? Math.min(15, Math.max(5, Math.floor(budget * 0.2)))
    : 0;

  const remaining = budget - reviewMinutes;

  const count = Math.max(
    budget <= 40 && !review ? 2 : 1,
    Math.ceil(remaining / (review ? 35 : 32)),
  );

  const base = Math.floor(remaining / count);

  return [
    ...(reviewMinutes ? [reviewMinutes] : []),
    ...Array.from(
      { length: count },
      (_, i) => base + (i < remaining % count ? 1 : 0),
    ),
  ];
}

export function levelAt(config: EngineConfig, progress: number) {
  const from = levels.indexOf(config.currentLevel),
    to = levels.indexOf(config.targetLevel);

  const start =
    from +
    (config.currentSubLevel === "start"
      ? 0
      : config.currentSubLevel === "full"
        ? 0.85
        : 0.4);
  const finish =
    to +
    (config.targetSubLevel === "start"
      ? 0.15
      : config.targetSubLevel === "mid"
        ? 0.5
        : 0.99);
  return levels[
    Math.min(
      to,
      Math.floor(start + Math.max(0, Math.min(1, progress)) * (finish - start)),
    )
  ];
}

type ThreadRole = Exclude<DayRole, "review" | "simulation" | "simulation-feedback">;

const roleWeights: Record<ThreadRole, number> = {
  input: 26,
  vocabulary: 14,
  grammar: 17,
  output: 33,
  exit: 10,
};

/** Alternate two options; a preferred option takes two of every three turns. */
function alternate<T>(index: number, a: T, b: T, prefer?: T) {
  if (prefer === a) return index % 3 === 2 ? b : a;
  if (prefer === b) return index % 3 === 2 ? a : b;
  return index % 2 ? b : a;
}

/**
 * Which steps of the day's thread fit the budget. Small budgets spread one
 * thread over consecutive days so every skill still recurs within a week.
 */
function threadRoles(budget: number, session: number): ThreadRole[] {
  if (budget < 20)
    return [(["input", "vocabulary", "grammar", "output", "input", "output"] as const)[session % 6]];
  if (budget < 45) return session % 2 ? ["grammar", "output"] : ["input", "vocabulary"];
  if (budget < 90) return ["input", session % 2 ? "grammar" : "vocabulary", "output"];
  if (budget < 150) return ["input", "vocabulary", "grammar", "output"];
  return ["input", "vocabulary", "grammar", "output", "exit"];
}

/** Proportional split, capped so no ordinary block runs past an hour. */
function splitMinutes(total: number, weights: number[], cap = 60) {
  const out = splitExact(total, weights);
  for (let guard = 0; guard < 20 && out.some((v) => v > cap); guard++) {
    const over = out.findIndex((v) => v > cap);
    const spare = out[over] - cap;
    out[over] = cap;
    const open = out.map((v, i) => (v < cap ? i : -1)).filter((i) => i >= 0);
    if (!open.length) {
      out[over] += spare;
      break;
    }
    const add = splitExact(spare, open.map((i) => weights[i]), 0);
    open.forEach((i, k) => (out[i] += add[k]));
  }
  return out;
}

function splitExact(total: number, weights: number[], min = 1) {
  const sum = weights.reduce((n, w) => n + w, 0);
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map((v) => Math.max(min, Math.floor(v)));
  let rest = total - out.reduce((n, v) => n + v, 0);
  const order = raw
    .map((v, i) => [v - Math.floor(v), i] as const)
    .sort((x, y) => y[0] - x[0]);
  for (let k = 0; rest > 0; k = (k + 1) % out.length, rest--) out[order[k][1]]++;
  for (let k = out.length - 1; rest < 0 && out.some((v) => v > min); k = (k - 1 + out.length) % out.length)
    if (out[k] > min) {
      out[k]--;
      rest++;
    }
  return out;
}

/**
 * Listening content varies across the week instead of always being a dialogue:
 * debate days get an opinion piece and information days alternate an explainer
 * and a dialogue. News is left to on-demand listening: a real story cannot
 * carry the day's situation and words.
 * The listening goal follows the mission's communicative act.
 */
function listeningPlan(mission: Mission, session: number) {
  const listeningDay = Math.floor(session / 2);
  // Personal requests and stories stay conversations.
  const listeningPresentation = mission.document
    ? mission.document.kind === "avis à une voix" ? ("argument" as const) : ("dialogue" as const)
    : mission.purpose === "argue"
      ? ("argument" as const)
      : mission.purpose === "inform" && listeningDay % 2
          ? ("explainer" as const)
          : ("dialogue" as const);
  const listeningType = (
    {
      request: "details",
      inform: "announcement",
      recount: "chronology",
      argue: "comparison",
    } as const
  )[mission.purpose];
  return { listeningPresentation, listeningType };
}

/** The same mission document, described for the skill that receives it. */
function inputDocument(mission: Mission, skill: "reading" | "listening") {
  if (mission.document) return mission.input.replace(/\.$/u, "");
  if (skill === "listening")
    return mission.input
      .replace(/^deux courts textes, l’un pour et l’autre contre/u, "une discussion où une personne est pour et l’autre contre")
      .replace(/^deux courts textes qui (\S+)/u, "une discussion entre deux personnes qui $1")
      .replace(/^(l’annonce|la page|le message|les conditions)/u, "une personne qui présente à voix haute $1");
  return mission.input.replace(/^un (dialogue|échange)/u, "la transcription écrite d’un $1");
}

/** « le 29 octobre », « le 29 et le 30 octobre », « entre le 3 et le 9 novembre »: a date as one says it. */
function seenOn(dates: string[]) {
  const [first, last] = [[...dates].sort()[0], [...dates].sort().at(-1)!];
  const day = (key: string, month = true) => {
    const at = new Date(`${key}T12:00:00Z`), number = at.getUTCDate();
    return `le ${number === 1 ? "1er" : number}${month ? ` ${new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" }).format(at)}` : ""}`;
  };
  if (first === last) return day(first);
  return `${new Set(dates).size > 2 ? "entre " : ""}${day(first, first.slice(0, 7) !== last.slice(0, 7))} et ${day(last)}`;
}

function daysBetween(from: string, to: string) {
  return dateOrdinal(to) - dateOrdinal(from);
}

function themeIndexFor(config: EngineConfig, session: number) {
  const list = config.thematicFocus?.length ? config.thematicFocus : themes;
  const block = Math.floor((session + (config.earlierSessions ?? 0)) / 5);
  return { theme: list[block % list.length], cycle: Math.floor(block / list.length), list };
}

/** Word set for the day: the next unintroduced set of this theme, or a consolidation. */
function vocabularyFor(
  state: EngineState,
  theme: string,
  cycle: number,
  session: number,
) {
  const row = themes.indexOf(theme);
  const banks = [
    { prefix: "", sets: lexicalSets[(row < 0 ? Math.floor(session / 5) : row) % lexicalSets.length] },
    { prefix: "b", sets: advancedLexicalSets[(row < 0 ? Math.floor(session / 5) : row) % advancedLexicalSets.length] },
  ];
  const bank = banks[Math.min(cycle, banks.length - 1)];
  for (let k = 0; k < 4; k++) {
    const conceptId = `lexicon-${theme}-${bank.prefix}${k}`;
    const words = bank.sets.slice(k * 3, k * 3 + 3);
    // Three words nobody has taught yet, in this programme or an earlier one.
    if (!state.introductions.has(conceptId) && !words.some((word) => state.words.has(wordKey(word))))
      return { conceptId, words, fresh: true };
  }
  // All sets met: consolidate six words, rotating through every word of the
  // theme so later passes revisit different words instead of the same six.
  const pool = banks.flatMap((b) => b.sets);
  const offset = (session * 6) % pool.length;
  const words = Array.from({ length: 6 }, (_, i) => pool[(offset + i) % pool.length]);
  return { conceptId: `lexicon-${theme}-${bank.prefix}3`, words, fresh: false };
}

/** Steps done on a topic. One met before steps were counted is known: it only comes back in reviews. */
export const grammarSteps = (state: EngineState, topicId: string) => state.ladders.get(topicId) ?? (state.introductions.has(topicId) ? stepsOf(topicId) : 0);

/** The topics a day may work on: those begun first, then the next ones of the path. */
export function grammarChoices(state: EngineState, config: EngineConfig, level: string, fresh = 4) {
  const within = GRAMMAR_PATH.filter((t) => levels.indexOf(t.level) >= levels.indexOf(config.currentLevel) && levels.indexOf(t.level) <= levels.indexOf(level));
  const begun = [...state.ladders].filter(([id, step]) => step < stepsOf(id)).flatMap(([id]) => GRAMMAR_PATH.find((t) => t.id === id) ?? []);
  return [...begun, ...within.filter((t) => !grammarSteps(state, t.id)).slice(0, fresh)];
}

function grammarFor(state: EngineState, config: EngineConfig, level: string, wanted?: string) {
  const chosen = wanted ? GRAMMAR_PATH.find((t) => t.id === wanted) : undefined;
  if (chosen && grammarSteps(state, chosen.id) < stepsOf(chosen.id)) return { topic: chosen, step: grammarSteps(state, chosen.id) };
  const next = grammarChoices(state, config, level)[0];
  if (next) return { topic: next, step: grammarSteps(state, next.id) };
  // Everything has been met: the topics take turns, in practice only.
  const within = GRAMMAR_PATH.filter((t) => levels.indexOf(t.level) >= levels.indexOf(config.currentLevel) && levels.indexOf(t.level) <= levels.indexOf(level) && stepsOf(t.id) > 1);
  return { topic: within[(state.counts.grammar || 0) % Math.max(1, within.length)] || GRAMMAR_TOPICS[0], step: 1 + ((state.counts.grammar || 0) % 2) };
}

/** What the engine decides about a day before anyone writes it. */
export function dayShape(config: EngineConfig, session: number, progress: number, budget: number) {
  const priority = config.priorityFocus === "oral" ? "speaking" : config.priorityFocus;
  const turn = budget < 45 ? Math.floor(session / 2) : session;
  const inputSkill = alternate(turn, "reading" as const, "listening" as const, priority === "listening" || priority === "speaking" ? "listening" : priority === "reading" ? "reading" : undefined);
  const outputSkill = alternate(turn, "writing" as const, "speaking" as const, priority === "speaking" ? "speaking" : priority === "writing" ? "writing" : undefined);
  const { theme, cycle } = themeIndexFor(config, session), purpose = purposeFor(outputSkill, Math.floor((session + (config.earlierSessions ?? 0)) / 2));
  const exam = config.track === "exam" && ["tcf", "tef"].includes(config.examType || "") ? (config.examType as "tcf" | "tef") : undefined;
  return { theme, cycle, purpose, inputSkill, outputSkill, level: levelAt(config, progress), exam, task: examTaskFor(exam || "general", outputSkill, purpose) };
}

export function planSession(
  config: EngineConfig,
  state: EngineState,
  date: string,
  budget: number,
  progress: number,
  session: number,
  idOffset = 0,
): Activity[] {
  const shape = dayShape(config, session, progress, budget);
  const { theme, cycle, purpose, inputSkill, outputSkill, level, exam } = shape;
  config.onFrame?.({ ...shape, date, minutes: budget, grammar: grammarChoices(state, config, level, 6).map(({ id, title }) => ({ id, title, left: stepsOf(id) - grammarSteps(state, id), begun: grammarSteps(state, id) > 0 })) }, state);
  const story = config.stories?.[date];
  const mission = story ? storyMission(story, purpose) : missionFromBank(theme, purpose, session + cycle, state.missions);
  state.missions.set(mission.topic, (state.missions.get(mission.topic) ?? 0) + 1);
  const examLabel = exam || "general";
  const priority =
    config.priorityFocus === "oral" ? "speaking" : config.priorityFocus;
  let index = 0;
  const nextId = () => `${config.idPrefix || "v4"}-${date}-${idOffset + ++index}`;
  const activities: Activity[] = [];

  // ---- Due reviews: consolidated, capped, and labelled with real elapsed time.
  state.reviews.sort((a, b) => a.due.localeCompare(b.due));
  const dueConcepts = [
    ...new Set(state.reviews.filter((r) => r.due <= date).map((r) => r.concept)),
  ].filter((c) => state.introductions.has(c));
  // Reviews never push a short day into a different thread pattern.
  const reviewSlots = budget >= 90 ? 2 : budget >= 60 ? 1 : 0;
  const reviewGroups: { skill: "vocabulary" | "grammar"; concepts: string[] }[] = [];
  // Long days end with a check-up; due words join it instead of adding a block.
  const exitAbsorbsWords = budget - 10 >= 150;
  const vocabDue = dueConcepts.filter((c) => state.introductions.get(c)!.skill === "vocabulary").slice(0, exitAbsorbsWords ? 2 : 3);
  const grammarDue = dueConcepts.filter((c) => state.introductions.get(c)!.skill === "grammar").slice(0, 1);
  const exitReview = exitAbsorbsWords
    ? vocabDue.map((c) => ({ conceptId: c, ...state.introductions.get(c)! }))
    : [];
  const oldest = (cs: string[]) => cs.length ? state.introductions.get(cs[0])!.date : "9999";
  for (const group of [
    { skill: "vocabulary" as const, concepts: exitAbsorbsWords ? [] : vocabDue },
    { skill: "grammar" as const, concepts: grammarDue },
  ].filter((g) => g.concepts.length).sort((a, b) => oldest(a.concepts).localeCompare(oldest(b.concepts))))
    if (reviewGroups.length < reviewSlots) reviewGroups.push(group);
  const reviewMinutes = reviewGroups.map((g) => (g.skill === "vocabulary" && g.concepts.length === 3 ? 12 : 10));
  let remaining = budget - reviewMinutes.reduce((n, v) => n + v, 0);

  for (const [k, group] of reviewGroups.entries()) {
    const sources = group.concepts.map((c) => ({ conceptId: c, ...state.introductions.get(c)! }));
    const first = sources[0];
    const words = group.skill === "vocabulary" ? sources.flatMap((s) => s.focusItems) : [];
    const topic = group.skill === "grammar" ? GRAMMAR_TOPICS.find((t) => t.id === first.conceptId) : undefined;
    const ages = sources.map((s) => daysBetween(s.date, date));
    const subject = topic ? topic.title : `${words.slice(0, 3).join(", ")}${words.length > 3 ? "…" : ""}`, seen = seenOn(sources.map((s) => s.date));
    const nominal = state.reviews.find((r) => r.concept === first.conceptId && r.due <= date);
    const id = nextId();
    const guidance = topic
      ? `Vous avez travaillé ce point ${seen}. Voyons ce qu’il en reste, sans vos notes : choisissez la forme qui convient, puis repérez la phrase qui ne va pas.`
      : `Vous avez appris ces mots ${seen}. Retrouvez-les sans vos notes, chacun dans une petite situation.`;
    activities.push({
      id,
      skill: group.skill,
      title: subject,
      minutes: reviewMinutes[k],
      guidance,
      objective: `Vous ${topic ? "l’avez vu" : "les avez vus"} ${seen}`,
      conceptId: first.conceptId,
      grammarTopicId: topic?.id,
      learningStage: "recall",
      practiceFormat: "recall",
      reviewSourceId: first.id,
      reviewInterval: nominal?.interval,
      cefrLevel: first.level,
      category: "review",
      focusItems: topic ? [topic.concept] : words,
      steps: [
        "Répondez sans rien relire avant.",
        "Voyez ce qui vous est resté.",
        "Revoyez ce qui vous a échappé.",
      ],
      deliverable: "Vous savez ce qui vous est resté, et ce qu’il faut revoir.",
      checked: false,
      appLink: null,
      appLinkLabel: topic ? "Ouvrir cette notion" : "Préparer cette activité",
      brief: {
        version: "brief-v1",
        threadId: date,
        dayRole: "review",
        theme,
        targets: { words, grammarTopicId: topic?.id, grammarTitle: topic?.title },
        operation: "retrieve",
        sourceActivityIds: sources.map((s) => s.id),
        successEvidence: "Chaque élément est retrouvé sans indice ni liste visible.",
        reviewOf: sources.map((s, i) => ({ conceptId: s.conceptId, sourceId: s.id, introducedOn: s.date, daysSince: ages[i] })),
      },
    });
    state.reviews = state.reviews.filter((r) => !(group.concepts.includes(r.concept) && r.due <= date));
  }

  // ---- Exam simulation days keep the full timed section and its debrief.
  const simulationSkill = (["listening", "writing", "speaking", "reading"] as const)[Math.floor(session / 5) % 4];
  const simulationMinutes = exam
    ? simulationSkill === "reading"
      ? publicExam("", { exam, scope: "full", focus: "everyday", level: level as "B1", theme: "", instructions: "" }, []).durationSeconds / 60
      : examDuration({ exam, skill: simulationSkill, scope: "full", level: level as "B1", theme: "", instructions: "" }) / 60
    : 0;
  const simulate = !!config.simulations && !!exam && progress >= 0.65 && session % 5 === 4 && remaining >= simulationMinutes + 30;

  const vocab = story ? { conceptId: `lexicon-day-${date}`, words: story.words, fresh: true } : vocabularyFor(state, theme, cycle, session);
  const grammar = grammarFor(state, config, level, story?.grammarTopicId);
  const words = vocab.words;
  const topic = grammar.topic;
  const grammarStage = (["discovery", "application", "correction"] as const)[grammar.step];

  let roles: ThreadRole[] = threadRoles(remaining, session);
  if (simulate) {
    // The simulation is the day's input/output; the rest of the day is language work.
    const rest = remaining - simulationMinutes - 10;
    // A short section (an oral is 12 minutes) leaves room for the exit check,
    // so no language block has to stretch past an hour.
    roles =
      rest > 180
        ? ["vocabulary", "grammar", "output", "exit"]
        : rest >= 70
          ? ["vocabulary", "grammar", "output"]
          : rest >= 40
            ? ["vocabulary", "output"]
            : ["output"];
  }
  const weights = roles.map((r) =>
    r === priority || (r === "output" && priority === outputSkill) || (r === "input" && priority === inputSkill)
      ? roleWeights[r] * 1.4
      : roleWeights[r],
  );
  if (simulate) {
    const id = nextId();
    activities.push(simulationActivity(id, simulationSkill, simulationMinutes, level, exam!, theme, date));
    const feedbackId = nextId();
    activities.push({
      id: feedbackId,
      skill: simulationSkill,
      title: "Analyser les erreurs de la simulation",
      minutes: 10,
      guidance: `Analyse du ${date} : reprenez la simulation de ${simulationSkill === "reading" ? "compréhension écrite" : simulationSkill === "listening" ? "compréhension orale" : simulationSkill === "writing" ? "production écrite" : "production orale"} que vous venez de faire : classez trois erreurs (sens, construction ou méthode), expliquez la correction de chacune et retenez ce que vous ferez autrement à la prochaine épreuve.`,
      objective: "Analyser la simulation",
      learningStage: "correction",
      practiceFormat: "focused",
      cefrLevel: level,
      // Not a fresh scheduled quiz: the debrief works on the simulation just taken.
      category: "simulation",
      focusItems: [theme],
      steps: ["Relisez vos réponses.", "Classez trois erreurs.", "Relisez la correction de chacune."],
      deliverable: "Trois erreurs classées et corrigées.",
      checked: false,
      appLink: `/${simulationSkill}`,
      appLinkLabel: "Préparer cette activité",
      brief: { version: "brief-v1", threadId: date, dayRole: "simulation-feedback", theme, targets: { words: [] }, operation: "correct", sourceActivityIds: [id], successEvidence: "Trois erreurs de la simulation corrigées et expliquées." },
    });
    remaining -= simulationMinutes + 10;
  }
  const minutes = remaining > 0 ? splitMinutes(remaining, weights) : [];

  const ids: Partial<Record<ThreadRole, string>> = {};
  roles.forEach((role, k) => {
    const id = nextId();
    ids[role] = id;
    const sources = (["input", "vocabulary", "grammar", "output"] as const)
      .filter((r) => r !== role && ids[r] && roles.indexOf(r) < k)
      .map((r) => ids[r]!);
    const base = { id, minutes: minutes[k], cefrLevel: level, checked: false } as const;
    const targetWords = { words, grammarTopicId: topic.id, grammarTitle: topic.title };
    if (role === "input") {
      const reading = inputSkill === "reading";
      const listening = reading ? null : listeningPlan(mission, session);
      const document =
        !mission.document && listening && listening.listeningPresentation !== "dialogue"
          ? `${{ news: "un court bulletin d’information à une voix", explainer: "une explication à une voix", argument: "une prise de position à une voix" }[listening.listeningPresentation]} sur le thème « ${mission.topic} »`
          : inputDocument(mission, inputSkill);
      const guidance = story
? `${story.document.who.replace(/[.\s]+$/u, "")}. ${reading ? "Lisez" : "Écoutez"} bien : un détail change tout, et il vous servira en fin de journée.`
        : `${reading ? "Vous allez lire" : "Vous allez entendre"} ${document}. ${reading ? "Lisez" : "Écoutez"} pour comprendre ce qui se passe : vous en aurez besoin en fin de journée.`;
      activities.push({
        ...base,
        skill: inputSkill,
        title: story?.titles?.input || mission.topic,
        guidance,
        objective: reading ? "Comprendre ce que des gens s’écrivent" : "Comprendre ce que des gens se disent",
        learningStage: "recognition",
        practiceFormat: "focused",
        category: inputSkill,
        focusItems: words,
        steps: [
          reading ? "Lisez une première fois sans vous arrêter aux mots inconnus." : "Écoutez une première fois sans lire.",
          reading ? "Répondez aux questions, le texte sous les yeux." : "Répondez aux questions et réécoutez autant que vous voulez.",
          "Regardez pourquoi une réponse ne convenait pas.",
        ],
        deliverable: "Vous savez ce qui s’est passé, et pourquoi.",
        appLink: `/${inputSkill}`,
        appLinkLabel: "Préparer cette activité",
        // Two documents only when the mission compares positions; otherwise one genre-true text.
        ...(reading ? { readingPassageCount: mission.document?.kind === "deux avis" || /^deux courts textes/u.test(mission.input) ? (2 as const) : (1 as const) } : {}),
        ...(listening || {}),
        lessonDraft: {
          skill: inputSkill,
          theme,
          instructions: guidance,
          level,
          exam: examLabel,
          readingFormat: "passage",
          readingScope: "short",
          readingFocus: (["everyday", "professional", "press"] as const)[session % 3],
          listeningScope: "short",
          examFormat: false,
        },
        // On one-voice days the mission's document is that one-voice piece, so plan and format agree.
        brief: { version: "brief-v1", threadId: date, dayRole: "input", theme, mission: { ...mission, input: document }, targets: targetWords, operation: "recognise", sourceActivityIds: [], successEvidence: "Les réponses sont justifiées par le document et les mots du jour sont repérés." },
      });
    } else if (role === "vocabulary") {
      const stage = vocab.fresh ? "discovery" : "application";
      const guidance = vocab.fresh
        ? "Voici de quoi parler de cette histoire. Découvrez ces mots et ces expressions en situation, puis retrouvez-les sans les voir."
        : "Vous avez déjà rencontré ces mots. Servez-vous-en dans de nouvelles situations, puis retrouvez-les sans les voir.";
      const a: Activity = {
        ...base,
        skill: "vocabulary",
        title: story?.titles?.vocabulary || words.join(", "),
        guidance,
        objective: vocab.fresh ? "Les mots qu’il vous faudra" : "Des mots que vous connaissez déjà un peu",
        conceptId: vocab.conceptId,
        learningStage: stage,
        practiceFormat: "focused",
        category: "vocabulary",
        focusItems: words,
        steps: ["Voyez chaque expression dans une vraie phrase.", "Jouez avec elles dans une petite histoire.", "Retrouvez-les sans les voir."],
        deliverable: "Vous comprenez ces expressions et elles vous viennent toutes seules.",
        appLink: null,
        appLinkLabel: "Préparer cette activité",
        brief: { version: "brief-v1", threadId: date, dayRole: "vocabulary", theme, mission, targets: targetWords, operation: vocab.fresh ? "discover" : "retrieve", sourceActivityIds: sources, successEvidence: "Les mots sont retrouvés sans liste visible et employés dans le bon contexte." },
      };
      a.vocabularyDraft = vocabularyDraftFor({ ...a, vocabularyDraft: { theme, focus: "balanced", count: words.length } });
      a.appLink = vocabularyLaunchLink(a);
      activities.push(a);
      for (const word of words) state.words.add(wordKey(word));
      if (vocab.fresh) {
        state.introductions.set(vocab.conceptId, { id, date, level, skill: "vocabulary", title: `${theme} : ${words.join(", ")}`, focusItems: words });
        for (const interval of [2, 7, 21]) state.reviews.push({ concept: vocab.conceptId, due: addDays(date, interval), interval });
      }
    } else if (role === "grammar") {
      const guidance = {
        discovery: "Regardez quelques phrases et trouvez la règle par vous-même, puis servez-vous-en. Ce point vous aidera dans la tâche du jour.",
        application: "Vous connaissez la règle. Servez-vous-en maintenant dans de petites situations, sans modèle sous les yeux.",
        correction: "Des fautes que tout le monde fait se sont glissées dans ces phrases. Trouvez la forme qui convient et voyez pourquoi.",
      }[grammarStage];
      const a: Activity = {
        ...base,
        skill: "grammar",
        title: story?.titles?.grammar || topic.title,
        guidance,
        objective: story?.titles?.grammar ? topic.title : grammarStage === "discovery" ? "Trouver la règle" : grammarStage === "application" ? "Vous en servir" : "Voir ce qui ne va pas",
        conceptId: topic.id,
        grammarTopicId: topic.id,
        learningStage: grammarStage,
        practiceFormat: "focused",
        category: "grammar",
        focusItems: [topic.concept],
        steps: ["Regardez comment la phrase est faite.", "Choisissez la forme qui convient.", "Voyez pourquoi l’autre ne va pas."],
        deliverable: "Vous savez quelle forme choisir, et vous pouvez dire pourquoi.",
        appLink: null,
        appLinkLabel: "Ouvrir cette notion",
        brief: { version: "brief-v1", threadId: date, dayRole: "grammar", theme, mission, targets: targetWords, operation: grammarStage === "discovery" ? "discover" : grammarStage === "application" ? "apply" : "correct", sourceActivityIds: sources, successEvidence: "Les formes sont justes sans modèle visible et une règle est expliquée." },
      };
      a.appLink = grammarLaunchLink(a);
      activities.push(a);
      if (!state.introductions.has(topic.id)) {
        state.introductions.set(topic.id, { id, date, level, skill: "grammar", title: topic.title, focusItems: [topic.concept] });
        if (!RECOGNISE_ONLY.includes(topic.id)) for (const interval of [7, 21]) state.reviews.push({ concept: topic.id, due: addDays(date, interval), interval });
      }
      climb(state, topic.id);
    } else if (role === "output") {
      const writing = outputSkill === "writing";
      const task = examTaskFor(examLabel, outputSkill, mission.purpose);
      const guidance = story
        ? `${mission.situation} ${mission.task} Essayez d’y placer deux expressions du jour.`
        : `${mission.situation} ${mission.task} Servez-vous d’au moins deux de ces mots : ${words.join(", ")}.`;
      activities.push({
        ...base,
        skill: outputSkill,
        title: story?.titles?.output || mission.topic,
        guidance,
        objective: writing ? "Écrire à quelqu’un, pour une vraie raison" : "Parler à quelqu’un, pour une vraie raison",
        learningStage: "application",
        practiceFormat: "focused",
        category: outputSkill,
        focusItems: words,
        steps: writing
          ? [
              "Pensez à deux ou trois choses que vous voulez dire.",
              "Écrivez avec vos mots, sans reprendre ceux du document.",
              "Lisez la correction, puis refaites une phrase.",
            ]
          : speakingWorkshopSteps,
        deliverable: writing ? "Un texte à vous, corrigé, avec une phrase refaite." : speakingWorkshopDeliverable,
        appLink: `/${outputSkill}`,
        appLinkLabel: "Préparer cette activité",
        lessonDraft: {
          skill: outputSkill,
          theme,
          instructions: guidance,
          level,
          exam: examLabel,
          task: task || (writing ? plannerWritingTask(examLabel, guidance) : plannerSpeakingTask(examLabel, guidance)),
          examFormat: false,
        },
        brief: { version: "brief-v1", threadId: date, dayRole: "output", theme, mission, targets: targetWords, operation: "produce", sourceActivityIds: sources, successEvidence: "La tâche est réalisée pour le bon destinataire avec au moins deux mots du jour." },
      });
    } else {
      const older = exitReview.flatMap((s) => s.focusItems);
      const ages = exitReview.map((s) => daysBetween(s.date, date));
      const guidance = `Que reste-t-il de tout ça ? Retrouvez sans vos notes des mots et des expressions d’aujourd’hui${older.length ? ` et d’autres, vus ${seenOn(exitReview.map((s) => s.date))}` : ""}, chacun dans une petite situation.`;
      const a: Activity = {
        ...base,
        skill: "vocabulary",
        title: story?.titles?.recall || "Et maintenant, sans regarder",
        guidance,
        objective: "Voir ce que vous avez retenu",
        conceptId: vocab.conceptId,
        learningStage: "recall",
        practiceFormat: "recall",
        category: "vocabulary",
        focusItems: [...words, ...older].slice(0, 10),
        reviewSourceId: exitReview[0]?.id,
        steps: ["Répondez sans rien relire avant.", "Voyez ce que vous avez retenu.", "Revoyez ce qui vous a échappé."],
        deliverable: "Vous savez ce que vous avez retenu, et ce qu’il faut revoir.",
        appLink: null,
        appLinkLabel: "Préparer cette activité",
        brief: { version: "brief-v1", threadId: date, dayRole: "exit", theme, mission, targets: { ...targetWords, words: [...words, ...older].slice(0, 10) }, operation: "retrieve", sourceActivityIds: sources, successEvidence: "Les mots du jour sont retrouvés sans aide en fin de journée.", ...(exitReview.length ? { reviewOf: exitReview.map((s, i) => ({ conceptId: s.conceptId, sourceId: s.id, introducedOn: s.date, daysSince: ages[i] })) } : {}) },
      };
      a.vocabularyDraft = vocabularyDraftFor({ ...a, vocabularyDraft: { theme, focus: "balanced", count: a.focusItems!.length } });
      a.appLink = vocabularyLaunchLink(a);
      activities.push(a);
      state.reviews = state.reviews.filter((r) => !(exitReview.some((s) => s.conceptId === r.concept) && r.due <= date));
    }
    state.counts[activities.at(-1)!.skill] = (state.counts[activities.at(-1)!.skill] || 0) + 1;
    state.lastSessions[activities.at(-1)!.skill] = session;
    state.slot++;
  });
  // Chunk 5.8: fix each activity's format contract now, so the day's mission
  // can never ask a click-only activity for something it cannot accept.
  return activities.map((a) => ({ ...missionForPrompt(a), formatContract: formatContractFor(a), ...(story ? fitted(a) : {}) }));
}

function simulationActivity(
  id: string,
  skill: "listening" | "writing" | "speaking" | "reading",
  minutes: number,
  level: string,
  exam: "tcf" | "tef",
  theme: string,
  date: string,
): Activity {
  const label = { reading: "compréhension écrite", listening: "compréhension orale", writing: "production écrite", speaking: "production orale" }[skill];
  const guidance = `Épreuve du ${date} : réalisez une épreuve complète de ${label} du ${exam.toUpperCase()} en ${minutes} minutes, dans les conditions de l’examen : sans aide, sans dictionnaire et sans interruption. Gardez toutes vos réponses pour l’analyse qui suit.`;
  return {
    id,
    skill,
    title: `Épreuve complète ${exam.toUpperCase()} (${minutes} min) · ${label}`,
    minutes,
    guidance,
    objective: "Simulation chronométrée",
    learningStage: "simulation",
    practiceFormat: "timed",
    cefrLevel: level,
    category: skill,
    focusItems: [theme],
    steps: ["Respectez le temps.", "Ne consultez aucune aide.", "Gardez vos réponses pour l’analyse."],
    deliverable: "Une épreuve complète réalisée dans les conditions de l’examen.",
    checked: false,
    appLink: `/${skill}`,
    appLinkLabel: "Préparer cette activité",
    lessonDraft: {
      skill,
      theme,
      instructions: guidance,
      level,
      exam,
      readingFormat: skill === "reading" ? "exam" : "passage",
      readingScope: "full",
      listeningScope: "full",
      examFormat: skill !== "reading" && skill !== "listening",
    },
    brief: { version: "brief-v1", threadId: date, dayRole: "simulation", theme, targets: { words: [] }, operation: "produce", sourceActivityIds: [], successEvidence: "Une épreuve complète réalisée sans aide." },
  };
}


export function activityTitleKey(a: Pick<Activity, "skill" | "title">) {
  return `${a.skill}:${a.title
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()}`;
}
export function assignmentKey(a: Pick<Activity, "skill" | "guidance">) {
  return `${a.skill}:${(a.guidance || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()}`;
}

/** The texts of a written day, without anything a click-only activity can't accept. */
function fitted({ skill, title, guidance = "", steps = [], deliverable = "", brief }: Activity) {
  const { item } = enforceContract({ skill, title, guidance, steps, deliverable }, { brief });
  return { title: item.title, guidance: item.guidance, steps: item.steps, deliverable: item.deliverable };
}

/** The words shown to the learner are the same from day to day; the subject and the words of the day are not. */
export const assignmentOfDay = (a: Activity) => `${assignmentKey(a)}|${a.brief?.mission?.topic ?? ""}|${a.brief ? `${(a.focusItems ?? []).join(",")}|${a.brief.targets?.grammarTitle ?? ""}` : ""}`;

export function auditProgramme(
  days: {
    dateKey: string;
    totalMinutes: number;
    isRestDay: boolean;
    activitiesJson: string;
  }[],
  allowLegacyHistory = false,
  /** What earlier programmes did, by activity and by concept: a review may go back to them, nothing is introduced again. */
  earlier: { ids: Map<string, string>; concepts: Set<string> } = { ids: new Map(), concepts: new Set() },
) {
  const assignments = new Set<string>(),
    introductions = new Set<string>(earlier.concepts),
    ids = new Map<string, string>(earlier.ids);

  for (const d of days) {
    const activities: Activity[] = JSON.parse(d.activitiesJson);

    if (
      activities.reduce((n, a) => n + a.minutes, 0) !== d.totalMinutes ||
      (d.isRestDay && activities.length)
    )
      throw new Error(`Budget invalide : ${d.dateKey}`);

    for (const a of activities) {
      if (allowLegacyHistory && !a.learningStage) {
        ids.set(a.id, d.dateKey);
        continue;
      }
      if (!competencies.includes(a.skill as Competency) || a.minutes <= 0)
        throw new Error("Compétence ou durée invalide.");

      // The plan is where mission and format are checked, once (chunk 5.8).
      // Plans saved before the contract existed are left as they were.
      const broken = a.formatContract ? contractViolations(a) : [];
      if (broken.length)
        throw new Error(
          `Format incompatible : « ${a.title} » demande une production écrite dans une activité à réponses cliquées (${broken.join(", ")}).`,
        );

      const key = assignmentOfDay(a);

      // A review may be asked in the same words another day: what it asks is chosen when it is made.
      if (assignments.has(key) && a.learningStage !== "recall")
        throw new Error(`Consigne répétée : ${a.title}`);

      assignments.add(key);

      if (a.learningStage === "discovery" && a.conceptId) {
        if (introductions.has(a.conceptId))
          throw new Error("Introduction répétée.");
        introductions.add(a.conceptId);
      }

      if (
        a.reviewSourceId &&
        (!ids.has(a.reviewSourceId) ||
          dateOrdinal(ids.get(a.reviewSourceId)!) >= dateOrdinal(d.dateKey))
      )
        throw new Error("Un rappel doit suivre sa découverte.");

      if (ids.has(a.id)) throw new Error("Identifiant d’activité répété.");

      ids.set(a.id, d.dateKey);
    }
  }
}

export { grammarLaunchLink } from "./lesson-draft";
