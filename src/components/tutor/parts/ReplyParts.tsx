"use client";

import type { ReactNode } from "react";
import QuotedText from "@/components/ui/QuotedText";
import { replyToText, type TutorAction, type TutorPart } from "@/lib/tutor/parts";

/**
 * T.3b's thin stand-in, so the page works before the cards do. T.3c replaces this file with the real
 * renderer, under the same name, path and props. It shows each part as plain lines, and no buttons.
 */
export function ReplyParts({
  parts,
}: {
  parts: readonly TutorPart[];
  onAction?: (action: TutorAction) => void | Promise<void>;
}): ReactNode {
  return (
    <>
      {parts.map((part, index) => {
        const text = replyToText([part]);
        return text ? (
          <p key={index} data-part={part.kind} data-stand-in="">
            <QuotedText text={text} />
          </p>
        ) : null;
      })}
    </>
  );
}

export default ReplyParts;
