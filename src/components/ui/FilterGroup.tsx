"use client";

import type { CSSProperties, ReactNode } from "react";
import ControlButton from "./ControlButton";
import Popover from "./Popover";
import { CorrectIcon, FilterIcon, iconSize } from "./icons";
import s from "./FilterGroup.module.css";

export type FilterOption = {
  value: string;
  label: string;
  icon?: ReactNode;
  /** A colour token for the option's icon and text, such as a competence's. */
  colour?: string;
};

/**
 * One filter of a list (12.13): a pill that names the filter and its choice, opening a popover of
 * options. `iconOnly` options show their icon with the label as a tooltip (for long, iconic sets
 * such as learning stages). Choosing closes it.
 */
export default function FilterGroup({
  label,
  value,
  options,
  onChange,
  allLabel = "Tous",
  iconOnly = false,
}: {
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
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
          icon={chosen.icon || <FilterIcon size={iconSize.md} />}
          aria-label={`Filtrer : ${label}`}
          data-active={value ? "" : undefined}
        >
          {value ? chosen.label : label}
        </ControlButton>
      )}
    >
      {(close) => (
        <div className={s.options} role="radiogroup" aria-label={label}>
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
              <ControlButton
                key={option.value}
                variant="quiet"
                size="row"
                role="radio"
                aria-checked={selected}
                className={`${s.option} ${selected ? s.chosen : ""}`}
                style={style}
                icon={option.icon || (selected ? <CorrectIcon size={iconSize.md} /> : <FilterIcon size={iconSize.md} />)}
                onClick={pick}
              >
                {option.label}
              </ControlButton>
            );
          })}
        </div>
      )}
    </Popover>
  );
}
