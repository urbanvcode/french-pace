"use client";
import AccentKeyboard from "./AccentKeyboard";
import PracticeAnswerDiff from "./PracticeAnswerDiff";
import { conjugationPrompt } from "@/lib/practice-presentation";
import GrammarUsageText from "./grammar/GrammarUsageText";
import { useEffect, useState, useRef } from "react";
import ListeningGapsAnswer from "@/components/ListeningGapsAnswer";
import ConversationPracticeAnswer from "@/components/ConversationPracticeAnswer";
import MatchingPracticeAnswer from "@/components/MatchingPracticeAnswer";
import PracticeAudioButton from "./PracticeAudioButton";
import ControlButton from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { ConfirmIcon, RestartIcon, iconSize } from "@/components/ui/icons";
import type { InteractiveQuestion } from "@/lib/interactive-practice";
import { restoreTiles } from "@/components/quiz-system/formats";
import styles from "./InteractivePracticeAnswer.module.css";
export default function InteractivePracticeAnswer({
  question,
  correction,
  value,
  onChange,
  disabled,
  review,
  hideAudioPrompt = false,
  writingAssistance,
  answerLabel,
}: {
  question: InteractiveQuestion & { question?: string };
  correction?: InteractiveQuestion;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  review?: { sentence: string; forgiving?: boolean; reminderWords?: string[] };
  hideAudioPrompt?: boolean;
  writingAssistance?: import("./PracticeRunner").PracticeWritingAssistance;
  answerLabel?: string;
}) {
  const [selected, setSelected] = useState<number[]>(() =>
    restoreTiles(question.tokens || [], value),
  );
  useEffect(() => {
    setSelected(restoreTiles(question.tokens || [], value));
  }, [value, question.tokens]);
  const accentScope = useRef<HTMLDivElement>(null);
  const { verb, sentence: promptSentence } = conjugationPrompt(
    question.question || "",
  );
  const tokens = question.tokens || [];
  function select(next: number[]) {
    setSelected(next);
    onChange(next.map((index) => tokens[index]).join(" "));
  }
  if (question.responseType === "conversation")
    return (
      <ConversationPracticeAnswer
        question={question}
        correction={correction}
        value={value}
        onChange={onChange}
        disabled={disabled}
      />
    );
  return (
    <div
      className={`${styles.answer} ${question.responseType === "matching" ? styles.matchingAnswer : ""}`}
      ref={accentScope}
    >
      {question.audioText &&
        question.responseType !== "listening_gaps" &&
        !hideAudioPrompt &&
        (question.responseType !== "repeat" || !promptSentence) && (
          <div className="row gap-sm">
            <PracticeAudioButton
              text={question.audioText}
              label="Écouter la phrase"
            />
            <span>Écouter la phrase</span>
          </div>
        )}
      {question.responseType === "repeat" ? (
        <div className={styles.repeat}>
          <p className={styles.repeatPhrase} lang="fr">
            {question.audioText}
          </p>
          <p className="small muted">
            Écoutez, puis répétez à voix haute. Vous pouvez réécouter autant de
            fois que nécessaire.
          </p>
          <ControlButton
            type="button"
            variant={value === "repeated" ? "primary" : "secondary"}
            icon={<ConfirmIcon size={iconSize.md} aria-hidden />}
            aria-pressed={value === "repeated"}
            disabled={disabled}
            onClick={() => onChange(value === "repeated" ? "" : "repeated")}
          >
            {value === "repeated" ? "Phrase répétée" : "J’ai répété la phrase"}
          </ControlButton>
          <small className="muted">
            Pratique libre · Votre prononciation n’est pas évaluée
            automatiquement.
          </small>
        </div>
      ) : question.responseType === "listening_gaps" ? (
        <ListeningGapsAnswer
          writingAssistance={writingAssistance}
          question={question}
          correction={correction}
          value={value}
          onChange={onChange}
          disabled={disabled}
        />
      ) : question.responseType === "tiles" ? (
        <>
          <div className={styles.tileHeading}><span>VOTRE PHRASE</span><span>{selected.length} / {tokens.length}</span></div>
          <div className={styles.sentence} aria-label="Votre phrase">
            {correction?.expectedAnswer ? (
              value ? (
                <PracticeAnswerDiff
                  submitted={value}
                  corrected={correction.expectedAnswer}
                  side="submitted"
                />
              ) : (
                <GrammarUsageText text={correction.expectedAnswer} />
              )
            ) : selected.length ? (
              selected.map((index, position) => (
                <SurfaceButton
                  key={index}
                  disabled={disabled}
                  onClick={() =>
                    select(selected.filter((_, i) => i !== position))
                  }
                >
                  {tokens[index]}
                </SurfaceButton>
              ))
            ) : (
              <span>
                {disabled ? value : "Choisissez les mots dans l’ordre…"}
              </span>
            )}
          </div>
          <div className={styles.tileHeading}><span>MOTS DISPONIBLES</span></div>
          <div className={styles.tiles}>
            {tokens.map((token, index) => (
              <SurfaceButton
                key={index}
                disabled={disabled || selected.includes(index)}
                onClick={() => select([...selected, index])}
              >
                {token}
              </SurfaceButton>
            ))}
          </div>
          {value && (
            <PracticeAudioButton text={value} label="Écouter votre phrase" />
          )}
          <ControlButton
            variant="quiet"
            icon={<RestartIcon size={iconSize.sm} aria-hidden />}
            disabled={disabled}
            onClick={() => select([])}
          >
            Recommencer la phrase
          </ControlButton>
        </>
      ) : question.responseType === "matching" ? (
        <MatchingPracticeAnswer
          question={question}
          correction={correction}
          value={value}
          onChange={onChange}
          disabled={disabled}
        />
      ) : (
        <label className={styles.typed}>
          {answerLabel ||
            (verb ? `Forme conjuguée de ${verb}` : "Votre réponse en français")}
          {review ? (
            <div
              className={styles.reviewedAnswer}
              role="textbox"
              aria-readonly="true"
              aria-label="Votre réponse en français"
              tabIndex={0}
            >
              <PracticeAnswerDiff
                submitted={value}
                corrected={review.sentence}
                side="submitted"
                forgiving={review.forgiving}
                reminderWords={review.reminderWords}
              />
            </div>
          ) : verb ? (
            <input
              className={styles.conjugationInput}
              value={value}
              disabled={disabled}
              onChange={(e) => onChange(e.target.value)}
              maxLength={100}
              spellCheck={false}
              autoComplete="off"
              placeholder="Écrivez la forme conjuguée…"
            />
          ) : (
            <textarea
              value={value}
              disabled={disabled}
              onChange={(e) => onChange(e.target.value)}
              rows={3}
              maxLength={2000}
              spellCheck={false}
              placeholder={
                answerLabel?.includes("phrase")
                  ? "Écrivez la phrase complète…"
                  : "Écrivez le mot ou la forme demandée…"
              }
            />
          )}
          {!disabled && (
            <AccentKeyboard
              scope={accentScope}
              onInsert={onChange}
              revealOnFocus={writingAssistance?.focusOnly}
              suggestionsKey={writingAssistance?.key}
              suggestionContext={writingAssistance?.context}
            />
          )}
        </label>
      )}
    </div>
  );
}
