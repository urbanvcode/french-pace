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
}) {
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
  const lines = quizQuestionLines(question.question);
  const source =
    question.sourceText?.trim() || (lines.length === 2 ? lines[1].trim() : "");
  const instruction =
    question.instruction?.trim() ||
    (lines.length === 2
      ? lines[0].replace(/:\s*$/, "").trim()
      : question.question);
  return {
    instruction,
    source: source.replace(/^(?:«|<<)\s*|\s*(?:»|>>)$/gu, ""),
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
    context: "",
    instruction: parsed.instruction,
    source: parsed.source,
  };
}
