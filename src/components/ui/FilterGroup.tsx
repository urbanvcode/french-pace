// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties, ReactNode } from "react";
import ControlButton from "./ControlButton";
import Popover from "./Popover";
import SurfaceButton from "./SurfaceButton";
import { CorrectIcon, iconSize } from "./icons";
import s from "./FilterGroup.module.css";

export type FilterOption = {
  value: string;
  label: string;
  /** A mark of the option's own (a level badge, a SkillMark, a stage's icon). None gets none. */
  icon?: ReactNode;
  /** A colour token for the option's icon and text, such as a competence's. */
  colour?: string;
};

/**
 * One filter of a list (12.13): a pill that names the filter and its choice, opening a popover of
 * options. Choosing closes it.
 *
 * Icons (12.15): the pill carries `icon`, which says what it filters (LevelIcon, TaskIcon, FormatIcon,
 * ExamIcon, StatusIcon, StageIcon, DateIcon; SortIcon for a sort). An option shows its own mark or
 * nothing, and the chosen one its tick. There is no default glyph: FilterIcon belongs only to a
 * control that opens all the filters. `iconOnly` options show their icon with the label as a tooltip
 * (for long, iconic sets such as learning stages).
 */
export default function FilterGroup({
  label,
  value,
  options,
  onChange,
  icon,
  allLabel = "Tous",
  iconOnly = false,
}: {
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
  /** What the filter is about, on its pill. */
  icon?: ReactNode;
  allLabel?: string;
  iconOnly?: boolean;
}) {
  const all: FilterOption = { value: "", label: allLabel };
  const list = [all, ...options];
  const chosen = list.find((o) => o.value === value) || all;
  return (
    <Popover
      label={label}
      align="start"
      trigger={(props) => (
        <ControlButton
          {...props}
          variant="secondary"
          size="row"
          icon={(value && chosen.icon) || icon}
          aria-label={`Filtrer : ${label}`}
          data-active={value ? "" : undefined}
        >
          {value ? chosen.label : label}
        </ControlButton>
      )}
    >
      {(close) => (
        <div className={`${s.options} ${iconOnly ? s.iconRow : ""}`} role="radiogroup" aria-label={label}>
          {list.map((option) => {
            const selected = option.value === value;
            const style = option.colour ? ({ color: option.colour } as CSSProperties) : undefined;
            const pick = () => {
              onChange(option.value);
              close();
            };
            return iconOnly && option.icon ? (
              <ControlButton
                key={option.value}
                variant="icon"
                tooltip={option.label}
                aria-label={option.label}
                role="radio"
                aria-checked={selected}
                className={selected ? s.chosen : ""}
                style={style}
                onClick={pick}
              >
                {option.icon}
              </ControlButton>
            ) : (
              <SurfaceButton
                key={option.value}
                role="radio"
                aria-checked={selected}
                className={`${s.option} ${selected ? s.chosen : ""}`}
                style={style}
                data-filter-option
                onClick={pick}
              >
                {option.icon && <span className={s.mark}>{option.icon}</span>}
                <span className={s.label}>{option.label}</span>
                {selected && <CorrectIcon size={iconSize.sm} aria-hidden="true" className={s.tick} />}
              </SurfaceButton>
            );
          })}
        </div>
      )}
    </Popover>
  );
}
