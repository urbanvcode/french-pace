// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  CorrectIcon,
  RuleIcon,
  TranslateIcon,
  iconSize,
} from "@/components/ui/icons";
import type { ReactNode } from "react";
import QuotedText, { formatQuotedNodes } from "@/components/ui/QuotedText";
import IconMark from "@/components/ui/IconMark";
import { exampleTargetParts } from "@/lib/example-target";
import type { LearningHelp } from "@/lib/learning-help";
import { wordActionTone } from "@/lib/word-action-tones";
import s from "./LearningHelp.module.css";

/** French text with the word being studied in semantic emphasis, wherever it occurs. */
function withTarget(text: string, target: string, focus?: string) {
  if (!target) return <QuotedText text={text} />;
  return formatQuotedNodes(
    exampleTargetParts(text, target, focus).map((part, index) =>
      part.highlighted ? (
        <strong className={s.targetWord} key={index}>
          {part.text}
        </strong>
      ) : (
        part.text
      ),
    ),
  );
}

/** The English side of an answer: a labelled line, part of the panel, not a box inside it. */
function English({ children }: { children: ReactNode }) {
  return (
    <section className={s.english} aria-label="En anglais">
      <span className={s.label}>
        <IconMark tint={wordActionTone.translate} size="small">
          <TranslateIcon size={iconSize.sm} />
        </IconMark>
        En anglais
      </span>
      <p lang="en">{children}</p>
    </section>
  );
}

export default function LearningHelpContent({
  help,
  source,
  renderFrench,
  targetWord = "",
}: {
  help: LearningHelp;
  source?: string;
  renderFrench?: (text: string) => ReactNode;
  targetWord?: string;
}) {
  // The passage the help is about, with the word marked when the passage is longer than it.
  const marked = (text: string) =>
    targetWord && text.trim() !== targetWord.trim() ? (
      withTarget(text, targetWord)
    ) : (
      <QuotedText text={text} />
    );
  return (
    <div className={`${s.content} motion-fade-in`}>
      {source && source.length > 260 ? (
        <details className={s.sourceDetails}>
          <summary>
            <QuotedText text={`${source.slice(0, 180).trimEnd()}…`} />
            <span>Voir tout le passage</span>
          </summary>
          <blockquote className={s.source} lang="fr">
            {marked(source)}
          </blockquote>
        </details>
      ) : (
        source && (
          <blockquote className={s.source} lang="fr">
            {marked(source)}
          </blockquote>
        )
      )}
      {help.kind === "context" && (
        <>
          <h3 className={s.construction} lang="fr">
            <QuotedText text={help.construction} />
          </h3>
          <p className={s.role}>
            <QuotedText text={help.role} />
          </p>
          <p className={s.lead}>
            <QuotedText text={help.explanation} />
          </p>
          <English>
            <QuotedText text={help.meaning} />
          </English>
        </>
      )}
      {help.kind === "translate" && (
        <p className={s.translation} lang="en">
          <QuotedText text={help.translation} />
        </p>
      )}
      {help.kind === "explain" && (
        <>
          <p className={s.lead}>
            <QuotedText text={help.explanation} />
          </p>
          <p className={s.role}>
            <QuotedText text={help.grammar} />
          </p>
          <ol className={s.examples}>
            <li className={s.example}>
              <span className={s.number} aria-hidden="true">
                1
              </span>
              <div>
                <p className={s.french} lang="fr">
                  {withTarget(help.example.french, targetWord)}
                </p>
                <p className={s.translationLine} lang="en">
                  <QuotedText text={help.example.english} />
                </p>
              </div>
            </li>
          </ol>
        </>
      )}
      {help.kind === "simplify" && (
        <>
          <p className={s.simple} lang="fr">
            {renderFrench ? (
              renderFrench(help.simpleFrench)
            ) : (
              <QuotedText text={help.simpleFrench} />
            )}
          </p>
          {help.explanation && (
            <p className={s.lead}>
              <QuotedText text={help.explanation} />
            </p>
          )}
          <English>
            <QuotedText text={help.english} />
          </English>
        </>
      )}
      {help.kind === "examples" && (
        <ol className={s.examples}>
          {help.examples.map((example, index) => (
            <li className={s.example} key={index}>
              <span className={s.number} aria-hidden="true">
                {index + 1}
              </span>
              <div>
                <p className={s.french} lang="fr">
                  {withTarget(example.french, targetWord, example.focus)}
                </p>
                <p className={s.translationLine} lang="en">
                  <QuotedText text={example.english} />
                </p>
                {example.note && (
                  <p className={s.note}>
                    <QuotedText text={example.note} />
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      {help.kind === "grammar" && (
        <>
          <p className={s.lead}>
            <QuotedText text={help.summary} />
          </p>
          <ul className={s.points}>
            {help.points.map((point, index) => (
              <li key={index}>
                <IconMark tint={wordActionTone.grammar} size="small">
                  <RuleIcon size={iconSize.sm} />
                </IconMark>
                <div>
                  <strong>
                    <QuotedText text={point.term} />
                  </strong>
                  <p>
                    <QuotedText text={point.explanation} />
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <footer className={s.saved}>
        <CorrectIcon size={iconSize.xs} aria-hidden="true" />
        Résultat conservé · réutilisable
      </footer>
    </div>
  );
}
