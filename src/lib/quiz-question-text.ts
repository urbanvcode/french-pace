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
    if (index > cursor) parts.push({ text: text.slice(cursor, index), emphasis: false });
    parts.push({ text: match[1].trim(), emphasis: true });
    cursor = index + match[0].length;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), emphasis: false });
  return parts;
}
