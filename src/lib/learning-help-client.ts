// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  learningHelpSchema,
  normalizeHelpText,
  type LearningHelpAction,
} from "./learning-help";
import { contextHelpSchema } from "./word-context-result";
import { sessionAIKey, withSessionAI } from "./session-ai-cache";

export type HelpRequest = {
  action: LearningHelpAction;
  text: string;
  context: string;
  provider: string;
};
export async function loadLearningHelp(input: HelpRequest) {
  const key = sessionAIKey(
    "learning-help-v1",
    input.provider,
    input.action,
    normalizeHelpText(input.text),
    normalizeHelpText(input.context),
  );
  const result = await withSessionAI(key, async () => {
    const contextual = input.action === "context";
    const translating = input.action === "translate";
    const response = await fetch(
      contextual
        ? "/api/vocabulary/context"
        : translating
          ? "/api/vocabulary/translate"
          : "/api/learning-help",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          contextual
            ? {
                word: input.text,
                sentence: input.context || input.text,
                provider: input.provider,
              }
            : input,
        ),
      },
    );
    let body: { error?: string; help?: unknown; translation?: unknown };
    try {
      body = await response.json();
      if (!body || typeof body !== "object")
        throw new Error("Invalid response");
    } catch {
      throw new Error(
        "La connexion IA a renvoyé une réponse invalide. Réessayez.",
      );
    }
    if (!response.ok)
      throw new Error(body.error || "Cette aide est indisponible. Réessayez.");
    const parsed = contextual
      ? contextHelpSchema.safeParse(body.help)
      : learningHelpSchema.safeParse(
          translating
            ? { kind: "translate", translation: body.translation }
            : body.help,
        );
    if (!parsed.success)
      throw new Error(
        "L’aide reçue est incomplète. Réessayez ou vérifiez votre connexion IA.",
      );
    const help = contextual
      ? { ...parsed.data, kind: "context" as const }
      : learningHelpSchema.parse(parsed.data);
    if (help.kind !== input.action)
      throw new Error("Le résultat ne correspond pas à l’aide demandée.");
    return learningHelpSchema.parse(help);
  });
  return learningHelpSchema.parse(result);
}
