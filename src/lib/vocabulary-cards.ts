// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";
import { db } from "./db";
import { findCatalogEntry, reuseVocabularyCard } from "./vocabulary-catalog";
import { lexicalKey } from "./lexical-match";
import { generate, type Provider } from "./ai/client";
import { parseClosedJson } from "./ai/parse-generated-json";
import { addFrenchInflections } from "./french-morphology";
import {
  rawWordDetailsSchema,
  wordDetailsSchema,
  normalizeWord,
  type WordDetails,
} from "./vocabulary";

import { CARD_CONTENT_VERSION } from "./vocabulary-content-version";
import { compactVocabularySchema } from "./vocabulary-generation-schema";
import { VOCABULARY_HEADWORD_INSTRUCTION } from "./vocabulary-headword";
export { CARD_CONTENT_VERSION } from "./vocabulary-content-version";
export type CardGenerator = (
  provider: Provider,
  prompt: string,
) => Promise<string>;
export const generateVocabularyCard: CardGenerator = (provider, prompt) =>
  generate(provider, prompt, { feature: "word-card-update", task: "vocabulary-card" });
export async function findFamilyEntry(french: string, category: string) {
  const compatible = await reuseVocabularyCard(french, category);
  if (!compatible) {
    // A different part of speech can be a valid homograph (e.g. a noun and
    // verb with the same spelling). Only reject an exact headword collision;
    // article-stripped and inflected matches belong to lexical lookup.
    const other = await findCatalogEntry(french);
    if (
      other?.partOfSpeech &&
      other.partOfSpeech !== category &&
      lexicalKey(other.french) === lexicalKey(french)
    )
      throw new Error(
        `Catégorie incompatible pour ${french}. La fiche existante est conservée.`,
      );
  }
  return compatible;
}
const derivativesOf = (details: WordDetails) =>
  details.wordFamilyRelations.filter((item) => !["forme_feminine", "forme_masculine"].includes(item.relationType) && normalizeWord(item.form) !== normalizeWord(details.french));

/** A new card whose empty sections say so. The AI often finds nothing and forgets to write why: that costs one
 * sentence, never the whole card (GitHub issues 1 and 2, 25 Dec 2026). Only for a card just written: on a saved one,
 * an unexplained empty section is what tells the app to complete it. */
export function withEmptySectionsSaid(input: WordDetails): WordDetails {
  const { details } = coreIssues(structuredClone(input));
  return {
    ...details,
    ...(!details.synonyms.length && !details.synonymsNote.trim() ? { synonymsNote: "Aucun synonyme proche n’a été retenu pour ce sens." } : {}),
    ...(!details.antonyms.length && !details.antonymsNote.trim() ? { antonymsNote: "Aucun contraire net n’a été retenu pour ce sens." } : {}),
    ...(!derivativesOf(details).length && !details.familyNote.trim() ? { familyNote: "Aucun autre mot de la famille n’a été retenu pour ce sens." } : {}),
  };
}
/** After an answer that could not be read at all: the same request again, without showing the AI its own broken text. */
export const UNREADABLE_CARD =
  "\nTa réponse précédente n’était pas un JSON lisible. Réponds uniquement avec l’objet JSON complet : chaque accolade et chaque crochet refermés, aucun guillemet droit à l’intérieur d’un texte (utilise « »), aucune virgule en trop.";

/** The content rules a card must meet, each named by the field that breaks it, so a repair
 * can resend only that field. Returns the card with self-references removed. */
export function coreIssues(details: WordDetails) {
  const issues: {
    field: "synonyms" | "antonyms" | "wordFamilyRelations";
    message: string;
  }[] = [];
  for (const name of ["synonyms", "antonyms"] as const) {
    const seen = new Set<string>();
    const ownKey = normalizeWord(details.french);
    const hasSelfRelation = details[name].some(
      (item) => normalizeWord(item.form) === ownKey,
    );
    details[name] = details[name].filter((item) => {
      const key = normalizeWord(item.form);
      if (key === ownKey || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (!details[name].length && !details[`${name}Note`].trim()) {
      if (hasSelfRelation)
        details[`${name}Note`] =
          `Aucun ${name === "synonyms" ? "synonyme" : "antonyme"} distinct n’a été retenu pour ce sens.`;
      else
        issues.push({
          field: name,
          message: `Expliquez pourquoi la section ${name} est vide.`,
        });
    }
  }
  if (
    details.synonyms.some((item) =>
      details.antonyms.some(
        (other) => normalizeWord(item.form) === normalizeWord(other.form),
      ),
    )
  )
    issues.push({
      field: "synonyms",
      message:
        "Un terme ne peut pas être à la fois synonyme et antonyme dans ce sens.",
    });
  const derivatives = derivativesOf(details);
  if (derivatives.some((item) => !item.partOfSpeech))
    issues.push({
      field: "wordFamilyRelations",
      message: "Précisez la catégorie de chaque dérivé.",
    });
  if (!derivatives.length && !details.familyNote.trim())
    issues.push({
      field: "wordFamilyRelations",
      message: "Expliquez pourquoi il n’y a pas de famille dérivée utile.",
    });
  return { details, issues };
}
export function validateCore(input: unknown) {
  const { details, issues } = coreIssues(wordDetailsSchema.parse(input));
  if (issues.length) throw new Error(issues[0].message);
  return details;
}
export function validateComplete(input: unknown) {
  const details = validateCore(input);
  const derivatives = familyTargets(details);
  for (const target of derivatives) {
    const preview = details.familyPreviews.find(
      (item) =>
        normalizeWord(item.french) === normalizeWord(target.form) &&
        item.partOfSpeech === target.partOfSpeech,
    );
    if (!preview)
      throw new Error(`Fiche de famille manquante : ${target.form}.`);
    validateCore(preview.details);
    if (
      normalizeWord(preview.details.french) !== normalizeWord(target.form) ||
      preview.details.partOfSpeech !== target.partOfSpeech
    )
      throw new Error("La fiche de famille ne correspond pas à son entrée.");
  }
  if (
    new Set(details.familyPreviews.map((p) => normalizeWord(p.french))).size !==
    details.familyPreviews.length
  )
    throw new Error("Famille répétée.");
  return details;
}
export function familyTargets(details: WordDetails) {
  const seen = new Set([normalizeWord(details.french)]);
  return details.wordFamilyRelations
    .filter((item) => {
      const key = normalizeWord(item.form);
      if (
        !item.partOfSpeech ||
        ["forme_feminine", "forme_masculine"].includes(item.relationType) ||
        seen.has(key)
      )
        return false;
      seen.add(key);
      return true;
    })
    .slice(0, 3);
}
function baseCardPrompt(french: string, category?: string | null) {
  return `Crée une fiche complète pour le mot exact ${JSON.stringify(french)}, catégorie ${category || "à déterminer"}. Conserve son sens et son mot vedette. Français clair, exemples autonomes et traductions anglaises. Fournis synonyms et antonyms : 0 à 4 relations réellement utiles dans ce sens, avec form, partOfSpeech, english et distinction française. Une section vide doit être justifiée dans synonymsNote ou antonymsNote. Fournis au maximum trois dérivés utiles dans wordFamilyRelations avec catégorie exacte; ne confonds pas dérivation, conjugaison, genre et pluriel. Si aucun dérivé utile, explique dans familyNote. Ne crée pas de famille recursive : familyPreviews est complété par l’application. Verbes : six temps pédagogiques avec six personnes; autres catégories : conjugations vide. Prononciation IPA et approximation anglophone. Aucune invention ni quiz générique. JSON uniquement conforme à ${JSON.stringify(compactVocabularySchema(rawWordDetailsSchema))}.`;
}
export function cardPrompt(
  french: string,
  category?: string | null,
  reference?: { english: string; definitionFrench: string | null },
) {
  return (
    baseCardPrompt(french, category) + "\n" + VOCABULARY_HEADWORD_INSTRUCTION +
    (reference
      ? `\nSens à conserver dans cette fiche : ${JSON.stringify({ english: reference.english, definitionFrench: reference.definitionFrench })}. Actualise les explications de ce sens; ne change pas de sens.`
      : "")
  );
}
export async function generatedCore(
  french: string,
  category: string | null | undefined,
  provider: Provider,
  response?: string,
  call: CardGenerator = generateVocabularyCard,
  reference?: { english: string; definitionFrench: string | null },
) {
  const prompt = cardPrompt(french, category, reference);
  let correction = "", unreadable = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    // Provider failures are not invalid content and must not trigger another paid request.
    const output = response ?? (await call(provider, prompt + correction));
    try {
      const details = validateCore(withEmptySectionsSaid(wordDetailsSchema.parse(parseClosedJson(output))));
      if (
        normalizeWord(details.french) !== normalizeWord(french) ||
        (category && category !== details.partOfSpeech)
      )
        throw new Error(
          "La réponse décrit un autre mot ou une autre catégorie grammaticale.",
        );
      return wordDetailsSchema.parse(await addFrenchInflections(details));
    } catch (error) {
      // An answer that can’t be read says nothing about the card: asked once more, on top of the one repair.
      if (!response && !unreadable && error instanceof SyntaxError) {
        unreadable = true;
        correction = UNREADABLE_CARD;
        attempt--;
        continue;
      }
      if (response || attempt) throw error;
      correction = `\nCorrige cette erreur dans une réponse complète : ${error instanceof Error ? error.message : String(error)}`;
    }
  }
  throw new Error("Fiche invalide.");
}

/** Upgrade valid older cards by adding missing content, rather than rewriting their core. */
export function coreUpgradePlan(input: unknown) {
  const parsed = rawWordDetailsSchema.safeParse(input);
  if (!parsed.success) return undefined;
  const base = wordDetailsSchema.parse(input);
  base.familyPreviews = base.familyPreviews.filter((preview) => {
    try {
      validateCore(preview.details);
      return true;
    } catch {
      return false;
    }
  });
  const fields: string[] = [];
  if (!base.synonyms.length && !base.synonymsNote.trim())
    fields.push("synonyms", "synonymsNote");
  if (!base.antonyms.length && !base.antonymsNote.trim())
    fields.push("antonyms", "antonymsNote");
  const derived = base.wordFamilyRelations.filter(
    (item) =>
      !["forme_feminine", "forme_masculine"].includes(item.relationType),
  );
  if (
    (!derived.length && base.wordFamily.length) ||
    derived.some((item) => !item.partOfSpeech)
  )
    fields.push("wordFamilyRelations", "familyNote");
  else if (!derived.length && !base.familyNote.trim())
    fields.push("familyNote");
  return fields.length ? { base, fields } : undefined;
}
export function coreUpgradePrompt(
  plan: NonNullable<ReturnType<typeof coreUpgradePlan>>,
) {
  const schema = compactVocabularySchema(rawWordDetailsSchema);
  return `Complète seulement les sections manquantes de cette fiche : ${JSON.stringify({ french: plan.base.french, partOfSpeech: plan.base.partOfSpeech, english: plan.base.english, definitionFrench: plan.base.definitionFrench, wordFamily: plan.base.wordFamily })}. Retourne un objet JSON avec seulement ${JSON.stringify(plan.fields)}. Synonymes/antonymes : jusqu’à quatre relations utiles avec form, partOfSpeech, english, distinction; explique une liste vide dans sa Note. Famille : uniquement des dérivés réels, catégorie obligatoire; aucune conjugaison ou inflexion. Ne réécris pas définition, exemples, exercices, grammaire ou conjugaison. Schéma des sections : ${JSON.stringify(Object.fromEntries(plan.fields.map((field) => [field, schema.properties[field]])))}.`;
}
export async function upgradeCore(
  plan: NonNullable<ReturnType<typeof coreUpgradePlan>>,
  provider: Provider,
  response: string | undefined,
  call: CardGenerator,
) {
  let correction = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const output =
      response ?? (await call(provider, coreUpgradePrompt(plan) + correction));
    try {
      const patch = parseClosedJson(output) as Record<string, unknown>;
      const additions = Object.fromEntries(
        plan.fields
          .filter((field) => Object.prototype.hasOwnProperty.call(patch, field))
          .map((field) => [field, patch[field]]),
      );
      return validateCore({ ...plan.base, ...additions });
    } catch (error) {
      if (response || attempt) throw error;
      correction = `\nCorrige uniquement ces sections : ${error instanceof Error ? error.message : String(error)}`;
    }
  }
  throw new Error("Sections incomplètes.");
}
export async function completeCard(
  input: unknown,
  provider: Provider,
  call: CardGenerator = generateVocabularyCard,
) {
  let details = wordDetailsSchema.parse(input);
  try {
    validateCore(details);
  } catch {
    details = await generatedCore(
      details.french,
      details.partOfSpeech,
      provider,
      undefined,
      call,
    );
  }
  const previews: WordDetails["familyPreviews"] = [];
  for (const target of familyTargets(details)) {
    const cached = details.familyPreviews.find(
      (p) =>
        normalizeWord(p.french) === normalizeWord(target.form) &&
        p.partOfSpeech === target.partOfSpeech,
    );
    if (cached) {
      try {
        validateCore(cached.details);
        previews.push(cached);
        continue;
      } catch {}
    }
    const found = await findFamilyEntry(target.form, target.partOfSpeech!);
    if (
      found &&
      found.partOfSpeech &&
      found.partOfSpeech !== target.partOfSpeech
    )
      throw new Error(
        `Catégorie incompatible pour ${target.form}. La fiche existante est conservée.`,
      );
    let core: WordDetails | undefined;
    if (found?.detailsJson) {
      try {
        core = validateCore(JSON.parse(found.detailsJson));
      } catch {}
    }
    core ||= await generatedCore(
      target.form,
      target.partOfSpeech,
      provider,
      undefined,
      call,
    );
    previews.push({
      french: target.form,
      partOfSpeech: target.partOfSpeech!,
      ...(found ? { entryId: found.id } : {}),
      details: rawWordDetailsSchema.parse(core),
    });
  }
  return validateComplete({
    ...details,
    familyPreviews: previews,
    familyCards: [
      { french: details.french, partOfSpeech: details.partOfSpeech },
      ...previews.map((p) => ({
        french: p.french,
        partOfSpeech: p.partOfSpeech,
      })),
    ],
  });
}

/** Sequential bounded batch; keep valid cards and retry only missing/invalid ones once. */
export async function generatedFamilyBatch(
  targets: {
    form: string;
    partOfSpeech: string;
    upgrade?: NonNullable<ReturnType<typeof coreUpgradePlan>>;
  }[],
  provider: Provider,
  call: CardGenerator,
  onValidated: (details: WordDetails) => void,
) {
  if (targets.length > 3) throw new Error("Lot de famille trop grand.");
  const pending = new Map(
    targets.map((target) => [normalizeWord(target.form), target]),
  );
  let problem = "";
  for (let attempt = 0; attempt < 2 && pending.size; attempt++) {
    const requested = [...pending.values()].map((target) => ({
      form: target.form,
      partOfSpeech: target.partOfSpeech,
      ...(target.upgrade
        ? {
            preserve: {
              english: target.upgrade.base.english,
              definitionFrench: target.upgrade.base.definitionFrench,
            },
            onlyFields: target.upgrade.fields,
          }
        : {}),
    }));
    const prompt = `Prépare ces ${requested.length} fiches de famille exactes en une réponse : ${JSON.stringify(requested)}. Même catégorie que demandée; aucun autre mot. Chaque fiche contient définitions, prononciations, deux exemples traduits, grammaire, relations synonyms/antonyms avec distinction et justification des listes vides, dérivés réels avec catégorie ou familyNote, et exercice à quatre choix. Verbes : six temps pédagogiques et six pronoms; non-verbes conjugations vide. Ne prépare pas de fiches dérivées récursives ni de formes fléchies. Réponse JSON {"words":[fiches]} où chaque fiche respecte ${JSON.stringify(compactVocabularySchema(rawWordDetailsSchema))}.${problem ? ` Corrige seulement les fiches restantes : ${problem}` : ""}`;
    const output = await call(
      provider,
      prompt +
        " Pour une entrée avec onlyFields, fournis french et uniquement les sections demandées; conserve son sens. Ne réécris pas sa définition, ses exemples ou sa conjugaison.",
    );
    try {
      const parsed = parseClosedJson(output) as { words?: unknown[] };
      if (!Array.isArray(parsed.words))
        throw new Error("Liste words manquante.");
      for (const input of parsed.words) {
        try {
          const patch = input as Record<string, unknown>;
          const key = normalizeWord(
              typeof patch.french === "string" ? patch.french : "",
            ),
            target = pending.get(key);
          const core = validateCore(
            target?.upgrade
              ? {
                  ...target.upgrade.base,
                  ...Object.fromEntries(
                    target.upgrade.fields
                      .filter((field) =>
                        Object.prototype.hasOwnProperty.call(patch, field),
                      )
                      .map((field) => [field, patch[field]]),
                  ),
                }
              : withEmptySectionsSaid(wordDetailsSchema.parse(input)),
          );
          if (!target || core.partOfSpeech !== target.partOfSpeech)
            throw new Error("Mot ou catégorie inattendu.");
          const valid = wordDetailsSchema.parse(
            await addFrenchInflections(core),
          );
          onValidated(valid);
          pending.delete(key);
        } catch (error) {
          problem = error instanceof Error ? error.message : "Fiche invalide.";
        }
      }
    } catch (error) {
      problem = error instanceof Error ? error.message : "Lot invalide.";
    }
  }
  if (pending.size)
    throw new Error(
      `Fiches de famille manquantes ou invalides : ${[...pending.values()].map((target) => target.form).join(", ")}. ${problem}`,
    );
}

/** Preserve a valid lookup response and generate only omitted family cards. */
export async function completeLookupFamily(
  word: WordDetails,
  entries: WordDetails[],
  provider: Provider,
  call: CardGenerator = generateVocabularyCard,
) {
  const targets = familyTargets(validateCore(word));
  // A provider may supply a different category for the same family word.
  // Keep the category requested by the root card before repairing omissions;
  // otherwise the repair appends a second preview for that same headword.
  const unique = new Map<string, WordDetails>();
  const usable = (entry: WordDetails) => {
    try { validateCore(entry); return true; } catch { return false; }
  };
  for (const entry of entries) {
    const key = normalizeWord(entry.french);
    if (key === normalizeWord(word.french)) continue;
    const target = targets.find((item) => normalizeWord(item.form) === key);
    if (target && entry.partOfSpeech !== target.partOfSpeech) continue;
    const previous = unique.get(key);
    if (!previous || (!usable(previous) && usable(entry))) unique.set(key, entry);
  }
  const completed = [...unique.values()];
  const missing = targets.filter(
    (target) =>
      !completed.some(
        (entry) =>
          normalizeWord(entry.french) === normalizeWord(target.form) &&
          entry.partOfSpeech === target.partOfSpeech,
      ),
  );
  const repairs = completed.flatMap((entry) => {
    try {
      validateCore(entry);
      return [];
    } catch {
      const upgrade = coreUpgradePlan(entry);
      return [
        {
          form: entry.french,
          partOfSpeech: entry.partOfSpeech,
          ...(upgrade ? { upgrade } : {}),
        },
      ];
    }
  });
  if (repairs.length)
    await generatedFamilyBatch(repairs, provider, call, (details) => {
      const index = completed.findIndex(
        (entry) =>
          normalizeWord(entry.french) === normalizeWord(details.french) &&
          entry.partOfSpeech === details.partOfSpeech,
      );
      completed[index] = details;
    });
  if (missing.length)
    await generatedFamilyBatch(
      missing.map((target) => ({
        form: target.form,
        partOfSpeech: target.partOfSpeech!,
      })),
      provider,
      call,
      (details) => {
        completed.push(details);
      },
    );
  // Required previews take priority over optional extra family suggestions.
  completed.sort(
    (a, b) =>
      Number(
        targets.some((t) => normalizeWord(t.form) === normalizeWord(b.french)),
      ) -
      Number(
        targets.some((t) => normalizeWord(t.form) === normalizeWord(a.french)),
      ),
  );
  const selected = completed.slice(0, 3);
  validateComplete({
    ...word,
    familyPreviews: selected.map((details) => ({
      french: details.french,
      partOfSpeech: details.partOfSpeech,
      details,
    })),
  });
  return selected;
}

export async function contentMetadata(id: string) {
  const rows = await db.$queryRaw<
    Array<{ cardContentVersion: number; contentRevision: number }>
  >`SELECT cardContentVersion, contentRevision FROM VocabularyItem WHERE id=${id}`;
  return rows[0];
}
export async function refreshSavedCard(
  id: string,
  details: WordDetails,
  originalJson: string | null,
  revision: number,
) {
  const valid = validateComplete(details);
  if (originalJson) {
    try {
      const previous = JSON.parse(originalJson);
      valid.tags = [...new Set([...valid.tags, ...(previous.tags || [])])];
    } catch {}
  }
  const count =
    await db.$executeRaw`UPDATE VocabularyItem SET detailsJson=${JSON.stringify(valid)}, english=${valid.english}, definitionFrench=${valid.definitionFrench}, grammarFrench=${valid.grammarFrench}, contextSentence=${valid.examples[0].french}, cardContentVersion=${CARD_CONTENT_VERSION}, contentRevision=contentRevision+1, contentUpdatedAt=${new Date()} WHERE id=${id} AND saved=1 AND contentRevision=${revision} AND detailsJson IS ${originalJson}`;
  if (!count)
    throw new Error(
      "La fiche a changé pendant sa génération. Réessayez sans écraser vos modifications.",
    );
}
