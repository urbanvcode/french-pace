// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useRef, useState, type ReactNode } from "react";
import {
  selectedPracticeFormats,
  togglePracticeFormat,
} from "@/lib/interactive-practice";
import { CorrectIcon, SearchIcon, iconSize } from "./icons";
import SurfaceButton from "./SurfaceButton";
import s from "./VisualOptions.module.css";
export type VisualOption = {
  value: string;
  label: string;
  detail?: string;
  icon?: ReactNode;
  disabled?: boolean;
};
export default function VisualOptions({
  label,
  value,
  options,
  onChange,
  disabled = false,
  id,
  multiple = false,
  allowSearch = true,
}: {
  label: string;
  value: string;
  options: VisualOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  id?: string;
  multiple?: boolean;
  allowSearch?: boolean;
}) {
  const [query, setQuery] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const searchable = allowSearch && options.length > 10;
  const selected = multiple ? selectedPracticeFormats(value) : [value];
  const choose = (next: string) =>
    onChange(multiple ? togglePracticeFormat(value, next) : next);
  const visible = options.filter(
    (o) =>
      !query ||
      `${o.label} ${o.detail || ""}`
        .toLocaleLowerCase()
        .includes(query.toLocaleLowerCase()),
  );
  function move(event: React.KeyboardEvent, index: number) {
    if (
      ![
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "Home",
        "End",
      ].includes(event.key)
    )
      return;
    event.preventDefault();
    const enabled = visible.filter((o) => !o.disabled);
    const current = enabled.findIndex((o) => o.value === visible[index].value);
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? enabled.length - 1
          : (current +
              (["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : 1) +
              enabled.length) %
            enabled.length;
    if (!enabled[next] || disabled) return;
    if (!multiple) onChange(enabled[next].value);
    const buttons = root.current?.querySelectorAll<HTMLButtonElement>(
      "[role=radio], [role=checkbox]",
    );
    buttons?.[
      visible.findIndex((o) => o.value === enabled[next].value)
    ]?.focus();
  }
  return (
    <div className={s.root} id={id}>
      {searchable && (
        <label className={s.search}>
          <SearchIcon size={14} aria-hidden="true" />
          <input
            aria-label={`Rechercher : ${label}`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher une option…"
          />
        </label>
      )}
      <div
        ref={root}
        className={`${s.options} ${searchable ? s.catalog : ""} ${multiple ? s.multiple : ""}`}
        role={multiple ? "group" : "radiogroup"}
        aria-label={label}
        aria-disabled={disabled || undefined}
      >
        {visible.map((option, index) => (
          <SurfaceButton
            type="button"
            key={option.value}
            role={multiple ? "checkbox" : "radio"}
            aria-checked={selected.includes(option.value)}
            aria-label={option.label}
            data-choice-value={option.value}
            disabled={disabled || option.disabled}
            tabIndex={
              multiple ||
              option.value === value ||
              (!visible.some((o) => o.value === value) && index === 0)
                ? 0
                : -1
            }
            onKeyDown={(e) => move(e, index)}
            className={`${s.choice} ${selected.includes(option.value) ? s.selected : ""}`}
            onClick={() => choose(option.value)}
          >
            {option.icon && (
              <span className={s.icon} aria-hidden="true">
                {option.icon}
              </span>
            )}
            <span className={s.copy}>
              <b>{option.label}</b>
              {option.detail && <small>{option.detail}</small>}
            </span>
            {selected.includes(option.value) && (
              <CorrectIcon size={iconSize.sm} className={s.check} aria-hidden="true" />
            )}
          </SurfaceButton>
        ))}
        {!visible.length && (
          <span className={s.empty}>Aucune option correspondante.</span>
        )}
      </div>
    </div>
  );
}
