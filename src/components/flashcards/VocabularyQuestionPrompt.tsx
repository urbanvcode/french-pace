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
  // With a situation, it comes first and the real question becomes the
  // heading, as in grammar; a generic « Choisissez la bonne réponse » adds nothing.
  if (context && !source)
    return (
      <div className={s.prompt}>
        <div className={s.situation} aria-label="La situation">
          <span className={s.situationLabel}>La situation</span>
          <p>
            <QuizQuestionText text={context} />
          </p>
        </div>
        <h2 className={s.question}>
          <QuizQuestionText text={instruction} />
        </h2>
      </div>
    );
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
