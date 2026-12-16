// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { writingTaskCatalog } from "@/lib/schedule/writing-task";
import type { WritingExam } from "@/lib/schedule/writing-task";
import type { WritingInput } from "../recipes/writing";

/**
 * The cells of the writing live run: every task of the catalogue at three levels, so each
 * task is tried three times and every level appears. 24 cells, the "20 or more" the gate
 * asks for. The same options always give the same cells.
 */
const levels = ["A2", "B1", "B2", "C1"] as const;
const topics = [
  "Le télétravail dans une petite entreprise",
  "Un marché local qui change d’horaires",
  "Partager un logement entre étudiants",
  "Une association de quartier qui cherche des bénévoles",
  "Les trottinettes électriques en ville",
  "Une bibliothèque qui ouvre le soir",
  "Cuisiner plus souvent à la maison",
  "Un voyage en train plutôt qu’en avion",
];
/** The day's words, on a third of the cells, as a planned activity would carry them. */
const dayWords = [["déménager", "voisin", "loyer"], ["horaire", "fréquentation", "commerçant"], ["bénévole", "association", "proposer"]];

export type WritingCell = { id: string; input: WritingInput };

export function writingCells(): WritingCell[] {
  const tasks = (Object.entries(writingTaskCatalog) as [WritingExam, (typeof writingTaskCatalog)[WritingExam]][]).flatMap(
    ([exam, { tasks: list }]) => list.map((task) => ({ exam, task: task.id })),
  );
  return tasks.flatMap(({ exam, task }, taskAt) =>
    [0, 1, 2].map((round) => {
      const at = taskAt * 3 + round;
      const level = levels[(taskAt + round) % levels.length];
      return {
        id: `${exam}/${task}/${level}`,
        input: {
          exam,
          task,
          level,
          topic: topics[at % topics.length],
          ...(round === 1 ? { words: dayWords[taskAt % dayWords.length] } : {}),
          variant: `eval-${at}`,
        },
      };
    }),
  );
}
