"use client";

import type {
  ButtonHTMLAttributes,
  HTMLAttributes,
  ReactNode,
  Ref,
} from "react";
import TooltipButton from "./TooltipButton";
import s from "./ControlButton.module.css";

type LabelVariant = "primary" | "secondary" | "quiet" | "danger";

type ControlProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  ref?: Ref<HTMLButtonElement>;
} & (
    | {
        /** Icon-only: the tooltip is its name. Put the icon in children. */
        variant: "icon";
        tooltip: string;
        size?: "default" | "comfortable";
        icon?: never;
        /** Charcoal, for the one main action of a small area, such as sending. */
        emphasis?: boolean;
      }
    | {
        /**
         * Rebuilt screens: no text-only buttons. The leading icon is required, chosen by meaning
         * from icons.ts. Filter pills and tabs are Chip and Tabs, where text alone is fine.
         */
        variant?: LabelVariant;
        size: "comfortable";
        icon: ReactNode;
        tooltip?: string;
        emphasis?: never;
      }
    | {
        /** Screens not yet moved. 9.1c moves them to the size above, which requires an icon. */
        variant?: LabelVariant;
        size?: "default";
        icon?: ReactNode;
        tooltip?: string;
        emphasis?: never;
      }
  );

/** Shared Activities/Planner control language for the app redesign. */
export default function ControlButton({
  variant = "secondary",
  tooltip,
  size = "default",
  icon,
  emphasis = false,
  className = "",
  ref,
  children,
  ...props
}: ControlProps) {
  const controlProps = {
    ...props,
    ref,
    type: props.type || ("button" as const),
    "aria-label":
      props["aria-label"] || (variant === "icon" ? tooltip : undefined),
    className: `${s.control} ${s[variant]} ${size === "comfortable" ? s.comfortable : ""} ${emphasis ? s.iconPrimary : ""} ${className}`,
  };
  return tooltip ? (
    <TooltipButton tooltip={tooltip} {...controlProps}>
      {icon}
      {children}
    </TooltipButton>
  ) : (
    <button {...controlProps}>
      {icon}
      {children}
    </button>
  );
}

export function ControlGroup({
  className = "",
  bare = false,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  /** Paint no capsule of its own, for a group that sits on a material such as LiquidGlass. */
  bare?: boolean;
}) {
  return (
    <div
      role="group"
      {...props}
      className={`${s.group} ${bare ? s.bare : ""} ${className}`}
    />
  );
}
