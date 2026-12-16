// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Keep quoted language distinct without bulky guillemets in quiz headings. */
export function quizQuestionLines(text: string) {
  const match = text.match(/^([^«»:\n]+:)\s*([\s\S]+)$/);
  return match ? [match[1], match[2]] : [text];
}

export function quizQuestionParts(text: string) {
  const parts: { text: string; emphasis: boolean }[] = [];
  let cursor = 0;
  for (const match of text.matchAll(/«\s*([^«»]+?)\s*»/g)) {
    const index = match.index!;
    if (index > cursor)
      parts.push({ text: text.slice(cursor, index), emphasis: false });
    parts.push({ text: match[1].trim(), emphasis: true });
    cursor = index + match[0].length;
  }
  if (cursor < text.length)
    parts.push({ text: text.slice(cursor), emphasis: false });
  return parts;
}

/** A sentence that asks or tells the learner to do something, not one that sets a scene. */
const TASK_START =
  /^(?:Choisissez|Corrigez|Remplacez|Complétez|Indiquez|Trouvez|Repérez|Sélectionnez|Écoutez|Lisez|Identifiez|Reformulez|Associez|Reliez|Remettez|Cochez|Transformez|Réécrivez|Faites)\b/u;
/** « Trois phrases sont correctes. Laquelle… » talks about the answers: it is the question itself. */
const ABOUT_THE_ANSWERS =
  /^(?:(?:une|deux|trois|quatre)\s+(?:seule\s+)?|seule\s+une\s+)(?:phrases?|réponses?|propositions?|formes?|options?|répliques?)\b/iu;

const sentencesOf = (text: string) => {
  const sentences: string[] = [];
  const pieces = text
    .split(/(?<=[.!?…]|[.!?…]\s?»)(?<!\b(?:M|Mme|Mlle|Dr|St)\.)\s+(?=[\p{Lu}«"'])/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
  for (const piece of pieces) {
    // A quotation can hold several sentences: it stays in one piece.
    const open = sentences.length ? sentences[sentences.length - 1] : "";
    if ((open.match(/«/gu)?.length ?? 0) > (open.match(/»/gu)?.length ?? 0))
      sentences[sentences.length - 1] = `${open} ${piece}`;
    else sentences.push(piece);
  }
  return sentences;
};

/**
 * Separates a real situation from what the question asks. A situation is the scene-setting sentences
 * before the ask; a line that only repeats the question, or talks about the answers, is not one.
 */
export function splitSituation(text: string): { situation?: string; ask: string } {
  const sentences = sentencesOf(text);
  const last = sentences[sentences.length - 1] ?? "";
  if (sentences.some((sentence) => ABOUT_THE_ANSWERS.test(sentence)) || /^Lesquel|^Laquelle|^Lequel/u.test(last))
    return { ask: text.trim() };
  const first = sentences.findIndex((sentence) => /\?\s*$/u.test(sentence) || TASK_START.test(sentence));
  const situation = (first < 0 ? sentences : sentences.slice(0, first)).join(" ");
  if (situation.split(/\s+/u).length < 3) return { ask: text.trim() };
  return { situation, ask: first < 0 ? "" : sentences.slice(first).join(" ") };
}

/** Recover a visual instruction/source boundary for saved and new questions. */
export function quizPromptLayout(question: {
  question: string;
  instruction?: string;
  sourceText?: string;
}): { instruction: string; source: string; context?: string; speaker?: string; ask?: string } {
  const quotation = question.question.match(
    /^(.*?)«\s*([^«»]+?)\s*»\s*([\s\S]+)$/u,
  );
  if (
    quotation &&
    /\?/u.test(quotation[3]) &&
    /(?:dit|raconte|explique|affirme|ajoute|déclare|annonce|demande)\s*:\s*$/iu.test(
      quotation[1],
    )
  ) {
    return {
      speaker: quotation[1].replace(/:\s*$/u, "").trim(),
      instruction: quotation[3].trim(),
      source: quotation[2].trim(),
    };
  }
  // Saved scenario questions often concatenate several context sentences and
  // a final interrogative. Keep the original wording, but give each its role.
  // A short instruction must not hide that situation when no sentence is given.
  if (!question.sourceText?.trim()) {
    const scenario = question.question.match(
      /^([\s\S]+[.!])\s+((?:Quelle?s?|Quels?|Quel|Comment|Pourquoi|Que|À quoi|Dans quel)[^?]*\?)$/u,
    );
    if (scenario) return {
      context: scenario[1].trim(),
      instruction: scenario[2].trim(),
      source: "",
    };
  }
  const lines = quizQuestionLines(question.question);
  const source =
    question.sourceText?.trim() || (lines.length === 2 ? lines[1].trim() : "");
  const instruction =
    question.instruction?.trim() ||
    (lines.length === 2
      ? lines[0].replace(/:\s*$/, "").trim()
      : question.question);
  // Whatever the question says beyond its instruction and sentence (a
  // situation, the precise question asked) must still be shown.
  let rest = question.question;
  for (const part of [instruction, source]) if (part) rest = rest.replace(part, " ");
  rest = rest.replace(/\s+/gu, " ").replace(/^[\s:.,;-]+|[\s:,;-]+$/gu, "").trim();
  // Only a real situation is a situation; the precise question stays visible, as the question.
  const extra = question.instruction?.trim() && rest.split(" ").length >= 4 ? splitSituation(rest) : null;
  return {
    instruction,
    source: source.replace(/^(?:«|<<)\s*|\s*(?:»|>>)$/gu, ""),
    ...(extra?.situation ? { context: extra.situation } : {}),
    ...(extra?.ask ? { ask: extra.ask } : {}),
  };
}

export type ChoicePromptLayout = {
  /** Scene-setting sentences. Absent unless the question really has some. */
  situation?: string;
  /** The question itself. Always present. */
  heading: string;
  /** A second, quieter line when the question has both a consigne and a precise question. */
  instruction?: string;
  /** Who says the sentence, as in « Mina raconte ». */
  speaker?: string;
  /** The sentence the question works on, without its outer quotation marks. */
  sentence?: string;
  /** The exact passage to mark in `sentence`. Only set when it is really there. */
  errorSpan?: string;
};

const sameWords = (a: string, b: string) => {
  const plain = (text: string) => text.toLocaleLowerCase("fr").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return plain(a) === plain(b);
};

/** Removes the quotation marks around a whole sentence, including older « 'Phrase.' ? » shapes. */
function unwrapSentence(text: string) {
  const trimmed = text.trim();
  const wrapped = trimmed.match(/^(?:«|<<|'|"|“|‘)\s*([\s\S]*?)\s*(?:»|>>|'|"|”|’)\s*[.?!]?$/u);
  return wrapped && !/[«»]/u.test(wrapped[1]) ? wrapped[1] : trimmed;
}

/**
 * The one layout of a choice question, for the shared renderer. Every word of the stored question
 * lands in one of these parts; only the quotation marks around a whole sentence go.
 */
export function choicePromptLayout(prompt: {
  text: string;
  instruction?: string;
  sourceText?: string;
  errorSpan?: string;
}): ChoicePromptLayout {
  const text = prompt.text.trim();
  const given = prompt.instruction?.trim() || undefined;
  let sentence = prompt.sourceText?.trim() || undefined;
  let speaker: string | undefined;
  let rest = text;

  const quotation = !sentence && text.match(/^(.*?)«\s*([^«»]+?)\s*»\s*([\s\S]+)$/u);
  if (
    quotation &&
    /\?/u.test(quotation[3]) &&
    /(?:dit|raconte|explique|affirme|ajoute|déclare|annonce|demande)\s*:\s*$/iu.test(quotation[1])
  ) {
    speaker = quotation[1].replace(/\s*:\s*$/u, "").trim();
    sentence = quotation[2].trim();
    rest = quotation[3].trim();
  } else {
    for (const part of [given, sentence]) if (part) rest = rest.replace(part, " ");
    rest = rest.replace(/\s+/gu, " ").replace(/^[\s:.,;-]+|[\s:,;-]+$/gu, "").trim();
  }

  let { situation, ask } = splitSituation(rest);
  // Statements with nothing else to ask are the question, as in « Il faut que la mairie ___ un local. »
  if (situation && !ask && !given) {
    ask = situation;
    situation = undefined;
  }
  // Older shapes put the sentence after a colon: « Complétez : Il ___ tard. »
  if (!sentence && ask) {
    const colon = ask.match(/^([^«»:\n]+:)\s*([\s\S]+)$/u);
    if (colon) {
      const after = unwrapSentence(colon[2]);
      const quoted = after !== colon[2].trim();
      if (quoted || !/\?\s*$/u.test(colon[2])) {
        ask = colon[1].replace(/\s+:$/u, " :");
        sentence = after;
      }
    }
  }
  const heading = ask || given || text;
  const instruction = given && !sameWords(given, heading) ? given : undefined;

  const shownSentence = sentence ? unwrapSentence(sentence) : undefined;
  const errorSpan =
    prompt.errorSpan && shownSentence?.includes(prompt.errorSpan) ? prompt.errorSpan : undefined;
  // Never promise a highlight when the saved question has no passage to highlight.
  const promise = (line: string) =>
    errorSpan ? line : line.replace(/(?:le passage surligné|la forme surlignée)/giu, "la phrase ci-dessous");
  return {
    ...(situation ? { situation } : {}),
    heading: promise(heading),
    ...(instruction ? { instruction: promise(instruction) } : {}),
    ...(speaker ? { speaker } : {}),
    ...(shownSentence ? { sentence: shownSentence } : {}),
    ...(errorSpan ? { errorSpan } : {}),
  };
}

/** Two parallel rules stay within one selectable answer, with a readable break. */
export function quizOptionLines(text: string) {
  return text.split(/(?<=;)\s+(?=\S)/u);
}

/** A week's schedule or a list of term and category pairs is shown stacked, never other prose. */
export function quizOptionRows(
  text: string,
): { kind: "schedule"; rows: { day: string; task: string }[] } | { kind: "rows"; rows: string[] } {
  const scheduleRows = text
    .split(/\s*;\s*|\r?\n+/)
    .map((row) => row.trim())
    .filter(Boolean)
    .map((row) => row.match(/^(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\s*:\s*(.+)$/iu));
  if (
    scheduleRows.length >= 2 &&
    scheduleRows.every(Boolean) &&
    new Set(scheduleRows.map((row) => row![1].toLocaleLowerCase("fr"))).size === scheduleRows.length
  )
    return { kind: "schedule", rows: scheduleRows.map((row) => ({ day: row![1], task: row![2] })) };
  const pairs = text.split(/\s*;\s*/);
  return {
    kind: "rows",
    rows:
      pairs.length > 1 && pairs.every((pair) => /^(?:«\s*[^«»]+\s*»|[^:;]+)\s*:\s*[^:;]+$/.test(pair))
        ? pairs
        : [text],
  };
}

export function vocabularyPromptLayout(question: {
  question: string;
  responseType?: string;
  instruction?: string;
  sourceText?: string;
}) {
  const text = question.question.trim();
  if (question.responseType === "matching") {
    const match = text.match(
      /^(.*?)(?:\s+|^)((?:Reliez|Associez|Faites correspondre)[\s\S]*)$/iu,
    );
    return {
      title: "Associez les mots",
      context: match?.[1].trim() || "",
      instruction: match?.[2].trim() || text,
      source: "",
    };
  }
  if (question.responseType === "tiles")
    return {
      title: "Construisez la phrase",
      context: "",
      instruction: question.instruction || text,
      source: "",
    };
  const split = text.match(/^([\s\S]*[.!?])\s+([^.!?]*_{2,}[^.!?]*[.!?]?)$/u);
  if (split || /_{2,}/u.test(text))
    return {
      title: "Choisissez le mot juste",
      context: split?.[1].trim() || "",
      instruction:
        question.instruction ||
        "Complétez la phrase avec le mot qui convient à la situation.",
      source: question.sourceText || split?.[2].trim() || text,
    };
  const parsed = quizPromptLayout(question);
  return {
    title: "Choisissez la bonne réponse",
    // « Léo ne souhaite pas acheter… Quelle action choisit-il ? » needs its situation.
    context: [parsed.context, parsed.ask].filter(Boolean).join(" "),
    instruction: parsed.instruction,
    source: parsed.source,
  };
}
