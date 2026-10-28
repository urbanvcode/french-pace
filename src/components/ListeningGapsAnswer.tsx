"use client";
import { useRef } from "react";
import AccentKeyboard from "./AccentKeyboard";
import GrammarInteractiveText from "./grammar/GrammarInteractiveText";
import PracticeAudioButton from "./PracticeAudioButton";
import PracticeAnswerDiff from "./PracticeAnswerDiff";
import {
  parseConversationAnswer,
  type InteractiveQuestion,
} from "@/lib/interactive-practice";
import s from "./ListeningGapsAnswer.module.css";
export default function ListeningGapsAnswer({
  question,
  correction,
  value,
  onChange,
  disabled,
  writingAssistance,
}: {
  question: InteractiveQuestion;
  correction?: InteractiveQuestion;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  writingAssistance?: import("./PracticeRunner").PracticeWritingAssistance;
}) {
  const accentScope = useRef<HTMLDivElement>(null);
  const responses = parseConversationAnswer(value);
  return (
    <div className={s.exercise} ref={accentScope}>
      {question.audioText && (
        <div className={s.audioPlayer}>
          <PracticeAudioButton
            text={question.audioText}
            label="Écouter la phrase"
            accessibleLabel="Écouter la phrase"
            large
          />
        </div>
      )}
      <div className={s.sentence} lang="fr">
        {question.sentenceTemplate
          ?.split(/(\{\{[a-zA-Z0-9_-]+\}\})/g)
          .map((part, index) => {
            const marker = part.match(/^\{\{([a-zA-Z0-9_-]+)\}\}$/);
            if (!marker)
              return <GrammarInteractiveText key={index} text={part} />;
            const blankIndex =
              question.blanks?.findIndex((b) => b.id === marker[1]) ?? -1;
            const expected = correction?.blanks?.find(
              (b) => b.id === marker[1],
            )?.expectedAnswer;
            const original =
              responses.find((r) => r.id === marker[1])?.answer || "";
            if (expected !== undefined)
              return (
                <span
                  key={index}
                  className={`practice-inline-answer ${original === expected ? "correct" : "corrected"}`}
                  title={`Votre réponse : ${original || "vide"}`}
                >
                  <PracticeAnswerDiff
                    submitted={original || "—"}
                    corrected={expected}
                    side="submitted"
                  />
                </span>
              );
            return (
              <input
                key={marker[1]}
                data-blank-id={marker[1]}
                aria-label={`Lacune ${blankIndex + 1}`}
                value={responses.find((r) => r.id === marker[1])?.answer || ""}
                disabled={disabled}
                maxLength={120}
                autoComplete="off"
                spellCheck={false}
                placeholder={`${blankIndex + 1}`}
                onChange={(e) =>
                  onChange(
                    JSON.stringify([
                      ...responses.filter((r) => r.id !== marker[1]),
                      { id: marker[1], answer: e.target.value },
                    ]),
                  )
                }
              />
            );
          })}
      </div>
      {!disabled && (
        <AccentKeyboard
          revealOnFocus={writingAssistance?.focusOnly}
          suggestionsKey={writingAssistance?.key}
          suggestionContext={writingAssistance?.context}
          scope={accentScope}
          onInsert={(answer, field) => {
            const id = field.dataset.blankId;
            if (id)
              onChange(
                JSON.stringify([
                  ...responses.filter((r) => r.id !== id),
                  { id, answer },
                ]),
              );
          }}
        />
      )}
    </div>
  );
}
