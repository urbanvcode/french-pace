// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, Ref } from "react";
import s from "./SurfaceButton.module.css";

type Props = { className?: string } & (
  | ({ href: string } & AnchorHTMLAttributes<HTMLAnchorElement>)
  | ({ href?: undefined; ref?: Ref<HTMLButtonElement> } & ButtonHTMLAttributes<HTMLButtonElement>)
);

/**
 * A button whose whole surface is the click target: a row, a choice card, a way in. It supplies
 * only behaviour (reset type, inset focus ring, pointer, readable in the legacy dark rules); the
 * caller's class gives it its look. Pass `href` and it is a link instead, with the same behaviour.
 * Labelled pill actions are ControlButton and filter pills are Chip; this is the third kind.
 */
export default function SurfaceButton({ className = "", children, ...props }: Props) {
  const merged = `${s.surface} ${className}`;
  // Children go in as children, not spread as a prop: spread, a list of them reached Link without keys (12.9).
  if (props.href !== undefined)
    return (
      <Link {...(props as AnchorHTMLAttributes<HTMLAnchorElement> & { href: string })} className={merged}>
        {children}
      </Link>
    );
  return (
    <button
      {...(props as ButtonHTMLAttributes<HTMLButtonElement>)}
      type={props.type || "button"}
      className={merged}
    >
      {children}
    </button>
  );
}
