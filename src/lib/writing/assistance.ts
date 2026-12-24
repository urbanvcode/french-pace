// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
const planStepSchema = z.object({
  title: z.string().min(2).max(120),
  purpose: z.string().min(2).max(500),
  guidance: z.string().min(2).max(800),
  example: z.string().max(800).default(""),
  connectors: z.array(z.string().min(1).max(80)).max(6).default([]),
});
const modelAnalysisSchema = z.object({
  sections: z
    .array(
      z.object({
        label: z.string().min(2).max(100),
        purpose: z.string().min(2).max(500),
        excerpt: z.string().max(800).default(""),
      }),
    )
    .max(8)
    .default([]),
  connectors: z
    .array(
      z.object({
        term: z.string().min(1).max(80),
        role: z.string().min(2).max(300),
      }),
    )
    .max(10)
    .default([]),
  languageChoices: z.array(z.string().min(2).max(400)).max(8).default([]),
  importantWords: z
    .array(
      z.object({
        term: z.string().min(1).max(80),
        reason: z.string().min(2).max(300),
      }),
    )
    .max(10)
    .default([]),
});
export const assistResultSchema = z.object({
  activityContextVersion: z.literal("activity-v1").optional(),
  title: z.string().min(2).max(120),
  content: z.string().min(20).max(12000),
  englishTranslation: z.string().max(18000).default(""),
  tips: z.array(z.string().min(2).max(400)).max(6).default([]),
  plan: z.array(planStepSchema).max(8).default([]),
  ideas: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(100),
        proposal: z.string().trim().min(2).max(500),
        benefit: z.string().trim().min(2).max(500),
        example: z.string().trim().min(2).max(600),
      }),
    )
    .max(5)
    .default([]),
  formulas: z
    .array(
      z.object({
        label: z.string().trim().min(2).max(120),
        template: z.string().trim().min(2).max(500),
        usage: z.string().trim().min(2).max(500),
        example: z.string().trim().min(2).max(800),
        caution: z.string().trim().max(500).default(""),
      }),
    )
    .max(8)
    .default([]),
  structures: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(120),
        mnemonic: z.string().trim().min(2).max(400),
        steps: z.array(z.string().trim().min(2).max(300)).min(2).max(5),
      }),
    )
    .max(3)
    .default([]),
  analysis: modelAnalysisSchema.default({
    sections: [],
    connectors: [],
    languageChoices: [],
    importantWords: [],
  }),
});

export type AssistContent = z.infer<typeof assistResultSchema>;
export type AssistAction = "ideas" | "outline" | "model_answer" | "formulas";

/**
 * How the writing coach talks (the user, 24 Dec 2026: the wording must not sound pompous). Plainer advice, not
 * easier writing: the example sentences keep the level asked for.
 */
export const COACH_VOICE = `Parlez à l’élève en « vous », comme un professeur assis à côté de lui : des phrases courtes, des mots de tous les jours, du concret tiré de CETTE consigne. Des mots comme « dire bonjour », « finir le message » (ou la lettre, l’article), « donner votre avis » ; jamais « congé », « registre soutenu », « nuancer son propos », « argumentation », « synthèse », ni « à condition que cela reste envisageable ». Un conseil dit quoi faire ici, pas ce qui est obligatoire ou facultatif en général. Les phrases d’exemple sont celles que quelqu’un écrirait vraiment, au niveau demandé : à partir de B2 elles sont plus riches et plus précises, jamais plus pompeuses.`;
export const formulaInstruction = `${COACH_VOICE} Titres de 2 à 5 mots (par exemple « Commencer la lettre »), usage en une seule phrase courte, exemple concret et court. Évite le jargon et les longs préambules; content est une seule phrase de 25 mots maximum. Les emplacements entre crochets doivent être précis ([votre demande], [le bénéfice], [le destinataire]) plutôt que le vague [à adapter]. Crée une fiche de mémorisation adaptée au genre, au destinataire, au registre et au niveau de CET exercice. Propose 4 à 8 formules réutilisables (formulas : label, template avec emplacements [à adapter], usage : quand l'écrire, et à qui, example bref appliqué à la consigne, caution : l'erreur que fait souvent un élève avec cette phrase, ou le cas où elle ne va pas), et 1 à 3 recettes de structure (structures : title, mnemonic court pour retenir l'ordre, steps de 2 à 5 étapes). Le contenu est un bref mode d'emploi, pas une réponse complète. Pour une correspondance, inclure ouverture et congé adaptés; pour récit, opinion, synthèse ou article, privilégier narration, argumentation, transitions ou synthèse sans salutations artificielles. Ne présente aucune formule comme obligatoire si la consigne ne la demande pas, et n'en parle pas : propose-la, simplement. Ne mélange pas les registres. N'invente pas d'exigences officielles d'examen.`;

export function validateAssistResult(
  action: AssistAction,
  input: unknown,
): AssistContent {
  const result = assistResultSchema.parse(input);
  if (
    action === "formulas" &&
    (!result.formulas.length || !result.structures.length)
  )
    throw new Error(
      "La fiche de formules reçue est incomplète. La version précédente est conservée.",
    );
  return result;
}

export function assistCopyText(result: AssistContent): string {
  if (result.ideas?.length)
    return [
      result.title,
      result.content,
      ...result.ideas.map(
        (idea, index) =>
          `${index + 1}. ${idea.title}\n${idea.proposal}\nPourquoi : ${idea.benefit}\nExemple : ${idea.example}`,
      ),
    ].join("\n\n");
  if (!result.formulas.length && !result.structures.length)
    return result.content;
  return [
    result.title,
    result.content,
    ...result.formulas.map((card) =>
      [
        card.label,
        card.template,
        card.usage,
        `Exemple : ${card.example}`,
        card.caution,
      ]
        .filter(Boolean)
        .join("\n"),
    ),
    ...result.structures.map((recipe) =>
      [
        recipe.title,
        recipe.mnemonic,
        ...recipe.steps.map((step, index) => `${index + 1}. ${step}`),
      ].join("\n"),
    ),
  ].join("\n\n");
}
export type AssistVersion = {
  id: string;
  action: AssistAction;
  provider: string;
  sourceText: string;
  createdAt: string;
  result: AssistContent;
};
