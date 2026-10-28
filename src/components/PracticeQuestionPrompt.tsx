"use client";
import { useRef } from "react";
import AccentKeyboard from "./AccentKeyboard";
import GrammarInteractiveText from "./grammar/GrammarInteractiveText";
import GrammarUsageText from "./grammar/GrammarUsageText";
import PracticeAudioButton from "./PracticeAudioButton";
import PracticeAnswerDiff from "./PracticeAnswerDiff";
import { conjugationPrompt } from "@/lib/practice-presentation";

export default function PracticeQuestionPrompt({
  text,
  value,
  onChange,
  editable = false,
  disabled = false,
  checked = false,
  correct = false,
  hideSentence = false,
  listenOnlyAudio = false,
  translationCue,
  errorSpan,
  audioText,
  hideSentenceAudio = false,
  taskInstruction,
  compactAfter = false,
  reviewCorrectValue,
  writingAssistance,
  instructionText,
  sourceText,
}: {
  text: string;
  value: string;
  onChange: (value: string) => void;
  editable?: boolean;
  disabled?: boolean;
  checked?: boolean;
  correct?: boolean;
  hideSentence?: boolean;
  listenOnlyAudio?: boolean;
  translationCue?: string;
  errorSpan?: string;
  audioText?: string;
  hideSentenceAudio?: boolean;
  taskInstruction?: string;
  compactAfter?: boolean;
  reviewCorrectValue?: string;
  writingAssistance?: import("./PracticeRunner").PracticeWritingAssistance;
  instructionText?: string;
  sourceText?: string;
}) {
  const accentScope = useRef<HTMLDivElement>(null);
  const parsed = conjugationPrompt(text);
  const instruction = instructionText ?? parsed.instruction;
  const sentence = sourceText ?? parsed.sentence;
  const verb = parsed.verb;
  const displayedSentence =
    editable && checked
      ? sentence.replace(/(_{2,})\s+\([\p{L}’'-]+\)/gu, "$1")
      : sentence;
  return (
    <div
      className={`practice-prompt ${!sentence ? "practice-prompt-only" : ""} ${compactAfter ? "practice-prompt-compact-after" : ""}`}
      ref={accentScope}
    >
      {taskInstruction && (
        <p className="practice-prompt-instruction">
          <GrammarUsageText text={taskInstruction} />
        </p>
      )}
      {instruction && (
        <p className="practice-prompt-instruction">
          <GrammarUsageText text={instruction} />
        </p>
      )}
      {listenOnlyAudio && audioText && (
        <div className="practice-listen-only-control">
          <PracticeAudioButton
            text={audioText}
            label="Écouter la phrase"
            accessibleLabel="Écouter la phrase"
          />
        </div>
      )}
      {listenOnlyAudio && translationCue && (
        <p className="practice-listen-cue" lang="en">
          {translationCue}
        </p>
      )}
      {!hideSentence && displayedSentence && (
        <div className="practice-prompt-sentence">
          <span className="practice-prompt-source">
            {displayedSentence.split(/(_{2,})/g).map((part, i) =>
              /_{2,}/.test(part) ? (
                editable && !checked ? (
                  <input
                    key={i}
                    aria-label="Compléter la phrase"
                    value={value}
                    disabled={disabled}
                    onChange={(e) => onChange(e.target.value)}
                    autoComplete="off"
                    spellCheck={false}
                    style={{ width: `${Math.max(9, value.length + 2)}ch` }}
                  />
                ) : (
                  <span
                    key={i}
                    className={`practice-inline-answer ${checked ? (correct ? "correct" : "corrected") : ""}`}
                  >
                    {checked && reviewCorrectValue ? (
                      <PracticeAnswerDiff
                        submitted={value}
                        corrected={reviewCorrectValue}
                        side="submitted"
                      />
                    ) : (
                      value || "···"
                    )}
                  </span>
                )
              ) : (
                <GrammarUsageText
                  key={i}
                  text={part}
                  highlights={
                    errorSpan
                      ? [{ text: errorSpan, tone: "negative" }]
                      : verb
                        ? [{ text: verb, tone: "neutral" }]
                        : []
                  }
                />
              ),
            )}
          </span>
          {!hideSentenceAudio && (
            <PracticeAudioButton
              text={audioText || (!/_{2,}/.test(sentence) ? sentence : "")}
              label="Écouter la phrase"
            />
          )}
        </div>
      )}
      {editable && !checked && /_{2,}/.test(sentence) && (
        <AccentKeyboard
          scope={accentScope}
          onInsert={onChange}
          disabled={disabled}
          revealOnFocus={writingAssistance?.focusOnly}
          suggestionsKey={writingAssistance?.key}
          suggestionContext={writingAssistance?.context}
        />
      )}
      {hideSentence && !instruction && (
        <p className="practice-prompt-instruction">
          <GrammarInteractiveText
            text={sentence.replace(/\{\{[^}]+\}\}/g, "…")}
          />
        </p>
      )}
    </div>
  );
}
