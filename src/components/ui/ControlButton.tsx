"use client";

import Link from "next/link";
import type {
  ButtonHTMLAttributes,
  ComponentProps,
  HTMLAttributes,
  ReactNode,
  Ref,
} from "react";
import Link from "next/link";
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
        size?: "default" | "comfortable" | "row";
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
        /**
         * "row" is comfortable at the height of a ControlGroup capsule: use it for a pill (or
         * an icon-only control) that sits in one row with a capsule, since controls in one row
         * share one height.
         */
        size: "comfortable" | "row";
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

/** The classes of a control, shared by ControlButton and ControlLink so a link looks the same. */
function controlClass(
  variant: LabelVariant | "icon",
  size: "default" | "comfortable" | "row",
  emphasis: boolean,
  className: string,
) {
  return `${s.control} ${s[variant]} ${size === "comfortable" ? s.comfortable : ""} ${size === "row" ? s.row : ""} ${emphasis ? s.iconPrimary : ""} ${className}`;
}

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
    className: controlClass(variant, size, emphasis, className),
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

/** The same labelled pill for going to another page, so it stays a real link. */
export function ControlLink({
  href,
  icon,
  variant = "secondary",
  className = "",
  children,
}: {
  href: string;
  icon: ReactNode;
  variant?: LabelVariant;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={`${s.control} ${s[variant]} ${s.comfortable} ${className}`}>
      {icon}
      {children}
    </Link>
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

/**
 * A control that navigates: the same pill as ControlButton, as a link. Use it instead of a
 * hand-styled pill link, so a link in a row has the same height as the controls beside it.
 */
export function ControlLink({
  variant = "secondary",
  size = "row",
  icon,
  className = "",
  children,
  ...props
}: ComponentProps<typeof Link> & {
  variant?: LabelVariant;
  size?: "comfortable" | "row";
  icon: ReactNode;
}) {
  return (
    <Link {...props} className={controlClass(variant, size, false, className)}>
      {icon}
      {children}
    </Link>
  );
}
