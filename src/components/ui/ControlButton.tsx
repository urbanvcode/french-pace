"use client";

import type { ButtonHTMLAttributes, HTMLAttributes, Ref } from "react";
import TooltipButton from "./TooltipButton";
import s from "./ControlButton.module.css";

type ControlProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  ref?: Ref<HTMLButtonElement>;
} & (
    | { variant: "icon"; tooltip: string }
    | { variant?: "primary" | "secondary" | "quiet"; tooltip?: string }
  );

/** Shared Activities/Planner control language for the app redesign. */
export default function ControlButton({
  variant = "secondary",
  tooltip,
  className = "",
  ref,
  ...props
}: ControlProps) {
  const controlProps = {
    ...props,
    ref,
    type: props.type || ("button" as const),
    "aria-label":
      props["aria-label"] || (variant === "icon" ? tooltip : undefined),
    className: `${s.control} ${s[variant]} ${className}`,
  };
  return tooltip ? (
    <TooltipButton tooltip={tooltip} {...controlProps} />
  ) : (
    <button {...controlProps} />
  );
}

export function ControlGroup({
  className = "",
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return <div role="group" {...props} className={`${s.group} ${className}`} />;
}
