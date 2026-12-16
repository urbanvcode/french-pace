// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
const NON_TRANSCRIPT_CONTENT =
  ".sentence-tools, .translation, .connector-mini-badge, .keyword-mini-badge, .number-mini-badge";
const BLOCK_ELEMENTS = new Set(["BLOCKQUOTE", "DIV", "LI", "P", "SECTION"]);

export function getTranscriptSelectionText(range: Range): string {
  const read = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent || "";
    if (
      node.nodeType !== Node.ELEMENT_NODE &&
      node.nodeType !== Node.DOCUMENT_FRAGMENT_NODE
    ) {
      return "";
    }

    if (
      node.nodeType === Node.ELEMENT_NODE &&
      (node as Element).matches(NON_TRANSCRIPT_CONTENT)
    ) {
      return "";
    }

    const content = Array.from(node.childNodes, read).join("");
    if (node.nodeType !== Node.ELEMENT_NODE) return content;

    const tagName = (node as Element).tagName;
    if (tagName === "BR") return "\n";
    return BLOCK_ELEMENTS.has(tagName) ? `\n${content}\n` : content;
  };

  return read(range.cloneContents()).replace(/\s+/gu, " ").trim();
}
