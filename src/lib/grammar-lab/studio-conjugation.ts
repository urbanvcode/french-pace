// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { z } from "zod";

/** Paradigms a Studio lesson may display; labels match the lexicon builder. */
export const STUDIO_PARADIGMS = [
  "Présent",
  "Imparfait",
  "Passé simple",
  "Futur simple",
  "Passé composé",
  "Plus-que-parfait",
  "Futur antérieur",
  "Conditionnel présent",
  "Conditionnel passé",
  "Subjonctif présent",
  "Subjonctif passé",
  "Impératif présent",
] as const;

/** The author chooses the paradigm and verbs; forms always come from the lexicon. */
export const studioConjugationRequestSchema = z.object({
  paradigm: z.enum(STUDIO_PARADIGMS),
  verbs: z.array(z.string().trim().min(2).max(40)).min(1).max(3),
  note: z.string().trim().max(400).optional(),
});

export type StudioConjugationRow = {
  person: string;
  /** Clitics and auxiliary for compound forms (« m’étais »), empty otherwise. */
  auxiliary: string;
  /** Simple form, or the past participle with agreement marks (« parti·e·s »). */
  form: string;
  /** Length of the shared stem in `form`, so the ending can be emphasised. */
  stem: number;
};
export type StudioConjugationTable = {
  verb: string;
  auxiliary?: "avoir" | "être";
  rows: StudioConjugationRow[];
};
export type StudioConjugation = {
  paradigm: (typeof STUDIO_PARADIGMS)[number];
  note?: string;
  tables: StudioConjugationTable[];
  source: "LEFFF";
};

const vowel = /^[aeiouyhàâäéèêëîïôöùûü]/i;
const elided: Record<string, string> = { je: "j’" };
const ÊTRE_FORMS = new Set(
  "suis es est sommes êtes sont étais était étions étiez étaient serai seras sera serons serez seront serais serait serions seriez seraient sois soit soyons soyez soient"
    .split(" "),
);
const PLURAL = new Set(["nous", "vous", "ils/elles"]);
const series = (...items: string[]) => items.map((item) => item.split(" "));
const ENDINGS: Partial<Record<(typeof STUDIO_PARADIGMS)[number], string[][]>> = {
  Présent: series("e es e ons ez ent", "s s t ons ez ent", "ds ds d ons ez ent", "x x t ons ez ent"),
  Imparfait: series("ais ais ait ions iez aient"),
  "Passé simple": series("ai as a âmes âtes èrent", "is is it îmes îtes irent", "us us ut ûmes ûtes urent"),
  "Futur simple": series("ai as a ons ez ont"),
  "Conditionnel présent": series("ais ais ait ions iez aient"),
  "Subjonctif présent": series("e es e ions iez ent"),
  "Impératif présent": series("e ons ez", "s ons ez"),
};
/** Simple-tense clitics of a pronominal verb, in person order; the lexicon omits them. */
function reflexive(verb: string) {
  if (!/^(?:se\s|s['’])/i.test(verb.trim())) return null;
  return ["me", "te", "se", "nous", "vous", "se"];
}

function displayPerson(pronoun: string, next: string, subjunctive: boolean) {
  const person =
    vowel.test(next) && elided[pronoun] ? elided[pronoun] : pronoun;
  if (!subjunctive) return person;
  return /^[iea]/i.test(person) ? `qu’${person}` : `que ${person}`;
}

/** Turn a lexicon paradigm into rows a learner reads as real forms. */
export function studioConjugationTable(
  verb: string,
  paradigm: (typeof STUDIO_PARADIGMS)[number],
  forms: { pronoun: string; form: string }[],
): StudioConjugationTable {
  const imperative = paradigm.startsWith("Impératif");
  const subjunctive = paradigm.startsWith("Subjonctif");
  const compound = forms.every((entry) => entry.form.trim().includes(" "));
  let auxiliary: StudioConjugationTable["auxiliary"];
  // 1. Separate clitics/auxiliary from the form the ending belongs to.
  const split = forms.map(({ pronoun, form }) => {
    if (!compound) return { pronoun, lead: "", form: form.trim() };
    const words = form.trim().split(/\s+/);
    const participle = words.pop()!;
    const lead = words.join(" ");
    auxiliary = ÊTRE_FORMS.has(lead.split(/[\s’']/).pop() || "")
      ? "être"
      : "avoir";
    return { pronoun, lead, form: participle };
  });
  // 2. Simple tenses of pronominal verbs: the lexicon omits the clitic.
  const clitics = !compound && !imperative ? reflexive(verb) : null;
  if (clitics)
    split.forEach((row, i) => {
      const clitic = clitics[i];
      row.lead =
        vowel.test(row.form) && /e$/.test(clitic)
          ? `${clitic.slice(0, -1)}’`
          : clitic;
    });
  // 3. Emphasise an ending only when every row ends with the standard ending
  // of one series; irregular forms (sois, aille) are shown whole.
  const endings = compound
    ? undefined
    : (ENDINGS[paradigm] || []).find((list) =>
        split.every(
          (row, i) =>
            row.form.endsWith(list[i]) && row.form.length > list[i].length + 1,
        ),
      );
  // 4. Person last, so elision follows what is actually written next.
  const rows = split.map((row, i) => ({
    person: imperative
      ? ""
      : displayPerson(row.pronoun, row.lead || row.form, subjunctive),
    auxiliary: row.lead,
    // Masculine singular from the lexicon; show the agreement to make.
    form:
      compound && auxiliary === "être"
        ? row.form + (PLURAL.has(row.pronoun) ? "·e·s" : "·e")
        : row.form,
    stem: endings ? row.form.length - endings[i].length : 0,
  }));
  return { verb, ...(compound ? { auxiliary } : {}), rows };
}

/** Where the lexicon names a paradigm differently from the lesson's label. */
const LEXICON_LABEL: Partial<Record<(typeof STUDIO_PARADIGMS)[number], string>> = {
  "Passé simple": "Passé simple · littéraire",
};

/** Lexicon-backed tables for a lesson; throws a repairable message for unusable verbs. */
export async function buildStudioConjugation(
  request: z.infer<typeof studioConjugationRequestSchema>,
): Promise<StudioConjugation> {
  const { verifiedParadigm } = await import("../french-morphology");
  const tables: StudioConjugationTable[] = [];
  const missing: string[] = [];
  for (const verb of [...new Set(request.verbs.map((v) => v.trim()))]) {
    const table = await verifiedParadigm(verb, LEXICON_LABEL[request.paradigm] ?? request.paradigm);
    if (table) tables.push(studioConjugationTable(verb, request.paradigm, table.forms));
    else missing.push(verb);
  }
  if (missing.length)
    throw new Error(
      `construction.conjugation.verbs : forme « ${request.paradigm} » introuvable dans le lexique pour ${missing.join(", ")}. Choisissez des verbes courants à l’infinitif, sans verbe dont l’auxiliaire change selon le sens (descendre, monter, passer, sortir…) pour un temps composé.`,
    );
  return {
    paradigm: request.paradigm,
    ...(request.note ? { note: request.note } : {}),
    tables,
    source: "LEFFF",
  };
}

/** Topics whose subject is verb forms must show a table; others never do. */
export function conjugationRequirement(category: string) {
  if (category === "temps" || category === "modes") return "required";
  if (category === "verbes") return "optional";
  return "forbidden";
}
