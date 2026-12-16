// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useId } from "react";
import ControlButton from "@/components/ui/ControlButton";
import { CorrectIcon } from "@/components/ui/icons";
import FormatStem, { French, FormatFeedback } from "./FormatStem";
import type { RepeatAnswer, RepeatGrade, RepeatQuestionData } from "./formats";
import { ListenPill, SoundError, useSound } from "./quiz-sound";
import type { QuizQuestionContext } from "./QuizShell";
import s from "./FormatQuestion.module.css";

type Context = QuizQuestionContext<RepeatQuestionData, RepeatAnswer, RepeatGrade>;
type Props = Pick<Context, "question" | "answer" | "setAnswer" | "locked" | "revealed" | "grade"> & {
  assist?: boolean;
  englishAtStart?: boolean;
};

/**
 * Hear a sentence and say it aloud. The learner's voice isn't judged: they say they did it, and
 * that is the answer. The button is a toggle, so a press by mistake can be taken back.
 */
export default function RepeatQuestion({ question, answer, setAnswer, locked, assist = true, englishAtStart = false }: Props) {
  const sound = useSound();
  const headingId = useId();
  const done = answer === true;
  return (
    <div className={s.question} data-format="repeat">
      <FormatStem prompt={question.prompt} assist={assist} englishAtStart={englishAtStart} headingId={headingId} hideSentence />
      <div className={s.repeatCard}>
        <p lang="fr" className={s.repeatPhrase} data-repeat-phrase>
          <French text={question.audioText} context={question.audioText} />
        </p>
        <div>
          <ListenPill sound={sound} id="phrase" text={question.audioText} />
        </div>
        <p className={s.repeatNote}>Écoutez, puis répétez à voix haute. Vous pouvez réécouter autant de fois que nécessaire.</p>
      </div>
      <div>
        <ControlButton
          variant={done ? "primary" : "secondary"}
          size="comfortable"
          icon={<CorrectIcon size={16} />}
          aria-pressed={done}
          aria-disabled={locked || undefined}
          onClick={() => setAnswer(!done)}
          data-repeat-done
        >
          {done ? "Phrase répétée" : "J’ai répété la phrase"}
        </ControlButton>
      </div>
      <p className={s.repeatNote}>Pratique libre · Votre prononciation n’est pas évaluée automatiquement.</p>
      <SoundError sound={sound} className={s.soundError} />
    </div>
  );
}

export function RepeatFeedback({ grade, answer, assist = true }: { grade: RepeatGrade; answer: RepeatAnswer | undefined; assist?: boolean }) {
  return <FormatFeedback grade={grade} answered={answer === true} assist={assist} />;
}
