// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { asLeftBlank, toReviewItem, type ReviewItem } from "@/components/quiz-system";
import { analyseItem, type RawAnswer } from "@/lib/quiz/answer-analysis";
import type { QuizItem, QuizItemOf } from "@/lib/quiz/schema";
import realSamples from "./choice-samples.json";

/**
 * Sample only: finished attempts for the results screen, opened with `&results=`. Each goes through
 * `analyseItem`, the code a real mount uses, so what is drawn is what real data would give. Verdicts
 * are written here because no server grades these attempts.
 */
export type Verdict = "correct" | "partial" | "incorrect";
export type Fixture = {
  item: QuizItem;
  raw: RawAnswer;
  graded: Verdict | null;
  /** Really left empty, as opposed to not kept. */
  leftBlank?: boolean;
};

export const resultStates = ["all-right", "mixed", "all-wrong", "partial", "long", "missing", "missing-all", "formats", "real"] as const;
export type ResultState = (typeof resultStates)[number];

const base = (id: string, text: string, why: string, section?: string, instruction?: string) => ({
  v: 1 as const,
  id,
  prompt: { text, ...(section ? { section } : {}), ...(instruction ? { instruction } : {}) },
  rationale: { whyCorrect: why, perOption: [], evidence: [] },
  targets: {},
});

export const choiceItem = (
  id: string,
  text: string,
  options: string[],
  correctIndex: number,
  why: string,
  section?: string,
): QuizItemOf<"choice"> => ({ ...base(id, text, why, section), kind: "choice", options, correctIndex });

const reading = "Compréhension";
const words = "Vocabulaire";
const grammar = "Grammaire";

const bibliothecaires = choiceItem(
  "bibliothecaires",
  "Que peut-on dire du rôle des bibliothécaires depuis cette expérience ?",
  ["Ils ont quitté la bibliothèque pour travailler dans les écoles.", "Ils s’occupent davantage d’animation que de prêt.", "Ils ouvrent la bibliothèque le soir à la place de la mairie."],
  1,
  "Le texte dit qu’ils consacrent leurs journées aux ateliers et aux visites : leur travail a changé.",
  reading,
);
const frequentation = choiceItem(
  "frequentation",
  "Quand la fréquentation a-t-elle le plus augmenté ?",
  ["Le matin.", "À midi.", "Le soir.", "Le dimanche."],
  2,
  "La fréquentation a doublé, « surtout le soir ».",
  reading,
);
const ton = choiceItem(
  "ton",
  "Quel est le ton général du texte ?",
  ["Plutôt favorable.", "Très inquiet.", "Ironique."],
  0,
  "Le texte présente des résultats positifs, sans réserve marquée.",
  reading,
);
const emprunter = choiceItem(
  "emprunter",
  "Dans le texte, « emprunter un livre » veut dire :",
  ["l’acheter", "le prendre pour le rendre plus tard", "le lire sur place"],
  1,
  "Emprunter, c’est prendre pour un temps, avec l’idée de rendre.",
  words,
);
const subjonctif = choiceItem(
  "subjonctif",
  "Il faut que la mairie ___ un nouveau local.",
  ["trouve", "trouvera", "trouvait"],
  0,
  "Après « il faut que », le verbe se met au subjonctif.",
  grammar,
);

const orderItem = (section?: string): QuizItemOf<"order"> => ({
  ...base("ordre", "Remettez les étapes dans l’ordre du récit.", "Le récit suit la journée, du matin au soir.", section),
  kind: "order",
  items: [
    { id: "a", text: "La bibliothèque ouvre sans personnel." },
    { id: "b", text: "Les habitants laissent un mot." },
    { id: "c", text: "Les bibliothécaires lisent les mots le lendemain." },
  ],
  correctOrder: ["a", "b", "c"],
});
const matchItem = (section?: string): QuizItemOf<"match"> => ({
  ...base("paires", "Associez chaque mot à sa définition.", "Chaque mot a son sens courant dans le texte.", section),
  kind: "match",
  pairs: [
    { left: "un atelier", right: "une activité en petit groupe" },
    { left: "une visite", right: "un déplacement chez quelqu’un" },
    { left: "un prêt", right: "le fait de donner pour un temps" },
  ],
});
const classifyItem = (section?: string): QuizItemOf<"classify"> => ({
  ...base("classement", "Classez ces informations.", "Le texte distingue ce qui est dit de ce qui reste à vérifier.", section),
  kind: "classify",
  items: [
    { id: "i1", text: "La fréquentation a doublé." },
    { id: "i2", text: "Le soir attire le plus de monde." },
    { id: "i3", text: "Les écoles veulent le même système." },
  ],
  categories: [
    { id: "dit", label: "Dit dans le texte" },
    { id: "pas", label: "Pas dans le texte" },
  ],
  correctCategories: { i1: "dit", i2: "dit", i3: "pas" },
});
const gapItem = (section?: string): QuizItemOf<"gapText"> => ({
  ...base("lacunes", "Complétez le dialogue.", "« En revanche » oppose, « pourtant » surprend.", section),
  kind: "gapText",
  turns: [
    { speaker: "A", french: "La salle est {{g1}} ouverte le soir ?", english: "" },
    { speaker: "B", french: "Oui, {{g2}} le dimanche, elle reste fermée.", english: "" },
  ],
  speakerNames: { A: "Lina", B: "Omar" },
  gaps: [
    { id: "g1", options: ["désormais", "autrefois"], correctIndex: 0 },
    { id: "g2", options: ["en revanche", "donc"], correctIndex: 0 },
  ],
});
const buildItem = (section?: string): QuizItemOf<"build"> => ({
  ...base("phrase", "Construisez la phrase.", "Le pronom se place avant le verbe conjugué.", section),
  kind: "build",
  tokens: ["Je", "le", "lui", "ai", "rendu", "hier"],
  answer: "Je le lui ai rendu hier",
});
const repeatItem = (id: string, section?: string): QuizItemOf<"repeat"> => ({
  ...base(id, "Répétez la phrase.", "", section),
  kind: "repeat",
  audioText: "La bibliothèque reste ouverte jusqu’à vingt-deux heures.",
});
const typedItem = (section?: string): QuizItemOf<"legacyTyped"> => ({
  ...base("ecrit", "Reformulez : « Les habitants empruntent seuls. »", "", section),
  kind: "legacyTyped",
  expectedAnswer: "Les habitants empruntent sans aide.",
  acceptedAnswers: ["Les habitants empruntent tout seuls."],
  source: { from: "activity", fields: {} },
});

const picked = (index: number): RawAnswer => ({ index });
const gaps = (one: string, two: string): RawAnswer => ({
  text: JSON.stringify([
    { id: "g1", answer: one },
    { id: "g2", answer: two },
  ]),
});
const pairs = (one: string, two: string, three: string): RawAnswer => ({
  text: JSON.stringify([
    { left: "un atelier", right: one },
    { left: "une visite", right: two },
    { left: "un prêt", right: three },
  ]),
});
const order = (...ids: string[]): RawAnswer => ({ text: JSON.stringify({ order: ids }) });
const sorted = (i1: string, i2: string, i3: string): RawAnswer => ({ text: JSON.stringify({ categories: { i1, i2, i3 } }) });

const right = (item: QuizItemOf<"choice">): Fixture => ({ item, raw: picked(item.correctIndex), graded: "correct" });
const wrong = (item: QuizItemOf<"choice">): Fixture => ({
  item,
  raw: picked((item.correctIndex + 1) % item.options.length),
  graded: "incorrect",
});

const renamed = <T extends QuizItem>(item: T, id: string, section?: string): T => ({
  ...item,
  id,
  prompt: { ...item.prompt, section },
});

/** A long exam: three parts, 39 questions, right more often than not. */
function longAttempt(): Fixture[] {
  const shapes = [frequentation, ton, emprunter, subjonctif, bibliothecaires];
  const parts = ["Partie 1 : documents courts", "Partie 2 : articles de presse", "Partie 3 : textes d’opinion"];
  return Array.from({ length: 39 }, (_, index) => {
    const item = renamed(shapes[index % shapes.length], `long-${index + 1}`, parts[Math.floor(index / 13)]);
    return index % 4 === 1 ? wrong(item) : right(item);
  });
}

function realAttempt(): Fixture[] {
  return (realSamples as { key: string; question: string; instruction?: string; sourceText?: string; errorSpan?: string; section?: string; options: string[]; correctIndex: number; explanation: string }[]).map(
    (row, index) => {
      const item: QuizItemOf<"choice"> = {
        ...base(row.key, row.question, row.explanation, row.section, row.instruction),
        kind: "choice",
        options: row.options,
        correctIndex: row.correctIndex,
      };
      item.prompt = { ...item.prompt, ...(row.sourceText ? { sourceText: row.sourceText } : {}), ...(row.errorSpan ? { errorSpan: row.errorSpan } : {}) };
      return index % 2 ? right(item) : wrong(item);
    },
  );
}

const fixtures: Record<ResultState, () => Fixture[]> = {
  "all-right": () => [bibliothecaires, frequentation, ton, emprunter, subjonctif].map(right),
  mixed: () => [
    right(bibliothecaires),
    wrong(frequentation),
    right(ton),
    right(emprunter),
    { item: matchItem(words), raw: pairs("une activité en petit groupe", "le fait de donner pour un temps", "un déplacement chez quelqu’un"), graded: "partial" },
    wrong(subjonctif),
    { item: buildItem(grammar), raw: { text: "Je le lui ai rendu hier" }, graded: "correct" },
  ],
  "all-wrong": () => [bibliothecaires, frequentation, ton, emprunter].map(wrong),
  partial: () => [
    { item: gapItem(), raw: gaps("désormais", "donc"), graded: "partial" },
    { item: matchItem(), raw: pairs("une activité en petit groupe", "le fait de donner pour un temps", "un déplacement chez quelqu’un"), graded: "partial" },
    { item: classifyItem(), raw: sorted("dit", "pas", "pas"), graded: "partial" },
    { item: orderItem(), raw: order("a", "c", "b"), graded: "partial" },
    { item: buildItem(), raw: { text: "Je lui le ai rendu hier" }, graded: "partial" },
  ],
  long: longAttempt,
  missing: () => [
    right(bibliothecaires),
    wrong(frequentation),
    { item: ton, raw: {}, graded: "correct" },
    { item: emprunter, raw: {}, graded: null, leftBlank: true },
    { item: gapItem(), raw: { text: JSON.stringify([{ id: "g1", answer: "désormais" }]) }, graded: "partial" },
    { item: orderItem(), raw: {}, graded: "incorrect" },
    { item: repeatItem("repeter-perdu"), raw: {}, graded: "incorrect" },
  ],
  "missing-all": () => [
    { item: bibliothecaires, raw: {}, graded: "incorrect" },
    { item: frequentation, raw: {}, graded: null },
    { item: matchItem(), raw: {}, graded: "incorrect" },
  ],
  formats: () => [
    right(renamed(bibliothecaires, "choix-juste")),
    wrong(renamed(frequentation, "choix-faux")),
    { item: orderItem(), raw: order("b", "a", "c"), graded: "incorrect" },
    { item: renamed(orderItem(), "ordre-juste"), raw: order("a", "b", "c"), graded: "correct" },
    { item: matchItem(), raw: pairs("une activité en petit groupe", "le fait de donner pour un temps", "un déplacement chez quelqu’un"), graded: "partial" },
    { item: classifyItem(), raw: sorted("dit", "pas", "pas"), graded: "partial" },
    { item: gapItem(), raw: gaps("autrefois", "en revanche"), graded: "partial" },
    { item: buildItem(), raw: { text: "Je lui le ai rendu hier" }, graded: "incorrect" },
    { item: repeatItem("repeter"), raw: { text: "repeated" }, graded: "correct" },
    { item: typedItem(), raw: { text: "Les habitants prennent les livres seuls." }, graded: "partial" },
    { item: renamed(typedItem(), "ecrit-ancien"), raw: {}, graded: "incorrect" },
    { item: renamed(ton, "choix-autre"), raw: { text: "Une réponse d’une ancienne version." }, graded: "incorrect" },
    { item: { ...renamed(ton, "choix-sans-cle"), correctIndex: 9 }, raw: picked(0), graded: null },
    {
      item: {
        ...renamed(frequentation, "choix-raisons"),
        rationale: {
          whyCorrect: "",
          evidence: [],
          perOption: [
            { answer: "Le soir.", why: "Le texte dit « surtout le soir »." },
            { answer: "Le matin.", why: "Le matin n’est jamais cité." },
          ],
        },
      },
      raw: picked(0),
      graded: "incorrect",
    },
  ],
  real: realAttempt,
};

const toReview = ({ item, raw, graded, leftBlank }: Fixture, index: number): ReviewItem => {
  const reviewed = toReviewItem(analyseItem({ item, number: index + 1, raw, graded }));
  return leftBlank ? asLeftBlank(reviewed) : reviewed;
};

/** What the sample's server sends when the attempt ends, and only then. */
export const reviewOf = (list: Fixture[]) => list.map(toReview);
export const fixturesOf = (state: ResultState) => fixtures[state]();
