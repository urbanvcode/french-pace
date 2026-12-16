// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { QuizQuestion } from "@prisma/client-frenchprep-v4";
import type { GeneratedUnit } from "@/lib/competency-exam";
import type { ExamQuestion, ExamUnit, Letter } from "@/lib/reading-exam";
import { quizItemSchema, quizItemVersion, type QuizItem, type QuizItemOf } from "./schema";

const letters: Letter[] = ["A", "B", "C", "D"];
type ChoiceItem = QuizItemOf<"choice">;
type CompetencyQuestion = GeneratedUnit["questions"][number];

function checked(item: ChoiceItem) {
  quizItemSchema.parse(item);
  return item;
}

function storedChoice(item: QuizItem, from: NonNullable<QuizItem["source"]>["from"]) {
  if (item.kind !== "choice" || item.source?.from !== from)
    throw new Error(`Question ${item.id} : cette question ne vient pas de ${from}.`);
  return { choice: item, fields: item.source.fields };
}

function readNotes(raw: string): Partial<Record<Letter, string>> {
  try {
    const value = JSON.parse(raw);
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

/** A `QuizQuestion` row → QuizItem. `distractorNotes` may be JSON or plain text. */
export function fromQuizQuestionRow(row: QuizQuestion): ChoiceItem {
  const options = [row.optionA, row.optionB, row.optionC, row.optionD];
  const notes = readNotes(row.distractorNotes);
  return checked({
    v: quizItemVersion,
    kind: "choice",
    id: row.id,
    prompt: {
      text: row.questionFrench,
      ...(row.questionEnglish === null ? {} : { textEnglish: row.questionEnglish }),
    },
    options,
    correctIndex: letters.indexOf(row.correctOption as Letter),
    rationale: {
      whyCorrect: row.explanation,
      perOption: letters.flatMap((letter, index) => {
        const why = notes[letter];
        return typeof why === "string" ? [{ answer: options[index], why }] : [];
      }),
      evidence: [],
    },
    targets: { skill: row.targetSkill, level: row.cefrLevel },
    source: {
      from: "quizQuestion",
      fields: {
        lessonId: row.lessonId,
        distractorNotes: row.distractorNotes,
        questionEnglish: row.questionEnglish,
      },
    },
  });
}

export function toQuizQuestionRow(input: QuizItem): QuizQuestion {
  const { choice, fields } = storedChoice(input, "quizQuestion");
  const [optionA, optionB, optionC, optionD] = choice.options;
  return {
    id: choice.id,
    lessonId: fields.lessonId as string,
    questionFrench: choice.prompt.text,
    questionEnglish: fields.questionEnglish as string | null,
    optionA,
    optionB,
    optionC,
    optionD,
    correctOption: letters[choice.correctIndex],
    targetSkill: choice.targets.skill as string,
    cefrLevel: choice.targets.level as string,
    explanation: choice.rationale.whyCorrect,
    distractorNotes: fields.distractorNotes as string,
  };
}

function levelTargets(q: { difficultyLevel?: string; difficultyReason?: string }) {
  return {
    ...(q.difficultyLevel === undefined ? {} : { level: q.difficultyLevel }),
    ...(q.difficultyReason === undefined ? {} : { levelReason: q.difficultyReason }),
  };
}

function levelFields(item: QuizItem) {
  return {
    ...(item.targets.level === undefined
      ? {}
      : { difficultyLevel: item.targets.level as NonNullable<ExamQuestion["difficultyLevel"]> }),
    ...(item.targets.levelReason === undefined ? {} : { difficultyReason: item.targets.levelReason }),
  };
}

/** A reading exam unit's questions as QuizItems. The documents stay on the unit. */
export function fromReadingExamUnit(unit: ExamUnit): ChoiceItem[] {
  return unit.questions.map((q) => {
    const options = letters.map((letter) => q.options[letter]);
    return checked({
      v: quizItemVersion,
      kind: "choice",
      id: q.id,
      prompt: { text: q.questionFrench },
      options,
      correctIndex: letters.indexOf(q.correctOption),
      rationale: {
        whyCorrect: q.explanation,
        perOption: letters.map((letter, index) => ({
          answer: options[index],
          why: q.distractorNotes[letter],
        })),
        evidence: [
          {
            sourceId: q.evidence.sourceId,
            quote: q.evidence.quote,
            reasoning: q.evidence.reasoning,
          },
        ],
      },
      targets: { skill: q.targetSkill, ...levelTargets(q) },
      source: {
        from: "readingExam",
        unitId: unit.id,
        fields: {
          sourceIds: q.sourceIds,
          ...(q.blank === undefined ? {} : { blank: q.blank }),
        },
      },
    });
  });
}

export function toReadingExamQuestion(input: QuizItem): ExamQuestion {
  const { choice, fields } = storedChoice(input, "readingExam");
  const byLetter = <T,>(values: T[]) =>
    Object.fromEntries(letters.map((letter, index) => [letter, values[index]])) as Record<Letter, T>;
  const evidence = choice.rationale.evidence[0];
  return {
    id: choice.id,
    ...levelFields(choice),
    questionFrench: choice.prompt.text,
    options: byLetter(choice.options),
    correctOption: letters[choice.correctIndex],
    sourceIds: fields.sourceIds as string[],
    ...(fields.blank === undefined ? {} : { blank: fields.blank as number }),
    targetSkill: choice.targets.skill as ExamQuestion["targetSkill"],
    explanation: choice.rationale.whyCorrect,
    distractorNotes: byLetter(choice.rationale.perOption.map((entry) => entry.why)),
    evidence: {
      sourceId: evidence.sourceId as string,
      quote: evidence.quote as string,
      reasoning: evidence.reasoning as string,
    },
  };
}

/** A TCF/TEF competency unit's questions; writing and speaking units have none. */
export function fromCompetencyUnit(unit: GeneratedUnit): ChoiceItem[] {
  return unit.questions.map((q) =>
    checked({
      v: quizItemVersion,
      kind: "choice",
      id: q.id,
      prompt: { text: q.prompt },
      options: q.options,
      correctIndex: q.answer,
      rationale: {
        whyCorrect: q.explanation,
        perOption: q.options.map((answer, index) => ({ answer, why: q.distractors[index] })),
        evidence: [{ quote: q.evidence }],
      },
      targets: levelTargets(q),
      source: { from: "competencyExam", unitId: unit.id, fields: {} },
    }),
  );
}

export function toCompetencyQuestion(input: QuizItem): CompetencyQuestion {
  const { choice } = storedChoice(input, "competencyExam");
  return {
    id: choice.id,
    prompt: choice.prompt.text,
    options: choice.options,
    answer: choice.correctIndex,
    evidence: choice.rationale.evidence[0].quote as string,
    explanation: choice.rationale.whyCorrect,
    distractors: choice.rationale.perOption.map((entry) => entry.why),
    ...levelFields(choice),
  };
}
