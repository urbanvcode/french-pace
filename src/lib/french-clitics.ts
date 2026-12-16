// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Hyphenated verb forms that no dictionary lists as such: an inverted subject
 * (« pense-t-elle », « dit-il ») or pronouns after an imperative (« donne-moi »,
 * « allez-y »). Real compounds (« peut-être », « grand-mère ») are found whole
 * first; this split only applies when the remaining part is a verb.
 */
const SUBJECTS = "je|tu|il|elle|on|nous|vous|ils|elles";
const OBJECTS = "moi|toi|le|la|les|lui|leur|nous|vous|y|en|[mt]['’](?:en|y)";

export type CliticSplit = {
  verb: string;
  pronouns: string[];
  kind: "inversion" | "imperative" | "est-ce";
  euphonicT: boolean;
  /** « qu' » or « n' » before « est-ce ». */
  prefix?: string;
};

export function splitFrenchClitics(form: string): CliticSplit | null {
  const value = form.normalize("NFC").trim();
  const estCe = value.match(/^(?:(qu|n)['’])?(est)-ce$/iu);
  if (estCe)
    return {
      verb: estCe[2],
      pronouns: ["ce"],
      kind: "est-ce",
      euphonicT: false,
      prefix: estCe[1]?.toLocaleLowerCase("fr"),
    };
  const inversion = value.match(new RegExp(`^(.+?)(-t)?-(${SUBJECTS})$`, "iu"));
  // « donnez-nous » is an imperative; « pouvez-vous » a question: nous/vous
  // after a verb is decided by the sentence, not the form.
  if (inversion && !(/^(?:nous|vous)$/iu.test(inversion[3]) && !inversion[2]))
    return {
      verb: inversion[1],
      pronouns: [inversion[3].toLocaleLowerCase("fr")],
      kind: "inversion",
      euphonicT: !!inversion[2],
    };
  const imperative = value.match(new RegExp(`^(.+?)((?:-(?:${OBJECTS}))+)$`, "iu"));
  if (imperative)
    return {
      verb: imperative[1],
      pronouns: imperative[2]
        .split("-")
        .filter(Boolean)
        .map((pronoun) => pronoun.toLocaleLowerCase("fr").replace("’", "'")),
      kind: "imperative",
      euphonicT: false,
    };
  return null;
}

/** « pouvez-vous ? » versus « donnez-nous ! »: a question mark after the form decides. */
export function resolveNousVous(split: CliticSplit, form: string, context: string) {
  if (split.kind !== "imperative" || !/^(?:nous|vous)$/u.test(split.pronouns.join(" ")))
    return split;
  const at = context.toLocaleLowerCase("fr").indexOf(form.toLocaleLowerCase("fr"));
  const rest = at < 0 ? "" : context.slice(at + form.length);
  const question = /^[^.!?]*\?/u.test(rest);
  return question ? { ...split, kind: "inversion" as const } : split;
}

const capitalized = (text: string) => text.charAt(0).toLocaleUpperCase("fr") + text.slice(1);

/** One plain sentence for the popup: what the form means and why it looks like this. */
export function cliticNote(split: CliticSplit, form: string, lemma: string, context: string) {
  const verb = split.verb.toLocaleLowerCase("fr");
  if (split.kind === "est-ce")
    return split.prefix === "qu"
      ? "« Qu'est-ce que » pose une question sur une chose : Qu'est-ce que tu fais ? = Tu fais quoi ?"
      : split.prefix === "n"
        ? "« N'est-ce pas ? » demande une confirmation, comme « non ? » à la fin d'une phrase."
        : "« Est-ce que » transforme une phrase en question sans changer l'ordre des mots : Est-ce que tu viens ? = Tu viens ?";
  if (split.kind === "imperative")
    return `« ${form} » = ${verb} (${lemma}, pour donner un ordre ou un conseil) + ${split.pronouns.join(" + ")}. Après un ordre, ces petits mots se placent après le verbe.`;
  const subject = split.pronouns[0];
  const plain = `${/^je$/u.test(subject) && /^[aeéèêiouyh]/iu.test(verb) ? "j'" : `${subject} `}${verb}`;
  const at = context.toLocaleLowerCase("fr").indexOf(form.toLocaleLowerCase("fr"));
  const sentence = at < 0 ? "" : context.slice(at + form.length);
  const question = /^[^.!?]*\?/u.test(sentence);
  const reported = !question && /[«»“”"—:]/u.test(context);
  const why = question
    ? "sous forme de question : le sujet passe après le verbe"
    : reported
      ? "après des paroles rapportées, le sujet passe après le verbe"
      : "le sujet passe après le verbe";
  return `« ${form} » = « ${capitalized(plain)} », ${why}.${split.euphonicT ? ` Le « t » ne veut rien dire : il s'ajoute seulement pour la prononciation, entre deux voyelles (a-t-il, va-t-on).` : ""}`;
}
