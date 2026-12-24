// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { PLAIN_QUESTIONS } from "@/lib/quiz/plain-questions";
import { lessonThemeInstruction } from "@/lib/lesson-theme";
import { z } from "zod";
import { currentFormat } from "@/lib/exams/formats";

export const taskTypes = [
  "everyday",
  "sentence_cloze",
  "text_cloze",
  "comparison",
  "graph",
  "professional",
  "press",
] as const;
export const taskLabels: Record<TaskType, string> = {
  everyday: "Documents du quotidien",
  sentence_cloze: "Phrases à compléter",
  text_cloze: "Textes à compléter",
  comparison: "Lecture rapide de quatre textes",
  graph: "Lecture de graphiques",
  professional: "Documents administratifs et professionnels",
  press: "Articles de presse",
};
export type TaskType = (typeof taskTypes)[number];
export const examConfigSchema = z.object({
  exam: z.enum(["tcf", "tef"]),
  scope: z.enum(["short", "medium", "full", "targeted"]),
  focus: z.enum(taskTypes).default("everyday"),
  level: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]),
  theme: z.string().trim().max(180).default(""),
  instructions: z.string().max(4000).default(""),
});
export type ExamConfig = z.infer<typeof examConfigSchema>;
export type UnitPlan = {
  id: string;
  type: TaskType;
  count: number;
  level: string;
  order: number;
};
export const letterSchema = z.enum(["A", "B", "C", "D"]);
export type Letter = z.infer<typeof letterSchema>;
const text = z.string().trim().min(1).max(12000);
const documentSchema = z.object({
  id: text,
  kind: z.enum(["note", "email", "notice", "label", "schedule", "article"]),
  title: text,
  body: text,
  heading: z.string().max(1000).default(""),
  rows: z.array(z.array(text).min(2).max(5)).max(20).default([]),
});
const chartSchema = z.object({
  id: text,
  title: text,
  labels: z.array(text).min(3).max(12),
  values: z.array(z.number().finite()).min(3).max(12),
  axisLabel: text,
});
const questionSchema = z.object({
  id: text,
  difficultyLevel: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]).optional(),
  difficultyReason: z.string().max(1000).optional(),
  questionFrench: text,
  options: z.object({ A: text, B: text, C: text, D: text }),
  correctOption: letterSchema,
  sourceIds: z.array(text).min(1).max(4),
  blank: z.number().int().min(1).max(2).optional(),
  targetSkill: z.enum([
    "main_idea",
    "detail",
    "inference",
    "tone_opinion",
    "author_purpose",
    "paraphrase",
    "reference",
    "sequence",
    "claim_evidence",
  ]),
  explanation: text,
  distractorNotes: z.object({ A: text, B: text, C: text, D: text }),
  evidence: z.object({
    sourceId: text,
    quote: z.string().max(12000),
    reasoning: text,
  }),
});
export const unitSchema = z.object({
  difficultyLevel: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]).optional(),
  id: text,
  type: z.enum(taskTypes),
  documents: z.array(documentSchema).max(4),
  charts: z.array(chartSchema).max(4),
  graphCondition: z
    .object({
      maximumAt: text,
      minimumAt: text,
      range: z.number().nonnegative(),
    })
    .optional(),
  questions: z.array(questionSchema).min(1).max(2),
});
export type ExamUnit = z.infer<typeof unitSchema>;
export type ExamQuestion = ExamUnit["questions"][number];
export type PublicQuestion = Omit<
  ExamQuestion,
  "correctOption" | "explanation" | "distractorNotes" | "evidence" | "difficultyReason"
>;
export type PublicUnit = Omit<ExamUnit, "questions" | "graphCondition"> & {
  questions: PublicQuestion[];
};
export type PublicExam = {
  title: string;
  config: ExamConfig;
  units: PublicUnit[];
  count: number;
  durationSeconds: number;
};

/** The app's even rising spread for a full exam (open question `level-spread`: an app choice). */
export const levelSpread = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export const spreadLevel = (index: number, total: number) =>
  levelSpread[Math.min(5, Math.floor((index / total) * 6))];

/** Shorter series and targeted practice are the app's own, not part of either exam. */
const TCF_SERIES = { medium: 20, short: 12 } as const;
const TCF_SERIES_SPLIT = { everyday: 0.25, professional: 0.55 } as const;
const TEF_SERIES = {
  medium: [4, 3, 1, 2, 1, 2, 2],
  short: [2, 2, 1, 1, 1, 1, 1],
} as const;
const TEF_TARGETED = { shared: 6, single: 12 } as const;

/** Questions per unit for a task type, from the exam's reading parts. */
function questionsPerUnit(exam: ExamConfig["exam"], type: TaskType) {
  return (
    currentFormat(exam).reading.parts.find((part) => part.type === type)
      ?.questionsPerUnit ?? 1
  );
}

/** Units of a full exam, in order, from the format data. */
function fullExamUnits(exam: ExamConfig["exam"]) {
  return currentFormat(exam).reading.parts.flatMap((part) =>
    Array.from(
      {
        length:
          (part.lastQuestion - part.firstQuestion + 1) / part.questionsPerUnit,
      },
      () => ({ type: part.type as TaskType, count: part.questionsPerUnit }),
    ),
  );
}

export function makeBlueprint(config: ExamConfig): UnitPlan[] {
  const units: UnitPlan[] = [];
  const add = (type: TaskType, n: number, count = 1) => {
    for (let i = 0; i < n; i++)
      units.push({
        id: `u${units.length + 1}`,
        type,
        count,
        level: config.level,
        order: units.length,
      });
  };
  if (config.exam === "tcf") {
    const tcfTypes = currentFormat("tcf").reading.parts.map((part) => part.type);
    if (config.scope === "targeted" && !tcfTypes.includes(config.focus))
      throw new Error(
        "Ce type de tâche appartient au TEF. Choisissez des documents, des textes professionnels ou des articles pour le TCF.",
      );
    if (config.scope === "full")
      for (const unit of fullExamUnits("tcf")) add(unit.type, 1, unit.count);
    else {
      const total = config.scope === "targeted" ? TCF_SERIES.short : TCF_SERIES[config.scope];
      for (let i = 0; i < total; i++)
        add(
          config.scope === "targeted"
            ? config.focus
            : i < total * TCF_SERIES_SPLIT.everyday
              ? "everyday"
              : i < total * TCF_SERIES_SPLIT.professional
                ? "professional"
                : "press",
          1,
          questionsPerUnit("tcf", config.scope === "targeted" ? config.focus : "everyday"),
        );
    }
  } else if (config.scope === "targeted") {
    const shared = questionsPerUnit("tef", config.focus) > 1;
    add(
      config.focus,
      shared ? TEF_TARGETED.shared : TEF_TARGETED.single,
      questionsPerUnit("tef", config.focus),
    );
  } else if (config.scope === "full") {
    for (const unit of fullExamUnits("tef")) add(unit.type, 1, unit.count);
  } else {
    taskTypes.forEach((type, i) =>
      add(type, TEF_SERIES[config.scope as "medium" | "short"][i], questionsPerUnit("tef", type)),
    );
  }
  if (config.scope === "full")
    units.forEach((unit, i) => {
      unit.level = spreadLevel(i, units.length);
    });
  return units;
}

export function validateUnit(input: unknown, plan: UnitPlan): ExamUnit {
  const unit = unitSchema.parse(input);
  if (
    unit.id !== plan.id ||
    unit.type !== plan.type ||
    unit.questions.length !== plan.count
  )
    throw new Error(
      `${plan.id}: type, identifiant ou nombre de questions incorrect.`,
    );
  const graph = unit.type === "graph";
  const requiredDocs = graph ? 0 : unit.type === "comparison" ? 4 : 1;
  if (
    unit.documents.length !== requiredDocs ||
    unit.charts.length !== (graph ? 4 : 0)
  )
    throw new Error(`${plan.id}: supports manquants ou surnuméraires.`);
  const sources = [...unit.documents, ...unit.charts];
  const sourceIds = new Set(sources.map((d) => d.id));
  if (
    sourceIds.size !== sources.length ||
    sources.some((s) => !s.id.startsWith(`${plan.id}-`)) ||
    unit.questions.some((q, i) => q.id !== `${plan.id}q${i + 1}`)
  )
    throw new Error(
      `${plan.id}: identifiants invalides. Préfixez les supports par ${plan.id}-.`,
    );
  for (const q of unit.questions) {
    if (
      new Set(
        Object.values(q.options).map((s) =>
          s.toLocaleLowerCase("fr").replace(/\s+/g, " "),
        ),
      ).size !== 4
    )
      throw new Error(`${q.id}: les quatre réponses doivent être distinctes.`);
    if (
      new Set(q.sourceIds).size !== q.sourceIds.length ||
      q.sourceIds.some((id) => !sourceIds.has(id)) ||
      !q.sourceIds.includes(q.evidence.sourceId)
    )
      throw new Error(`${q.id}: preuve liée au mauvais support.`);
    if (
      q.evidence.quote &&
      !unit.documents.some(
        (d) =>
          d.id === q.evidence.sourceId &&
          [d.title, d.heading, d.body, ...d.rows.flat()]
            .join("\n")
            .includes(q.evidence.quote),
      )
    )
      throw new Error(`${q.id}: citation absente du document.`);
    if (!graph && !q.evidence.quote)
      throw new Error(`${q.id}: citation requise.`);
  }
  if (["sentence_cloze", "text_cloze"].includes(unit.type)) {
    const body = unit.documents[0].body;
    const blanks = [...body.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]));
    if (
      blanks.length !== plan.count ||
      new Set(blanks).size !== plan.count ||
      unit.questions.some(
        (q, i) => q.blank !== i + 1 || !blanks.includes(q.blank),
      )
    )
      throw new Error(
        `${plan.id}: les blancs [1] et [2] doivent correspondre aux questions.`,
      );
  } else if (unit.questions.some((q) => q.blank !== undefined))
    throw new Error(`${plan.id}: blanc inattendu.`);
  if (unit.type === "comparison") {
    const q = unit.questions[0];
    if (
      q.sourceIds.length !== 4 ||
      q.evidence.sourceId !== unit.documents["ABCD".indexOf(q.correctOption)].id
    )
      throw new Error(
        "La réponse A-D doit désigner le document A-D qui contient la preuve.",
      );
    q.options = {
      A: `Texte A · ${unit.documents[0].title}`,
      B: `Texte B · ${unit.documents[1].title}`,
      C: `Texte C · ${unit.documents[2].title}`,
      D: `Texte D · ${unit.documents[3].title}`,
    };
  }
  if (graph) {
    const condition = unit.graphCondition;
    if (!condition)
      throw new Error("Le graphique doit fournir ses critères numériques.");
    const labels = unit.charts[0].labels;
    if (
      new Set(labels).size !== labels.length ||
      unit.charts.some(
        (c) =>
          c.labels.length !== c.values.length ||
          JSON.stringify(c.labels) !== JSON.stringify(labels) ||
          c.axisLabel !== unit.charts[0].axisLabel,
      )
    )
      throw new Error(
        "Les quatre graphiques doivent partager les axes et les catégories distinctes.",
      );
    const matches = unit.charts
      .map((c, i) => {
        const max = Math.max(...c.values),
          min = Math.min(...c.values);
        return c.values.filter((v) => v === max).length === 1 &&
          c.values.filter((v) => v === min).length === 1 &&
          c.labels[c.values.indexOf(max)] === condition.maximumAt &&
          c.labels[c.values.indexOf(min)] === condition.minimumAt &&
          Math.abs(max - min - condition.range) < 0.000001
          ? i
          : -1;
      })
      .filter((i) => i >= 0);
    if (
      matches.length !== 1 ||
      "ABCD"[matches[0]] !== unit.questions[0].correctOption
    )
      throw new Error(
        "Un seul graphique doit satisfaire tous les critères et correspondre à la réponse.",
      );
    if (
      unit.questions[0].sourceIds.length !== 4 ||
      unit.questions[0].evidence.sourceId !== unit.charts[matches[0]].id
    )
      throw new Error("La preuve doit être liée au graphique correct.");
    // Labels and units are quoted, so any label reads correctly (« Mardi », « 2021 », « Nombre de photos »).
    unit.questions[0].questionFrench = `Quel graphique a son maximum pour « ${condition.maximumAt} », son minimum pour « ${condition.minimumAt} » et un écart de ${condition.range.toLocaleString("fr")} entre ces deux valeurs (${unit.charts[0].axisLabel}) ?`;
    unit.questions[0].options = {
      A: "Graphique A",
      B: "Graphique B",
      C: "Graphique C",
      D: "Graphique D",
    };
  }
  return {
    ...unit,
    difficultyLevel: plan.level as "A1" | "A2" | "B1" | "B2" | "C1" | "C2",
  };
}

export function publicExam(
  title: string,
  config: ExamConfig,
  units: ExamUnit[],
): PublicExam {
  return {
    title,
    config,
    count: units.reduce((n, u) => n + u.questions.length, 0),
    durationSeconds:
      config.scope === "full"
        ? currentFormat(config.exam).reading.durationSeconds
        : units.reduce((n, u) => n + u.questions.length, 0) * 90,
    units: units.map(({ graphCondition: _condition, questions, ...unit }) => ({
      ...unit,
      questions: questions.map(
        ({
          correctOption: _answer,
          explanation: _explanation,
          distractorNotes: _notes,
          evidence: _evidence,
          // Written by the solver that knows the answer; no screen shows it.
          difficultyReason: _reason,
          ...q
        }) => q,
      ),
    })),
  };
}

export function batchPrompt(
  config: ExamConfig,
  plan: UnitPlan[],
  previous: ExamUnit[],
) {
  return `Crée des tâches ORIGINALES de compréhension écrite ${config.exam.toUpperCase()} Canada. Retourne uniquement {"units":[...]} conforme au schéma. Aucun contenu copié. ${lessonThemeInstruction(config.theme)}
Objectif utilisateur ou du programme (à adapter au format choisi) : ${config.instructions}.
Adapte cet objectif pédagogique aux types de tâches et aux nombres de questions du plan exact ci-dessous. Une demande de lire un article, un dossier ou une publication désigne un objectif de compréhension, pas un support déjà disponible : crée des documents originaux autonomes, ne prétends pas reproduire l’article cité et ne remplace pas la série par un seul dossier. Conserve la compétence visée (par exemple repérer des craintes ou comparer des points de vue) dans les tâches appropriées. Le thème choisi pour cette série prime sur les sujets cités dans l’objectif : si le thème choisi est « thèmes variés », ne limite pas les documents au sujet du programme.
Plan exact de ce lot: ${JSON.stringify(plan)}. Niveaux indicatifs internes, pas une calibration officielle. ${config.scope === "full" ? "Respecte la progression du plan et diversifie les sujets." : "Adapte au niveau du plan."}
Évite de répéter ces titres: ${previous.flatMap((u) => u.documents.map((d) => d.title)).join("; ")}
Une unité everyday/professional/press contient UN document autonome. professional et press TEF ont deux questions; TCF une. Varie email, notice, label, schedule, article; utilise heading pour les métadonnées et rows pour tableaux/horaires. Chaque question vérifie une compétence différente, pas seulement l'idée principale. Documents courts pratiques au début, textes plus riches ensuite. Pas un seul long passage commun.
Longueurs indicatives (mots, métadonnées incluses): TCF A1 15-50, A2 40-90, B1 70-140, B2 120-200, C1 160-250, C2 200-300; adapte le genre au niveau. TEF everyday 30-120, sentence_cloze 8-35, text_cloze 60-160, comparison 35-90 PAR document, professional 120-230, press 160-300. Pour la pratique ciblée, simplifie la langue selon le niveau demandé. Chaque texte doit être autonome, réaliste et assez riche pour justifier toutes ses réponses. Cloze: varie lexique, collocations, prépositions et constructions; les options doivent s'insérer à la même position. Évite les séries répétitives de « bénéfice mais inconvénient caché » dans les articles.
sentence_cloze: une phrase avec [1]; text_cloze: un texte avec [1] et [2]; blank lie chaque question à son numéro. Les options sont les mots à insérer. La citation evidence conserve le blanc tel quel.
${PLAIN_QUESTIONS}
comparison: quatre textes A-D, une question demandant quel texte répond à un besoin précis; options identifient ces textes. graph: quatre séries numériques avec mêmes labels/axisLabel, graphCondition maximumAt/minimumAt/range; exactement une série satisfait ces trois critères, sans ex aequo aux extrêmes. Une question A-D.
IDs sources préfixés par l'id unité SUIVI D'UN TIRET (ex. u1-a), questions id unité + q1/q2 (ex. u1q1). comparison et graph: sourceIds contient les quatre IDs, la clé A-D désigne la position du document/graphique dans le tableau; evidence.sourceId désigne exactement le support correct. Chaque preuve cite EXACTEMENT son document; graph peut avoir quote vide, reasoning donne les valeurs. Quatre options distinctes, UNE correcte. Distracteurs plausibles mais invalides pour une raison précise. Vérifie toi-même chaque réponse sans te fier à ta clé. Pas de traductions/vocabulaire à produire.
Schéma d'une unité: ${JSON.stringify(z.toJSONSchema(unitSchema))}`;
}
