// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { answerSign, isTruth } from "@/lib/quiz/truth";
import { Fragment, useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import GrammarInteractiveText from "@/components/grammar/GrammarInteractiveText";
import AnswerRow from "@/components/ui/AnswerRow";
import { useQuizLook } from "./quiz-look";
import StageNumber from "./StageNumber";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import {
  CorrectIcon,
  HintIcon,
  ListenIcon,
  LoadingIcon,
  PartialIcon,
  StopIcon,
  TranslateIcon,
  WrongIcon,
} from "@/components/ui/icons";
import Surface from "@/components/ui/Surface";
import { playFrenchAudio, stopFrenchAudio } from "@/lib/audioSettings";
import {
  choicePromptLayout,
  quizOptionLines,
  quizOptionRows,
  quizQuestionParts,
} from "@/lib/quiz-question-text";
import { choiceRowState, speakable, type ChoiceAnswer, type ChoiceGrade, type ChoiceQuestionData } from "./choice";
import type { QuizQuestionContext } from "./QuizShell";
import s from "./ChoiceQuestion.module.css";

type Context = QuizQuestionContext<ChoiceQuestionData, ChoiceAnswer, ChoiceGrade>;

const BLANK = /(_{2,}|-{3,}|\.{4,})/u;

/**
 * French with its word hover. Quoted terms become emphasis, with no marks left to see, and a blank
 * is drawn as one. `inRow` keeps a click on a word for the answer it belongs to, as today. No word
 * is a tab stop: a long question would otherwise put dozens of stops before its answers.
 */
export function French({ text, context, inRow = false }: { text: string; context?: string; inRow?: boolean }) {
  return quizQuestionParts(text.replace(/<<\s*/gu, "« ").replace(/\s*>>/gu, " »")).map((part, partIndex) => {
    const pieces = part.text.split(BLANK).map((piece, pieceIndex) =>
      BLANK.test(piece) ? (
        <span key={pieceIndex} className={s.blank} role="img" aria-label="Partie à compléter" />
      ) : piece ? (
        <GrammarInteractiveText key={pieceIndex} text={piece} contextText={context ?? text} clickToOpen={!inRow} wordTabStops={false} />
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

function OptionText({ text, parallel, context }: { text: string; parallel?: boolean; context: string }) {
  const layout = quizOptionRows(text);
  if (layout.kind === "schedule")
    return (
      <span className={s.schedule}>
        {layout.rows.map((row) => (
          <span key={row.day} className={s.scheduleRow}>
            <span className={s.scheduleDay}>{row.day}</span>
            <span>
              <French text={row.task} context={context} inRow />
            </span>
          </span>
        ))}
      </span>
    );
  const rows = layout.rows.length > 1 ? layout.rows : parallel ? quizOptionLines(text) : layout.rows;
  return rows.map((row, index) => (
    <span key={index} className={rows.length > 1 ? s.optionLine : undefined}>
      <French text={row} context={context} inRow />
    </span>
  ));
}

/** One sound at a time, the same for the question and its answers. */
function useSound() {
  const [now, setNow] = useState<{ key: string; phase: "loading" | "playing" } | null>(null);
  const [failed, setFailed] = useState(false);
  const current = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (current.current) stopFrenchAudio();
    },
    [],
  );
  const toggle = async (key: string, text: string) => {
    if (current.current === key) {
      stopFrenchAudio();
      current.current = null;
      setNow(null);
      return;
    }
    const clear = () => {
      if (current.current !== key) return;
      current.current = null;
      setNow(null);
    };
    current.current = key;
    setFailed(false);
    setNow({ key, phase: "loading" });
    try {
      await playFrenchAudio(text, {
        source: { title: "Question", hideText: true },
        onStart: () => {
          if (current.current === key) setNow({ key, phase: "playing" });
        },
        onStop: clear,
        onEnded: clear,
      });
    } catch {
      if (current.current === key) setFailed(true);
      clear();
    }
  };
  return { now, failed, toggle };
}

function SoundIcon({ phase, children }: { phase?: "loading" | "playing"; children: ReactNode }) {
  if (phase === "loading") return <LoadingIcon size={16} className="motion-turn" />;
  if (phase === "playing") return <StopIcon size={14} />;
  return children;
}

/**
 * The whole question: a flat stem with its own help beside it, then full-width answers, each with
 * its own sound and translation. The help buttons sit over the rows but aren't inside them, or inside
 * the radio group, which may hold only the answers: a press on one can't pick its answer, and Tab
 * goes once to the answers and then through each row's buttons, top to bottom.
 */
export default function ChoiceQuestion({
  question,
  answer,
  setAnswer,
  locked,
  revealed,
  grade,
  assist = true,
  englishAtStart = false,
}: Pick<Context, "question" | "answer" | "setAnswer" | "locked" | "revealed" | "grade"> & {
  /** Offer translations, hints and the answers' sound. Off in an exam. */
  assist?: boolean;
  /** The learner's "show translations" preference. */
  englishAtStart?: boolean;
}) {
  const { prompt, options } = question;
  const layout = choicePromptLayout(prompt);
  const [english, setEnglish] = useState(englishAtStart);
  const [openOptions, setOpenOptions] = useState<ReadonlySet<number>>(
    () => new Set(englishAtStart ? options.keys() : []),
  );
  const [hint, setHint] = useState(false);
  const sound = useSound();
  const look = useQuizLook(), stage = look === "stage";
  const deckLook = look === "deck";
  const rows = useRef<(HTMLButtonElement | null)[]>([]);
  const baseId = useId();
  const headingId = `${baseId}-heading`;
  const situationId = `${baseId}-situation`;
  const sentenceId = `${baseId}-sentence`;

  // Marks and motion only for what was marked just now: rereading doesn't replay them.
  const wasRevealed = useRef(revealed);
  const moving = !wasRevealed.current;

  const englishOptions = options.map((_, index) => question.optionsEnglish?.[index]?.trim() || "");
  const questionEnglish = assist ? prompt.textEnglish?.trim() : "";
  const context = prompt.text;
  const hasListening = Boolean(question.audioText?.trim());
  const canHearAnswers = assist && !hasListening;
  const canHearQuestion = assist && !hasListening && speakable(prompt.text);
  const hasHint = assist && Boolean(question.hint?.trim());
  const labelledBy = [
    layout.situation ? situationId : "",
    headingId,
    layout.sentence ? sentenceId : "",
  ]
    .filter(Boolean)
    .join(" ");

  const onRowsKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const from = rows.current.findIndex((row) => row === event.target);
    if (from < 0) return;
    event.preventDefault();
    const to = (from + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
    if (!locked) setAnswer(to);
    rows.current[to]?.focus();
  };
  const onRowClick = (event: MouseEvent<HTMLButtonElement>, index: number) => {
    // A word's popup is drawn elsewhere on the page, but its clicks still reach here.
    if (!event.currentTarget.contains(event.target as Node)) return;
    if (!locked) setAnswer(index);
  };

  const toggleOption = (index: number) =>
    setOpenOptions((open) => {
      const next = new Set(open);
      if (!next.delete(index)) next.add(index);
      return next;
    });

  const soundButton = (key: string, text: string, name: string) => {
    const phase = sound.now?.key === key ? sound.now.phase : undefined;
    return (
      <ControlButton
        variant="icon"
        tooltip={phase ? `Arrêter : ${name}` : `Écouter ${name}`}
        aria-busy={phase === "loading" ? true : undefined}
        onClick={() => void sound.toggle(key, text)}
      >
        <SoundIcon phase={phase}>
          <ListenIcon size={16} />
        </SoundIcon>
      </ControlButton>
    );
  };

  const tabStop = answer !== undefined && answer >= 0 && answer < options.length ? answer : 0;

  return (
    <div className={s.question} data-choice-question>
      {stage && <StageNumber section={prompt.section}>{isTruth(options) ? "Vrai, faux ou non dit" : "Une seule réponse"}</StageNumber>}
      {prompt.section && !stage && <div className={s.section}>{prompt.section}</div>}
      {layout.situation && (
        <Surface material="sunken" padding="compact" className={s.situation} data-choice-situation>
          <span className={s.situationLabel}>La situation</span>
          <p id={situationId} lang="fr" className={s.situationText}>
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
          <div lang="fr" className={s.instruction} data-choice-instruction>
            <French text={layout.instruction} context={context} />
          </div>
        )}
      </div>
      {(canHearQuestion || questionEnglish || hasHint) && (
        <ControlGroup bare aria-label="Aides pour la question" className={s.tools} data-choice-question-tools>
          {canHearQuestion && soundButton("question", prompt.text, "la question")}
          {questionEnglish && (
            <ControlButton
              variant="icon"
              tooltip={english ? "Masquer la traduction de la question" : "Afficher la traduction de la question"}
              aria-pressed={english}
              onClick={() => setEnglish((value) => !value)}
            >
              <TranslateIcon size={16} />
            </ControlButton>
          )}
          {hasHint && (
            <ControlButton
              variant="icon"
              tooltip={hint ? "Masquer l’indice" : "Afficher l’indice"}
              aria-pressed={hint}
              onClick={() => setHint((value) => !value)}
            >
              <HintIcon size={16} />
            </ControlButton>
          )}
        </ControlGroup>
      )}
      </div>
      {layout.sentence && (
        <div className={s.sentenceBlock} data-choice-sentence>
          {layout.speaker && (
            <span lang="fr" className={s.speaker}>
              <French text={layout.speaker} context={context} />
            </span>
          )}
          <p id={sentenceId} lang="fr" className={s.sentence}>
            <Sentence text={layout.sentence} errorSpan={layout.errorSpan} context={context} />
          </p>
        </div>
      )}
      {questionEnglish && english && (
        <div lang="en" className={`${s.english} motion-fade-in`} data-choice-english>
          {questionEnglish}
        </div>
      )}
      {hasListening && (
        <div>
          <ControlButton
            size="comfortable"
            icon={
              <SoundIcon phase={sound.now?.key === "listening" ? sound.now.phase : undefined}>
                <ListenIcon size={16} />
              </SoundIcon>
            }
            aria-busy={sound.now?.key === "listening" && sound.now.phase === "loading" ? true : undefined}
            onClick={() => void sound.toggle("listening", question.audioText!)}
            data-choice-listen
          >
            {sound.now?.key === "listening" ? "Arrêter" : "Écouter la phrase"}
          </ControlButton>
        </div>
      )}

      <div className={s.rows}>
        <div
          role="radiogroup"
          aria-labelledby={labelledBy}
          className={s.radioGroup}
          onKeyDown={onRowsKey}
          data-choice-rows
        >
          {options.map((option, index) => {
            const row = choiceRowState({ index, answer, revealed, grade });
            const canTranslate = assist && Boolean(englishOptions[index]);
            const canHear = canHearAnswers && speakable(option);
            const helpCount = Number(canTranslate) + Number(canHear);
            return (
              <AnswerRow
                key={index}
                ref={(element) => {
                  rows.current[index] = element;
                }}
                number={index + 1}
                plain={deckLook}
                letter={stage ? answerSign(options, index) : undefined}
                dim={deckLook && revealed && row.state === "idle"}
                state={row.state}
                checked={row.picked}
                settle={row.state === "right" && row.picked}
                moving={moving}
                note={row.note}
                className={helpCount === 2 ? s.withTwo : helpCount === 1 ? s.withOne : ""}
                style={{ gridRow: index + 1 }}
                tabIndex={index === tabStop ? 0 : -1}
                aria-disabled={locked || undefined}
                onClick={(event) => onRowClick(event, index)}
              >
                <span lang="fr" data-choice-option-text>
                  <OptionText text={option} parallel={question.parallelOptions} context={`${context} ${option}`} />
                </span>
                {canTranslate && openOptions.has(index) && (
                  <small lang="en" className={`${s.optionEnglish} motion-fade-in`} data-choice-option-english>
                    {englishOptions[index]}
                  </small>
                )}
              </AnswerRow>
            );
          })}
        </div>
        {assist &&
          options.map((option, index) => {
            const canTranslate = Boolean(englishOptions[index]);
            const canHear = canHearAnswers && speakable(option);
            if (!canTranslate && !canHear) return null;
            const open = openOptions.has(index);
            return (
              <ControlGroup
                key={index}
                bare
                aria-label={`Aides pour la réponse ${index + 1}`}
                className={`${s.tools} ${s.rowTools}`}
                style={{ gridRow: index + 1 }}
                data-choice-row-tools={index + 1}
              >
                {canHear && soundButton(`option-${index}`, option, `la réponse ${index + 1}`)}
                {canTranslate && (
                  <ControlButton
                    variant="icon"
                    tooltip={`${open ? "Masquer" : "Afficher"} la traduction de la réponse ${index + 1}`}
                    aria-pressed={open}
                    onClick={() => toggleOption(index)}
                  >
                    <TranslateIcon size={16} />
                  </ControlButton>
                )}
              </ControlGroup>
            );
          })}
      </div>

      {sound.failed && (
        <div role="alert" className={s.soundError}>
          Audio indisponible. Réessayez.
        </div>
      )}
      {hasHint && hint && (
        <p lang="fr" className={`${s.hint} motion-fade-in`} data-choice-hint>
          <French text={question.hint!} />
        </p>
      )}
    </div>
  );
}

export function Sentence({ text, errorSpan, context }: { text: string; errorSpan?: string; context: string }) {
  const at = errorSpan ? text.indexOf(errorSpan) : -1;
  if (!errorSpan || at < 0) return <French text={text} context={context} />;
  return (
    <>
      <French text={text.slice(0, at)} context={context} />
      <mark className={s.error}>
        <French text={errorSpan} context={context} />
      </mark>
      <French text={text.slice(at + errorSpan.length)} context={context} />
    </>
  );
}

const verdicts = {
  correct: { tone: "correct", icon: <CorrectIcon />, word: "Juste" },
  partial: { tone: "partial", icon: <PartialIcon />, word: "En partie juste" },
  incorrect: { tone: "incorrect", icon: <WrongIcon />, word: "Faux" },
} as const;

/** The correction under a question. Neutral: the verdict's own badge carries the only colour. */
export function ChoiceFeedback({
  grade,
  answer,
  assist = true,
}: {
  grade: ChoiceGrade;
  answer: ChoiceAnswer | undefined;
  assist?: boolean;
}) {
  const [english, setEnglish] = useState(false);
  const verdict = verdicts[grade.verdict];
  const why = grade.why?.trim();
  const whyEnglish = assist ? grade.whyEnglish?.trim() : "";
  return (
    <Surface material="sunken" padding="compact" className={s.feedback}>
      <div className={s.feedbackHead}>
        {answer === undefined ? (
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
      {why &&
        why.split(/\n+/u).map((line, index) => (
          <p key={index} lang="fr" className={s.feedbackLine}>
            <French text={line} context={why} />
          </p>
        ))}
      {english && whyEnglish && (
        <div lang="en" className={`${s.english} motion-fade-in`} data-choice-why-english>
          {whyEnglish}
        </div>
      )}
    </Surface>
  );
}
