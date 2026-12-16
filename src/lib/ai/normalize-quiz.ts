// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  isGeneratedPracticeFormat,
  normalizePracticeFormat,
  normalizePracticeAnswer,
  selectedPracticeFormats,
  validateInteractiveQuestion,
  type InteractiveQuestion,
} from "../interactive-practice";

/** Normalize format data without inventing question content or answers. */
export function normalizeGeneratedQuiz(value: unknown): unknown {
  if (
    !value ||
    typeof value !== "object" ||
    !Array.isArray((value as { questions?: unknown }).questions)
  )
    return value;
  const quiz = value as Record<string, unknown> & { questions: unknown[] };
  return {
    ...quiz,
    questions: quiz.questions.map((item) => {
      if (!item || typeof item !== "object") return item;
      const q = { ...item } as Record<string, unknown>;
      const requestedAlias =
        [q.responseType, q.format, q.type].find(
          (candidate): candidate is string =>
            typeof candidate === "string" && !!candidate.trim(),
        ) || "";
      if (typeof q.practiceFormat === "string") {
        const normalizedFormat = normalizePracticeFormat(q.practiceFormat);
        if (isGeneratedPracticeFormat(normalizedFormat)) {
          q.practiceFormat = normalizedFormat;
        } else {
          // "mixed" describes a quiz series, never an individual question.
          // Models sometimes copy the series setting into every question.
          delete q.practiceFormat;
        }
      } else {
        const providedPracticeFormat = [q.format, q.type, q.responseType].find(
          (candidate): candidate is string =>
            typeof candidate === "string" &&
            isGeneratedPracticeFormat(candidate),
        );
        if (providedPracticeFormat)
          q.practiceFormat = normalizePracticeFormat(providedPracticeFormat);
      }
      if (q.practiceFormat === "translation" && !q.questionLanguage)
        q.questionLanguage = "en";
      const aliases: Record<string, string> = {
        sentence_builder: "tiles",
        listen_build: "tiles",
        conversation_gaps: "conversation",
        listen_repeat: "repeat",
        typed_gap: "text",
        repair: "text",
        transform: "text",
        translation: "text",
        dialogue: "text",
        multiple_choice: "choice",
      };
      if (requestedAlias) {
        q.responseType = aliases[requestedAlias] || requestedAlias;
        delete q.format;
        delete q.type;
      }
      if (!q.responseType) {
        if (
          Array.isArray(q.turns) &&
          q.turns.length > 0 &&
          Array.isArray(q.gaps)
        )
          q.responseType = "conversation";
        else if (
          Array.isArray(q.tokens) &&
          q.tokens.length > 0 &&
          typeof q.expectedAnswer === "string"
        )
          q.responseType = "tiles";
        else if (
          Array.isArray(q.blanks) &&
          q.blanks.length > 0 &&
          typeof q.sentenceTemplate === "string"
        )
          q.responseType = "listening_gaps";
        else if (Array.isArray(q.pairs) && q.pairs.length > 0)
          q.responseType = "matching";
      }
      const expectedWidgetByFormat: Record<string, string> = {
        choice: "choice",
        sentence_builder: "tiles",
        listen_build: "tiles",
        typed_gap: "text",
        repair: "text",
        transform: "text",
        translation: "text",
        dialogue: "text",
        matching: "matching",
        listen_repeat: "repeat",
        listening_gaps: "listening_gaps",
        conversation_gaps: "conversation",
      };
      const expectedWidget =
        expectedWidgetByFormat[String(q.practiceFormat || "")];
      const correctIndex =
        typeof q.correctIndex === "number" && Number.isInteger(q.correctIndex)
          ? q.correctIndex
          : -1;
      const selectedOptionAnswer =
        Array.isArray(q.options) &&
        correctIndex >= 0 &&
        correctIndex < q.options.length
          ? q.options[correctIndex]
          : undefined;
      const singleBlankAnswer =
        q.practiceFormat === "typed_gap" &&
        Array.isArray(q.blanks) &&
        q.blanks.length === 1 &&
        q.blanks[0] &&
        typeof q.blanks[0] === "object"
          ? (q.blanks[0] as Record<string, unknown>).expectedAnswer
          : undefined;
      const hasAnswer = [
        q.expectedAnswer,
        q.correctAnswer,
        q.answerFrench,
        q.answer,
        selectedOptionAnswer,
        singleBlankAnswer,
        q.practiceFormat === "repair" || q.practiceFormat === "transform"
          ? q.correctedSentence
          : undefined,
        Array.isArray(q.acceptedAnswers) ? q.acceptedAnswers[0] : undefined,
      ].some((answer) => typeof answer === "string" && answer.trim());
      const widgetFieldsPresent =
        expectedWidget === "choice"
          ? Array.isArray(q.options) &&
            q.options.length === 4 &&
            Number.isInteger(q.correctIndex)
          : expectedWidget === "tiles"
            ? hasAnswer
            : expectedWidget === "text"
              ? hasAnswer
              : expectedWidget === "repeat"
                ? typeof q.audioText === "string" && !!q.audioText.trim()
                : expectedWidget === "matching"
                  ? Array.isArray(q.pairs) && q.pairs.length >= 2
                  : expectedWidget === "listening_gaps"
                    ? Array.isArray(q.blanks) &&
                      typeof q.sentenceTemplate === "string" &&
                      !!q.audioText
                    : expectedWidget === "conversation"
                      ? Array.isArray(q.turns) && Array.isArray(q.gaps)
                      : false;
      // Prefer a recognized format label when its required answer data is present.
      // This repairs provider widget-name drift without inventing question content.
      if (expectedWidget && widgetFieldsPresent)
        q.responseType = expectedWidget;
      const type = q.responseType || "choice";
      if (type === "conversation" && Array.isArray(q.turns)) {
        q.turns = q.turns.map((item) => {
          if (!item || typeof item !== "object") return item;
          const turn = { ...item } as Record<string, unknown>;
          const copyStringAlias = (target: string, aliases: string[]) => {
            if (typeof turn[target] === "string") return;
            const value = aliases
              .map((key) => turn[key])
              .find((candidate) => typeof candidate === "string");
            if (typeof value === "string") turn[target] = value;
          };
          copyStringAlias("french", [
            "textFrench",
            "frenchText",
            "textFr",
            "fr",
            "text",
          ]);
          copyStringAlias("english", [
            "textEnglish",
            "englishText",
            "textEn",
            "en",
            "translationEnglish",
            "englishTranslation",
            "translation",
          ]);
          if (typeof turn.speaker !== "string" && typeof turn.role === "string")
            turn.speaker = turn.role;
          if (typeof turn.speaker === "string") {
            const speaker = turn.speaker.toLocaleUpperCase("en");
            if (speaker === "A" || speaker === "B") turn.speaker = speaker;
          }
          return turn;
        });
      }
      // Some providers use an explicit answer alias instead of expectedAnswer.
      // Normalize only answer-bearing fields; never infer a solution from prose.
      if (
        (type === "text" || type === "tiles") &&
        (typeof q.expectedAnswer !== "string" || !q.expectedAnswer.trim())
      ) {
        const answer = [
          q.correctAnswer,
          q.answerFrench,
          q.answer,
          selectedOptionAnswer,
          singleBlankAnswer,
          q.practiceFormat === "repair" || q.practiceFormat === "transform"
            ? q.correctedSentence
            : undefined,
          Array.isArray(q.acceptedAnswers) ? q.acceptedAnswers[0] : undefined,
        ].find(
          (candidate) => typeof candidate === "string" && candidate.trim(),
        );
        if (typeof answer === "string") q.expectedAnswer = answer.trim();
      }
      if (
        type === "tiles" &&
        typeof q.expectedAnswer === "string" &&
        !validateInteractiveQuestion({
          ...q,
          options: [],
        } as unknown as InteractiveQuestion)
      ) {
        const words = q.expectedAnswer.trim().split(/\s+/u);
        // Tiles are a mechanical representation of the supplied answer, not new content.
        if (
          words.length >= 2 &&
          words.length <= 24 &&
          words.every((word) => word.length <= 100)
        )
          q.tokens = [...words.slice(1).reverse(), words[0]];
      }
      // For listening construction, the exact answer is also the supplied audio script.
      if (
        type === "tiles" &&
        typeof q.expectedAnswer === "string" &&
        (requestedAlias === "listen_build" ||
          (typeof q.question === "string" &&
            /écoutez|à écouter|phrase entendue/iu.test(q.question))) &&
        (typeof q.audioText !== "string" || !q.audioText.trim())
      )
        q.audioText = q.expectedAnswer;
      if (typeof q.question !== "string" || !q.question.trim()) {
        const alternatePrompt = [
          q.prompt,
          q.promptFrench,
          q.questionText,
          q.instruction,
          q.sentence,
        ].find((value) => typeof value === "string" && value.trim());
        if (typeof alternatePrompt === "string") q.question = alternatePrompt;
        else if (type === "conversation" && Array.isArray(q.turns))
          q.question = "Complétez la conversation suivante.";
        else if (type === "listening_gaps" && typeof q.audioText === "string")
          q.question = "Écoutez la phrase et remplissez les trous.";
        else if (type === "repeat" && typeof q.audioText === "string")
          q.question = "Écoutez puis répétez la phrase.";
        else if (type === "matching" && Array.isArray(q.pairs))
          q.question = "Associez les éléments.";
        else if (
          typeof q.sentenceTemplate === "string" &&
          q.sentenceTemplate.trim()
        )
          q.question = "Complétez la phrase.";
      }
      if (
        type === "listening_gaps" &&
        typeof q.sentenceTemplate === "string" &&
        Array.isArray(q.blanks)
      ) {
        const markerIds = [
          ...q.sentenceTemplate.matchAll(/\{\{([a-zA-Z0-9_-]+)\}\}/g),
        ].map((match) => match[1]);
        const blanks = q.blanks as Record<string, unknown>[];
        // Blank IDs carry the answer mapping. Reorder only when every unique
        // marker has exactly one matching blank; never infer or change answers.
        if (
          markerIds.length === blanks.length &&
          new Set(markerIds).size === markerIds.length &&
          blanks.every((blank) => blank && typeof blank === "object") &&
          markerIds.every(
            (id) => blanks.filter((blank) => blank.id === id).length === 1,
          )
        ) {
          q.blanks = markerIds.map((id) =>
            blanks.find((blank) => blank.id === id)!,
          );
        }
      }
      if (
        type === "text" &&
        typeof q.question === "string" &&
        (q.question.match(/\{\{[^}]+\}\}/g) || []).length === 1
      )
        q.question = q.question.replace(/\{\{[^}]+\}\}/g, "____");
      const fields: Record<string, string[]> = {
        tiles: ["tokens"],
        matching: ["pairs", "matchLeftLanguage", "matchRightLanguage"],
        conversation: ["turns", "gaps"],
        listening_gaps: ["blanks", "sentenceTemplate"],
      };
      for (const field of Object.values(fields).flat())
        if (!(fields[String(type)] || []).includes(field)) delete q[field];
      if (type !== "choice") {
        q.options = [];
        q.correctIndex = 0;
        delete q.optionsEnglish;
      }
      for (const key of [
        "acceptedAnswers",
        "feedbackRules",
        "errorSpan",
        "correctedSentence",
        "questionEnglish",
        "explanationEnglish",
        "audioText",
      ])
        if (q[key] === null) delete q[key];
      if (Array.isArray(q.feedbackRules)) {
        const seen = new Set<string>();
        q.feedbackRules = q.feedbackRules.filter((rule) => {
          if (
            !rule ||
            typeof rule !== "object" ||
            typeof rule.answer !== "string"
          )
            return true;
          const key = normalizePracticeAnswer(rule.answer);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      }
      return q;
    }),
  };
}

export function normalizeGeneratedQuizForSelection(
  value: unknown,
  format: string,
): unknown {
  let normalized = normalizeGeneratedQuiz(value);
  // A single gap inside a dialogue is still a gap-fill task. Resolve this
  // label drift only when the requested formats allow it; never override an
  // explicitly requested full-reply dialogue exercise or invent an answer.
  const allowed = selectedPracticeFormats(format).map(normalizePracticeFormat);
  if (
    (allowed.includes("mixed") || allowed.includes("typed_gap")) &&
    normalized &&
    typeof normalized === "object" &&
    Array.isArray((normalized as { questions?: unknown }).questions)
  ) {
    normalized = {
      ...normalized,
      questions: (normalized as { questions: unknown[] }).questions.map(
        (item) => {
          if (!item || typeof item !== "object") return item;
          const q = item as Record<string, unknown>;
          if (
            q.practiceFormat === "dialogue" &&
            q.responseType === "text" &&
            q.answerMode === "word" &&
            typeof q.sourceText === "string" &&
            (q.sourceText.match(/_{2,}/g) || []).length === 1 &&
            typeof q.expectedAnswer === "string" &&
            q.expectedAnswer.trim()
          )
            return { ...q, practiceFormat: "typed_gap" };
          return q;
        },
      ),
    };
  }
  const selected = selectedPracticeFormats(format);
  if (
    selected.length !== 1 ||
    selected[0] === "mixed" ||
    !normalized ||
    typeof normalized !== "object" ||
    !Array.isArray((normalized as { questions?: unknown }).questions)
  )
    return normalized;
  return {
    ...normalized,
    questions: (normalized as { questions: unknown[] }).questions.map(
      (question) =>
        question && typeof question === "object"
          ? {
              ...question,
              practiceFormat:
                (question as Record<string, unknown>).practiceFormat ||
                normalizePracticeFormat(selected[0]),
            }
          : question,
    ),
  };
}
