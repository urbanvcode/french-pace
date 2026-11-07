"use client";

import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import { RestartIcon, TodayIcon, iconSize } from "@/components/ui/icons";
import Cap from "./Cap";
import { directions, home, type HomeDirection } from "./data";
import Journal from "./Journal";
import Mosaique from "./Mosaique";
import { usePlan } from "./use-plan";
import s from "./home.module.css";

/**
 * The three home directions on one set of data. The programme is live: tick an activity and the
 * progress, the next step and the finished state follow, so the motion can be judged, not only
 * the layout. « Rejouer » puts the day back as it was.
 */
export default function HomeSample({ direction, bare }: { direction: HomeDirection; bare: boolean }) {
  const plan = usePlan(home.plan);
  const current = directions.find((entry) => entry.id === direction)!;
  return (
    <div className={s.page} data-home-sample={direction}>
      {!bare && (
        <nav className={s.picker} aria-label="Directions">
          {directions.map((entry) => (
            <ControlLink
              key={entry.id}
              href={`?d=${entry.id}`}
              variant={entry.id === direction ? "primary" : "secondary"}
              size="row"
              icon={<TodayIcon size={iconSize.md} />}
            >
              {entry.title}
            </ControlLink>
          ))}
          <ControlButton size="row" variant="quiet" icon={<RestartIcon size={iconSize.md} />} onClick={plan.reset}>
            Rejouer
          </ControlButton>
          <span className={s.idea}>{current.idea}</span>
        </nav>
      )}
      {direction === "cap" && <Cap plan={plan} />}
      {direction === "journal" && <Journal plan={plan} />}
      {direction === "mosaique" && <Mosaique plan={plan} />}
    </div>
  );
}
