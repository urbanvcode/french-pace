import { AiIcon, CorrectIcon } from "@/components/ui/icons";
import type { ReactNode } from "react";
import QuotedText, { formatQuotedNodes } from "@/components/ui/QuotedText";
import { exampleTargetParts } from "@/lib/example-target";
import type { LearningHelp } from "@/lib/learning-help";
import s from "./LearningHelp.module.css";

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
  return (
    <div className={s.content}>
      {source && source.length > 260 ? (
        <details className={s.sourceDetails}>
          <summary>
            <QuotedText text={`${source.slice(0, 180).trimEnd()}…`} />
            <span>Voir tout le passage</span>
          </summary>
          <blockquote className={s.source}>
            <QuotedText text={source} />
          </blockquote>
        </details>
      ) : (
        source && (
          <blockquote className={s.source}>
            <QuotedText text={source} />
          </blockquote>
        )
      )}
      {help.kind === "context" && (
        <>
          <h3 className={s.construction}>
            <QuotedText text={help.construction} />
          </h3>
          <p className={s.role}>
            <QuotedText text={help.role} />
          </p>
          <p>
            <QuotedText text={help.explanation} />
          </p>
          <div className={s.english}>
            <span>En anglais</span>
            <p lang="en">
              <QuotedText text={help.meaning} />
            </p>
          </div>
        </>
      )}
      {help.kind === "translate" && (
        <div className={s.english}>
          <span>En anglais</span>
          <p lang="en">
            <QuotedText text={help.translation} />
          </p>
        </div>
      )}
      {help.kind === "explain" && (
        <>
          <p className={s.lead}>
            <QuotedText text={help.explanation} />
          </p>
          <p className={s.role}>
            <QuotedText text={help.grammar} />
          </p>
          <article className={s.example}>
            <span>Un exemple</span>
            <p>
              <QuotedText text={help.example.french} />
            </p>
            <p lang="en">
              <QuotedText text={help.example.english} />
            </p>
          </article>
        </>
      )}
      {help.kind === "simplify" && (
        <>
          <p className={s.simple}>
            {renderFrench ? (
              renderFrench(help.simpleFrench)
            ) : (
              <QuotedText text={help.simpleFrench} />
            )}
          </p>
          {help.explanation && (
            <p>
              <QuotedText text={help.explanation} />
            </p>
          )}
          <div className={s.english}>
            <span>En anglais</span>
            <p lang="en">
              <QuotedText text={help.english} />
            </p>
          </div>
        </>
      )}
      {help.kind === "examples" && (
        <div className={s.examples}>
          {help.examples.map((example, index) => (
            <article className={s.example} key={index}>
              <span>0{index + 1}</span>
              <p>
                {formatQuotedNodes(
                  exampleTargetParts(
                    example.french,
                    targetWord,
                    example.focus,
                  ).map((part, index) =>
                    part.highlighted ? (
                      <strong className={s.targetWord} key={index}>
                        {part.text}
                      </strong>
                    ) : (
                      part.text
                    ),
                  ),
                )}
              </p>
              <p lang="en">
                <QuotedText text={example.english} />
              </p>
              <small>
                <QuotedText text={example.note} />
              </small>
            </article>
          ))}
        </div>
      )}
      {help.kind === "grammar" && (
        <>
          <p className={s.lead}>
            <QuotedText text={help.summary} />
          </p>
          <div className={s.points}>
            {help.points.map((point, index) => (
              <article key={index}>
                <AiIcon size={13} aria-hidden="true" />
                <div>
                  <strong>
                    <QuotedText text={point.term} />
                  </strong>
                  <p>
                    <QuotedText text={point.explanation} />
                  </p>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
      <footer className={s.saved}>
        <CorrectIcon size={12} aria-hidden="true" />
        Résultat conservé · réutilisable
      </footer>
    </div>
  );
}
