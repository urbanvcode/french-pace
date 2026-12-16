// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import type { Provider } from "@/lib/ai/client";

const short = z.string().trim().min(1).max(1200);
export const dailyFrenchLevelSchema = z.enum([
  "A1",
  "A2",
  "B1",
  "B2",
  "C1",
  "C2",
]);
export const dailyFrenchSchema = z.object({
  titleFrench: z.string().trim().min(3).max(180),
  settingFrench: short,
  objectiveFrench: short,
  personas: z
    .array(
      z.object({
        name: z.string().trim().min(2).max(80),
        gender: z.enum(["female", "male"]),
        roleFrench: z.string().trim().min(2).max(120),
      }),
    )
    .min(1)
    .max(5)
    .optional(),
  turns: z
    .array(
      z.object({
        speaker: z.string().trim().min(2).max(80),
        partnerFrench: short,
        partnerEnglish: short,
        promptFrench: short,
        promptEnglish: short,
        options: z
          .array(
            z.object({ french: short, english: short, feedbackFrench: short }),
          )
          .length(3),
        correctIndex: z.number().int().min(0).max(2),
        coach: z
          .array(
            z.object({
              type: z.enum(["word", "expression", "grammar", "connector"]),
              target: z.string().trim().min(1).max(120),
              title: z.string().trim().min(2).max(100),
              explanationFrench: short,
              explanationEnglish: z.string().max(1000).default(""),
              english: z.string().max(250).default(""),
              definitionFrench: z.string().max(500).default(""),
              partOfSpeech: z.string().max(50).default("expression"),
              simplifiedPronunciation: z.string().max(100).default(""),
            }),
          )
          .min(1)
          .max(3),
      }),
    )
    .min(6)
    .max(10),
});
export type DailyFrenchContent = z.infer<typeof dailyFrenchSchema>;

/** Keep a damaged legacy attempt from taking down the whole conversation library. */
export function parseDailyFrenchAnswers(value: string): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        ([turn, answer]) =>
          /^\d+$/.test(turn) &&
          Number.isInteger(answer) &&
          Number(answer) >= 0 &&
          Number(answer) <= 2,
      ),
    ) as Record<string, number>;
  } catch {
    return {};
  }
}

export function dailyFrenchTurnCount(value: string): number {
  try {
    const parsed = dailyFrenchSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data.turns.length : 8;
  } catch {
    return 8;
  }
}

/** Give every generated dialogue a stable, balanced correct-answer position order. */
export function balanceDailyFrenchAnswers(
  content: DailyFrenchContent,
  seed: string,
) {
  let state = 2166136261;
  for (let index = 0; index < seed.length; index++)
    state = Math.imul(state ^ seed.charCodeAt(index), 16777619);
  if (state === 0) state = 1;
  const random = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
  const counts = [0, 0, 0];
  let previous = -1;
  const indexMaps: number[][] = [];
  const turns = content.turns.map((turn) => {
    const allowed = [0, 1, 2].filter((position) => position !== previous);
    const leastUsed = Math.min(...allowed.map((position) => counts[position]));
    const candidates = allowed.filter(
      (position) => counts[position] === leastUsed,
    );
    const correctPosition =
      candidates[Math.floor(random() * candidates.length)];
    const oldOrder = turn.options
      .map((_, optionIndex) => optionIndex)
      .filter((optionIndex) => optionIndex !== turn.correctIndex);
    oldOrder.splice(correctPosition, 0, turn.correctIndex);
    const oldToNew = Array<number>(turn.options.length);
    oldOrder.forEach((oldIndex, newIndex) => {
      oldToNew[oldIndex] = newIndex;
    });
    indexMaps.push(oldToNew);
    counts[correctPosition]++;
    previous = correctPosition;
    return {
      ...turn,
      options: oldOrder.map((oldIndex) => turn.options[oldIndex]),
      correctIndex: correctPosition,
    };
  });
  return { content: { ...content, turns }, indexMaps };
}

export function remapDailyFrenchAnswers(
  answers: Record<string, number>,
  indexMaps: number[][],
) {
  return Object.fromEntries(
    Object.entries(answers).map(([turnIndex, answerIndex]) => {
      const mapped = indexMaps[Number(turnIndex)]?.[answerIndex];
      return [turnIndex, mapped ?? answerIndex];
    }),
  );
}

export function dailyFrenchPrompt(input: {
  topic: string;
  category: string;
  level: string;
}) {
  return `Tu es un auteur de conversations pédagogiques de français langue étrangère. Génère un mini-scénario de conversation original sur le thème ${JSON.stringify(input.topic)} (catégorie ${JSON.stringify(input.category)}), niveau CECR ${input.level}. Fournis aussi personas : pour chaque interlocuteur, son nom exact (identique à speaker), son genre vocal/visuel female ou male et son rôle bref en français dans roleFrench. Garde les identités cohérentes au fil de la scène. Écris un échange vivant entre deux personnes avec exactement 8 tours d'apprentissage. Chaque tour contient une réplique naturelle de l'interlocuteur (français + traduction anglaise), une question/réponse à choisir pour l'apprenant (français + anglais), exactement 3 options de réponse en français avec traduction anglaise et une correction française brève pour chacune, et l'index de la réponse la plus naturelle parmi ces 3 options. Le tour suivant doit pouvoir suivre naturellement la meilleure réponse. Répartis les bonnes réponses de façon équilibrée entre les positions 0, 1 et 2 : ne mets jamais la bonne réponse systématiquement en première position et évite les mêmes positions deux tours de suite.\n\nPour chaque tour, crée 1 à 3 annotations pédagogiques pertinentes et différentes au fil du dialogue : vocabulaire utile, expression idiomatique, point de grammaire ou connecteur. Chaque annotation se rattache à une expression exacte visible dans la réplique ou la question du tour. Explique en français brièvement l'usage dans ce contexte. Pour les annotations de type word/expression, fournis traduction anglaise, définition française simple, catégorie grammaticale et prononciation approximative simplifiée en lettres ordinaires (exemple : « bonjour » → « bon-zhoor », jamais d'alphabet phonétique IPA). Pour grammaire/connecteur, explique le rôle directement dans cette conversation.\n\nRègles : français crédible parlé, pas de phrases de manuel; niveau et vocabulaire adaptés; distracteurs plausibles qui permettent une correction utile (un choix trop formel ou une confusion fréquente); ne présente pas les autres réponses comme absurdes; n'introduis pas d'annotation qui ne figure pas exactement dans le texte. Les répliques et options ne doivent pas se répéter. Garde chaque explication courte, 1 à 2 phrases. Retourne uniquement un JSON conforme à ce schéma : ${JSON.stringify(z.toJSONSchema(dailyFrenchSchema))}.`;
}

export function dailyConversationSeriesKey(
  topic: string,
  category: string,
  level: string,
) {
  return `${level}:${category}:${topic.trim().toLocaleLowerCase("fr").replace(/\s+/g, " ")}`;
}

export type DailyFrenchProvider = Provider;
