// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { cloneElement, isValidElement, type ReactNode } from "react";

/** Presentation-only emphasis: keep source strings and word-menu handlers intact. */
export function formatQuotedNodes(nodes: ReactNode): ReactNode {
  function copyText(node: ReactNode): string {
    if (typeof node === "string" || typeof node === "number")
      return String(node);
    if (Array.isArray(node)) return node.map(copyText).join("");
    if (isValidElement<{ children?: ReactNode }>(node))
      return copyText(node.props.children);
    return "";
  }
  const source = copyText(nodes);
  if (!source.includes("«") && !source.includes("<<")) return nodes;
  const ranges = [
    ...source.matchAll(/«\s*([^«»]*?\S)\s*»|<<\s*([^<>]*?\S)\s*>>/gu),
  ].map((match) => {
    const content = match[1] ?? match[2];
    const start = match.index!;
    const contentStart = start + match[0].indexOf(content);
    return {
      start,
      end: start + match[0].length,
      contentStart,
      contentEnd: contentStart + content.length,
    };
  });
  if (!ranges.length) return nodes;
  let cursor = 0,
    serial = 0;
  function visit(node: ReactNode): ReactNode {
    if (typeof node === "string" || typeof node === "number") {
      const text = String(node),
        start = cursor;
      cursor += text.length;
      const matching = ranges.filter(
        (range) => range.end > start && range.start < cursor,
      );
      if (!matching.length) return node;
      const cuts = [
        ...new Set([
          0,
          text.length,
          ...matching
            .flatMap((range) => [
              range.start - start,
              range.contentStart - start,
              range.contentEnd - start,
              range.end - start,
            ])
            .filter((position) => position > 0 && position < text.length),
        ]),
      ].sort((a, b) => a - b);
      return cuts.slice(0, -1).map((from, index) => {
        const to = cuts[index + 1],
          position = start + from;
        const range = matching.find(
          (range) => position >= range.start && position < range.end,
        );
        const piece = text.slice(from, to);
        if (!range) return piece;
        if (position < range.contentStart || position >= range.contentEnd)
          return null;
        return (
          <strong className="inline-quoted-term" key={`quoted-${serial++}`}>
            {piece}
          </strong>
        );
      });
    }
    if (Array.isArray(node)) return node.map(visit);
    if (
      isValidElement<{ children?: ReactNode }>(node) &&
      node.props.children !== undefined
    ) {
      const children = visit(node.props.children);
      return Array.isArray(children)
        ? cloneElement(node, undefined, ...children)
        : cloneElement(node, undefined, children);
    }
    return node;
  }
  return visit(nodes);
}
export default function QuotedText({ text }: { text: string }) {
  return <>{formatQuotedNodes(text)}</>;
}
