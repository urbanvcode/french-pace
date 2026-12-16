// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef } from "react";
import { ImageIcon, iconSize } from "@/components/ui/icons";
import QuotedText from "@/components/ui/QuotedText";
import type { ReplyDraft } from "@/lib/tutor/client";
import type { StoredMessage } from "@/lib/tutor/request";
import { NextChoices, usedOption } from "./NextOptions";
import { ReplyParts, WritingText, type OnTutorAction } from "./parts/ReplyParts";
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

/**
 * The reply while it is written: the parts finished so far, then the text still coming. Busy for a
 * screen reader, which reads the finished reply instead of every word.
 */
function DraftReply({ draft, onAction }: { draft: NonNullable<ReplyDraft>; onAction: OnTutorAction }) {
  const last = draft.parts.at(-1);
  // Only a new card arrives; a text part was on screen already, as it was written.
  const settled = last?.kind === "text" ? draft.parts.length : Math.max(0, draft.parts.length - 1);
  return (
    <div className={s.reply} data-role="tutor" data-draft aria-busy="true">
      <div className={s.replyBody}>
        <ReplyParts parts={draft.parts} onAction={onAction} settled={settled}>
          {draft.writing && <WritingText text={draft.writing} />}
        </ReplyParts>
      </div>
    </div>
  );
}

export default function MessageList({
  messages,
  pending,
  replyDraft = null,
  shownParts = null,
  onAction,
  onSend,
  copyText,
}: {
  messages: readonly StoredMessage[];
  pending: string;
  /** The reply to `pending`, as far as it is written. */
  replyDraft?: ReplyDraft;
  shownParts?: { id: string; count: number } | null;
  onAction: OnTutorAction;
  onSend: (text: string) => void;
  copyText: (message: StoredMessage) => string;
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

  return (
    <div className={s.scroller} ref={scroller} data-tutor-scroller>
      <div className={s.thread} role="log" aria-label="Messages" aria-live="polite">
        {turns.map((turn, index) => {
          const isLast = index === turns.length - 1;
          const reply = turn.tutor;
          const next = reply?.next ?? null;
          const used = usedOption(next, turn.following);
          return (
            <div key={turn.key} ref={markLatest(isLast)} className={s.turnPiece} data-turn>
              {turn.learner && <Question text={turn.learner.text} hadImage={turn.learner.hadImage} />}
              {turn.pending && <Question text={turn.pending} pending />}
              {turn.pending && replyDraft && <DraftReply draft={replyDraft} onAction={onAction} />}
              {reply && (
                <ReplyContainer
                  message={reply}
                  onAction={onAction}
                  copyText={copyText(reply)}
                  settled={shownParts?.id === reply.id ? shownParts.count : 0}
                />
              )}
              {/* The tutor's question, answered: the answer stays ticked, the others recede. */}
              {next && used?.kind === "choice" && <NextChoices choices={next.choices} picked={used.text} onSend={onSend} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
