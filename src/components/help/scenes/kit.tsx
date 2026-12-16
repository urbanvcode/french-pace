// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * The pieces Aide's scenes are drawn with: glass cards, pills, fake buttons and text lines, plus
 * timing helpers. Time is counted in beats (--beat, one --motion-slow), so reduced motion, where
 * the token is zero, lands on the last picture at once. Each piece animates only under [data-play].
 */
import type { CSSProperties, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { iconSize } from "@/components/ui/icons";
import type { HelpLang } from "@/lib/help-content";
import k from "./kit.module.css";

export type SceneProps = { lang: HelpLang };
/** A waypoint of the pointer: the `[data-spot]` it rests on, from which beat. */
export type Waypoint = { spot: string; at: number };
export type SceneDef = { draw: (props: SceneProps) => ReactNode; pointer?: Waypoint[]; beats?: number };

/** Timing as CSS variables: `at` when it starts, `out` when it leaves, `dur` how long it takes. */
export function at(start: number, more: { out?: number; dur?: number; steps?: number; dx?: string; dy?: string } = {}) {
  return {
    "--at": start,
    ...(more.out === undefined ? {} : { "--out": more.out }),
    ...(more.dur === undefined ? {} : { "--dur": more.dur }),
    ...(more.steps === undefined ? {} : { "--steps": more.steps }),
    ...(more.dx === undefined ? {} : { "--dx": more.dx }),
    ...(more.dy === undefined ? {} : { "--dy": more.dy }),
  } as CSSProperties;
}

export const kit = k;

type Box = { children?: ReactNode; className?: string; style?: CSSProperties; spot?: string; lang?: string };

/** A glass card. */
export function Card({ children, className = "", style, spot }: Box) {
  return (
    <div className={`${k.card} ${className}`} style={style} data-spot={spot}>
      {children}
    </div>
  );
}

/** A pill with an optional icon; `tone` takes a competence colour. */
export function Pill({
  icon: Icon,
  children,
  className = "",
  style,
  spot,
  tone,
  solid = false,
  lang,
}: Box & { icon?: LucideIcon; tone?: string; solid?: boolean }) {
  return (
    <span className={`${k.pill} ${solid ? k.pillSolid : ""} ${className}`} style={style} data-spot={spot} data-skill={tone} lang={lang}>
      {Icon ? <Icon size={iconSize.sm} /> : null}
      {children}
    </span>
  );
}

/** The app's white primary button: the icon in the screen's colour. */
export function Btn({ icon: Icon, children, className = "", style, spot }: Box & { icon: LucideIcon }) {
  return (
    <span className={`${k.btn} ${className}`} style={style} data-spot={spot}>
      <Icon size={iconSize.sm} />
      {children}
    </span>
  );
}

/** A round icon button. */
export function Round({ icon: Icon, className = "", style, spot }: Box & { icon: LucideIcon }) {
  return (
    <span className={`${k.round} ${className}`} style={style} data-spot={spot}>
      <Icon size={iconSize.sm} />
    </span>
  );
}

/** A soft mark: a line icon on a circle of the tone. */
export function Mark({ icon: Icon, className = "", style, tone, big = false }: Box & { icon: LucideIcon; tone?: string; big?: boolean }) {
  return (
    <span className={`${k.mark} ${big ? k.markBig : ""} ${className}`} style={style} data-skill={tone}>
      <Icon size={big ? iconSize.lg : iconSize.md} />
    </span>
  );
}

/** Grey text lines, for "text here" without words to read. */
export function Lines({ n = 3, className = "", style }: { n?: number; className?: string; style?: CSSProperties }) {
  return (
    <span className={`${k.lines} ${className}`} style={style} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} />
      ))}
    </span>
  );
}

/** A small caption in the scene's own words. */
export function Cap({ children, className = "", style }: Box) {
  return (
    <span className={`${k.cap} ${className}`} style={style}>
      {children}
    </span>
  );
}
