// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { lessonThemeInstruction } from "@/lib/lesson-theme";
import { cleanLexicalText } from "./french-expression-text";
import { z } from "zod";
import { CARD_CONTENT_VERSION } from "./vocabulary-content-version";
import { compactVocabularySchema } from "./vocabulary-generation-schema";
import { db } from "./db";
import { cefr } from "./schemas";
import { addVocabularyThemeTags } from "./vocabulary-themes";
import { VOCABULARY_HEADWORD_INSTRUCTION } from "./vocabulary-headword";
const text = z.string().trim().min(1).max(2500);
export const tenses = [
  "présent",
  "passé composé",
  "imparfait",
  "futur simple",
  "conditionnel présent",
  "subjonctif présent",
] as const;
export const pronouns = [
  "je",
  "tu",
  "il/elle/on",
  "nous",
  "vous",
  "ils/elles",
] as const;
export function sanitizeWordInput(raw: any): any {
  if (!raw || typeof raw !== "object") return raw;
  const w = { ...raw };

  if (typeof w.french === "string") w.french = w.french.trim();
  if (typeof w.english !== "string" || !w.english.trim()) {
    w.english =
      typeof w.definitionFrench === "string" && w.definitionFrench.trim()
        ? w.definitionFrench.trim()
        : "English meaning";
  }

  // Conjugations: strictly default to [] for non-verbs or if missing/null
  if (w.partOfSpeech !== "verbe" || !Array.isArray(w.conjugations)) {
    w.conjugations = [];
  } else {
    w.conjugations = w.conjugations.map((table: any) => {
      if (!table || !table.forms || Array.isArray(table.forms) || typeof table.forms !== "object") return table;
      return { ...table, forms: Object.entries(table.forms).map(([pronoun, form]) => ({ pronoun, form })) };
    });
  }

  // Exercise: null means it was left out on purpose. If missing or malformed, provide an
  // accurate contextual question.
  if (w.exercise === null) {
    /* A card whose quiz couldn't be fixed: no question is better than a made-up one. */
  } else if (
    !w.exercise ||
    typeof w.exercise !== "object" ||
    !Array.isArray(w.exercise.options) ||
    w.exercise.options.length !== 4
  ) {
    const wordFr =
      typeof w.french === "string" && w.french ? w.french : "ce terme";
    const correctMeaning =
      typeof w.english === "string" && w.english.trim()
        ? w.english.trim()
        : typeof w.definitionFrench === "string" && w.definitionFrench.trim()
          ? w.definitionFrench.trim()
          : "Sens principal";
    w.exercise = {
      question: `Quel est le sens correct ou l'usage approprié de « ${wordFr} » ?`,
      options: [
        correctMeaning,
        "Sens opposé ou antonyme",
        "Faux ami ou sens impropre",
        "Terme sans rapport contextuel",
      ],
      correctIndex: 0,
      explanation: `« ${wordFr} » correspond précisément à : ${correctMeaning}.`,
    };
  } else {
    // Ensure distinct options
    const opts = (w.exercise.options || []).map((o: any) =>
      String(o || "").trim(),
    );
    const uniqueOpts = new Set<string>();
    const cleanedOpts: string[] = [];
    opts.forEach((o: string, idx: number) => {
      let opt = o || `Option ${idx + 1}`;
      let counter = 2;
      while (uniqueOpts.has(opt.toLowerCase())) {
        opt = `${opt} (${counter++})`;
      }
      uniqueOpts.add(opt.toLowerCase());
      cleanedOpts.push(opt);
    });
    while (cleanedOpts.length < 4) {
      cleanedOpts.push(`Distracteur ${cleanedOpts.length + 1}`);
    }
    w.exercise.options = cleanedOpts.slice(0, 4);
    if (
      typeof w.exercise.correctIndex !== "number" ||
      w.exercise.correctIndex < 0 ||
      w.exercise.correctIndex > 3
    ) {
      w.exercise.correctIndex = 0;
    }
    if (
      typeof w.exercise.question !== "string" ||
      !w.exercise.question.trim()
    ) {
      w.exercise.question = `Que signifie « ${w.french || "ce terme"} » ?`;
    }
    if (
      typeof w.exercise.explanation !== "string" ||
      !w.exercise.explanation.trim()
    ) {
      w.exercise.explanation = `Explication pour « ${w.french || "ce terme"} ».`;
    }
  }

  // Tags
  w.tags = Array.isArray(w.tags)
    ? [...new Set(w.tags.filter((tag: unknown): tag is string => typeof tag === "string").map((tag: string) => tag.trim().slice(0, 150)).filter(Boolean))]
    : [];

  // Collocations & WordFamily
  if (!Array.isArray(w.collocations) || w.collocations.length === 0) {
    w.collocations = ["usage courant"];
  }
  if (!Array.isArray(w.wordFamily)) {
    w.wordFamily = [];
  }
  if (!Array.isArray(w.wordFamilyRelations)) w.wordFamilyRelations = [];
  else w.wordFamilyRelations = w.wordFamilyRelations.map((relation: unknown) => {
    if (!relation || typeof relation !== "object" || Array.isArray(relation)) return relation;
    const entry = relation as Record<string, unknown>;
    if (typeof entry.relationType !== "string") return relation;
    const label = entry.relationType.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase().replace(/[\s-]+/g, "_");
    const aliases: Record<string, string> = {
      nominalization: "nominalisation", noun: "nominalisation", nom_derive: "nominalisation",
      adjective: "adjectif_derive", adjectival: "adjectif_derive", adjectif: "adjectif_derive", derived_adjective: "adjectif_derive",
      adverb: "adverbe_derive", adverbial: "adverbe_derive", adverbe: "adverbe_derive", derived_adverb: "adverbe_derive",
      feminine: "forme_feminine", feminin: "forme_feminine", masculine: "forme_masculine", masculin: "forme_masculine",
    };
    const canonical = aliases[label] || label;
    const allowed = ["nominalisation", "adjectif_derive", "adverbe_derive", "forme_feminine", "forme_masculine", "related"];
    // A family card takes one headword. Generated relations sometimes group
    // two fully spelled gender forms, such as « qualitatif, qualitative ».
    const pair =
      (entry.partOfSpeech === "nom" || entry.partOfSpeech === "adjectif") &&
      typeof entry.form === "string"
        ? entry.form.trim().match(/^([\p{L}\p{M}’'-]+)\s*[/,]\s*([\p{L}\p{M}’'-]+)$/u)
        : null;
    const note = typeof entry.note === "string" ? entry.note.trim() : "";
    const noteWithVariant = pair && [note, `Variante : ${pair[2]}.`].filter(Boolean).join(" ");
    // Unknown derivation labels must not block an otherwise valid whole entry.
    return {
      ...entry,
      form: pair?.[1] ?? entry.form,
      ...(noteWithVariant && noteWithVariant.length <= 200 ? { note: noteWithVariant } : {}),
      relationType: allowed.includes(canonical) ? canonical : "related",
    };
  });
  if (!Array.isArray(w.inflections)) w.inflections = [];

  // Examples
  if (!Array.isArray(w.examples) || w.examples.length < 2) {
    const ex1 =
      Array.isArray(w.examples) && w.examples[0] && w.examples[0].french
        ? w.examples[0]
        : {
            french: `Voici un exemple illustrant « ${w.french || "ce terme"} ».`,
            english: `Here is an example with "${w.english || "this term"}".`,
          };
    const ex2 =
      Array.isArray(w.examples) && w.examples[1] && w.examples[1].french
        ? w.examples[1]
        : {
            french: `On utilise souvent « ${w.french || "ce terme"} » au quotidien.`,
            english: `One often uses "${w.english || "this term"}" in daily life.`,
          };
    w.examples = [ex1, ex2];
  }

  // Common mistake
  if (typeof w.commonMistake !== "string" || !w.commonMistake.trim()) {
    w.commonMistake =
      "Veillez à respecter le registre et les prépositions associées.";
  }
  if (typeof w.commonMistakeEnglish !== "string") {
    w.commonMistakeEnglish = "";
  }

  // Nouns gender & plural
  if (w.partOfSpeech === "nom") {
    if (!w.gender || w.gender === "sans objet") {
      w.gender = "masculin";
    }
    if (typeof w.plural !== "string" || !w.plural.trim()) {
      w.plural = `${w.french}s`;
    }
  }

  return w;
}

export const rawWordDetailsSchema = z
  .object({
    french: z.string().trim().min(1).max(100),
    english: text,
    definitionFrench: z.string().max(2000).default(""),
    grammarFrench: z.string().max(2000).default(""),
    partOfSpeech: z.enum([
      "nom",
      "verbe",
      "adjectif",
      "adverbe",
      "locution",
      "préposition",
    ]),
    cefrLevel: cefr,
    pronunciation: text,
    pronunciationSimple: z.string().trim().max(120).default(""),
    gender: z.enum([
      "masculin",
      "féminin",
      "masculin et féminin",
      "sans objet",
    ]),
    plural: z.string().max(200),
    register: z.enum(["familier", "courant", "soutenu"]),
    usageFrequency: z
      .enum(["very_common", "common", "occasional", "rare"])
      .optional(),
    notes: text,
    examples: z
      .array(z.object({ french: text, english: text }))
      .min(2)
      .max(4),
    collocations: z.array(text).min(1).max(5),
    wordFamily: z.array(text).max(6),
    synonyms: z
      .array(
        z.object({
          form: text,
          partOfSpeech: text,
          english: text,
          distinction: text,
        }),
      )
      .max(4)
      .default([]),
    antonyms: z
      .array(
        z.object({
          form: text,
          partOfSpeech: text,
          english: text,
          distinction: text,
        }),
      )
      .max(4)
      .default([]),
    synonymsNote: z.string().max(500).default(""),
    antonymsNote: z.string().max(500).default(""),
    familyNote: z.string().max(500).default(""),
    familyCards: z
      .array(
        z.object({
          french: z.string().trim().min(1).max(100),
          partOfSpeech: z.enum([
            "nom",
            "verbe",
            "adjectif",
            "adverbe",
            "locution",
            "préposition",
          ]),
        }),
      )
      .max(20)
      .default([]),
    wordFamilyRelations: z
      .array(
        z.object({
          form: z.string().trim().min(1).max(100),
          relationType: z.enum([
            "nominalisation",
            "adjectif_derive",
            "adverbe_derive",
            "forme_feminine",
            "forme_masculine",
            "related",
          ]),
          partOfSpeech: z
            .enum([
              "nom",
              "verbe",
              "adjectif",
              "adverbe",
              "locution",
              "préposition",
            ])
            .nullable()
            .default(null),
          note: z.string().trim().max(200).default(""),
        }),
      )
      .max(8)
      .default([]),
    inflections: z
      .array(
        z.object({
          form: z.string().trim().min(1).max(250),
          partOfSpeech: z.enum(["nom", "verbe", "adjectif", "adverbe"]),
          features: z.array(z.string().max(50)).max(20).default([]),
          source: z.literal("LEFFF").default("LEFFF"),
        }),
      )
      .max(300)
      .default([]),
    conjugationReference: z
      .array(
        z.object({
          mood: z.enum([
            "indicatif",
            "conditionnel",
            "subjonctif",
            "impératif",
            "formes",
            "constructions",
          ]),
          tense: z.string().trim().min(1).max(80),
          label: z.string().trim().min(1).max(100),
          kind: z.enum([
            "simple",
            "composé",
            "non_personnel",
            "impératif",
            "périphrase",
          ]),
          source: z.enum(["LEFFF", "construction", "IA"]),
          // Non-personal verb forms include every attested past-participle agreement
          // from LEFFF, which can exceed the ten forms in a regular finite paradigm.
          forms: z
            .array(z.object({ pronoun: z.string().max(80), form: text }))
            .max(100),
          note: z.string().trim().max(300).optional(),
        }),
      )
      .max(30)
      .default([]),
    commonMistake: text,
    commonMistakeEnglish: z.string().trim().default(""),
    // Saved series historically appended their title (up to 150 characters)
    // as a tag. Read it without discarding all other card details.
    tags: z.array(z.string().trim().max(150)).default([]),
    conjugations: z
      .array(
        z.object({
          tense: z.enum(tenses),
          forms: z
            .array(z.object({ pronoun: z.enum(pronouns), form: text }))
            .length(6),
        }),
      )
      .max(6)
      .default([]),
    exercise: z
      .object({
        question: text,
        options: z.array(text).length(4),
        correctIndex: z.number().int().min(0).max(3),
        explanation: text,
      })
      .nullable(),
  })
  .superRefine((w, ctx) => {
    if (
      w.partOfSpeech === "verbe" &&
      new Set(w.conjugations.map((c) => c.tense)).size !== 6
    )
      ctx.addIssue({
        code: "custom",
        message: "Verbs need all six essential conjugation tables.",
      });
    if (w.partOfSpeech !== "verbe" && w.conjugations.length)
      ctx.addIssue({
        code: "custom",
        message: "Only verbs have conjugation tables.",
      });
    if (
      w.partOfSpeech === "nom" &&
      (w.gender === "sans objet" || !w.plural.trim())
    )
      ctx.addIssue({
        code: "custom",
        message: "Nouns need their gender and plural.",
      });
    for (const c of w.conjugations)
      if (new Set(c.forms.map((f) => f.pronoun)).size !== 6)
        ctx.addIssue({
          code: "custom",
          message: "Every conjugation table needs all six pronouns.",
        });
    if (w.exercise && new Set(w.exercise.options.map((o) => o.toLowerCase())).size !== 4)
      ctx.addIssue({
        code: "custom",
        message: "Quiz options must be distinct.",
      });
  });

export const completeWordShape = rawWordDetailsSchema.safeExtend({
  familyPreviews: z
    .array(
      z.object({
        french: z.string().min(1).max(100),
        partOfSpeech: z.string().min(1).max(50),
        entryId: z.string().optional(),
        details: z.preprocess(sanitizeWordInput, rawWordDetailsSchema),
      }),
    )
    .max(20)
    .default([]),
});
export const wordDetailsSchema = z.preprocess(
  (val) => sanitizeWordInput(val),
  completeWordShape,
);

export type WordDetails = z.infer<typeof completeWordShape>;

export const dailyWordsSchema = z.preprocess(
  (input: any) => {
    if (input && typeof input === "object" && Array.isArray(input.words)) {
      return {
        ...input,
        words: input.words.map(sanitizeWordInput),
      };
    }
    return input;
  },
  z.object({
    words: z.array(wordDetailsSchema).min(1).max(20),
  }),
);
export const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}(?:[ #\-_].*)?$/)
  .refine((s) => {
    const base = s.slice(0, 10);
    return (
      !Number.isNaN(Date.parse(base)) &&
      new Date(base).toISOString().slice(0, 10) === base
    );
  }, "Use a real calendar date.");
export function normalizeWord(word: string) {
  return cleanLexicalText(word)
    .normalize("NFC")
    .toLocaleLowerCase("fr")
    .replace(/[’‘]/g, "'")
    .replace(/^(?:le |la |les |un |une |des |l')/, "")
    .replace(/\s+/g, " ")
    .trim();
}
function duplicateKey(word: string) {
  return normalizeWord(word)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}' ]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
export function findDuplicateVocabularyWords(
  candidates: string[],
  existing: string[] = [],
) {
  const existingKeys = new Set(existing.map(duplicateKey));
  const seen = new Set<string>();
  const duplicates: string[] = [];
  for (const candidate of candidates) {
    const key = duplicateKey(candidate);
    if (existingKeys.has(key) || seen.has(key)) duplicates.push(candidate);
    seen.add(key);
  }
  return Array.from(new Set(duplicates));
}
export type DailyWordFocus =
  | "balanced"
  | "nouns"
  | "verbs"
  | "adjectives"
  | "adverbs"
  | "connectors"
  | "expressions"
  | null;
export const dailyWordFocus = (focus?: string | null): DailyWordFocus =>
  (["balanced", "nouns", "verbs", "adjectives", "adverbs", "connectors", "expressions"].includes(focus ?? "") ? focus : null) as DailyWordFocus;
export function vocabularyFocusInstruction(focus: DailyWordFocus = null) {
  return (
    focus === "nouns"
      ? "Choisis exclusivement des noms français concrets et utiles sur ce thème : exactement un nom par entrée, aucun verbe, adjectif, adverbe, connecteur, expression ou phrase. Pour un thème d'objets comme les vêtements, couvre des objets distincts et courants (par exemple une chaussure, une robe), et donne chaque nom sous sa forme canonique au singulier avec son article correct; renseigne son pluriel dans le champ grammatical prévu. Ne transforme pas chaque nom en phrase ou en collocation."
      : focus === "verbs"
        ? "Choisis surtout des verbes et tournures verbales utiles dans cette situation."
        : focus === "connectors"
          ? "Choisis des connecteurs logiques et expressions qui organisent une conversation sur ce thème."
          : focus === "expressions"
            ? "Choisis des expressions naturelles, collocations et locutions réellement employées dans cette situation."
            : focus === "adjectives"
              ? "Choisis exclusivement des adjectifs français utiles pour décrire le thème : un adjectif par entrée, sous sa forme canonique masculine singulière; indique les formes féminine et plurielle pertinentes dans la grammaire et les inflections. N'inclus ni nom, verbe, adverbe, connecteur, expression ni phrase."
              : focus === "adverbs"
                ? "Choisis exclusivement des adverbes français utiles dans ce thème : un adverbe par entrée, sous sa forme canonique invariable. N'inclus ni nom, verbe, adjectif, connecteur, expression ni phrase."
                : focus === "balanced"
                  ? "Crée un mélange équilibré de noms, verbes, adjectifs, adverbes et expressions utiles."
                  : "Aucun type grammatical n'est imposé : choisis librement les mots ou expressions les plus utiles et naturels pour ce thème, et varie les catégories grammaticales selon le sujet."
  );
}
export async function vocabularyPrompt(
  theme: string,
  count: number,
  focus:
    | "balanced"
    | "nouns"
    | "verbs"
    | "adjectives"
    | "adverbs"
    | "connectors"
    | "expressions"
    | null = null,
  knownWords?: string[],
) {
  const { readVocabularyCatalog } = await import("./vocabulary-catalog");
  const known = knownWords
    ? knownWords.map((french) => ({ french }))
    : await readVocabularyCatalog();
  const focusInstruction = vocabularyFocusInstruction(focus);
  return `Tu es un lexicographe et professeur de français précis. Retourne uniquement du JSON. Génère exactement ${count} mots ou expressions français NOUVEAUX et directement utiles dans une conversation réelle ${lessonThemeInstruction(theme)} ${focusInstruction} Priorité au français oral courant et aux mots fréquents qu'un apprenant peut réutiliser immédiatement. Évite le vocabulaire rare, littéraire, administratif ou technique sauf si le thème le demande précisément. Pour une situation personnelle ou familiale, privilégie les mots et expressions qui servent à se présenter, parler de ses proches, décrire sa vie et poser des questions simples. Chaque entrée reçoit son propre niveau CECR A1, A2, B1, B2, C1 ou C2 selon sa fréquence et sa difficulté réelles. Renseigne aussi usageFrequency pour chaque mot selon son usage réel au quotidien : very_common (très fréquent), common (courant), occasional (occasionnel) ou rare. Évalue une locution dans son ensemble. C’est une estimation qualitative, pas un rang de corpus; ne classe pas automatiquement un terme spécialisé comme rare. Varie naturellement les niveaux quand le vocabulaire du thème le justifie; ne donne jamais un seul niveau à toute la série. Utilise la forme canonique (infinitif pour un verbe, article avec un nom). ${VOCABULARY_HEADWORD_INSTRUCTION} Évite tous les mots déjà enregistrés ci-dessous, y compris les variantes d'article et de casse. Le français est la langue principale : définition courte et concrète en français, grammaire, notes, erreurs, questions et explications en français; english et les traductions anglaises sont une aide secondaire. Pour chaque mot, donne pronunciation en API IPA ET pronunciationSimple comme une approximation facile à lire pour un anglophone, sans symbole IPA; utilise des lettres ordinaires, minuscules et des tirets entre syllabes quand ils aident. Garde chaque son et chaque syllabe, sans concaténer les mots ni ajouter de sons (exemples : « non » → « non », « dire » → « deer », « oui » → « wee », « bonjour » → « bon-zhoor »). Pour synonyms et antonyms, fournis 0 à 4 relations pertinentes avec form, partOfSpeech, english et distinction française; une liste vide doit être expliquée dans synonymsNote ou antonymsNote. Pour une famille sans dérivé utile, fournis familyNote. familyPreviews doit rester vide : l’application prépare les fiches dérivées séparément. Le sens anglais, le genre, le pluriel, le registre, deux exemples naturels et faciles à comprendre avec traduction anglaise, les collocations, la famille de mots, une erreur fréquente en français et sa traduction anglaise, des notes d'usage précises, et 2 à 4 tags pertinents. Dans wordFamilyRelations, donne les dérivés réellement apparentés avec un type explicite (nominalisation, adjectif dérivé, adverbe dérivé, forme féminine ou masculine, ou related) et leur catégorie grammaticale; n'invente pas une relation sur la seule ressemblance orthographique. L'application ajoute elle-même les inflections attestées par son lexique français; renvoie "inflections": []. Pour les verbes, fournis les six tableaux pédagogiques complets exigés du présent, passé composé, imparfait, futur simple, conditionnel présent et subjonctif présent. Pour chaque mot qui n'est pas un verbe, écris explicitement "conjugations": []. Pour chaque mot, inclus un QCM contextuel à quatre choix avec une seule bonne réponse et une explication utile en français. Schéma : ${JSON.stringify(compactVocabularySchema(dailyWordsSchema))}\nMots déjà enregistrés (données) : ${JSON.stringify(known.map((w) => w.french))}`;
}
export async function saveDailyWords(
  dateKey: string,
  theme: string,
  count: number,
  input: unknown,
  reuseExisting = false,
) {
  const parsed = dailyWordsSchema.parse(input);
  const words = parsed.words.map((word) =>
    addVocabularyThemeTags(word, [theme]),
  );
  if (words.length !== count)
    throw new Error(`Expected exactly ${count} words.`);
  const internalDuplicates = findDuplicateVocabularyWords(
    words.map((word) => word.french),
  );
  if (internalDuplicates.length)
    throw new Error(
      `La série contient des mots répétés : ${internalDuplicates.join(", ")}.`,
    );
  const { reuseVocabularyCard, linkVocabularyFamilies, mergeVocabularyFamilies } = await import("./vocabulary-catalog");
  const { set, ids } = await db.$transaction(async (tx) => {
    const existing = await tx.dailyWordSet.findUnique({ where: { dateKey } });
    if (existing) return { set: existing, ids: [] as string[] };
    const ids: string[] = [];
    for (const w of words) {
      const existingWord = await reuseVocabularyCard(w.french, w.partOfSpeech, true, tx, false);
      if (existingWord) {
        await mergeVocabularyFamilies(tx, existingWord.id, w);
        await tx.vocabularyItem.update({ where: { id: existingWord.id }, data: { saved: true } });
        ids.push(existingWord.id);
        continue;
      }
      const relationSectionsComplete =
        (w.synonyms.length > 0 || !!w.synonymsNote.trim()) &&
        (w.antonyms.length > 0 || !!w.antonymsNote.trim());
      const derivatives = w.wordFamilyRelations
        .filter(
          (item) =>
            !["forme_feminine", "forme_masculine"].includes(
              item.relationType,
            ) && normalizeWord(item.form) !== normalizeWord(w.french),
        )
        .slice(0, 3);
      const familyComplete = derivatives.length
        ? derivatives.every((item) =>
            w.familyPreviews.some(
              (preview) =>
                normalizeWord(preview.french) === normalizeWord(item.form) &&
                preview.partOfSpeech === item.partOfSpeech,
            ),
          )
        : !!w.familyNote.trim();
      const contentVersion =
        relationSectionsComplete && familyComplete ? CARD_CONTENT_VERSION : 0;
      const tags = Array.from(
        new Set([...(w.tags || []), ...(theme.trim().length <= 50 ? [theme.toLowerCase().trim()] : [])]),
      ).filter(Boolean);
      const detailsWithTags = wordDetailsSchema.parse({ ...w, tags });
      const data = {
        french: w.french,
        english: w.english,
        definitionFrench: w.definitionFrench,
        grammarFrench: w.grammarFrench,
        partOfSpeech: w.partOfSpeech,
        cefrLevel: w.cefrLevel,
        contextSentence: w.examples[0].french,
        notes: w.notes,
        status: "to_learn",
        detailsJson: JSON.stringify(detailsWithTags),
        saved: true,
      };
      const word = await tx.vocabularyItem.create({
        data: { ...data, normalizedKey: normalizeWord(w.french) },
      });
      await tx.$executeRaw`UPDATE VocabularyItem SET cardContentVersion=${contentVersion}, contentRevision=1, contentUpdatedAt=${new Date()} WHERE id=${word.id}`;
      ids.push(word.id);
    }
    const set = await tx.dailyWordSet.create({
      data: { dateKey, cefrLevel: "Mixte", theme, wordIdsJson: JSON.stringify(ids) },
    });
    return { set, ids };
  }, { timeout: 15_000 });

  // Family linking scans the saved catalog. Keep it outside the write transaction
  // so those reads cannot expire the transaction before the set is created.
  for (const id of ids) {
    try {
      await linkVocabularyFamilies(db, id);
    } catch (error) {
      console.warn("Could not link vocabulary family after saving a daily series.", error);
    }
  }
  return set;
}
