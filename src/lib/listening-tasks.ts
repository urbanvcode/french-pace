// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";

const item = z.object({
  id: z.string().min(1).max(40),
  text: z.string().min(2).max(400),
  evidence: z.string().min(2).max(2000),
  evidenceTurnIndex: z.number().int().min(0).max(39).optional(),
});
export const listeningTaskSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("chronology"),
    items: z.array(item).min(3).max(7),
    correctOrder: z.array(z.string()).min(3).max(7),
  }),
  z.object({
    kind: z.literal("classification"),
    items: z.array(item).min(2).max(8),
    categories: z
      .array(
        z.object({
          id: z.string().min(1).max(40),
          label: z.string().min(2).max(100),
        }),
      )
      .min(2)
      .max(4),
    correctCategories: z.record(z.string(), z.string()),
  }),
]);
export type ListeningTask = z.infer<typeof listeningTaskSchema>;
export type PublicListeningTask = {
  kind: "chronology" | "classification";
  items: { id: string; text: string }[];
  categories?: { id: string; label: string }[];
};
export function publicListeningTask(
  task: ListeningTask,
  seed: string,
): PublicListeningTask {
  const items = task.items.map(({ id, text }) => ({ id, text }));
  const shift =
    [...seed].reduce((n, c) => n + c.charCodeAt(0), 0) % items.length;
  const shuffled = items.slice(shift).concat(items.slice(0, shift)).reverse();
  if (
    task.kind === "chronology" &&
    shuffled.every((item, i) => item.id === task.correctOrder[i])
  )
    shuffled.push(shuffled.shift()!);
  return {
    kind: task.kind,
    items: shuffled,
    ...(task.kind === "classification" ? { categories: task.categories } : {}),
  };
}
export function readTaskResponse(
  task: PublicListeningTask,
  response: string,
): { order?: string[]; categories?: Record<string, string> } | null {
  try {
    const value = JSON.parse(response);
    if (!value || typeof value !== "object" || Array.isArray(value))
      return null;
    if (task.kind === "chronology") {
      if (
        !Array.isArray(value.order) ||
        value.order.length !== task.items.length ||
        new Set(value.order).size !== task.items.length ||
        value.order.some(
          (id: unknown) => !task.items.some((item) => item.id === id),
        )
      )
        return null;
      return { order: value.order };
    }
    if (
      !value.categories ||
      typeof value.categories !== "object" ||
      Array.isArray(value.categories)
    )
      return null;
    if (
      Object.keys(value.categories).some(
        (id) => !task.items.some((item) => item.id === id),
      ) ||
      Object.values(value.categories).some(
        (category) => !task.categories?.some((item) => item.id === category),
      )
    )
      return null;
    return { categories: value.categories };
  } catch {
    return null;
  }
}
type GapQuestion = {
  responseType?: string;
  gaps?: { id: string }[];
  blanks?: { id: string }[];
  matchLeft?: string[];
};
const savedList = (response: string) => {
  try {
    const saved: unknown = JSON.parse(response || "[]");
    return Array.isArray(saved) ? (saved as Record<string, unknown>[]) : [];
  } catch {
    return [];
  }
};
/** A gap text (dialogue, message, story) or a listening gap fill stores its
 * choices as [{"id":"g1","answer":"…"}]; read them in gap order. */
function gapAnswers(question: GapQuestion, response: string) {
  const list = savedList(response);
  return (question.gaps || question.blanks || []).map((gap) => {
    const answer = list.find((item) => item?.id === gap.id)?.answer;
    return typeof answer === "string" ? answer.trim() : "";
  });
}
/** A matching stores [{"left":"…","right":"…"}]; read it in the order of the clues. */
function matchedPairs(question: GapQuestion, response: string) {
  const list = savedList(response);
  const lefts = question.matchLeft?.length ? question.matchLeft : list.map((pair) => String(pair?.left ?? ""));
  return lefts.map((left) => {
    const right = list.find((pair) => pair?.left === left)?.right;
    return { left, right: typeof right === "string" ? right : "" };
  });
}
const gapped = (question: GapQuestion) =>
  (question.responseType === "conversation" && !!question.gaps?.length) ||
  (question.responseType === "listening_gaps" && !!question.blanks?.length);
export function listeningAnswerComplete(
  question: { task?: PublicListeningTask } & GapQuestion,
  response = "",
) {
  if (gapped(question)) return gapAnswers(question, response).every(Boolean);
  if (question.responseType === "matching" && question.matchLeft?.length)
    return matchedPairs(question, response).every((pair) => !!pair.right);
  if (!question.task) return !!response.trim();
  const answer = readTaskResponse(question.task, response);
  return (
    !!answer &&
    (question.task.kind === "chronology" ||
      question.task.items.every((item) => !!answer.categories?.[item.id]))
  );
}
export function listeningResponseText(
  question: { task?: PublicListeningTask } & GapQuestion,
  response = "",
) {
  if (gapped(question))
    return gapAnswers(question, response)
      .map((answer, index) => `Lacune ${index + 1} : ${answer || "—"}`)
      .join(" · ");
  // « indice → mot », like the expected answer beside it.
  if (question.responseType === "matching")
    return matchedPairs(question, response)
      .map((pair) => `${pair.left.replace(/[.\s]+$/u, "")} → ${pair.right || "—"}`)
      .join(" ; ");
  if (!question.task) return response;
  const answer = readTaskResponse(question.task, response);
  if (!answer) return "Réponse non renseignée";
  if (question.task.kind === "chronology")
    return answer
      .order!.map(
        (id) => question.task!.items.find((item) => item.id === id)?.text,
      )
      .join(" → ");
  return question.task.items
    .map(
      (item) =>
        `${item.text} : ${question.task!.categories?.find((category) => category.id === answer.categories?.[item.id])?.label || "non classé"}`,
    )
    .join("\n");
}
export function assessListeningTask(task: ListeningTask, response: string) {
  if (!listeningAnswerComplete({ task }, response))
    throw new Error(
      "Terminez le classement ou la chronologie avant la correction.",
    );
  const answer = readTaskResponse(task, response)!;
  const correct =
    task.kind === "chronology"
      ? task.correctOrder.filter((id, i) => answer.order![i] === id).length
      : task.items.filter(
          (item) =>
            answer.categories![item.id] === task.correctCategories[item.id],
        ).length;
  const canonical =
    task.kind === "chronology"
      ? JSON.stringify({ order: task.correctOrder })
      : JSON.stringify({ categories: task.correctCategories });
  return {
    verdict:
      correct === task.items.length
        ? "correct"
        : correct > 0
          ? "partial"
          : "incorrect",
    correction: listeningResponseText({ task }, canonical),
  };
}
export function validateListeningTask(task: ListeningTask, transcript: string) {
  const ids = task.items.map((item) => item.id);
  if (new Set(ids).size !== ids.length)
    throw new Error("Identifiants des éléments dupliqués.");
  for (const item of task.items)
    if (!transcript.includes(item.evidence))
      throw new Error(
        `Chaque élément de la mission doit citer un indice exact du dialogue. Élément ${item.id}, evidence invalide : ${JSON.stringify(item.evidence)}. Copiez un seul extrait continu d’une réplique, sans assembler plusieurs passages ni changer la casse ou la ponctuation.`,
      );
  if (task.kind === "chronology") {
    if (
      task.correctOrder.length !== ids.length ||
      new Set(task.correctOrder).size !== ids.length ||
      task.correctOrder.some((id) => !ids.includes(id))
    )
      throw new Error(
        "La chronologie doit contenir chaque élément exactement une fois.",
      );
    // Source position is not event order: one sentence can say "after X, Y",
    // and later replies can describe earlier events. Semantic order and any
    // ambiguous parallel actions are checked by independent quality review.
  } else {
    if (
      new Set(task.categories.map((item) => item.id)).size !==
        task.categories.length ||
      Object.keys(task.correctCategories).length !== ids.length ||
      ids.some(
        (id) =>
          !task.categories.some(
            (category) => category.id === task.correctCategories[id],
          ),
      ) ||
      Object.keys(task.correctCategories).some((id) => !ids.includes(id))
    )
      throw new Error(
        "Chaque élément doit être associé à une catégorie valide.",
      );
    if (
      task.categories.some(
        (category) =>
          !Object.values(task.correctCategories).includes(category.id),
      )
    )
      throw new Error(
        "Chaque catégorie doit avoir au moins un élément pertinent.",
      );
  }
}
