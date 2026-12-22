// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { speakingTasks, writingTasks } from "./catalog";
import { wordsOf } from "./WritingSetup";
import { sourceFor, type Draft } from "./draft";

export type Exercise = { id: string; name: string; hint: string };

const own: Record<"listening" | "reading", Exercise> = {
  listening: { id: "own", name: "Votre document", hint: "Un lien RFI ou YouTube, un audio ou un texte" },
  reading: { id: "own", name: "Votre document", hint: "Un article, un lien RFI ou un texte collé" },
};
const full = (d: Draft): Exercise => ({ id: "full", name: "Examen complet", hint: d.skill === "writing" ? "Toutes les tâches, 60 min" : `Toute l’épreuve, ${d.exam === "tcf" ? 12 : 15} min` });

/**
 * « Quel exercice ? »: what a course offers for a competence, as one choice. Each one sets the origin, the
 * format, the length and the task together; the finer settings stay on the last step.
 */
export function exercisesFor(d: Draft): Exercise[] {
  const exam = d.exam !== "general";
  if (d.skill === "listening")
    return [
      own.listening,
      ...(exam
        ? [
            { id: "short", name: "Série courte", hint: "12 questions, des audios variés créés pour vous" },
            { id: "full", name: "Examen complet", hint: `${d.exam === "tcf" ? "39 questions, 35 min" : "40 questions, 40 min"}, niveaux progressifs` },
          ]
        : []),
    ];
  if (d.skill === "reading")
    return [
      { id: "text", name: "Un texte créé pour vous", hint: "À lire en profondeur, avec son vocabulaire et un quiz" },
      own.reading,
      ...(exam
        ? [
            { id: "short", name: "Série courte", hint: "12 questions au format de l’examen" },
            { id: "full", name: "Examen complet", hint: `${d.exam === "tef" ? 40 : 39} questions, 60 min` },
          ]
        : []),
    ];
  const tasks = (d.skill === "writing" ? writingTasks : speakingTasks)[d.exam].map((task) => ({
    id: `task:${task.id}`,
    name: `${task.label} · ${task.name}`,
    hint: d.skill === "writing" ? `${wordsOf(d.exam, task.id)}${task.minutes ? ` · ${task.minutes} min` : ""} · ${task.hint}` : task.hint,
  }));
  return exam ? [...tasks, full(d)] : tasks;
}

/** The choice a draft stands on now; a setting changed since may match none of them. */
export function exerciseOf(d: Draft): string {
  if (d.skill === "listening") return d.source !== "ai" ? "own" : d.listeningScope;
  if (d.skill === "reading") return d.source !== "ai" ? "own" : d.readingOptions.format === "passage" ? "text" : d.readingOptions.scope;
  return d.examFormat && d.exam !== "general" ? "full" : `task:${d.task}`;
}

export function withExercise(d: Draft, id: string, file: File | null): Draft {
  if (id === "own") return { ...d, source: d.source === "ai" ? sourceFor(d.url || d.text, file) : d.source };
  if (d.skill === "listening") return { ...d, source: "ai", listeningScope: id === "full" ? "full" : "short" };
  if (d.skill === "reading")
    return { ...d, source: "ai", readingOptions: id === "text" ? { ...d.readingOptions, format: "passage" } : { ...d.readingOptions, format: "exam", scope: id === "full" ? "full" : "short" } };
  return id === "full" ? { ...d, examFormat: true } : { ...d, examFormat: false, task: id.slice("task:".length) };
}
