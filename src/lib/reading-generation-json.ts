// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { parseGeneratedJson } from "./ai/validated-json";

export class ReadingGenerationError extends Error {
  constructor(issue: string) {
    super(
      `La réponse IA reste invalide après trois essais. Réessayez ce lot ; les unités déjà vérifiées sont conservées. Détail : ${issue}`,
    );
    this.name = "ReadingGenerationError";
  }
}

/** Keep the plan and retry complete, validated batches; never salvage partial units. */
export async function generateReadingJson<T>(
  prompt: string,
  generate: (prompt: string) => Promise<string>,
  validate: (value: unknown) => T,
): Promise<T> {
  let previous = "",
    issue = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await generate(
      attempt === 0
        ? prompt
        : `${prompt}\nRépare la réponse précédente. Erreur de validation : ${issue}. Respecte exactement les IDs, le plan, le nombre de questions et le schéma demandés. Retourne le JSON complet, sans introduction ni Markdown. Réponse précédente : ${JSON.stringify(previous)}`,
    );
    try {
      return validate(parseGeneratedJson(response));
    } catch (error) {
      previous = response;
      issue =
        error instanceof SyntaxError
          ? "JSON incomplet ou invalide"
          : error instanceof Error &&
              "issues" in error &&
              Array.isArray(error.issues)
            ? error.issues
                .slice(0, 8)
                .map(
                  (item: { path: (string | number)[]; message: string }) =>
                    `${item.path.join(".")} : ${item.message}`,
                )
                .join(" ; ")
            : error instanceof Error
              ? error.message.slice(0, 1500)
              : "Schéma invalide";
    }
  }
  throw new ReadingGenerationError(issue);
}

/** Retry smaller payloads only after a batch fails content validation, never on provider failures. */
export async function generateReadingBatch<Plan, Unit>(
  plans: Plan[],
  prompt: (plans: Plan[], recovered: Unit[]) => string,
  generate: (prompt: string) => Promise<string>,
  validate: (value: unknown, plans: Plan[]) => Unit[],
): Promise<Unit[]> {
  try {
    return await generateReadingJson(prompt(plans, []), generate, (value) =>
      validate(value, plans),
    );
  } catch (error) {
    if (!(error instanceof ReadingGenerationError) || plans.length < 2)
      throw error;
    const recovered: Unit[] = [];
    for (const plan of plans) {
      const single = [plan];
      recovered.push(
        ...(await generateReadingJson(
          prompt(single, recovered),
          generate,
          (value) => validate(value, single),
        )),
      );
    }
    return recovered;
  }
}
