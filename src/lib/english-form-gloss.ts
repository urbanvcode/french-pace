// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Turns a dictionary meaning ("to be") into the meaning of the conjugated form
// a learner hovered ("would be"). Only tenses with one dependable English shape
// are handled; imparfait, subjonctif and infinitives return undefined so the
// caller keeps the dictionary meaning instead of guessing.

const irregular = new Map(
  (
    "arise arose arisen|awake awoke awoken|bear bore borne|beat beat beaten|" +
    "become became become|begin began begun|bend bent bent|bet bet bet|" +
    "bind bound bound|bite bit bitten|bleed bled bled|blow blew blown|" +
    "break broke broken|bring brought brought|build built built|burn burnt burnt|" +
    "buy bought bought|catch caught caught|choose chose chosen|come came come|" +
    "cost cost cost|creep crept crept|cut cut cut|deal dealt dealt|dig dug dug|" +
    "do did done|draw drew drawn|dream dreamt dreamt|drink drank drunk|" +
    "drive drove driven|eat ate eaten|fall fell fallen|feed fed fed|feel felt felt|" +
    "fight fought fought|find found found|flee fled fled|fly flew flown|" +
    "forbid forbade forbidden|forget forgot forgotten|forgive forgave forgiven|" +
    "freeze froze frozen|get got got|give gave given|go went gone|grow grew grown|" +
    "hang hung hung|have had had|hear heard heard|hide hid hidden|hit hit hit|" +
    "hold held held|hurt hurt hurt|keep kept kept|kneel knelt knelt|know knew known|" +
    "lay laid laid|lead led led|lean leant leant|leap leapt leapt|learn learnt learnt|" +
    "leave left left|lend lent lent|let let let|lie lay lain|light lit lit|lose lost lost|" +
    "make made made|mean meant meant|meet met met|pay paid paid|put put put|" +
    "quit quit quit|read read read|ride rode ridden|ring rang rung|rise rose risen|" +
    "run ran run|say said said|see saw seen|seek sought sought|sell sold sold|" +
    "send sent sent|set set set|sew sewed sewn|shake shook shaken|shine shone shone|" +
    "shoot shot shot|show showed shown|shrink shrank shrunk|shut shut shut|" +
    "sing sang sung|sink sank sunk|sit sat sat|sleep slept slept|slide slid slid|" +
    "speak spoke spoken|spend spent spent|spill spilt spilt|spin spun spun|" +
    "spread spread spread|stand stood stood|steal stole stolen|stick stuck stuck|" +
    "sting stung stung|strike struck struck|swear swore sworn|sweep swept swept|" +
    "swim swam swum|swing swung swung|take took taken|teach taught taught|" +
    "tear tore torn|tell told told|think thought thought|throw threw thrown|" +
    "understand understood understood|wake woke woken|wear wore worn|weep wept wept|" +
    "win won won|wind wound wound|withdraw withdrew withdrawn|write wrote written|" +
    "undergo underwent undergone|undertake undertook undertaken|" +
    "overcome overcame overcome|mistake mistook mistaken|foresee foresaw foreseen"
  )
    .split("|")
    .map((entry) => {
      const [base, past, participle] = entry.split(" ");
      return [base, { past, participle }] as const;
    }),
);

const shortClosedSyllable = /^[^aeiou]*[aeiou][^aeiouwxy]$/;

function third(verb: string) {
  if (verb === "have") return "has";
  if (/(?:s|x|z|ch|sh|o)$/.test(verb)) return `${verb}es`;
  if (/[^aeiou]y$/.test(verb)) return `${verb.slice(0, -1)}ies`;
  return `${verb}s`;
}

function regularPast(verb: string) {
  if (verb.endsWith("e")) return `${verb}d`;
  if (/[^aeiou]y$/.test(verb)) return `${verb.slice(0, -1)}ied`;
  if (shortClosedSyllable.test(verb)) return `${verb}${verb.at(-1)}ed`;
  return `${verb}ed`;
}

function ing(verb: string) {
  if (verb.endsWith("ie")) return `${verb.slice(0, -2)}ying`;
  if (/[^eoy]e$/.test(verb) && verb !== "be") return `${verb.slice(0, -1)}ing`;
  if (shortClosedSyllable.test(verb)) return `${verb}${verb.at(-1)}ing`;
  return `${verb}ing`;
}

type Person = { person: 1 | 2 | 3; plural: boolean } | null;

function inflect(verb: string, label: string, person: Person) {
  const singularSpeaker = person && !person.plural && person.person !== 2;
  if (label.startsWith("conditionnel présent")) return `would ${verb}`;
  if (label.startsWith("indicatif futur simple")) return `will ${verb}`;
  if (label.startsWith("impératif")) return verb;
  if (label.startsWith("participe présent")) return ing(verb);
  if (label.startsWith("gérondif présent")) return ing(verb);
  if (label.startsWith("participe passé"))
    return verb === "be" ? "been" : irregular.get(verb)?.participle || regularPast(verb);
  if (!person) return undefined;
  if (label.startsWith("indicatif présent")) {
    if (verb === "be")
      return singularSpeaker ? (person.person === 1 ? "am" : "is") : "are";
    return person.person === 3 && !person.plural ? third(verb) : verb;
  }
  if (label.startsWith("indicatif passé simple")) {
    if (verb === "be") return singularSpeaker ? "was" : "were";
    return irregular.get(verb)?.past || regularPast(verb);
  }
  return undefined;
}

function personOf(label: string): Person {
  const match = label.match(/([123])(?:re|e) personne du (singulier|pluriel)/);
  return match
    ? {
        person: Number(match[1]) as 1 | 2 | 3,
        plural: match[2] === "pluriel",
      }
    : null;
}

export function englishFormGloss(
  english: string | undefined,
  label: string | undefined,
) {
  if (!english || !label) return undefined;
  const person = personOf(label);
  const senses = english
    .split(/\s*[/;,]\s*/)
    .map((sense) => sense.trim())
    .filter((sense) => /^to\s+[a-z]/i.test(sense))
    .slice(0, 2);
  const forms = senses
    .map((sense) => {
      const [verb, ...rest] = sense.replace(/^to\s+/i, "").split(/\s+/);
      const form = inflect(verb.toLocaleLowerCase("en"), label, person);
      return form ? [form, ...rest].join(" ") : undefined;
    })
    .filter((form): form is string => !!form);
  return forms.length === senses.length && forms.length
    ? [...new Set(forms)].join(" / ")
    : undefined;
}
