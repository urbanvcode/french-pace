import type { ElementType, HTMLAttributes, ReactNode } from "react";
import s from "./Surface.module.css";

type SurfaceProps = HTMLAttributes<HTMLElement> & {
  as?: ElementType;
  /**
   * "surface" for anything with long text. "frost" for dialogs, popovers and floating panels.
   * "panel" for a page's own panels over PageWash: glass, or a white card if the learner turned
   * « Accueil en verre » off.
   */
  material?: "surface" | "frost" | "sunken" | "panel";
  padding?: "none" | "compact" | "regular" | "roomy";
  /** Adds the hover response of a clickable card. The caller provides the link or button. */
  interactive?: boolean;
};

/** One card and panel surface, on the materials from src/styles/materials.css. */
export default function Surface({
  as: Tag = "div",
  material = "surface",
  padding = "regular",
  interactive = false,
  className = "",
  ...props
}: SurfaceProps) {
  const paint =
    material === "sunken" ? s.sunken : `material-${material} ${s.painted}`;
  return (
    <Tag
      {...props}
      className={`${s.base} ${paint} ${s[padding]} ${interactive ? s.interactive : ""} ${className}`}
    />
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

/** The still wash of colour behind a page whose panels are material="panel". */
export function PageWash() {
  return (
    <div className="page-wash" aria-hidden="true">
      <i />
      <i />
      <i />
    </div>
  );
}
