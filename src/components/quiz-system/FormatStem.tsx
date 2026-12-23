// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { Fragment, useState, type ReactNode } from "react";
import GrammarInteractiveText from "@/components/grammar/GrammarInteractiveText";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import { CorrectIcon, PartialIcon, TranslateIcon, WrongIcon } from "@/components/ui/icons";
import Surface from "@/components/ui/Surface";
import { choicePromptLayout, quizQuestionParts } from "@/lib/quiz-question-text";
import type { FormatPrompt, ItemMark } from "./formats";
import type { QuizGradeBase } from "./quiz-session";
import { useQuizLook } from "./quiz-look";
import { speakable } from "./choice";
import { SoundButton, useSound } from "./quiz-sound";
import StageNumber from "./StageNumber";
import s from "./FormatQuestion.module.css";

const BLANK = /(_{2,}|-{3,}|\.{4,})/u;

/**
 * French with its word hover. Quoted terms become emphasis and no marks are left to see; a blank is
 * drawn as one. No word is a tab stop, so a long text doesn't put dozens of stops before the work.
 */
export function French({ text, context, clickToOpen = true }: { text: string; context?: string; clickToOpen?: boolean }) {
  return quizQuestionParts(text.replace(/<<\s*/gu, "« ").replace(/\s*>>/gu, " »")).map((part, partIndex) => {
    const pieces = part.text.split(BLANK).map((piece, pieceIndex) =>
      BLANK.test(piece) ? (
        <span key={pieceIndex} className={s.blank} role="img" aria-label="Partie à compléter" />
      ) : piece ? (
        <GrammarInteractiveText key={pieceIndex} text={piece} contextText={context ?? text} clickToOpen={clickToOpen} wordTabStops={false} />
      ) : null,
    );
    return part.emphasis ? (
      <em key={partIndex} className={s.emphasis}>
        {pieces}
      </em>
    ) : (
      <Fragment key={partIndex}>{pieces}</Fragment>
    );
  });
}

/**
 * What every format shows above its work: the part of a multi-part activity, a situation box only
 * when there is a real one, the question, its consigne, and a text to work on. Its translation is
 * one round button; `tools` puts more beside it.
 */
export default function FormatStem({
  prompt,
  assist = true,
  englishAtStart = false,
  tools,
  headingId,
  splitSentence = true,
  hideSentence = false,
  english: shown,
  onEnglishChange,
  translatable = false,
}: {
  prompt: FormatPrompt;
  /** Offer the translation. Off in an exam. */
  assist?: boolean;
  englishAtStart?: boolean;
  tools?: ReactNode;
  headingId?: string;
  /**
   * Older questions put a sentence after a colon, and the stem sets it apart in a box. A list of
   * statements or clues has no such sentence: its consigne ends with the thing to sort, so it stays whole.
   */
  splitSentence?: boolean;
  /** The sentence is drawn elsewhere by the format, so it isn't drawn twice. */
  hideSentence?: boolean;
  /** Let the format own the translation switch, so one button opens every translation it has. */
  english?: boolean;
  onEnglishChange?: (open: boolean) => void;
  /** Offer the translation button even when the question itself has none, as the format has more. */
  translatable?: boolean;
}) {
  const raw = choicePromptLayout(prompt);
  const layout =
    !splitSentence && !prompt.sourceText && !raw.speaker && raw.sentence
      ? { ...raw, heading: `${raw.heading} ${raw.sentence}`, sentence: undefined }
      : raw;
  const [ownEnglish, setOwnEnglish] = useState(englishAtStart);
  const english = shown ?? ownEnglish;
  const setEnglish = (update: (open: boolean) => boolean) => {
    const next = update(english);
    if (onEnglishChange) onEnglishChange(next);
    else setOwnEnglish(next);
  };
  const englishText = assist ? prompt.textEnglish?.trim() : "";
  const context = prompt.text;
  const stage = useQuizLook() === "stage";
  const sound = useSound();
  // The wide card reads its question aloud, whatever its format; a format with its own tools keeps them.
  const hear = stage && assist && speakable(prompt.text) ? <SoundButton sound={sound} id="stem" text={prompt.text} name="la question" /> : null;
  return (
    <div className={s.stemBlock}>
      {stage && <StageNumber section={prompt.section} />}
      {prompt.section && !stage && <div className={s.section}>{prompt.section}</div>}
      {layout.situation && (
        <Surface material="sunken" padding="compact" className={s.situation} data-format-situation>
          <span className={s.situationLabel}>La situation</span>
          <p lang="fr" className={s.situationText}>
            <French text={layout.situation} context={context} />
          </p>
        </Surface>
      )}
      <div className={s.stemRow}>
        <div className={s.stem}>
          <h2 id={headingId} lang="fr" className={s.heading} data-long={layout.heading.length > 120 || undefined}>
            <French text={layout.heading} context={context} />
          </h2>
          {layout.instruction && (
            <div lang="fr" className={s.instruction} data-format-instruction>
              <French text={layout.instruction} context={context} />
            </div>
          )}
        </div>
        {(englishText || translatable || tools || hear) && (
          <ControlGroup bare aria-label="Aides pour la question" className={s.tools} data-format-tools>
            {hear}
            {tools}
            {(englishText || (translatable && assist)) && (
              <ControlButton
                variant="icon"
                tooltip={english ? "Masquer la traduction" : "Afficher la traduction"}
                aria-pressed={english}
                onClick={() => setEnglish((value) => !value)}
              >
                <TranslateIcon size={16} />
              </ControlButton>
            )}
          </ControlGroup>
        )}
      </div>
      {layout.sentence && !hideSentence && (
        <div className={s.sentenceBlock} data-format-sentence>
          {layout.speaker && (
            <span lang="fr" className={s.speaker}>
              <French text={layout.speaker} context={context} />
            </span>
          )}
          <p lang="fr" className={s.sentence}>
            <French text={layout.sentence} context={context} />
          </p>
        </div>
      )}
      {englishText && english && (
        <div lang="en" className={`${s.english} motion-fade-in`} data-format-english>
          {englishText}
        </div>
      )}
    </div>
  );
}

/** A small mark, with its words for a screen reader, so colour is never the only sign. */
export function MarkIcon({ mark, size = 14 }: { mark: ItemMark; size?: number }) {
  if (mark === "right") return <CorrectIcon size={size} aria-label="Juste" role="img" />;
  if (mark === "wrong") return <WrongIcon size={size} aria-label="Faux" role="img" />;
  return null;
}

const verdicts = {
  correct: { tone: "correct", icon: <CorrectIcon />, word: "Juste" },
  partial: { tone: "partial", icon: <PartialIcon />, word: "En partie juste" },
  incorrect: { tone: "incorrect", icon: <WrongIcon />, word: "Faux" },
} as const;

/** The correction under any of these questions. Neutral: the verdict's own badge carries the colour. */
export function FormatFeedback({
  grade,
  answered,
  assist = true,
  children,
}: {
  grade: QuizGradeBase & { why?: string; whyEnglish?: string };
  answered: boolean;
  assist?: boolean;
  /** More under the verdict, such as the right answer written out. */
  children?: ReactNode;
}) {
  const [english, setEnglish] = useState(false);
  const verdict = verdicts[grade.verdict];
  const why = grade.why?.trim();
  const whyEnglish = assist ? grade.whyEnglish?.trim() : "";
  return (
    <Surface material="sunken" padding="compact" className={s.feedback} data-format-feedback>
      <div className={s.feedbackHead}>
        {!answered ? (
          <Badge tone="neutral">Sans réponse</Badge>
        ) : (
          <Badge tone={verdict.tone} icon={verdict.icon}>
            {verdict.word}
          </Badge>
        )}
        {whyEnglish && (
          <ControlButton
            variant="icon"
            tooltip={english ? "Masquer la traduction" : "Afficher la traduction"}
            aria-pressed={english}
            onClick={() => setEnglish((value) => !value)}
          >
            <TranslateIcon size={16} />
          </ControlButton>
        )}
      </div>
      {children}
      {why &&
        why.split(/\n+/u).map((line, index) => (
          <p key={index} lang="fr" className={s.feedbackLine}>
            <French text={line} context={why} />
          </p>
        ))}
      {english && whyEnglish && (
        <div lang="en" className={`${s.english} motion-fade-in`} data-format-why-english>
          {whyEnglish}
        </div>
      )}
    </Surface>
  );
}
