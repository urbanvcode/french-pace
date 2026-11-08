import type { HTMLAttributes, ReactNode } from "react";
import s from "./Badge.module.css";

/** A small status label. Pair a state colour with an icon, so colour never carries it alone. */
export default function Badge({
  tone = "neutral",
  icon,
  className = "",
  children,
  ...props
}: HTMLAttributes<HTMLSpanElement> & {
  /** "word" is a word chip: a soft fill with an edge you can see on any panel. */
  tone?: "neutral" | "correct" | "incorrect" | "partial" | "warn" | "word";
  icon?: ReactNode;
}) {
  return (
    <span {...props} className={`${s.badge} ${s[tone]} ${className}`}>
      {icon}
      {children}
    </span>
  );
}
