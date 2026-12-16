// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Locate a written ending without changing the attested form or its clitics. */
export function conjugationEnding(
  form: string,
  pronoun: string,
  tense: string,
  mood: string,
  kind: string,
): { stem: string; ending: string } {
  const person = [
    "je",
    "tu",
    "il/elle/on",
    "nous",
    "vous",
    "ils/elles",
  ].indexOf(pronoun);
  const label = `${tense} ${pronoun}`.toLocaleLowerCase("fr");
  let candidates: string[] = [];
  if (
    kind === "périphrase" ||
    (kind === "non_personnel" && /infinitif/.test(label))
  ) {
    candidates = ["er", "ir", "re"];
  } else if (
    kind === "composé" ||
    (kind === "non_personnel" && /passé/.test(label))
  ) {
    candidates = [
      "ées",
      "és",
      "ée",
      "é",
      "ies",
      "ie",
      "is",
      "i",
      "ues",
      "ue",
      "us",
      "u",
      "tes",
      "te",
      "ts",
      "t",
    ];
  } else if (kind === "non_personnel") {
    candidates = ["ant"];
  } else if (person >= 0) {
    let series: string[][];
    if (/imparfait/.test(label) && mood === "subjonctif") {
      series = [
        "asse asses ât assions assiez assent",
        "isse isses ît issions issiez issent",
        "usse usses ût ussions ussiez ussent",
        "insse insses înt inssions inssiez inssent",
      ].map((s) => s.split(" "));
    } else if (/imparfait/.test(label) || mood === "conditionnel") {
      series = ["ais ais ait ions iez aient".split(" ")];
    } else if (/futur/.test(label)) {
      series = ["ai as a ons ez ont".split(" ")];
    } else if (/passé simple/.test(label)) {
      series = [
        "ai as a âmes âtes èrent",
        "is is it îmes îtes irent",
        "us us ut ûmes ûtes urent",
        "ins ins int înmes întes inrent",
      ].map((s) => s.split(" "));
    } else if (mood === "impératif") {
      series = ["e e e ons ez ent", "s s s ons ez ent"].map((s) => s.split(" "));
    } else if (mood === "subjonctif") {
      series = ["e es e ions iez ent".split(" ")];
    } else {
      series = [
        "e es e ons ez ent",
        "s s t ons ez ent",
        "ds ds d ons ez ent",
        "x x t ons ez ent",
      ].map((s) => s.split(" "));
    }
    candidates = series.map((s) => s[person]);
  }
  const word = form.match(/[\p{L}]+$/u)?.[0] || "";
  const ending =
    candidates.find(
      (suffix) => word.endsWith(suffix) && word.length > suffix.length,
    ) || "";
  return { stem: ending ? form.slice(0, -ending.length) : form, ending };
}
