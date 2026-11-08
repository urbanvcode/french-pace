"use client";

import type { CSSProperties, ReactNode, Ref } from "react";
import LiquidGlass from "@/components/ui/LiquidGlass";
import MomentMark from "@/components/ui/MomentMark";
import { ProgressBar } from "@/components/ui/Progress";
import Surface from "@/components/ui/Surface";
import type { Activity } from "@/lib/schedule/planner";
import { ActivityCards } from "./PlannerPrimitives";
import s from "./DayPlan.module.css";

/**
 * A day's plan as one glass card: home's « Aujourd'hui » card (12.12), shared with the Planifier's
 * day panel (12.13). A kicker and the « 2/4 » badge, a bar, the day's rows (DayRow, through
 * ActivityBoard: the round tick with TickBloom, the title that opens the activity's popup, the
 * competence mark and minutes, « Activités terminées » below), then a foot line with its action.
 * The Planifier adds the date and theme, the day's thread, notes and the day's own actions through
 * the slots; home passes none of them, so it looks as it did.
 */
export default function DayPlan({
  kicker,
  heading,
  theme,
  aside,
  scheduleId,
  activities,
  pending,
  onToggle,
  finishes = 0,
  homeBadge = false,
  before,
  after,
  problem,
  footText,
  footAction,
  empty,
  className = "",
  style,
  ref,
  label,
  busy,
}: {
  kicker: ReactNode;
  /** The day's date, as the card's title. Home has none: its kicker says « Aujourd'hui ». */
  heading?: ReactNode;
  theme?: ReactNode;
  /** Beside the badge, such as « Repos » or the day's length. */
  aside?: ReactNode;
  scheduleId?: string;
  activities: Activity[];
  pending?: boolean;
  onToggle?: (activity: Activity) => void;
  /** Counts the day's finishes: each one plays the « results » moment over the badge. */
  finishes?: number;
  /** Marks home's badge for the liquid-glass checks (12.21). */
  homeBadge?: boolean;
  before?: ReactNode;
  after?: ReactNode;
  problem?: ReactNode;
  footText?: ReactNode;
  footAction?: ReactNode;
  /** Shown instead of the rows when the day has none. */
  empty?: ReactNode;
  className?: string;
  style?: CSSProperties;
  ref?: Ref<HTMLElement>;
  label: string;
  busy?: boolean;
}) {
  const checked = activities.filter((activity) => activity.checked).length;
  return (
    <Surface
      as="section"
      ref={ref}
      material="panel"
      padding="none"
      className={`${s.card} ${className}`}
      style={style}
      aria-label={label}
      aria-busy={busy}
      data-part="day-plan"
    >
      <div className={s.head}>
        <div className={s.titles}>
          <span className={s.kicker}>{kicker}</span>
          {heading && <h2 className={s.heading}>{heading}</h2>}
          {theme && <span className={s.theme}>{theme}</span>}
        </div>
        <div className={s.headSide}>
          {aside}
          {activities.length > 0 && (
            <LiquidGlass
              guardReading
              carriesText
              className={s.count}
              aria-hidden="true"
              data-home-badge={homeBadge || undefined}
              data-day-badge
            >
              {checked}/{activities.length}
              <MomentMark name="results" trigger={finishes} size="lg" />
            </LiquidGlass>
          )}
        </div>
      </div>
      {activities.length > 0 ? (
        <>
          <ProgressBar
            className={s.progress}
            max={activities.length}
            value={checked}
            label="Progression du programme du jour"
          />
          {before}
          <ActivityCards
            scheduleId={scheduleId}
            compact
            dashboard
            showOverview={false}
            activities={activities}
            pending={pending}
            onToggle={onToggle}
          />
        </>
      ) : (
        empty
      )}
      {problem}
      {after}
      {(footText || footAction) && (
        <div className={s.foot}>
          <span aria-live="polite">{footText}</span>
          {footAction}
        </div>
      )}
    </Surface>
  );
}
