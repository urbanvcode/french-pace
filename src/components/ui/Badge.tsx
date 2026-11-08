import type { HTMLAttributes, ReactNode } from "react";
import s from "./Badge.module.css";

/** A small status label. Pair a state colour with an icon, so colour never carries it alone. */
export default function Badge({
  tone = "neutral",
  size = "default",
  icon,
  className = "",
  children,
  ...props
}: HTMLAttributes<HTMLSpanElement> & {
  tone?: "neutral" | "correct" | "incorrect" | "partial" | "warn";
  /** "large" for a label with presence, such as the words of the day. */
  size?: "default" | "large";
  icon?: ReactNode;
}) {
  return (
    <span {...props} className={`${s.badge} ${s[tone]} ${size === "large" ? s.large : ""} ${className}`}>
      {icon}
      {children}
    </span>
  );
}
