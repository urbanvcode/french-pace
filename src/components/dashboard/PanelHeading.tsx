import type { ReactNode } from "react";
import s from "./Dashboard.module.css";

/**
 * The heading row of a home panel: a small kicker, the title, and what sits at its end (a count,
 * a link). One place, so every panel on the page opens the same way.
 */
export default function PanelHeading({
  kicker,
  title,
  mark,
  end,
}: {
  kicker?: string;
  title: ReactNode;
  /** A small icon before the title, for panels that are named by what they hold. */
  mark?: ReactNode;
  end?: ReactNode;
}) {
  return (
    <div className={s.panelHeading}>
      <div className={s.panelTitles}>
        {kicker && <span className={s.kicker}>{kicker}</span>}
        <h2>
          {mark}
          {title}
        </h2>
      </div>
      {end && <div className={s.panelEnd}>{end}</div>}
    </div>
  );
}
