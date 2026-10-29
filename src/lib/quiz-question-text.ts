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

/** Recover a visual instruction/source boundary for saved and new questions. */
export function quizPromptLayout(question: {
  question: string;
  instruction?: string;
  sourceText?: string;
}): { instruction: string; source: string; context?: string; speaker?: string } {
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
  const context = question.instruction?.trim() && rest.split(" ").length >= 4 ? rest : undefined;
  return {
    instruction,
    source: source.replace(/^(?:«|<<)\s*|\s*(?:»|>>)$/gu, ""),
    ...(context ? { context } : {}),
  };
}

/** Two parallel rules stay within one selectable answer, with a readable break. */
export function quizOptionLines(text: string) {
  return text.split(/(?<=;)\s+(?=\S)/u);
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
    context: parsed.context || "",
    instruction: parsed.instruction,
    source: parsed.source,
  };
}
