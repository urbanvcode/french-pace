import { z } from "zod";
import { dateOrdinal, type Activity } from "./planner";
import { randomInt } from "node:crypto";

export const onDemandSchema = z
  .object({
    requestId: z.string().uuid(),
    dateKey: z.string().refine((value) => {
      try {
        dateOrdinal(value);
        return true;
      } catch {
        return false;
      }
    }, "Date invalide"),
    skill: z.enum(["grammar", "vocabulary", "reading"]),
    format: z.enum(["interactive", "writing", "reading"]),
    level: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]),
    topic: z.string().trim().max(250).default(""),
    readingPassageCount: z.union([z.literal(1), z.literal(2)]).default(2),
    minutes: z.number().int().min(5).max(60),
  })
  .refine(
    (value) => (value.skill === "reading") === (value.format === "reading"),
    {
      message: "La lecture nécessite le format texte et quiz.",
      path: ["format"],
    },
  );

export function onDemandActivity(
  input: z.infer<typeof onDemandSchema>,
): Activity {
  const topics =
    input.skill === "grammar"
      ? [
          "Opposition et concession",
          "Les temps du passé",
          "Exprimer la cause et la conséquence",
          "Les pronoms compléments",
          "La comparaison",
          "Exprimer une condition",
        ]
      : [
          "Mobilité et environnement",
          "Alimentation et habitudes",
          "Voyages et découvertes",
          "Travail et vie quotidienne",
          "Culture et loisirs",
          "La vie dans une ville",
        ];
  const topic = input.topic || topics[randomInt(topics.length)];
  const type =
    input.format === "writing"
      ? "Production écrite"
      : input.format === "reading"
        ? "Lecture et compréhension"
        : "Quiz ciblé";
  return {
    id: input.requestId,
    skill: input.skill,
    category: input.skill,
    title: `${type} : ${topic}`,
    cefrLevel: input.level,
    minutes: input.minutes,
    learningStage: input.format === "writing" ? "application" : "recognition",
    requestedFormat: input.format,
    ...(input.skill === "reading"
      ? { readingPassageCount: input.readingPassageCount }
      : {}),
    objective: topic,
    guidance: `Pratiquez « ${topic} » au niveau ${input.level}. ${type}, adapté à ${input.minutes} minutes.`,
    focusItems: [topic],
    steps: [
      "Lisez la consigne et repérez la notion ciblée.",
      "Réalisez la pratique à votre rythme.",
      "Consultez la correction et réessayez les points difficiles.",
    ],
    checked: false,
  };
}
