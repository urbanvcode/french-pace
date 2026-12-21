// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { playSound } from "@/lib/sound-effects";
import { useEffect, useRef, useState } from "react";
import { CircleHelp, Eye } from "lucide-react";
import { CloseIcon, CorrectIcon, HintIcon, RestartIcon } from "@/components/ui/icons";
import type {
  LabPlan,
  LabSentence,
  PublicLabCheck,
} from "@/lib/grammar-lab/schema";
import Sentence from "./LabSentence";
import AccentKeyboard from "@/components/AccentKeyboard";
import QuotedText from "@/components/ui/QuotedText";
import s from "./GrammarLab.module.css";
import SurfaceButton from "@/components/ui/SurfaceButton";
import ControlButton from "@/components/ui/ControlButton";
export type LabFeedback = {
  correct: boolean;
  firstCorrect: boolean;
  revealed: boolean;
  explanation: string;
  expectedAnswer: string;
  completed?: LabSentence;
  acceptedAnswers: string[];
  answer?: string;
  choice?: number;
  pairs?: { left: string; right: string }[];
  order?: number[];
  attempts: number;
};
export type LabResponse = {
  answer?: string;
  choice?: number;
  pairs?: { left: string; right: string }[];
  order?: number[];
};
export default function LabCheckCard({
  check,
  concepts,
  feedback,
  onAnswer,
  onReveal,
  highlight = true,
}: {
  check: PublicLabCheck;
  concepts: LabPlan["concepts"];
  feedback?: LabFeedback;
  onAnswer: (input: LabResponse) => Promise<void>;
  onReveal: () => Promise<void>;
  highlight?: boolean;
}) {
  const [answer, setAnswer] = useState(feedback?.answer || ""),
    [choice, setChoice] = useState<number | undefined>(feedback?.choice),
    [order, setOrder] = useState<number[]>([]),
    [pairs, setPairs] = useState<Record<string, string>>(
      Object.fromEntries((feedback?.pairs || []).map((p) => [p.left, p.right])),
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const scope = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!feedback) return;
    setAnswer(feedback.answer || "");
    setChoice(feedback.choice);
    setPairs(
      Object.fromEntries((feedback.pairs || []).map((p) => [p.left, p.right])),
    );
    if (feedback.order) setOrder(feedback.order);
  }, [feedback]);
  // A check just marked is heard; one opened already answered stays quiet.
  const heard = useRef(feedback?.attempts ?? 0);
  useEffect(() => {
    if (!feedback || feedback.attempts <= heard.current) return;
    heard.current = feedback.attempts;
    if (!feedback.revealed) playSound(feedback.correct ? "right" : "wrong");
  }, [feedback]);
  const kindLabels = {
    choice: "Choisir en contexte",
    gap: "Compléter",
    order: "Construire la phrase",
    transform: "Transformer",
    repair: "Corriger",
    matching: "Associer",
  };
  const complete =
    check.kind === "choice"
      ? choice !== undefined
      : check.kind === "order"
        ? order.length === check.tokens.length
        : check.kind === "matching"
          ? check.pairs.every((p) => !!pairs[p.left])
          : !!answer.trim();
  async function send(reveal = false) {
    setBusy(true);
    setError("");
    try {
      if (reveal) await onReveal();
      else
        await onAnswer(
          check.kind === "choice"
            ? { choice }
            : check.kind === "matching"
              ? {
                  pairs: check.pairs.map((p) => ({
                    left: p.left,
                    right: pairs[p.left],
                  })),
                }
              : check.kind === "order"
                ? { answer: order.map((i) => check.tokens[i]).join(" "), order }
                : { answer },
        );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de vérifier.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      ref={scope}
      className={s.checkCard}
      data-check-id={check.id}
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <div className={s.checkLabel}>
        <CircleHelp size={17} />
        <span>À essayer · {kindLabels[check.kind]}</span>
        <small>Facultatif</small>
      </div>
      <h4>
        <QuotedText text={check.prompt} />
      </h4>
      {check.english && (
        <details className={s.translation}>
          <summary>English</summary>
          <p lang="en">{check.english}</p>
        </details>
      )}
      {check.sentence && (
        <p className={s.checkSource}>
          <QuotedText text={check.sentence} />
        </p>
      )}
      {check.kind === "choice" ? (
        <fieldset className={s.options}>
          <legend className={s.srOnly}>Votre choix</legend>
          {check.options.map((option, i) => (
            <label key={i} className={s.option} data-selected={choice === i}>
              <input
                type="radio"
                name={check.id}
                value={i}
                checked={choice === i}
                onChange={() => setChoice(i)}
                disabled={busy}
              />
              <span className={s.optionLetter} aria-hidden="true">
                {String.fromCharCode(65 + i)}
              </span>
              <span>
                <QuotedText text={option.text} />
              </span>
            </label>
          ))}
        </fieldset>
      ) : check.kind === "order" ? (
        <div className={s.order}>
          <div className={s.assembled} aria-live="polite">
            {order.length
              ? order.map((i) => check.tokens[i]).join(" ")
              : "Choisissez les mots dans l’ordre."}
          </div>
          <div className={s.tiles}>
            {check.tokens.map((token, i) => (
              <SurfaceButton
                type="button"
                key={i}
                aria-pressed={order.includes(i)}
                disabled={busy}
                onClick={() =>
                  setOrder((current) =>
                    current.includes(i)
                      ? current.filter((n) => n !== i)
                      : [...current, i],
                  )
                }
              >
                {token}
              </SurfaceButton>
            ))}
            <ControlButton
              variant="icon"
              size="inline"
              tooltip="Recommencer la phrase"
              onClick={() => setOrder([])}
            >
              <RestartIcon size={15} />
            </ControlButton>
          </div>
        </div>
      ) : check.kind === "matching" ? (
        <div className={s.matching}>
          {check.pairs.map((pair, i) => (
            <label key={pair.left}>
              <span>{pair.left}</span>
              <select
                aria-label={`Associer ${pair.left}`}
                value={pairs[pair.left] || ""}
                onChange={(e) =>
                  setPairs({ ...pairs, [pair.left]: e.target.value })
                }
              >
                <option value="">Choisir…</option>
                {check.matchOptions.map((value) => (
                  <option
                    key={value}
                    value={value}
                    disabled={Object.entries(pairs).some(
                      ([left, right]) => left !== pair.left && right === value,
                    )}
                  >
                    {value}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      ) : (
        <>
          <label className={s.srOnly} htmlFor={`answer-${check.id}`}>
            Votre réponse
          </label>
          <input
            id={`answer-${check.id}`}
            className={s.answerInput}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            maxLength={2000}
            autoComplete="off"
            spellCheck={false}
            placeholder={
              check.kind === "gap"
                ? "La forme attendue…"
                : "Votre phrase complète…"
            }
          />
          <AccentKeyboard
            scope={scope}
            disabled={busy}
            onInsert={(value) => setAnswer(value)}
          />
        </>
      )}
      <div className={s.checkActions}>
        <SurfaceButton type="submit" className={s.primary} disabled={!complete || busy}>
          <CorrectIcon size={16} />
          {busy
            ? "Vérification…"
            : feedback
              ? "Vérifier à nouveau"
              : "Vérifier"}
        </SurfaceButton>
        <details className={s.hint}>
          <summary>
            <HintIcon size={15} />
            Un indice
          </summary>
          <p>
            <QuotedText text={check.hint} />
          </p>
        </details>
        <SurfaceButton
          type="button"
          className={s.textButton}
          disabled={busy}
          onClick={() => void send(true)}
        >
          <Eye size={15} />
          Voir la réponse
        </SurfaceButton>
      </div>
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      {feedback && (
        <div className={s.feedback} role="status">
          <div
            className={s.feedbackTitle}
            data-correct={feedback.correct && !feedback.revealed}
          >
            {feedback.correct && !feedback.revealed ? (
              <CorrectIcon size={18} />
            ) : feedback.revealed ? (
              <Eye size={18} />
            ) : (
              <CloseIcon size={18} />
            )}
            <strong>
              {feedback.revealed
                ? "Réponse consultée"
                : feedback.correct
                  ? "C’est juste"
                  : "Un point à revoir"}
            </strong>
          </div>
          <p>
            <QuotedText text={feedback.explanation} />
          </p>
          {feedback.completed ? (
            <Sentence
              sentence={feedback.completed}
              concepts={concepts}
              highlight={highlight}
            />
          ) : (
            <p className={s.expected}>
              <QuotedText text={feedback.expectedAnswer} />
            </p>
          )}
          {feedback.acceptedAnswers.length > 0 && (
            <details>
              <summary>Autres réponses acceptées</summary>
              <ul>
                {feedback.acceptedAnswers.map((a) => (
                  <li key={a}>
                    <QuotedText text={a} />
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </form>
  );
}
