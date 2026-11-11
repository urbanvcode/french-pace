"use client";
import { useState, useId } from "react";
import { Link2, GripVertical } from "lucide-react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { DismissIcon } from "@/components/ui/icons";
import type { InteractiveQuestion } from "@/lib/interactive-practice";
import { matchingPromptLabel } from "@/lib/practice-presentation";
import PracticeAudioButton from "./PracticeAudioButton";
import InteractiveText from "./vocabulary/InteractiveText";
import s from "./MatchingPracticeAnswer.module.css";
export default function MatchingPracticeAnswer({
  question,
  correction,
  value,
  onChange,
  disabled,
}: {
  question: InteractiveQuestion & { question?: string };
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
  const guideId = useId();
  const [dragging, setDragging] = useState<{
    side: "left" | "right";
    value: string;
  } | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  function dragProps(side: "left" | "right", value: string) {
    return {
      draggable: !disabled && side === "right",
      onDragStart: (event: React.DragEvent<HTMLButtonElement>) => {
        if (disabled || side === "left") {
          event.preventDefault();
          return;
        }
        const item = { side, value };
        event.dataTransfer.setData(
          "application/x-frenchprep-match",
          JSON.stringify(item),
        );
        event.dataTransfer.effectAllowed = "move";
        setDragging(item);
      },
      onDragOver: (event: React.DragEvent<HTMLButtonElement>) => {
        if (
          disabled ||
          !dragging ||
          (dragging.side === side && dragging.value === value)
        )
          return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        setDropTarget(`${side}:${value}`);
      },
      onDragLeave: () => setDropTarget(null),
      onDragEnd: () => {
        setDragging(null);
        setDropTarget(null);
      },
      onDrop: (event: React.DragEvent<HTMLButtonElement>) => {
        event.preventDefault();
        if (
          disabled ||
          !dragging ||
          (dragging.side === side && dragging.value === value)
        )
          return;
        if (dragging.side === side) {
          if (side === "right") {
            const targetRow = rightRows.findIndex((row) => row.right === value);
            if (targetRow >= 0) connect(lefts[targetRow], dragging.value);
          }
        } else {
          connect(
            side === "left" ? value : dragging.value,
            side === "right" ? value : dragging.value,
          );
        }
        setDragging(null);
        setDropTarget(null);
      },
    };
  }
  const [chosen, setChosen] = useState<string | null>(null);
  const active =
    chosen || lefts.find((left) => !pairs.some((p) => p.left === left));
  const matchedRights = new Set(pairs.map((pair) => pair.right));
  const rightSlots: ({ right: string; left?: string } | undefined)[] =
    lefts.map((left) => {
      const pair = pairs.find((item) => item.left === left);
      return pair ? { right: pair.right, left } : undefined;
    });
  const availableRights = rights.filter((right) => !matchedRights.has(right));
  let nextAvailable = 0;
  const rightRows = rightSlots.map(
    (slot) => slot || { right: availableRights[nextAvailable++] },
  );
  function connect(left: string, right: string) {
    if (disabled || !lefts.includes(left) || !rights.includes(right)) return;
    const next = [
      ...pairs.filter((p) => p.left !== left && p.right !== right),
      { left, right },
    ];
    onChange(JSON.stringify(next));
    setChosen(null);
  }
  return (
    <div className={s.matching} data-dragging={!!dragging}>
      <div className={s.instruction} id={guideId}>
        <Link2 size={16} />
        <span>
          {disabled
            ? "Vos associations"
            : "Déplacez les mots à droite pour les aligner avec les indices, ou cliquez sur les deux cartes."}
        </span>
        <b>
          {pairs.length} / {lefts.length}
        </b>
      </div>
      <div
        className={s.columns}
        style={{
          gridTemplateRows: `auto repeat(${lefts.length}, minmax(72px, auto))`,
        }}
      >
        <div
          className={s.cards}
          style={{ gridRow: `1 / span ${lefts.length + 1}` }}
          role="group"
          aria-label="Mots à associer"
        >
          <div className={s.columnHeading}>LES INDICES</div>
          {lefts.map((left, index) => {
            const pair = pairs.find((p) => p.left === left);
            return (
              <div key={left} className={s.audioCard}>
                <SurfaceButton
                  type="button"
                  disabled={disabled}
                  {...dragProps("left", left)}
                  aria-describedby={guideId}
                  aria-pressed={active === left}
                  onClick={() => setChosen(left)}
                  className={`${s.card} ${active === left ? s.active : ""} ${pair ? s.paired : ""} ${dropTarget === `left:${left}` ? s.dropTarget : ""} ${dragging?.value === left ? s.dragging : ""}`}
                >
                  <span className={s.number}>{index + 1}</span>
                  <span className={s.copy}>
                    <b>
                      <InteractiveText
                        text={matchingPromptLabel(left)}
                        contextText={
                          question.question || matchingPromptLabel(left)
                        }
                        language={question.matchLeftLanguage || "fr"}
                        clickToOpen={false}
                      />
                    </b>
                  </span>
                </SurfaceButton>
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
          style={{ gridRow: `1 / span ${lefts.length + 1}` }}
          role="group"
          aria-label="Partenaires à associer"
        >
          <div className={s.columnHeading}>LES MOTS</div>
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
                <SurfaceButton
                  type="button"
                  aria-label={`Associer ${right}`}
                  disabled={disabled}
                  {...dragProps("right", right)}
                  aria-describedby={guideId}
                  className={`${s.card} ${pair ? s.paired : ""} ${incorrect ? s.incorrect : ""} ${dropTarget === `right:${right}` ? s.dropTarget : ""} ${dragging?.value === right ? s.dragging : ""}`}
                  onClick={() => {
                    if (active) connect(active, right);
                  }}
                >
                  <GripVertical
                    className={s.grip}
                    size={14}
                    aria-hidden="true"
                  />
                  <span className={s.number}>
                    {pair
                      ? lefts.indexOf(pair.left) + 1
                      : String.fromCharCode(65 + rights.indexOf(right))}
                  </span>
                  <b>
                    <InteractiveText
                      text={right}
                      contextText={left || active || question.question || right}
                      language={question.matchRightLanguage || "fr"}
                      clickToOpen={false}
                    />
                  </b>
                  {expectedRight && (
                    <span className={s.inlineCorrection}>
                      <span aria-hidden="true">→</span>
                      <mark className="practice-grammar-correction">
                        {expectedRight}
                      </mark>
                    </span>
                  )}
                </SurfaceButton>
                <PracticeAudioButton
                  text={right}
                  language={question.matchRightLanguage || "en"}
                />
                {pair && !disabled && (
                  <SurfaceButton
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
                    <DismissIcon size={14} />
                  </SurfaceButton>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
