// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { speakingTaskCatalog, type SpeakingExam } from "@/lib/schedule/speaking-task";
import type { Activity } from "@/lib/schedule/planner";
import { speakingInputOf, type SpeakingInput } from "../recipes/speaking";

/**
 * The cells of the speaking live run: every task of the catalogue three times, once each as a
 * custom request, a planned activity and a new version, so the modes and all levels appear.
 * 24 cells, the "20 or more" the gate asks for. The same options always give the same cells.
 */
const levels = ["A2", "B1", "B2", "C1"] as const;
const topics = [
  "Un atelier de cuisine du quartier",
  "Louer un vélo pour un week-end",
  "Une salle de sport qui change ses horaires",
  "Le télétravail dans une petite entreprise",
  "Une colocation entre étudiants",
  "Un voyage en train plutôt qu’en avion",
  "Une association qui cherche des bénévoles",
  "Un rendez-vous chez le médecin à déplacer",
];
const dayWords = [
  ["réserver", "horaire", "tarif"],
  ["déménager", "voisin", "loyer"],
  ["bénévole", "proposer", "convaincre"],
];

/**
 * How much of the phrase bank the real lines use: the cost of writing it beside the moments.
 * A phrase counts as used when at least half of its longer words are in the moments' lines.
 */
export function phraseBankOverlap(exercise: {
  phraseBank: { french: string }[];
  turns: { partnerFrench?: string; options: { french: string; fits?: boolean }[] }[];
}) {
  const wordsOf = (text: string) =>
    (text
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLocaleLowerCase("fr")
      .match(/\p{L}{4,}/gu) ?? []);
  const said = new Set(exercise.turns.flatMap((turn) => turn.options.filter((option) => option.fits).flatMap((option) => wordsOf(option.french))));
  const used = exercise.phraseBank.filter((phrase) => {
    const words = wordsOf(phrase.french);
    return words.length > 0 && words.filter((word) => said.has(word)).length * 2 >= words.length;
  }).length;
  return { used, total: exercise.phraseBank.length };
}

/** What the overlap can't see: a bank of long, scene-bound sentences scores high on it. */
export function phraseBankShape(exercise: {
  situation: string;
  partner?: { name: string };
  phraseBank: { french: string }[];
}) {
  const names = [...(exercise.partner?.name.split(/\s+/u) ?? []), ...(exercise.situation.match(/(?<=[a-zà-ÿ,] )\p{Lu}\p{L}{3,}/gu) ?? [])];
  const bound = exercise.phraseBank.filter((phrase) => /\d/u.test(phrase.french) || names.some((name) => phrase.french.includes(name)));
  const lengths = exercise.phraseBank.map((phrase) => phrase.french.split(/\s+/u).length);
  return {
    meanWords: lengths.reduce((sum, length) => sum + length, 0) / Math.max(1, lengths.length),
    maxWords: Math.max(0, ...lengths),
    sceneBound: bound.map((phrase) => phrase.french),
  };
}

/** The learner's real questions in the model lines, which is what TEF A's "about ten" counts. */
export const learnerQuestions = (exercise: { turns: { options: { french: string; fits?: boolean }[] }[] }) =>
  exercise.turns.reduce((sum, turn) => sum + ((turn.options.find((option) => option.fits)?.french ?? "").match(/\?/gu)?.length ?? 0), 0);

/** Chunk 6.5b: TCF task 1 on new topics, mostly the kind of topic that turned an examiner into staff. */
export function speakingInterviewCells(): SpeakingCell[] {
  const task = { exam: "tcf" as const, task: "task1" };
  return [
    { id: "f/interview/custom/A2", mode: "custom", input: { ...task, level: "A2", topic: "Une piscine municipale et ses tarifs", variant: "fresh-0" } },
    { id: "f/interview/custom/B1", mode: "custom", input: { ...task, level: "B1", topic: "Louer un appartement pour les vacances", variant: "fresh-1" } },
    { id: "f/interview/custom/B2", mode: "custom", input: { ...task, level: "B2", topic: "Un abonnement à une salle d’escalade", variant: "fresh-2" } },
    { id: "f/interview/custom/C1", mode: "custom", input: { ...task, level: "C1", topic: "Choisir une école de langues", variant: "fresh-3" } },
    { id: "f/interview/custom/B1b", mode: "custom", input: { ...task, level: "B1", topic: "Le marché du dimanche", variant: "fresh-4" } },
  ];
}

export type SpeakingCell = { id: string; mode: "custom" | "planned" | "new-version"; input: SpeakingInput };

export function speakingCells(): SpeakingCell[] {
  const tasks = (Object.entries(speakingTaskCatalog) as [SpeakingExam, (typeof speakingTaskCatalog)[SpeakingExam]][]).flatMap(([exam, { tasks: list }]) =>
    list.map((task) => ({ exam, task: task.id, label: task.label })),
  );
  return tasks.flatMap(({ exam, task, label }, taskAt) =>
    (["custom", "planned", "new-version"] as const).map((mode, round) => {
      const at = taskAt * 3 + round;
      const level = levels[(taskAt + round) % levels.length];
      const topic = topics[at % topics.length];
      const base = { id: `${exam}/${task}/${mode}/${level}`, mode };
      if (mode === "custom") return { ...base, input: { exam, task, level, topic, variant: `eval-${at}` } };
      if (mode === "new-version")
        return {
          ...base,
          input: {
            exam,
            task,
            level,
            topic,
            recent: [{ title: `Ancienne version : ${topic}`, situation: "Une première version de cette scène, à ne pas reprendre : même sujet, un autre lieu et d’autres détails." }],
            variant: `eval-${at}`,
          },
        };
      // As the planner would hand it over, with the day's words.
      const activity: Activity = {
        id: `eval-${at}`,
        skill: "speaking",
        category: "speaking",
        title: `${label} : ${topic}`,
        minutes: 20,
        cefrLevel: level,
        objective: `S’entraîner à l’oral sur ce thème : ${topic}.`,
        guidance: `Préparez ce que vous allez dire pour la tâche « ${label} », puis dites-le à voix haute.`,
        focusItems: dayWords[taskAt % dayWords.length],
        speakingTask: { exam, task },
      };
      return { ...base, input: speakingInputOf(activity, { variant: `eval-${at}` }) };
    }),
  );
}
