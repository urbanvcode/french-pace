// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";

const writtenQuiz = (schema: any) => schema?.anyOf?.find((option: any) => option.type !== "null") ?? schema;

/** AI supplies lexical content; the app supplies links and verified morphology. */
export function compactVocabularySchema(schema: z.ZodType) {
  const localFields = new Set([
    "inflections",
    "conjugationReference",
    "familyCards",
    "familyPreviews",
  ]);
  function compact(value: any): any {
    if (Array.isArray(value)) return value.map(compact);
    if (!value || typeof value !== "object") return value;
    const result: any = {};
    for (const [key, item] of Object.entries(value)) {
      if (key === "properties")
        result[key] = Object.fromEntries(
          Object.entries(item as object)
            .filter(([name]) => !localFields.has(name))
            // A saved card may have no quiz, but the model always writes one.
            .map(([name, child]) => [name, compact(name === "exercise" ? writtenQuiz(child) : child)]),
        );
      else if (key === "required" && Array.isArray(item))
        result[key] = item.filter((name) => !localFields.has(name));
      else result[key] = compact(item);
    }
    return result;
  }
  return compact(z.toJSONSchema(schema));
}
