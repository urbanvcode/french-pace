import { Fragment } from "react";
import { quizPromptLayout } from "@/lib/quiz-question-text";
import QuizQuestionText from "./QuizQuestionText";
import s from "./GrammarQuestionPrompt.module.css";

export default function GrammarQuestionPrompt({
  question,
}: {
  question: {
    question: string;
    instruction?: string;
    sourceText?: string;
    errorSpan?: string;
  };
}) {
  const { instruction, source, speaker, context, ask } = quizPromptLayout(question);
  const index = question.errorSpan ? source.indexOf(question.errorSpan) : -1;
  // Never promise a highlight if the saved question has no locatable target.
  const label =
    index < 0
      ? instruction.replace(
          /(?:le passage surligné|la forme surlignée)/giu,
          "la phrase ci-dessous",
        )
      : instruction;
  const render = (text: string) =>
    text.split(/(_{2,})/gu).map((part, i) =>
      /_{2,}/u.test(part) ? (
        <span key={i} className={s.blank} aria-label="Partie à compléter">
          …
        </span>
      ) : (
        <Fragment key={i}>
          <QuizQuestionText text={part} />
        </Fragment>
      ),
    );
  return (
    <div className={s.prompt}>
      {context && <div className={s.context} aria-label="La situation">
        <span className={s.contextLabel}>La situation</span>
        <p><QuizQuestionText text={context} /></p>
      </div>}
      {speaker ? <p className={s.speaker}><QuizQuestionText text={speaker} /></p> : (
        <p className={source ? s.instruction : s.standalone}><QuizQuestionText text={label} /></p>
      )}
      {source && (
        <div className={s.source} aria-label="Phrase à travailler">
          {index >= 0 && question.errorSpan ? (
            <>
              {render(source.slice(0, index))}
              <mark className={s.error}>
                <QuizQuestionText text={question.errorSpan} />
              </mark>
              {render(source.slice(index + question.errorSpan.length))}
            </>
          ) : (
            render(source)
          )}
        </div>
      )}
      {speaker && <p className={s.interpretation}><QuizQuestionText text={label} /></p>}
      {ask && <p className={s.interpretation}><QuizQuestionText text={ask} /></p>}
    </div>
  );
}
