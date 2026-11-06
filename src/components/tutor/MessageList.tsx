"use client";

import { useEffect, useRef } from "react";
import { ImageIcon, iconSize } from "@/components/ui/icons";
import QuotedText from "@/components/ui/QuotedText";
import type { OnTutorAction } from "./parts/ReplyParts";
import type { StoredMessage } from "@/lib/tutor/request";
import ReplyContainer from "./ReplyContainer";
import s from "./TutorPage.module.css";

export default function MessageList({
  messages,
  pending,
  onAction,
  copyText,
}: {
  messages: readonly StoredMessage[];
  pending: string;
  onAction: OnTutorAction;
  copyText: (message: StoredMessage) => string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const latest = useRef<HTMLDivElement>(null);
  const count = messages.length + (pending ? 1 : 0);
  // A new message opens at its start, so a long reply is read from the top.
  useEffect(() => {
    const box = scroller.current;
    const last = latest.current;
    if (!box) return;
    box.scrollTop = last ? last.offsetTop - box.offsetTop - 16 : box.scrollHeight;
  }, [count]);
  const lastTurnStart = pending ? -1 : messages.length - 2;
  return (
    <div className={s.scroller} ref={scroller} data-tutor-scroller>
      <div className={s.thread} role="log" aria-label="Messages" aria-live="polite">
        {messages.map((message, index) => (
          <div key={message.id} ref={index === lastTurnStart ? latest : undefined} className={s.turnPiece}>
            {message.role === "learner" ? (
              <div className={s.me} data-role="learner">
                <QuotedText text={message.text} />
                {message.hadImage && (
                  <span className={s.hadImage} data-had-image>
                    <ImageIcon size={iconSize.sm} /> Image jointe
                  </span>
                )}
              </div>
            ) : (
              <ReplyContainer message={message} onAction={onAction} copyText={copyText(message)} />
            )}
          </div>
        ))}
        {pending && (
          <div ref={latest} className={s.turnPiece}>
            <div className={`${s.me} motion-enter`} data-role="learner" data-pending>
              <QuotedText text={pending} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
