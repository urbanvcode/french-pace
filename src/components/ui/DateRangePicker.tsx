"use client";

import { useState } from "react";
import { addDays, formatDate, localDate, weekday, WEEKDAYS } from "@/lib/schedule/planner";
import ControlButton, { ControlGroup } from "./ControlButton";
import Popover from "./Popover";
import SurfaceButton from "./SurfaceButton";
import { CloseIcon, NextIcon, PreviousIcon, TodayIcon, iconSize } from "./icons";
import s from "./DateRangePicker.module.css";

const monthName = (month: string) =>
  new Date(`${month}-01T12:00:00`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });

/**
 * A date range (12.13), instead of native date inputs: a pill naming the range, opening a month
 * where the first day picked starts it and the second ends it. Dates are « YYYY-MM-DD » keys;
 * empty means open-ended.
 */
export default function DateRangePicker({
  from,
  to,
  onChange,
  label = "Dates",
  single = false,
  min,
}: {
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
  label?: string;
  /** One date, not a range: `from` is the date, `to` stays empty. */
  single?: boolean;
  /** The first date that can be picked. */
  min?: string;
}) {
  const [month, setMonth] = useState((from || localDate()).slice(0, 7));
  const first = `${month}-01`;
  const start = addDays(first, 1 - weekday(first));
  const today = localDate();
  function move(offset: number) {
    const d = new Date(`${first}T12:00:00`);
    d.setMonth(d.getMonth() + offset);
    setMonth(localDate(d).slice(0, 7));
  }
  function pick(key: string) {
    if (single) onChange(key, "");
    else if (!from || to) onChange(key, "");
    else if (key < from) onChange(key, "");
    else onChange(from, key);
  }
  const summary = single
    ? from
      ? formatDate(from)
      : "Choisir une date"
    : from && to
      ? `${formatDate(from)} → ${formatDate(to)}`
      : from
        ? `Depuis le ${formatDate(from)}`
        : "Toutes les dates";
  return (
    <Popover
      label={label}
      align="start"
      trigger={(props) => (
        <ControlButton
          {...props}
          variant="secondary"
          size="row"
          icon={<TodayIcon size={iconSize.md} />}
          aria-label={`${label} : ${summary}`}
        >
          {summary}
        </ControlButton>
      )}
    >
      <div className={s.picker}>
        <div className={s.head}>
          <span className={s.month}>{monthName(month)}</span>
          <ControlGroup aria-label="Mois">
            <ControlButton variant="icon" tooltip="Mois précédent" aria-label="Mois précédent" onClick={() => move(-1)}>
              <PreviousIcon size={iconSize.md} />
            </ControlButton>
            <ControlButton variant="icon" tooltip="Mois suivant" aria-label="Mois suivant" onClick={() => move(1)}>
              <NextIcon size={iconSize.md} />
            </ControlButton>
          </ControlGroup>
        </div>
        <div className={s.grid} role="grid" aria-label={monthName(month)}>
          {WEEKDAYS.map((name) => (
            <span key={name} className={s.weekday} aria-hidden="true">
              {name}
            </span>
          ))}
          {Array.from({ length: 42 }, (_, i) => {
            const key = addDays(start, i);
            const inRange = !single && !!from && !!to && key >= from && key <= to;
            const blocked = !!min && key < min;
            const edge = key === from || key === to;
            return (
              <SurfaceButton
                key={key}
                className={s.day}
                role="gridcell"
                aria-label={formatDate(key)}
                aria-selected={edge || inRange}
                aria-current={key === today ? "date" : undefined}
                data-edge={edge || undefined}
                data-range={inRange || undefined}
                data-outside={key.slice(0, 7) !== month || undefined}
                disabled={blocked}
                onClick={() => pick(key)}
              >
                {Number(key.slice(-2))}
              </SurfaceButton>
            );
          })}
        </div>
        <div className={s.foot}>
          <span className={s.hint}>
            {single ? "Choisissez une date." : from && !to ? "Choisissez la date de fin." : "Choisissez la date de début."}
          </span>
          {!single && (from || to) && (
            <ControlButton
              variant="quiet"
              size="row"
              icon={<CloseIcon size={iconSize.md} />}
              onClick={() => onChange("", "")}
            >
              Effacer
            </ControlButton>
          )}
        </div>
      </div>
    </Popover>
  );
}
