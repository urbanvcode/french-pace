"use client";
import GrammarInteractiveText from "./grammar/GrammarInteractiveText";
import TranslationPopover from "./grammar/TranslationPopover";
import { useState } from "react";
import { FileText, Mail, MessagesSquare } from "lucide-react";
import {
  parseConversationAnswer,
  type InteractiveQuestion,
} from "@/lib/interactive-practice";
import SurfaceButton from "@/components/ui/SurfaceButton";
import PracticeAudioButton from "./PracticeAudioButton";
import PracticeAnswerDiff from "./PracticeAnswerDiff";
import s from "./ConversationPracticeAnswer.module.css";

/** Gaps to choose inside a conversation, a message or a plain text (a story,
 * a notice): the layout changes, the way gaps are filled and graded does not. */
export default function ConversationPracticeAnswer({
  question,
  correction,
  value,
  onChange,
  disabled,
}: {
  question: InteractiveQuestion;
  correction?: InteractiveQuestion;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const responses = parseConversationAnswer(value);
  const gaps = question.gaps || [];
  const firstMissing = gaps.findIndex(
    (g) => !responses.some((r) => r.id === g.id),
  );
  const [editing, setEditing] = useState<string | null>(null);
  const layout = question.textLayout || "conversation";

  const active = gaps.find((g) => g.id === editing) || gaps[firstMissing];
  const answered = gaps.filter((g) =>
    responses.some((r) => r.id === g.id),
  ).length;
  function choose(answer: string) {
    if (!active) return;
    onChange(
      JSON.stringify([
        ...responses.filter((r) => r.id !== active.id),
        { id: active.id, answer },
      ]),
    );
    setEditing(null);
  }
  const line = (french: string) => (
    <p lang="fr">
      {french
        .split(/(\{\{[a-zA-Z0-9_-]+\}\})/g)
        .map((part, partIndex) => {
          const marker = part.match(/^\{\{([a-zA-Z0-9_-]+)\}\}$/);
          if (!marker)
            return (
              <GrammarInteractiveText
                key={partIndex}
                text={part}
                contextText={french.replace(/\{\{[^}]+\}\}/g, "…")}
              />
            );
          const gap = gaps.find((g) => g.id === marker[1]);
          const response = responses.find((r) => r.id === marker[1]);
          const modelGap = correction?.gaps?.find(
            (g) => g.id === marker[1],
          );
          const expected = modelGap?.options[modelGap.correctIndex ?? 0];
          if (expected !== undefined)
            return (
              <span
                key={partIndex}
                className={`practice-inline-answer ${response?.answer === expected ? "correct" : "corrected"}`}
                title={
                  response?.answer !== expected
                    ? `Votre réponse : ${response?.answer || "vide"}`
                    : undefined
                }
              >
                <PracticeAnswerDiff
                  submitted={response?.answer || "—"}
                  corrected={expected}
                  side="submitted"
                />
              </span>
            );
          return (
            <SurfaceButton
              type="button"
              key={partIndex}
              disabled={disabled || (!response && active?.id !== marker[1])}
              className={`${s.gap} ${active?.id === marker[1] ? s.active : ""} ${response ? s.filled : ""}`}
              aria-label={`Lacune ${gaps.indexOf(gap!) + 1}${response ? ` : ${response.answer}` : ""}`}
              aria-current={active?.id === marker[1] ? "step" : undefined}
              onClick={() => setEditing(marker[1])}
            >
              {response?.answer || <span>···</span>}
            </SurfaceButton>
          );
        })}
    </p>
  );
  const turns = question.turns || [];
  const names = question.speakerNames;
  return (
    <div className={s.conversation}>
      <div className={s.toolbar}>
        <span>
          {layout === "message" ? <Mail size={16} /> : layout === "text" ? <FileText size={16} /> : <MessagesSquare size={16} />}{" "}
          {answered} / {gaps.length} lacunes complétées
        </span>
      </div>
      {layout === "conversation" ? (
        <div className={s.turns}>
          {turns.map((turn, index) => {
            // Named speakers (« Léo », « Samira ») read as people, not as A and B.
            const name = names?.[turn.speaker as "A" | "B"] || `Interlocuteur ${turn.speaker}`;
            return (
              <div
                key={index}
                className={`${s.turn} ${turn.speaker === "B" ? s.right : ""}`}
              >
                <span className={s.avatar} aria-label={name}>
                  {names ? name.charAt(0).toLocaleUpperCase("fr") : turn.speaker}
                </span>
                <div className={s.bubble}>
                  <span className={s.speaker}>{name}</span>
                  <PracticeAudioButton
                    text={
                      question.turnAudioTexts?.[index] ||
                      (!/\{\{/.test(turn.french) ? turn.french : "")
                    }
                    label="Écouter la réplique"
                  />
                  {line(turn.french)}
                  <TranslationPopover>{turn.english}</TranslationPopover>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <article
          className={`${s.document} ${layout === "message" ? s.message : ""}`}
          aria-label={layout === "message" ? "Le message" : question.textTitle || "Le texte"}
        >
          {layout === "message" && names ? (
            <header className={s.documentHeader}>
              <span><small>De</small> {names.A}</span>
              <span><small>À</small> {names.B}</span>
            </header>
          ) : question.textTitle ? (
            <h3 className={s.documentTitle}>{question.textTitle}</h3>
          ) : null}
          {turns.map((turn, index) => (
            <div key={index} className={s.paragraph}>
              {line(turn.french)}
              <TranslationPopover>{turn.english}</TranslationPopover>
            </div>
          ))}
        </article>
      )}
      {!disabled && active ? (
        <div className={s.choices}>
          <div className={s.instruction}>
            Lacune {gaps.indexOf(active) + 1} / {gaps.length} · Choisissez
            l’expression qui convient
          </div>
          {active.options.map((option, index) => (
            <div key={option} className="practice-audio-option">
              <SurfaceButton type="button" onClick={() => choose(option)}>
                <span className={s.number}>{index + 1}</span>
                <span>{option}</span>
              </SurfaceButton>
              <PracticeAudioButton text={option} />
            </div>
          ))}
        </div>
      ) : (
        answered === gaps.length && (
          <p className={s.complete} role="status">
            {layout === "conversation"
              ? disabled
                ? "Conversation complétée."
                : "Conversation complétée. Vous pouvez modifier une case avant de vérifier."
              : disabled
                ? "Texte complété."
                : "Texte complété. Vous pouvez modifier une case avant de vérifier."}
          </p>
        )
      )}
    </div>
  );
}
