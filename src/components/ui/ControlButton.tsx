// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import Link from "next/link";
import type {
  ButtonHTMLAttributes,
  ComponentProps,
  HTMLAttributes,
  ReactNode,
  Ref,
} from "react";
import TooltipButton from "./TooltipButton";
import Tooltip from "./Tooltip";
import s from "./ControlButton.module.css";

type LabelVariant = "primary" | "secondary" | "quiet" | "danger";

type ControlProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  ref?: Ref<HTMLButtonElement>;
  /**
   * A soft fill of the colour the caller names in `--control-tint` (a token: a competence's, a
   * situation's tone, a rubric's), in light and dark. For a card's own action (12.17), never charcoal.
   */
  tinted?: boolean;
} & (
    | {
        /** Icon-only: the tooltip is its name. Put the icon in children. */
        variant: "icon";
        tooltip: string;
        /**
         * "inline" for an icon tool set inside a line of text (listen, translate, add a word);
         * "hero" for the one large round action of an area, such as the recorder's microphone.
         */
        size?: "default" | "comfortable" | "row" | "inline" | "hero";
        icon?: never;
        /** Charcoal, for the one main action of a small area, such as sending. */
        emphasis?: boolean;
        /** The danger kind for an icon-only control, such as delete: red on hover and focus. */
        danger?: boolean;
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
        danger?: never;
      }
    | {
        /** Screens not yet moved. 9.1c moves them to the size above, which requires an icon. */
        variant?: LabelVariant;
        size?: "default";
        icon?: ReactNode;
        tooltip?: string;
        emphasis?: never;
        danger?: never;
      }
  );

/** The classes of a control, shared by ControlButton and ControlLink so a link looks the same. */
function controlClass(
  variant: LabelVariant | "icon",
  size: "default" | "comfortable" | "row" | "inline" | "hero",
  emphasis: boolean,
  className: string,
  danger = false,
  tinted = false,
) {
  return `${s.control} ${s[variant]} ${size === "comfortable" ? s.comfortable : ""} ${size === "row" ? s.row : ""} ${size === "inline" ? s.inline : ""} ${size === "hero" ? s.hero : ""} ${emphasis ? s.iconPrimary : ""} ${danger ? s.iconDanger : ""} ${tinted ? s.tinted : ""} ${className}`;
}

/** Shared Activities/Planner control language for the app redesign. */
export default function ControlButton({
  variant = "secondary",
  tooltip,
  size = "default",
  icon,
  emphasis = false,
  danger = false,
  tinted = false,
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
    className: controlClass(variant, size, emphasis, className, danger, tinted),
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
  ref?: Ref<HTMLDivElement>;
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
  tooltip,
  tinted = false,
  className = "",
  children,
  ...props
}: ComponentProps<typeof Link> & {
  size?: "comfortable" | "row";
  /** As on ControlButton: a soft fill of the caller's `--control-tint`. */
  tinted?: boolean;
} & (
    | { variant?: LabelVariant; icon: ReactNode; tooltip?: never }
    /** Icon-only: the tooltip is its name. Put the icon in children. */
    | { variant: "icon"; tooltip: string; icon?: never }
  )) {
  if (variant === "icon")
    return (
      <Tooltip text={tooltip!}>
        <Link aria-label={tooltip} {...props} className={controlClass(variant, size, false, className, false, tinted)}>
          {children}
        </Link>
      </Tooltip>
    );
  return (
    <Link {...props} className={controlClass(variant, size, false, className, false, tinted)}>
      {icon}
      {children}
    </Link>
  );
}
