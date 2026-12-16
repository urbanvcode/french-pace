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

export const formulaInstruction = `Utilise un français clair et courant : titres de 2 à 5 mots (par exemple « Commencer la lettre », pas « Interpellation protocolaire »), usage en une seule phrase courte, exemple concret et court. Évite le jargon et les longs préambules; content est une seule phrase de 25 mots maximum. Les emplacements entre crochets doivent être précis ([votre demande], [le bénéfice], [le destinataire]) plutôt que le vague [à adapter]. Crée une fiche de mémorisation adaptée au genre, au destinataire, au registre et au niveau de CET exercice. Propose 4 à 8 formules réutilisables (formulas : label, template avec emplacements [à adapter], usage expliquant quand et avec quel registre l'utiliser, example bref appliqué à la consigne, caution précisant les limites ou erreurs à éviter), et 1 à 3 recettes de structure (structures : title, mnemonic court pour retenir l'ordre, steps de 2 à 5 étapes). Le contenu est un bref mode d'emploi, pas une réponse complète. Pour une correspondance, inclure ouverture et congé adaptés; pour récit, opinion, synthèse ou article, privilégier narration, argumentation, transitions ou synthèse sans salutations artificielles. Ne présente aucune formule particulière comme universellement obligatoire : distingue les exigences explicites de la consigne des conventions et des suggestions. Les astuces sont des repères souples, jamais des règles universelles ni un texte à recopier. Ne mélange pas les registres. N'invente pas d'exigences officielles d'examen.`;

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
