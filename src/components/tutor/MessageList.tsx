"use client";

import { useEffect, useRef } from "react";
import LottieMark from "@/components/ui/LottieMark";
import Surface from "@/components/ui/Surface";
import { ImageIcon, iconSize } from "@/components/ui/icons";
import QuotedText from "@/components/ui/QuotedText";
import type { TutorLook } from "@/lib/tutor/look";
import type { StoredMessage } from "@/lib/tutor/request";
import { NextChoices, NextSteps, usedOption } from "./NextOptions";
import type { OnTutorAction } from "./parts/ReplyParts";
import ReplyContainer from "./ReplyContainer";
import s from "./TutorPage.module.css";

/** One question and its answer. The question may still be on its way. */
type Turn = { key: string; learner?: StoredMessage; pending?: string; tutor?: StoredMessage; following?: string };

function turnsOf(messages: readonly StoredMessage[], pending: string): Turn[] {
  const turns: Turn[] = [];
  for (const message of messages) {
    const last = turns.at(-1);
    if (message.role === "learner" || !last || last.tutor) turns.push({ key: message.id });
    const turn = turns.at(-1)!;
    if (message.role === "learner") turn.learner = message;
    else turn.tutor = message;
  }
  if (pending) turns.push({ key: "pending", pending });
  // Each reply learns what was said after it, to show which of its options was taken.
  turns.forEach((turn, index) => {
    const next = turns[index + 1];
    turn.following = next?.learner?.text ?? next?.pending;
  });
  return turns;
}

function Question({ text, hadImage, pending }: { text: string; hadImage?: boolean; pending?: boolean }) {
  return (
    <div className={`${s.me} ${pending ? "motion-enter" : ""}`} data-role="learner" data-pending={pending || undefined}>
      <QuotedText text={text} />
      {hadImage && (
        <span className={s.hadImage} data-had-image>
          <ImageIcon size={iconSize.sm} /> Image jointe
        </span>
      )}
    </div>
  );
}

export default function MessageList({
  messages,
  pending,
  onAction,
  onSend,
  copyText,
  look,
  live,
}: {
  messages: readonly StoredMessage[];
  pending: string;
  onAction: OnTutorAction;
  onSend: (text: string) => void;
  copyText: (message: StoredMessage) => string;
  look: TutorLook;
  /** The latest reply's options are live here, unless the look shows them by the writing area. */
  live: boolean;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const latest = useRef<HTMLElement | null>(null);
  const markLatest = (last: boolean) => (element: HTMLElement | null) => {
    if (last) latest.current = element;
  };
  const turns = turnsOf(messages, pending);
  const count = messages.length + (pending ? 1 : 0);
  // A new message opens at its start, so a long reply is read from the top.
  useEffect(() => {
    const box = scroller.current;
    const last = latest.current;
    if (!box) return;
    box.scrollTop = last ? last.offsetTop - box.offsetTop - 16 : box.scrollHeight;
  }, [count]);
  const rethink = look === "rethink";

  return (
    <div className={s.scroller} ref={scroller} data-tutor-scroller>
      <div className={s.thread} role="log" aria-label="Messages" aria-live="polite">
        {turns.map((turn, index) => {
          const isLast = index === turns.length - 1;
          const reply = turn.tutor;
          const next = reply?.next ?? null;
          const used = usedOption(next, turn.following);
          const showLive = live && isLast && !!reply;
          const body = (
            <>
              {turn.learner && <Question text={turn.learner.text} hadImage={turn.learner.hadImage} />}
              {turn.pending && <Question text={turn.pending} pending />}
              {turn.pending && (
                <div className={s.replyWait} aria-hidden="true" data-reply-wait>
                  <LottieMark name="tutor" className={s.waitMark} />
                </div>
              )}
              {reply && <ReplyContainer message={reply} onAction={onAction} copyText={copyText(reply)} />}
              {next && next.choices.length > 0 && (showLive || used?.kind === "choice") && (
                <NextChoices
                  choices={next.choices}
                  picked={used?.kind === "choice" ? used.text : null}
                  onSend={onSend}
                />
              )}
              {showLive && next && (
                <NextSteps
                  next={next}
                  onSend={onSend}
                  onAction={onAction}
                  order={reply.parts.length + next.choices.length}
                />
              )}
            </>
          );
          return rethink ? (
            <Surface
              key={turn.key}
              as="article"
              material="panel"
              padding="none"
              ref={markLatest(isLast)}
              className={`${s.turn} ${turn.pending ? "motion-enter" : ""}`}
              data-turn
            >
              {body}
            </Surface>
          ) : (
            <div key={turn.key} ref={markLatest(isLast)} className={s.turnPiece} data-turn>
              {body}
            </div>
          );
        })}
      </div>
    </div>
  );
}
