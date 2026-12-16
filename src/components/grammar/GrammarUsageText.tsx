// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { Fragment } from "react";
import {
  commonFrenchExpressions,
  cleanLexicalText,
  createExpressionTokenizer,
} from "@/lib/french-expression-text";
import GrammarInteractiveText from "./GrammarInteractiveText";

type Highlight = { text: string; tone: "positive" | "negative" | "neutral" };

export default function GrammarUsageText({
  text,
  highlights = [],
  corrections = [],
  contextText,
}: {
  text: string;
  highlights?: Highlight[];
  corrections?: string[];
  contextText?: string;
}) {
  const quotedParts = text.split(/(«\s*[^«»]*?\S\s*»|<<\s*[^<>]*?\S\s*>>)/u);
  if (quotedParts.length > 1)
    return (
      <span className="grammar-usage-text">
        {quotedParts.filter(Boolean).map((part, index) => {
          const quoted = part.startsWith("«") || part.startsWith("<<");
          const clean = quoted
            ? part.replace(/^(?:«|<<)\s*|\s*(?:»|>>)$/g, "")
            : part;
          const content = (
            <GrammarUsageText
              text={clean}
              highlights={highlights}
              corrections={corrections}
              contextText={contextText || text}
            />
          );
          return quoted ? (
            <strong key={index} className="inline-quoted-term">
              {content}
            </strong>
          ) : (
            <Fragment key={index}>{content}</Fragment>
          );
        })}
      </span>
    );
  // Legacy lessons retain useful connector emphasis without guessing sentiment
  // from arbitrary words such as "cause" or "grâce" in isolation.
  const defaults: Highlight[] = [
    ...commonFrenchExpressions.map((text) => ({
      text,
      tone: "neutral" as const,
    })),
    ...["donc", "alors", "puisque", "parce qu'"].map((text) => ({
      text,
      tone: "neutral" as const,
    })),
    { text: "grâce à", tone: "positive" },
    { text: "à cause de", tone: "negative" },
  ];
  // The tokenizer preserves French apostrophes inside words. Include the
  // elided subject so a target such as « avais mangé » also matches « j'avais mangé ».
  const entries = [...defaults, ...highlights].flatMap((entry) => [
    entry,
    ...(/^(?:ai|avais|aurai|aurais|aie|étais)(?:\s|$)/iu.test(entry.text)
      ? [{ ...entry, text: `j'${entry.text}` }]
      : []),
  ]);
  const tokenize = createExpressionTokenizer(entries.map((item) => item.text));
  const tokens = text
    .split(/((?:parce\s+qu|puisqu|à\s+cause\s+d)['’‘])/giu)
    .flatMap((part) =>
      /^(?:parce\s+qu|puisqu|à\s+cause\s+d)['’‘]$/iu.test(part)
        ? [part]
        : tokenize(part),
    );
  const key = (value: string) =>
    cleanLexicalText(value).toLocaleLowerCase("fr");
  return (
    <span className="grammar-usage-text">
      {tokens.map((token, i) => {
        const match = entries.findLast(
          (item) =>
            key(item.text) === key(token) ||
            (key(item.text) === "à cause de" &&
              /^à\s+cause\s+d['’‘]$/iu.test(token)) ||
            (key(item.text) === "parce que" &&
              /^parce\s+qu['’‘]$/iu.test(token)) ||
            (key(item.text) === "puisque" && /^puisqu['’‘]$/iu.test(token)),
        );
        const content = (
          <GrammarInteractiveText
            text={token}
            contextText={contextText || text}
          />
        );
        const correctionKey = (s: string) =>
          s
            .toLocaleLowerCase("fr")
            .replace(/[’‘]/g, "'")
            .replace(/[^\p{L}\p{N}']/gu, "");
        const correctedContent = token.split(/(\s+)/).map((word, j) =>
          corrections.some((c) => correctionKey(c) === correctionKey(word)) ? (
            <mark key={j} className="practice-spelling-highlight">
              <GrammarInteractiveText text={word} contextText={text} />
            </mark>
          ) : (
            <GrammarInteractiveText key={j} text={word} contextText={text} />
          ),
        );
        const rendered = corrections.length ? correctedContent : content;
        return match ? (
          <span
            key={i}
            className="grammar-usage-highlight"
            data-tone={match.tone}
          >
            {rendered}
          </span>
        ) : (
          <Fragment key={i}>{rendered}</Fragment>
        );
      })}
    </span>
  );
}
