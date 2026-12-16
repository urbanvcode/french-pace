// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ElementType, HTMLAttributes, ReactNode, Ref } from "react";
import type { SkillId } from "@/lib/skill-appearance";
import s from "./Surface.module.css";

type SurfaceProps = HTMLAttributes<HTMLElement> & {
  as?: ElementType;
  /**
   * "surface" for anything with long text. "frost" for dialogs, popovers and floating panels.
   * "panel" for a page's own panels over PageWash: glass, or a white card if the learner turned
   * « Verre et voile de couleur » off.
   */
  material?: "surface" | "frost" | "sunken" | "panel";
  padding?: "none" | "compact" | "regular" | "roomy";
  /** Adds the hover response of a clickable card. The caller provides the link or button. */
  interactive?: boolean;
  /**
   * A panel that belongs to one competence: a faint tint of its colour over the glass. "own" (12.17)
   * tints it with the `--panel-tint` the caller sets, from a token, for an identity that isn't a
   * competence (a Daily French situation's tone, a news rubrique).
   */
  tint?: SkillId | "own";
  ref?: Ref<HTMLElement>;
};

/** One card and panel surface, on the materials from src/styles/materials.css. */
export default function Surface({
  as: Tag = "div",
  material = "surface",
  padding = "regular",
  interactive = false,
  tint,
  className = "",
  children,
  ...props
}: SurfaceProps) {
  const paint =
    material === "sunken" ? s.sunken : `material-${material} ${s.painted}`;
  return (
    <Tag
      {...props}
      data-tint={tint}
      className={`${s.base} ${paint} ${s[padding]} ${interactive ? s.interactive : ""} ${className}`}
    >
      {/* Passed as children, not spread as a prop, so an `as` component (a link) gets no key warning. */}
      {children}
    </Tag>
  );
}

/** A Surface with the usual heading row: a small mark, a title, a note and actions. */
export function Card({
  mark,
  title,
  note,
  actions,
  children,
  ...props
}: Omit<SurfaceProps, "title"> & {
  mark?: ReactNode;
  title: ReactNode;
  note?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <Surface {...props}>
      <div className={s.head}>
        {mark}
        <div className={s.titles}>
          <h3 className={s.title}>{title}</h3>
          {note && <span className={s.note}>{note}</span>}
        </div>
        {actions && <div className={s.actions}>{actions}</div>}
      </div>
      {children && <div className={s.body}>{children}</div>}
    </Surface>
  );
}
