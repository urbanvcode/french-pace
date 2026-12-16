// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { Fragment } from "react";
import { CircleX, ArrowRight } from "lucide-react";
import { HintIcon, SelectedIcon } from "@/components/ui/icons";
import { answerWordDiff } from "@/lib/answer-diff";
import GrammarInteractiveText from "./GrammarInteractiveText";
import GrammarReadableText from "./GrammarReadableText";
import TranslationPopover from "./TranslationPopover";
import s from "./GrammarLessonStudio.module.css";

function CorrectionSentence({
  incorrect,
  correct,
  side,
}: {
  incorrect: string;
  correct: string;
  side: "submitted" | "corrected";
}) {
  const text = side === "submitted" ? incorrect : correct;
  const words = answerWordDiff(incorrect, correct)[side];
  const ranges: { start: number; end: number }[] = [];
  for (const word of words) {
    const last = ranges.at(-1);
    if (last && !text.slice(last.end, word.start).trim()) last.end = word.end;
    else ranges.push({ start: word.start, end: word.end });
  }
  let cursor = 0;
  return (
    <>
      {ranges.map((range, index) => {
        const before = text.slice(cursor, range.start);
        cursor = range.end;
        return (
          <Fragment key={index}>
            <GrammarInteractiveText text={before} contextText={text} />
            <mark className={side === "submitted" ? s.removed : s.added}>
              <GrammarInteractiveText
                text={text.slice(range.start, range.end)}
                contextText={text}
              />
            </mark>
          </Fragment>
        );
      })}
      <GrammarInteractiveText text={text.slice(cursor)} contextText={text} />
    </>
  );
}

export default function GrammarCorrectionCard({
  incorrect,
  correct = "",
  explanation = "",
  english = "",
}: {
  incorrect: string;
  correct?: string;
  explanation?: string;
  english?: string;
  index: number;
}) {
  return (
    <article className={s.correctionCard}>
      {!explanation && english && (
        <div className={s.correctionTools}>
          <TranslationPopover>
            <p lang="en">{english}</p>
          </TranslationPopover>
        </div>
      )}
      <div className={s.correctionPair}>
        <div className={s.incorrectSentence}>
          <span className={s.sentenceLabel}>
            <CircleX size={15} /> À éviter
          </span>
          <p>
            {correct ? (
              <CorrectionSentence
                incorrect={incorrect}
                correct={correct}
                side="submitted"
              />
            ) : (
              <GrammarInteractiveText text={incorrect} />
            )}
          </p>
        </div>
        {correct && (
          <>
            <ArrowRight
              className={s.correctionArrow}
              size={20}
              aria-hidden="true"
            />
            <div className={s.correctSentence}>
              <span className={s.sentenceLabel}>
                <SelectedIcon size={15} /> À dire
              </span>
              <p>
                <CorrectionSentence
                  incorrect={incorrect}
                  correct={correct}
                  side="corrected"
                />
              </p>
            </div>
          </>
        )}
      </div>
      {explanation && (
        <div className={s.correctionReason}>
          <div className={s.reasonHeading}>
            <span className={s.reasonLabel}>
              <HintIcon size={16} /> Pourquoi ?
            </span>
            {english && (
              <TranslationPopover>
                <p lang="en">{english}</p>
              </TranslationPopover>
            )}
          </div>
          <GrammarReadableText text={explanation} />
        </div>
      )}
    </article>
  );
}
