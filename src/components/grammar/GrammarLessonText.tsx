import TranslationPopover from "./TranslationPopover";
import { cleanLexicalText } from "@/lib/french-expression-text";
import { Fragment } from "react";
import GrammarInteractiveText from "./GrammarInteractiveText";
import s from "./GrammarLessonText.module.css";

function Inline({
  text,
  english = false,
}: {
  text: string;
  english?: boolean;
}) {
  return (
    <>
      {text
        .split(/(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*]+\*)/g)
        .filter(Boolean)
        .map((part, i) => {
          const bold = /^(\*\*|__)/.test(part);
          const code = part.startsWith("`");
          const italic = !bold && part.startsWith("*");
          const clean = bold
            ? part.slice(2, -2)
            : code || italic
              ? part.slice(1, -1)
              : part;
          const content = english ? (
            clean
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
          ) : italic ? (
            <em key={i}>{content}</em>
          ) : (
            <Fragment key={i}>{content}</Fragment>
          );
        })}
    </>
  );
}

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
        {patterns.map((pattern, i) => {
          const sentence = pattern.parts.map((part) => part.text).join("");
          return (
            <section
              className={s.annotatedFormula}
              key={i}
              aria-label={pattern.label}
            >
              <div className={s.formulaHeading}>
                <h4>
                  <GrammarInteractiveText
                    text={pattern.label}
                    className="grammar-heading-text"
                  />
                </h4>
                <TranslationPopover>{pattern.english}</TranslationPopover>
              </div>
              <div
                className={s.formulaStructure}
                aria-label="Structure de la formule"
              >
                {pattern.parts.map((part, j) => (
                  <Fragment key={j}>
                    {j > 0 && (
                      <span className={s.plus} aria-hidden="true">
                        +
                      </span>
                    )}
                    <span className={s.annotatedPart} data-role={part.role}>
                      <span className={s.partLabel}>
                        <GrammarInteractiveText
                          text={part.label}
                          className="grammar-heading-text"
                        />
                      </span>
                    </span>
                  </Fragment>
                ))}
              </div>
              <div className={s.annotatedExample}>
                <span className={s.exampleLabel}>Exemple</span>
                {pattern.parts.map((part, j) => (
                  <span
                    key={j}
                    className={s.annotatedPart}
                    data-role={part.role}
                  >
                    <span className={s.partText}>
                      <GrammarInteractiveText
                        text={part.text}
                        contextText={sentence}
                      />
                    </span>
                  </span>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    );
  }
  if (formula) {
    const rows = text
      .replace(/\s+(?=(?:Cause|Conséquence|Consequence)\s*:)/gi, "\n")
      .split(/\n|\s*\|\s*/)
      .map((row) => row.trim())
      .filter(Boolean);
    return (
      <div className={s.formulas}>
        {rows.map((row, i) => {
          const label = row.match(/^([^:]{1,40}):\s*/);
          const body = label ? row.slice(label[0].length) : row;
          return (
            <div key={i} className={s.formulaRow}>
              {label && <span className={s.label}>{label[1]}</span>}
              <div className={s.pattern}>
                {body
                  .split(/(\[[^\]]+\]|\s*\+\s*)/g)
                  .filter(Boolean)
                  .map((part, j) =>
                    part.startsWith("[") ? (
                      <span key={j} className={s.slot}>
                        <Inline text={part.slice(1, -1)} />
                      </span>
                    ) : part.trim() === "+" ? (
                      <span key={j} className={s.plus}>
                        +
                      </span>
                    ) : (
                      <span key={j}>
                        <Inline text={part.trim()} />
                      </span>
                    ),
                  )}
              </div>
            </div>
          );
        })}
      </div>
    );
  }
  const lines = text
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
    <div className={s.prose}>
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
                text={numbered?.[2] || bullet?.[1] || line}
                english={english}
              />
            </p>
          </div>
        );
      })}
    </div>
  );
}
