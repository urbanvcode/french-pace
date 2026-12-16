// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { ComponentType, CSSProperties } from "react";
import SelectionGlide from "@/components/ui/SelectionGlide";
import SurfaceButton from "@/components/ui/SurfaceButton";
import {
  AskDeeperIcon,
  AskExampleIcon,
  AskExplainIcon,
  AskPracticeIcon,
  AskQuizIcon,
  AskSimplerIcon,
  ConversationIcon,
  CorrectIcon,
  TodayIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
import QuotedText from "@/components/ui/QuotedText";
import { comparable } from "@/lib/tutor/parts";
import type { NextIntent, NextPart } from "@/lib/tutor/suggestions";
import { ActionButton, type OnTutorAction } from "./parts/ReplyParts";
import s from "./NextOptions.module.css";

/** What each tap asks for, as its mark. The colour comes from the stylesheet, by intent. */
const intentIcons: Record<NextIntent, ComponentType<{ size?: number }>> = {
  example: AskExampleIcon,
  quiz: AskQuizIcon,
  explain: AskExplainIcon,
  simpler: AskSimplerIcon,
  deeper: AskDeeperIcon,
  practice: AskPracticeIcon,
  word: WordIcon,
  plan: TodayIcon,
  other: ConversationIcon,
};

export const intentNames: Record<NextIntent, string> = {
  example: "Un exemple",
  quiz: "Un test",
  explain: "Une explication",
  simpler: "Plus simple",
  deeper: "Plus loin",
  practice: "À vous d’écrire",
  word: "Un mot",
  plan: "Votre plan",
  other: "La suite",
};

const LETTERS = ["A", "B", "C", "D"];

/**
 * - `live`: the latest reply's options, one click sends or acts.
 * - `used`: an older reply whose option the learner took: only that one stays, quiet, with a tick.
 * - `past`: an older reply the conversation moved on from: nothing shows.
 */
export type NextState = "live" | "used" | "past";

/** Which option of an older reply the learner took, from the message that followed it. */
export function usedOption(next: NextPart | null | undefined, following: string | undefined) {
  if (!next || !following) return null;
  const said = comparable(following);
  const choice = next.choices.find((item) => comparable(item) === said);
  if (choice) return { kind: "choice" as const, text: choice };
  const step = next.steps.find((item) => item.kind === "reply" && comparable(item.text) === said);
  return step && step.kind === "reply" ? { kind: "step" as const, text: step.text, intent: step.intent } : null;
}

/** The tutor's question's answers: exam-like tiles, one click sends. Typing stays possible. */
export function NextChoices({
  choices,
  picked,
  disabled,
  onSend,
  layout = "row",
}: {
  choices: readonly string[];
  picked?: string | null;
  disabled?: boolean;
  onSend: (text: string) => void;
  layout?: "row" | "grid";
}) {
  const done = picked != null;
  return (
    <div className={s.choices} data-layout={layout} role="group" aria-label="Répondre au tuteur" data-next-choices>
      {choices.map((choice, index) => {
        const chosen = done && comparable(choice) === comparable(picked);
        return (
          <SurfaceButton
            key={choice}
            className={`${s.choice} motion-enter`}
            style={{ "--motion-order": index } as CSSProperties}
            aria-pressed={chosen}
            data-receded={(done && !chosen) || undefined}
            // Taken: it stays readable and in the focus order, and does nothing more.
            aria-disabled={done || disabled || undefined}
            onClick={() => !done && !disabled && onSend(choice)}
          >
            <span className={s.letter} aria-hidden="true">
              {chosen ? <CorrectIcon size={iconSize.sm} /> : LETTERS[index]}
            </span>
            <span className={s.choiceText}>
              <QuotedText text={choice} />
            </span>
          </SurfaceButton>
        );
      })}
      <SelectionGlide watch={picked ?? ""} />
    </div>
  );
}

/**
 * The next steps written with a reply: messages to send in one tap, each with a mark for what it
 * asks, and actions, which still act only on the learner's click.
 */
export function NextSteps({
  next,
  disabled,
  onSend,
  onAction,
  layout = "pills",
  order = 0,
  only,
  label = "Pour continuer",
}: {
  next: NextPart;
  disabled?: boolean;
  onSend: (text: string) => void;
  onAction: OnTutorAction;
  layout?: "pills" | "cards" | "chips";
  /** Where they start in the reply's arrival order. */
  order?: number;
  /** Only the messages to send, or only the actions. */
  only?: "reply" | "action";
  label?: string;
}) {
  const steps = only ? next.steps.filter((step) => step.kind === only) : next.steps;
  if (!steps.length) return null;
  return (
    <div className={s.steps} data-layout={layout} role="group" aria-label={label} data-next-steps={only ?? "all"}>
      {steps.map((step, index) =>
        step.kind === "reply" ? (
          <StepButton
            key={step.text}
            intent={step.intent}
            text={step.text}
            layout={layout}
            order={order + index}
            disabled={disabled}
            onSend={onSend}
          />
        ) : (
          <span
            key={`${step.action.type}-${step.action.label}`}
            className={`${s.actionStep} motion-enter`}
            style={{ "--motion-order": order + index } as CSSProperties}
          >
            <ActionButton action={step.action} onAction={onAction} />
          </span>
        ),
      )}
    </div>
  );
}

function StepButton({
  intent,
  text,
  layout,
  order,
  disabled,
  onSend,
}: {
  intent: NextIntent;
  text: string;
  layout: "pills" | "cards" | "chips";
  order: number;
  disabled?: boolean;
  onSend: (text: string) => void;
}) {
  const Icon = intentIcons[intent];
  return (
    <SurfaceButton
      className={`${layout === "cards" ? s.stepCard : layout === "chips" ? s.stepChip : s.stepPill} motion-enter`}
      style={{ "--motion-order": order } as CSSProperties}
      data-intent={intent}
      data-next-step
      aria-disabled={disabled || undefined}
      onClick={() => !disabled && onSend(text)}
    >
      <span className={s.stepMark} aria-hidden="true">
        <Icon size={iconSize.sm} />
      </span>
      {layout === "cards" ? (
        <span className={s.stepCopy}>
          <span className={s.stepKind}>{intentNames[intent]}</span>
          <span className={s.stepText}>
            <QuotedText text={text} />
          </span>
        </span>
      ) : (
        <span className={s.stepText}>
          <QuotedText text={text} />
        </span>
      )}
    </SurfaceButton>
  );
}
