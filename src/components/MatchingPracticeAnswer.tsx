"use client";
import { useState } from "react";
import { Link2, X } from "lucide-react";
import type { InteractiveQuestion } from "@/lib/interactive-practice";
import { matchingPromptLabel } from "@/lib/practice-presentation";
import PracticeAudioButton from "./PracticeAudioButton";
import s from "./MatchingPracticeAnswer.module.css";
export default function MatchingPracticeAnswer({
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
  let pairs: { left: string; right: string }[] = [];
  try {
    const parsed: unknown = JSON.parse(value || "[]");
    if (Array.isArray(parsed))
      pairs = parsed.filter(
        (p) => p && typeof p.left === "string" && typeof p.right === "string",
      );
  } catch {}
  const lefts = question.matchLeft || [];
  const rights = question.matchRight || [];
  const correctPairs = correction?.pairs || [];
  const [chosen, setChosen] = useState<string | null>(null);
  const active =
    chosen || lefts.find((left) => !pairs.some((p) => p.left === left));
  const matchedRights = new Set(pairs.map((pair) => pair.right));
  const rightSlots: ({ right: string; left?: string } | undefined)[] = lefts.map(
    (left) => {
      const pair = pairs.find((item) => item.left === left);
      return pair ? { right: pair.right, left } : undefined;
    },
  );
  const availableRights = rights.filter((right) => !matchedRights.has(right));
  let nextAvailable = 0;
  const rightRows = rightSlots.map(
    (slot) => slot || { right: availableRights[nextAvailable++] },
  );
  function assign(right: string) {
    if (!active) return;
    const next = [
      ...pairs.filter((p) => p.left !== active && p.right !== right),
      { left: active, right },
    ];
    onChange(JSON.stringify(next));
    setChosen(null);
  }
  return (
    <div className={s.matching}>
      <div className={s.instruction}>
        <Link2 size={16} />
        <span>
          {disabled
            ? "Vos associations"
            : "Choisissez une carte à gauche, puis son partenaire à droite."}
        </span>
        <b>
          {pairs.length} / {lefts.length}
        </b>
      </div>
      <div className={s.columns}>
        <div className={s.cards} role="group" aria-label="Mots à associer">
          {lefts.map((left, index) => {
            const pair = pairs.find((p) => p.left === left);
            return (
              <div key={left} className={s.audioCard}>
                <button
                  type="button"
                  disabled={disabled}
                  aria-pressed={active === left}
                  onClick={() => setChosen(left)}
                  className={`${s.card} ${active === left ? s.active : ""} ${pair ? s.paired : ""}`}
                >
                  <span className={s.number}>{index + 1}</span>
                  <span className={s.copy}>
                    <b>{matchingPromptLabel(left)}</b>
                  </span>
                </button>
                <PracticeAudioButton
                  text={matchingPromptLabel(left)}
                  language={question.matchLeftLanguage || "fr"}
                />
              </div>
            );
          })}
        </div>
        <div
          className={s.cards}
          role="group"
          aria-label="Partenaires à associer"
        >
          {rightRows.map(({ right, left }) => {
            if (!right) return null;
            const pair = left
              ? pairs.find((item) => item.left === left)
              : undefined;
            const incorrect =
              !!pair &&
              correctPairs.some(
                (expected) =>
                  expected.left === pair.left && expected.right !== pair.right,
              );
            const expectedRight = incorrect
              ? correctPairs.find((expected) => expected.left === pair?.left)
                  ?.right
              : undefined;
            return (
              <div key={right} className={s.audioCard}>
                <button
                  type="button"
                  aria-label={`Associer ${right}`}
                  disabled={
                    disabled || !active || (!!pair && pair.left !== active)
                  }
                  className={`${s.card} ${pair ? s.paired : ""} ${incorrect ? s.incorrect : ""}`}
                  onClick={() => (pair ? undefined : assign(right))}
                >
                  <span className={s.number}>
                    {pair ? lefts.indexOf(pair.left) + 1 : <Link2 size={14} />}
                  </span>
                  <b>{right}</b>
                  {expectedRight && (
                    <span className={s.inlineCorrection}>
                      <span aria-hidden="true">→</span>
                      <mark className="practice-grammar-correction">
                        {expectedRight}
                      </mark>
                    </span>
                  )}
                </button>
                <PracticeAudioButton
                  text={right}
                  language={question.matchRightLanguage || "en"}
                />
                {pair && !disabled && (
                  <button
                    type="button"
                    className={s.remove}
                    aria-label={`Dissocier ${pair.left}`}
                    onClick={() => {
                      onChange(
                        JSON.stringify(
                          pairs.filter((item) => item.left !== pair.left),
                        ),
                      );
                      setChosen(pair.left);
                    }}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
