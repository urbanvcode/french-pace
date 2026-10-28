import { Fragment } from "react";
import { vocabularyPromptLayout } from "@/lib/quiz-question-text";
import QuizQuestionText from "./QuizQuestionText";
import s from "./VocabularyQuestionPrompt.module.css";

export default function VocabularyQuestionPrompt({
  question,
}: {
  question: {
    question: string;
    responseType?: string;
    instruction?: string;
    sourceText?: string;
  };
}) {
  const { title, context, instruction, source } =
    vocabularyPromptLayout(question);
  return (
    <div className={s.prompt}>
      <h2 className={s.title}>
        <QuizQuestionText text={title} />
      </h2>
      {context && (
        <p className={s.context}>
          <QuizQuestionText text={context} />
        </p>
      )}
      <p className={s.instruction}>
        <QuizQuestionText text={instruction} />
      </p>
      {source && (
        <div className={s.source} aria-label="Phrase à compléter">
          {source.split(/(_{2,})/gu).map((part, index) =>
            /_{2,}/u.test(part) ? (
              <span
                className={s.blank}
                key={index}
                aria-label="Mot à retrouver"
              >
                …
              </span>
            ) : (
              <Fragment key={index}>
                <QuizQuestionText text={part} />
              </Fragment>
            ),
          )}
        </div>
      )}
    </div>
  );
}
