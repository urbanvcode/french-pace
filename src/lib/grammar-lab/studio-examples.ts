// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  normalizeStudioAnnotations,
  studioSourceSpan,
} from "./studio-annotations";
import { z } from "zod";
import { labSentenceSchema, annotationRange, type LabSentence } from "./schema";
import type { StudioLesson } from "./studio-fixtures";
const text = z.string().trim().min(1).max(800);
export const studioExampleSchema = z.object({
  context: text,
  sentence: labSentenceSchema,
  breakdown: z
    .array(
      z.object({
        text: z.string().min(1).max(250),
        occurrence: z
          .number()
          .int()
          .min(0)
          .max(20)
          .default(0)
          .describe(
            "Zero-based exact substring index: first=0, second=1. Use 0 for a unique fragment. Count matches inside other words too.",
          ),
        role: z.string().min(1).max(100),
        conceptId: z.string().max(70).optional(),
        explanation: text,
      }),
    )
    .min(2)
    .max(4),
});
export const studioExamplesSchema = z.array(studioExampleSchema).length(3);
export type StudioWorkedExample = z.infer<typeof studioExampleSchema>;
export function validateStudioExamples(
  value: unknown,
  lesson: Pick<StudioLesson, "concepts">,
) {
  const examples = studioExamplesSchema.parse(value),
    ids = new Set(lesson.concepts.map((c) => c.id));
  for (const example of examples) {
    example.breakdown = example.breakdown.map((part) => ({
      ...part,
      ...studioSourceSpan(example.sentence, part),
    }));
    const annotations = example.sentence.annotations.map((annotation) => {
      const auxiliary = example.breakdown.find(
        (part) =>
          /auxiliaire/iu.test(part.role) &&
          (!part.conceptId || part.conceptId === annotation.conceptId) &&
          part.text.trim().toLocaleLowerCase("fr") ===
            annotation.text.trim().toLocaleLowerCase("fr"),
      );
      if (!auxiliary) return annotation;
      const range = annotationRange(example.sentence, {
        text: auxiliary.text,
        occurrence: auxiliary.occurrence,
        conceptId: annotation.conceptId,
      });
      const start = range
        ? example.sentence.text.indexOf(annotation.text, range.start)
        : -1;
      if (
        !range ||
        start < range.start ||
        start + annotation.text.length > range.end
      )
        return annotation;
      let occurrence = 0;
      let cursor = example.sentence.text.indexOf(annotation.text);
      while (cursor >= 0 && cursor < start) {
        occurrence++;
        cursor = example.sentence.text.indexOf(annotation.text, cursor + 1);
      }
      return { ...annotation, occurrence };
    });
    example.sentence = normalizeStudioAnnotations({
      ...example.sentence,
      annotations,
    });
    // A fragment is explained once: a repeated span keeps its first role.
    const seen = new Set<string>();
    example.breakdown = example.breakdown.filter((part) => {
      const key = `${part.text.trim().toLowerCase()}#${part.occurrence}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  const shown = new Set(
    examples.flatMap((e) => [
      ...e.sentence.annotations.map((a) => a.conceptId),
      ...e.breakdown.flatMap((part) =>
        part.conceptId ? [part.conceptId] : [],
      ),
    ]),
  );
  for (const concept of lesson.concepts.slice(0, 3))
    if (!shown.has(concept.id))
      throw new Error(
        `workedExamples : le concept ${concept.id} (${concept.label}) doit figurer dans sentence.annotations OU dans un breakdown avec conceptId. Pour un radical ou une terminaison, utilisez un morceau exact de la phrase dans breakdown; ne superposez pas ses annotations à celles du verbe entier.`,
      );
  if (
    new Set(examples.map((e) => e.sentence.text.normalize("NFC").toLowerCase()))
      .size !== 3
  )
    throw new Error("Proposez trois exemples différents.");
  for (const example of examples) {
    if (
      !example.sentence.annotations.length &&
      !example.breakdown.some(
        (part) => part.conceptId && ids.has(part.conceptId),
      )
    )
      throw new Error(
        "Chaque exemple doit identifier une notion dans sentence.annotations ou dans un morceau exact de breakdown avec conceptId.",
      );
    for (const a of example.sentence.annotations)
      if (!ids.has(a.conceptId) || !annotationRange(example.sentence, a))
        throw new Error("Annotation d’exemple absente ou sans concept.");
    for (const part of example.breakdown)
      if (
        (part.conceptId && !ids.has(part.conceptId)) ||
        !annotationRange(example.sentence, {
          text: part.text,
          occurrence: part.occurrence,
          conceptId: part.conceptId || "role",
        })
      )
        throw new Error(
          "Chaque morceau du découpage doit citer exactement la bonne occurrence dans la phrase.",
        );
  }
  return examples;
}
function example(
  context: string,
  text: string,
  english: string,
  parts: [string, string, string, string?, number?][],
): StudioWorkedExample {
  const breakdown = parts.map(
    ([text, role, explanation, conceptId, occurrence = 0]) => ({
      text,
      role,
      explanation,
      conceptId,
      occurrence,
    }),
  );
  return {
    context,
    sentence: {
      text,
      english,
      annotations: breakdown
        .filter((p) => p.conceptId)
        .map((p) => ({
          text: p.text,
          conceptId: p.conceptId!,
          occurrence: p.occurrence,
        })),
    },
    breakdown,
  };
}
export function initialStudioExamples(
  lesson: StudioLesson,
): StudioWorkedExample[] {
  if (lesson.workedExamples?.length === 3) return lesson.workedExamples;
  if (lesson.id === "past")
    return [
      example(
        "Une scène interrompue",
        "Je lisais quand Léa est arrivée.",
        "I was reading when Léa arrived.",
        [
          [
            "lisais",
            "La scène en cours",
            "L’imparfait montre la lecture dans son déroulement.",
            "imparfait",
          ],
          [
            "est arrivée",
            "L’événement",
            "Le passé composé présente l’arrivée qui intervient dans la scène.",
            "passe-compose",
          ],
        ],
      ),
      example(
        "Un souvenir d’enfance",
        "Tous les étés, nous allions au bord de la mer.",
        "Every summer, we used to go to the seaside.",
        [
          [
            "Tous les étés",
            "Le contexte",
            "Le narrateur évoque ici une habitude passée.",
          ],
          [
            "allions",
            "L’habitude passée",
            "L’imparfait présente ces séjours comme une habitude.",
            "imparfait",
          ],
        ],
      ),
      example(
        "Deux actions qui se suivent",
        "J’ai fermé la porte, puis je suis parti.",
        "I closed the door, then I left.",
        [
          [
            "ai fermé",
            "Première action",
            "Le passé composé présente l’action comme un tout.",
            "passe-compose",
          ],
          [
            "suis parti",
            "Action suivante",
            "Le récit avance vers un deuxième événement. Parti correspond ici à un narrateur masculin.",
            "passe-compose",
          ],
        ],
      ),
    ];
  if (lesson.id === "pronouns")
    return [
      example(
        "Une destination déjà connue",
        "Tu vas à la bibliothèque ? Oui, j’y vais.",
        "Are you going to the library? Yes, I’m going there.",
        [
          [
            "à la bibliothèque",
            "La destination",
            "Ce groupe précise la destination.",
          ],
          [
            "y",
            "Le lieu repris",
            "Y remplace cette destination avant le verbe.",
            "y",
          ],
        ],
      ),
      example(
        "Une quantité à conserver",
        "Tu veux trois biscuits ? Oui, j’en veux trois.",
        "Do you want three biscuits? Yes, I want three.",
        [
          [
            "trois biscuits",
            "Ce qu’on compte",
            "On reprend les biscuits tout en conservant le nombre.",
          ],
          ["en", "Le nom repris", "EN évite de répéter biscuits.", "en"],
          [
            "trois",
            "La quantité reste",
            "Le nombre est conservé après le verbe.",
            undefined,
            1,
          ],
        ],
      ),
      example(
        "Le sujet d’une conversation",
        "Nous parlons du voyage. Nous en parlons souvent.",
        "We talk about the trip. We often talk about it.",
        [
          [
            "du voyage",
            "Le complément en de",
            "Le verbe se construit ici avec parler de quelque chose.",
          ],
          [
            "en",
            "Le complément repris",
            "EN reprend du voyage et se place avant parlons.",
            "en",
          ],
        ],
      ),
    ];
  if (lesson.id === "agreement")
    return [
      example(
        "Un nom féminin singulier",
        "Une voiture noire passe dans la rue.",
        "A black car passes along the street.",
        [
          [
            "Une voiture",
            "Le donneur d’accord",
            "Voiture est féminin singulier.",
            "nom",
          ],
          [
            "noire",
            "La forme accordée",
            "L’adjectif prend ici e au féminin.",
            "adjectif",
          ],
        ],
      ),
      example(
        "Un nom féminin pluriel",
        "Mes chaussures sont noires.",
        "My shoes are black.",
        [
          [
            "Mes chaussures",
            "Le donneur d’accord",
            "Le nom est féminin pluriel.",
            "nom",
          ],
          [
            "noires",
            "La forme accordée",
            "L’adjectif reçoit les marques es.",
            "adjectif",
          ],
        ],
      ),
      example(
        "Deux noms masculins",
        "Le pull et le pantalon sont noirs.",
        "The sweater and the trousers are black.",
        [
          [
            "Le pull et le pantalon",
            "Les donneurs d’accord",
            "Ces deux noms masculins forment un groupe pluriel.",
            "nom",
          ],
          [
            "noirs",
            "La forme accordée",
            "L’adjectif est au masculin pluriel.",
            "adjectif",
          ],
        ],
      ),
    ];
  const sentences = [
    ...lesson.usage.items.map((i) => i.sentence),
    ...lesson.contrast.items.map((i) => i.sentence),
  ]
    .filter((s) => s.annotations.length)
    .slice(0, 3);
  return sentences.map((sentence) => ({
    context: "Observer la notion dans son contexte",
    sentence,
    breakdown: [
      ...sentence.annotations.slice(0, 3).map((a) => ({
        text: a.text,
        occurrence: a.occurrence,
        conceptId: a.conceptId,
        role:
          lesson.concepts.find((c) => c.id === a.conceptId)?.label ||
          "La notion",
        explanation:
          lesson.concepts.find((c) => c.id === a.conceptId)?.description ||
          lesson.objective,
      })),
      {
        text: sentence.text,
        occurrence: 0,
        role: "Le sens de l’ensemble",
        explanation: lesson.objective,
      },
    ],
  }));
}
