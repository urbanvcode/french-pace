// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import TranslationPopover from "./TranslationPopover";
import { cleanLexicalText } from "@/lib/french-expression-text";
import { Fragment } from "react";
import GrammarInteractiveText from "./GrammarInteractiveText";
import GrammarUsageText from "./GrammarUsageText";
import s from "./GrammarLessonText.module.css";
import GrammarSequence from "./GrammarSequence";
import GrammarFormulaStructure from "./GrammarFormulaStructure";

export function GrammarInline({
  text,
  english = false,
  highlights,
}: {
  text: string;
  english?: boolean;
  highlights?: { text: string; tone: "positive" | "negative" | "neutral" }[];
}) {
  return (
    <>
      {text
        .split(
          /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*]+\*|(?<![\p{L}'’])'[^'\n]+''?(?![\p{L}'’])|«[^»]+»|<<[^<>]+>>)/gu,
        )
        .filter(Boolean)
        .map((part, i) => {
          const bold = /^(\*\*|__)/.test(part);
          const code = part.startsWith("`");
          const italic = !bold && part.startsWith("*");
          const quoted =
            part.startsWith("'") ||
            part.startsWith("«") ||
            part.startsWith("<<");
          const clean = part.startsWith("<<")
            ? part.slice(2, -2).trim()
            : bold
              ? part.slice(2, -2)
              : code || italic || quoted
                ? part.slice(1, -1)
                : part;
          const content = english ? (
            clean
          ) : highlights ? (
            <GrammarUsageText
              text={clean}
              highlights={highlights}
              contextText={cleanLexicalText(text)}
            />
          ) : (
            <GrammarInteractiveText
              text={clean}
              contextText={cleanLexicalText(text)}
            />
          );
          return bold ? (
            <strong key={i}>{content}</strong>
          ) : code ? (
            <code key={i}>{content}</code>
          ) : quoted ? (
            <strong key={i}>{content}</strong>
          ) : italic ? (
            <em key={i}>{content}</em>
          ) : (
            <Fragment key={i}>{content}</Fragment>
          );
        })}
    </>
  );
}

const Inline = GrammarInline;

export default function GrammarLessonText({
  text,
  formula = false,
  english = false,
  patterns = [],
}: {
  text: string;
  formula?: boolean;
  english?: boolean;
  patterns?: {
    label: string;
    english: string;
    parts: { label: string; text: string; role: string }[];
  }[];
}) {
  if (formula && patterns.length) {
    return (
      <div className={s.formulas}>
        {text && <GrammarFormulaStructure text={text} />}
        <GrammarSequence
          label="Formule"
          items={patterns.map((pattern, i) => {
            const sentence = pattern.parts
              .map((part) => part.text.trim())
              .join(" ");
            return {
              label: pattern.label,
              content: (
                <section
                  className={s.sentenceModel}
                  key={i}
                  aria-label={pattern.label}
                >
                  <div className={s.modelHeading}>
                    <h4>
                      <GrammarInteractiveText
                        text={pattern.label}
                        className="grammar-heading-text"
                      />
                    </h4>
                    <TranslationPopover>{pattern.english}</TranslationPopover>
                  </div>
                  <div
                    className={s.sentenceAnatomy}
                    aria-label="Structure de la formule"
                  >
                    {pattern.parts.map((part, j) => (
                      <span
                        className={s.sentencePart}
                        data-role={part.role}
                        key={j}
                      >
                        <span className={s.sentenceWords}>
                          <GrammarInteractiveText
                            text={part.text.trim()}
                            contextText={sentence}
                          />
                        </span>
                        <span className={s.sentenceRole}>
                          <GrammarInteractiveText
                            text={part.label}
                            className="grammar-heading-text"
                          />
                        </span>
                      </span>
                    ))}
                  </div>
                </section>
              ),
            };
          })}
        />
      </div>
    );
  }
  if (formula) return <GrammarFormulaStructure text={text} />;
  const lines = text
    .replace(
      /(?:^|(?<=\.)\s+)Pour exprimer ([^:\n]+)\s*:\s*/g,
      "\n### Exprimer $1\n",
    )
    .replace(/;\s*/g, ";\n")
    .replace(/\.\s+(?=Pour exprimer)/g, ".\n")
    .replace(/\s+(?=\d+[.)]\s+\*\*)/g, "\n")
    .replace(
      /\.\s+(?=\*\*[^*]+\*\*\s+(?:introduit|exprime|marque|est))/g,
      ".\n",
    )
    .replace(/\s+-\s+(?=\*\*)/g, "\n- ")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return (
    <div
      className={`${s.prose} ${!english && lines.length > 2 ? s.ruleGrid : ""}`}
    >
      {lines.map((line, i) => {
        const numbered = line.match(/^(\d+)[.)]\s+(.*)$/);
        const bullet = line.match(/^[-*•]\s+(.*)$/);
        const heading = line.match(/^#{1,6}\s+(.*)$/);
        if (heading)
          return (
            <h3 key={i}>
              <Inline text={heading[1]} english={english} />
            </h3>
          );
        return (
          <div
            className={`${s.line} ${numbered ? s.sectionHeading : bullet ? s.listItem : ""}`}
            key={i}
          >
            {numbered && <span className={s.number}>{numbered[1]}</span>}
            {bullet && <span className={s.bullet}>•</span>}
            <p>
              <Inline
                text={(numbered?.[2] || bullet?.[1] || line).replace(/;$/, ".")}
                english={english}
              />
            </p>
          </div>
        );
      })}
    </div>
  );
}
