// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { HTMLAttributes, PointerEvent, ReactNode } from "react";
import s from "./Badge.module.css";

/** Plain text (strings and numbers) can end in an ellipsis; a label with its own elements keeps them as they are. */
const isText = (node: ReactNode): boolean =>
  typeof node === "string" ||
  typeof node === "number" ||
  (Array.isArray(node) && node.every(isText));

/** A label cut short by a narrow row shows its full text on hover; one that fits needs no tooltip. */
function showCutText(event: PointerEvent<HTMLSpanElement>) {
  const badge = event.currentTarget;
  const text = badge.querySelector<HTMLElement>(`.${s.text}`);
  if (!text || badge.hasAttribute("data-own-title")) return;
  if (text.scrollWidth > text.clientWidth) badge.title = text.textContent ?? "";
  else badge.removeAttribute("title");
}

/** A small status label. Pair a state colour with an icon, so colour never carries it alone. */
export default function Badge({
  tone = "neutral",
  size = "default",
  icon,
  className = "",
  children,
  title,
  onPointerEnter,
  ...props
}: HTMLAttributes<HTMLSpanElement> & {
  /** "word" is a word chip: a soft fill with an edge you can see on any panel. */
  tone?: "neutral" | "correct" | "incorrect" | "partial" | "warn" | "word";
  /** "large" for a label with presence, such as the words of the day. */
  size?: "default" | "large";
  icon?: ReactNode;
}) {
  return (
    <span
      {...props}
      title={title}
      data-own-title={title ? "" : undefined}
      onPointerEnter={(event) => {
        showCutText(event);
        onPointerEnter?.(event);
      }}
      className={`${s.badge} ${s[tone]} ${size === "large" ? s.large : ""} ${className}`}
    >
      {icon}
      {isText(children) ? <span className={s.text}>{children}</span> : children}
    </span>
  );
}
