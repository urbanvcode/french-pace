import {
  commonFrenchExpressions,
  cleanLexicalText,
} from "./french-expression-text";
import {
  assessWrittenAnswer,
  normalizePracticeAnswer,
  type InteractiveQuestion,
} from "./interactive-practice";
import { answerWordDiff } from "./answer-diff";

/** Typed single gaps use underscores; template IDs belong to multi-gap formats. */
export function repairTypedGap<T extends InteractiveQuestion & { question: string; correctedSentence?: string }>(q: T): T {
  if (q.responseType !== "text" || !/\{\{[^}]+\}\}/u.test(q.question)) return q;
  const markers = [...q.question.matchAll(/\{\{[^}]+\}\}/gu)];
  if (markers.length !== 1) return q;
  let question = q.question.replace(/\{\{[^}]+\}\}/u, "____");
  // Recover a conjugated verb only when the saved model explicitly supplies it.
  if (/pronom sujet/iu.test(question) && q.correctedSentence && q.expectedAnswer) {
    const answer = q.expectedAnswer.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const verb = q.correctedSentence.match(new RegExp(`\\b${answer}\\s+([\\p{L}’'-]+)`, "iu"))?.[1];
    if (verb) question = question.replace(/\([\p{L}’'-]+\)/u, verb);
  }
  return { ...q, question };
}

/** Recover the correction target for saved quizzes that omitted errorSpan. */
export function correctionPrompt(q: import("./grammar").PracticeQuestion) {
  const { instruction, sentence } = splitPracticePrompt(q.question);
  if (!/^(?:corrigez|identifiez)/iu.test(instruction) &&
      !["sentence_correction", "error_detection"].includes(q.questionType || ""))
    return { question: q.question, errorSpan: q.errorSpan };
  const model = correctedPracticeSentence(q);
  const changes = model ? answerWordDiff(sentence, model).submitted : [];
  const errorSpan = q.errorSpan || (changes.length ? sentence.slice(changes[0].start, changes[changes.length - 1].end) : undefined);
  if (!instruction || !errorSpan) return { question: q.question, errorSpan };
  const subjunctive = /subjonctif présent|au subjonctif/iu.test(q.explanation || "");
  const response = q.responseType === "choice" ? "Choisissez la phrase correcte" :
    q.expectedAnswer && q.expectedAnswer.split(/\s+/).length < 4 ? "Écrivez uniquement la forme correcte" : "Réécrivez la phrase complète";
  const task = subjunctive
    ? `Corrigez la forme surlignée en utilisant le subjonctif présent. ${response}`
    : `Corrigez le passage surligné. ${response}`;
  return { question: `${task} : ${sentence}`, errorSpan };
}

export function splitPracticePrompt(text: string) {
  const clean = text.replace(/&(?:#x20|nbsp|#32);/gi, " ");
  const dialogueReply = clean.match(
    /^(.+?\b(?:complétez|terminez|écrivez)\s+(?:la|votre)\s+réplique)\s*:\s*(.+)$/iu,
  );
  if (dialogueReply)
    return {
      instruction: dialogueReply[1].trim(),
      sentence: unwrapPracticeSentence(dialogueReply[2].trim()),
    };
  const colon = clean.indexOf(":");
  if (
    colon > 0 &&
    colon < 180 &&
    /^(?:accordez|conjuguez|mettez|écrivez|donnez|complétez|remplissez|choisissez|utilisez|sélectionnez|identifiez|corrigez|transformez|réorganisez|reconstituez|écoutez|traduisez|reformulez)/i.test(
      clean,
    )
  )
    return {
      instruction: clean.slice(0, colon).trim(),
      sentence: unwrapPracticeSentence(clean.slice(colon + 1).trim()),
    };
  if (/^(?:associez|écoutez|complétez la conversation)/iu.test(clean))
    return { instruction: clean, sentence: "" };
  return { instruction: "", sentence: unwrapPracticeSentence(clean) };
}

/** Hide an infinitive hint when matching a subject pronoun to its conjugated form. */
export function matchingPromptLabel(text: string) {
  return text.replace(
    /^(qu[’']|que\s+)(je|tu|il|elle|on|nous|vous|ils|elles)\s+\([\p{L}’'-]+\)$/iu,
    "$1$2",
  );
}

export function questionTaskInstruction(question: {
  question: string;
  responseType?: string;
  questionLanguage?: string;
}) {
  if (question.questionLanguage === "en")
    return "Traduisez cette phrase en français.";
  if (question.responseType !== "text") return undefined;
  const { instruction, sentence } = splitPracticePrompt(question.question);
  if (instruction || !/_{2,}/u.test(sentence)) return undefined;
  return /\([\p{L}’'-]+\)/u.test(question.question)
    ? "Conjuguez le verbe entre parenthèses."
    : "Complétez la phrase.";
}

/** Only remove paired quotation marks enclosing the entire source sentence. */
function unwrapPracticeSentence(text: string) {
  const pairs: Record<string, string> = { "'": "'", '"': '"', "‘": "’", "“": "”", "«": "»" };
  const closing = pairs[text[0]];
  return closing && text.endsWith(closing) ? text.slice(1, -1).trim() : text;
}

/** Keep only the translated sentence when English question text repeats task directions. */
export function englishPracticeMeaning(text: string) {
  const colon = text.indexOf(":");
  const meaning = colon > 0 && colon < 180 ? text.slice(colon + 1).trim() : text.trim();
  return unwrapPracticeSentence(meaning);
}

export function conjugationPrompt(text: string) {
  const { instruction, sentence } = splitPracticePrompt(text);
  const verb = /^(?:accordez|conjuguez)/iu.test(instruction)
    ? sentence.match(/\(([\p{L}’'-]+)\)/u)?.[1] : undefined;
  return { instruction, sentence, verb };
}

export function correctedPracticeSentence(
  q: InteractiveQuestion & { question: string; correctedSentence?: string },
) {
  const { sentence } = splitPracticePrompt(q.question);
  const hasTypedGap = q.responseType === "text" && /_{2,}/u.test(sentence);
  if (q.correctedSentence && !hasTypedGap) return q.correctedSentence;
  if (q.responseType === "conversation")
    return (q.turns || [])
      .map(
        (turn) =>
          `${turn.speaker}: ${turn.french.replace(
            /\{\{([^}]+)\}\}/g,
            (_, id) => {
              const gap = q.gaps?.find((g) => g.id === id);
              return gap?.options[gap.correctIndex ?? -1] || "…";
            },
          )}`,
      )
      .join("\n");
  if (q.responseType === "listening_gaps")
    return (
      q.audioText ||
      q.sentenceTemplate?.replace(
        /\{\{([^}]+)\}\}/g,
        (_, id) => q.blanks?.find((b) => b.id === id)?.expectedAnswer || "…",
      ) ||
      ""
    );
  const expected = hasTypedGap
    ? gapModel(q)
    : !q.responseType || q.responseType === "choice"
      ? q.options[q.correctIndex || 0]
      : q.expectedAnswer || "";
  if (/_{2,}/u.test(sentence)) {
    const completedSentence = sentence.replace(
      /(_{2,})\s+\([\p{L}’'-]+\)/u,
      "$1",
    );
    return completedSentence
      .replace(/_{2,}/g, expected)
      .replace(/\bparce que\s+(?=[aeiouyhàâéèêëîïôùûüœ])/giu, "parce qu’")
      .replace(/\bparce qu[’']\s+(?=[aeiouyhàâéèêëîïôùûüœ])/giu, "parce qu’");
  }
  if (
    q.responseType === "text" &&
    expected &&
    /^(?:identifiez|corrigez)/i.test(q.question)
  ) {
    if (expected.split(/\s+/).length > 5 || /[.!?]$/.test(expected))
      return expected;
    const connectors = [
      "parce que de",
      ...commonFrenchExpressions,
      "puisque",
      "donc",
      "alors",
    ];
    if (
      connectors.some(
        (c) =>
          cleanLexicalText(c).toLowerCase() ===
          cleanLexicalText(expected).toLowerCase(),
      )
    ) {
      const pattern = connectors
        .sort((a, b) => b.length - a.length)
        .map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join("|");
      return sentence.replace(
        new RegExp(`(?<![\\p{L}])(?:${pattern})(?![\\p{L}])`, "iu"),
        expected,
      );
    }
  }
  return expected;
}

/** If a saved correction accidentally has no error, accept its highlighted
 * span so an already-started quiz does not penalize the learner. */
export function noOpCorrectionAnswer(
  q: InteractiveQuestion & {
    question: string;
    correctedSentence?: string;
    errorSpan?: string;
  },
) {
  if (
    q.practiceFormat !== "repair" ||
    !q.errorSpan ||
    !q.correctedSentence
  )
    return undefined;
  const source = splitPracticePrompt(q.question).sentence;
  return source &&
    normalizePracticeAnswer(source) ===
      normalizePracticeAnswer(q.correctedSentence)
    ? q.errorSpan
    : undefined;
}

/** Shuffle construction tiles per attempt, and never leave them in solution order. */
export function scrambleSentenceTiles<T extends InteractiveQuestion>(
  q: T,
  random: () => number = Math.random,
): T {
  if (
    q.responseType !== "tiles" ||
    !q.tokens ||
    q.tokens.length < 2 ||
    !q.expectedAnswer
  )
    return q;
  const tokens = [...q.tokens];
  for (let i = tokens.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [tokens[i], tokens[j]] = [tokens[j], tokens[i]];
  }
  const isSolutionOrder = (items: string[]) =>
    normalizePracticeAnswer(items.join(" ")) ===
    normalizePracticeAnswer(q.expectedAnswer || "");
  if (isSolutionOrder(tokens)) {
    for (let offset = 1; offset < tokens.length; offset++) {
      const rotated = [...tokens.slice(offset), ...tokens.slice(0, offset)];
      if (!isSolutionOrder(rotated)) return { ...q, tokens: rotated };
    }
  }
  return { ...q, tokens };
}

export function repairConversationDuplicates<T extends InteractiveQuestion>(
  q: T,
): T {
  if (q.responseType !== "conversation" || !q.turns) return q;
  const turns = q.turns.map((turn) => {
    let french = turn.french;
    for (const gap of q.gaps || []) {
      const answer = gap.options[gap.correctIndex ?? -1];
      if (!answer) continue;
      const escaped = answer.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      french = french.replace(
        new RegExp(`\\b${escaped}\\s+(?=\\{\\{${gap.id}\\}\\})`, "giu"),
        "",
      );
    }
    return { ...turn, french };
  });
  return { ...q, turns };
}

/** Older generated transformations occasionally supplied a model for a different
 * connector. Recover only when the requested connector and source are explicit. */
export function repairExplicitTransformation<
  T extends {
    question: string;
    expectedAnswer?: string;
    correctedSentence?: string;
    acceptedAnswers?: string[];
  },
>(q: T): T {
  const target = q.question.match(
    /en utilisant\s+['‘’«"]([^'‘’»"]+)['‘’»"]/i,
  )?.[1];
  if (
    !target ||
    !commonFrenchExpressions.some(
      (c) => c.toLowerCase() === target.toLowerCase(),
    ) ||
    q.expectedAnswer?.toLowerCase().includes(target.toLowerCase())
  )
    return q;
  const { sentence, instruction } = splitPracticePrompt(q.question);
  if (!instruction || !sentence) return q;
  const source = sentence.match(
    /\b(?:donc|alors|parce que|puisque|si bien que)\b/i,
  );
  if (!source) return q;
  const expectedAnswer = sentence.replace(source[0], target);
  return {
    ...q,
    expectedAnswer,
    correctedSentence: expectedAnswer,
    acceptedAnswers: [],
  };
}

export function gapModel(
  q: InteractiveQuestion & { question: string; correctedSentence?: string },
) {
  const { sentence } = splitPracticePrompt(q.question);
  const parts = sentence.split(/_{2,}/u);
  const next = parts[1]?.trim();
  const expectedAnswer = q.expectedAnswer || "";
  const expected =
    (parts.length === 2 &&
      (extractTypedGapAnswer(sentence, expectedAnswer) ||
        extractTypedGapAnswer(sentence, q.correctedSentence || ""))) ||
    expectedAnswer;
  if (next && /^[aeiouyhàâéèêëîïôùûüœ]/iu.test(next))
    return expected
      .replace(/parce que$/iu, "parce qu’")
      .replace(/puisque$/iu, "puisqu’");
  return expected;
}

export function acceptedGapAnswers(
  q: InteractiveQuestion & { question: string },
) {
  const { sentence } = splitPracticePrompt(q.question);
  if (!/_{2,}/u.test(sentence)) return q.acceptedAnswers || [];
  return (q.acceptedAnswers || []).map(
    (answer) => extractTypedGapAnswer(sentence, answer) || answer,
  );
}

function extractTypedGapAnswer(sentence: string, candidate: string) {
  const marker = /_{2,}/u.exec(sentence);
  if (!marker || !candidate) return undefined;
  const prefix = sentence.slice(0, marker.index).trim();
  const afterMarker = sentence.slice(marker.index + marker[0].length);
  const infinitiveHint = /^\s+\([\p{L}’'-]+\)/u.exec(afterMarker);
  const suffix = afterMarker.slice(infinitiveHint?.[0].length || 0).trim();
  const normalized = candidate.replace(/\s+/gu, " ").trim();
  const leadingText = normalized.slice(0, prefix.length);
  const trailingText = suffix
    ? normalized.slice(Math.max(0, normalized.length - suffix.length))
    : "";
  if (
    leadingText.toLocaleLowerCase("fr") !== prefix.toLocaleLowerCase("fr") ||
    (suffix &&
      trailingText.toLocaleLowerCase("fr") !== suffix.toLocaleLowerCase("fr"))
  )
    return undefined;
  const end = suffix ? normalized.length - suffix.length : normalized.length;
  return normalized.slice(prefix.length, end).trim() || undefined;
}

export function diagnosePracticeAnswer(
  q: import("./grammar").PracticeQuestion,
  answer: number | undefined,
  text: string | undefined,
  verdict: string,
) {
  const actual = (text || q.options[answer ?? -1] || "").trim();
  const model = gapModel(q);
  const missingElision = actual.match(/\bque\s+(il|ils|elle|elles|on|un|une)\b/iu);
  if (verdict === "incorrect" && missingElision) {
    const pronoun = missingElision[1];
    const replacement = `qu’${pronoun}`;
    if (correctedPracticeSentence(q).toLocaleLowerCase("fr").replace(/'/g, "’").includes(replacement.toLocaleLowerCase("fr")))
      return {
        mistakeText: missingElision[0],
        explanation: `Vous avez écrit « ${missingElision[0]} ». Devant « ${pronoun} », qui commence par une voyelle, « que » perd son e : écrivez « ${replacement} », avec une apostrophe. Le connecteur est bien choisi, mais cette élision est obligatoire.`,
        explanationEnglish: `You wrote “${missingElision[0]}”. Before “${pronoun}”, which starts with a vowel, drop the e in “que” and write “${replacement}” with an apostrophe. The connector is right, but this elision is required.`,
      };
  }
  if (
    /qu[’']$/.test(model) &&
    /(?:que|qu)\s*$/iu.test(actual) &&
    assessWrittenAnswer(actual, q.expectedAnswer || "").verdict !== "incorrect"
  ) {
    const next =
      splitPracticePrompt(q.question)
        .sentence.split(/_{2,}/)[1]
        ?.trim()
        .split(/\s/)[0] || "";
    return {
      explanation: `Devant « ${next} », qui commence par une voyelle, on enlève le e de « que » et on ajoute une apostrophe : « ${model} ». Le choix du connecteur est bon ; c’est l’élision qui doit être corrigée.`,
      explanationEnglish: `Before “${next}”, which starts with a vowel, drop the e and add an apostrophe: “${model}”. The connector is right; the elision needs correction.`,
    };
  }
  const key = (v: string) =>
    v
      .toLocaleLowerCase("fr")
      .replace(/[’‘]/g, "'")
      .replace(/[.!?,]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  const rule = q.feedbackRules?.find((r) => key(r.answer) === key(actual));
  if (rule && verdict !== "correct") return rule;
  if (verdict === "partial")
    return {
      explanation: `Votre réponse exprime le bon sens. Comparez « ${actual} » avec « ${actual.split(/\s+/).length > 5 ? correctedPracticeSentence(q) : model || q.expectedAnswer} » : seuls les accents ou une petite faute d’orthographe sont à corriger.`,
      explanationEnglish: `Your answer conveys the right meaning. Compare “${actual}” with “${actual.split(/\s+/).length > 5 ? correctedPracticeSentence(q) : model || q.expectedAnswer}”: only accents or a small spelling slip need correction.`,
    };
  const expected = q.options[q.correctIndex] || model;
  if (
    verdict === "incorrect" &&
    /^(donc|alors)$/iu.test(actual) &&
    /^(grâce à|à cause de)$/iu.test(expected)
  )
    return {
      explanation: `« ${actual} » introduit une conséquence avec une proposition. Ici, la phrase donne une cause suivie d’un groupe nominal : on emploie « ${expected} ». ${expected === "grâce à" ? "Cette cause aide à obtenir un résultat positif." : "Cette cause explique une difficulté ou un résultat négatif."}`,
      explanationEnglish: `“${actual}” introduces a consequence with a clause. This sentence gives a cause followed by a noun phrase, so use “${expected}”.`,
    };
  return {
    explanation: q.explanation,
    explanationEnglish: q.explanationEnglish,
  };
}

export function exerciseSentenceKeys(
  q: InteractiveQuestion & { question: string; correctedSentence?: string },
) {
  const normalize = (s: string) =>
    s
      .normalize("NFC")
      .toLocaleLowerCase("fr")
      .replace(/[’‘]/g, "'")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  return [
    splitPracticePrompt(q.question).sentence,
    q.correctedSentence || "",
    q.audioText || "",
    ...(q.turns || []).map((t) => t.french),
  ]
    .map(normalize)
    .filter((s) => s.length > 25);
}

export function assertNovelExerciseSentences(
  questions: (InteractiveQuestion & {
    question: string;
    correctedSentence?: string;
  })[],
  previous: string[],
) {
  const normalize = (s: string) =>
    s
      .normalize("NFC")
      .toLocaleLowerCase("fr")
      .replace(/[’‘]/g, "'")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  const excluded = new Set(previous.map(normalize));
  const used = new Set<string>();
  for (const q of questions)
    for (const sentence of new Set(exerciseSentenceKeys(q))) {
      if (excluded.has(sentence))
        throw new Error(
          "Créez des phrases inédites : une phrase reprend un exemple de la leçon ou une série récente.",
        );
      if (used.has(sentence))
        throw new Error(
          "Variez les phrases : deux questions reprennent la même phrase.",
        );
      used.add(sentence);
    }
}

export function practiceModelAudio(
  q: InteractiveQuestion & { question: string; correctedSentence?: string },
) {
  return {
    promptAudioText: /_{2,}/.test(q.question)
      ? correctedPracticeSentence(q)
      : undefined,
    turnAudioTexts:
      q.responseType === "conversation"
        ? q.turns?.map((turn) =>
            turn.french.replace(/\{\{([^}]+)\}\}/g, (_, id) => {
              const gap = q.gaps?.find((g) => g.id === id);
              return gap?.options[gap.correctIndex ?? -1] || "";
            }),
          )
        : undefined,
  };
}
