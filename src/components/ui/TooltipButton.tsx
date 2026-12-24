// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { Children, forwardRef, isValidElement, type ButtonHTMLAttributes, type ReactNode } from "react";
import SoundBars from "./SoundBars";
import { useTooltip } from "./Tooltip";

/** Only icons inside: nothing a screen reader could say, so the tooltip is the button's name. */
const onlyIcons = (children: ReactNode) => Children.toArray(children).every((child) => isValidElement<{ size?: number }>(child) && (child.type === SoundBars || typeof child.props.size === "number"));

/** A button with the shared tooltip. Its look and timing live in Tooltip.tsx. */
const TooltipButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { tooltip: string }
>(function TooltipButton(
  {
    tooltip,
    children,
    onPointerEnter,
    onPointerLeave,
    onFocus,
    onBlur,
    onClick,
    ...props
  },
  ref,
) {
  const { trigger, describedBy, handlers, node } = useTooltip(tooltip);
  return (
    <>
      <button
        data-tip=""
        {...props}
        aria-label={props["aria-label"] ?? (onlyIcons(children) ? tooltip : undefined)}
        type={props.type || "button"}
        ref={(element) => {
          trigger.current = element;
          if (typeof ref === "function") ref(element);
          else if (ref) ref.current = element;
        }}
        aria-describedby={
          [props["aria-describedby"], describedBy].filter(Boolean).join(" ") ||
          undefined
        }
        onPointerEnter={(event) => {
          handlers.onPointerEnter(event);
          onPointerEnter?.(event);
        }}
        onPointerLeave={(event) => {
          handlers.onPointerLeave();
          onPointerLeave?.(event);
        }}
        onFocus={(event) => {
          handlers.onFocus(event);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          handlers.onBlur();
          onBlur?.(event);
        }}
        onClick={(event) => {
          handlers.onClick();
          onClick?.(event);
        }}
      >
        {children}
      </button>
      {node}
    </>
  );
});
export default TooltipButton;
