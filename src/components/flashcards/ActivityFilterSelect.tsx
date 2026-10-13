"use client";
import { useRef } from "react";
import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import s from "./ActivityCollection.module.css";

export default function ActivityFilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string; icon: LucideIcon }[];
  onChange: (value: string) => void;
}) {
  const root = useRef<HTMLDetailsElement>(null);
  const selected =
    options.find((option) => option.value === value) || options[0];
  const Icon = selected.icon;
  return (
    <details className={s.filterSelect} ref={root} name="activity-filter">
      <summary aria-label={label}>
        <Icon size={16} />
        <span>{selected.label}</span>
        <ChevronDown size={14} />
      </summary>
      <div
        className={s.filterMenu}
        role="radiogroup"
        aria-label={label}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            root.current!.open = false;
            root.current?.querySelector("summary")?.focus();
          }
          if (["ArrowDown", "ArrowUp"].includes(event.key)) {
            event.preventDefault();
            const buttons = Array.from(
              event.currentTarget.querySelectorAll<HTMLButtonElement>("button"),
            );
            const index = buttons.indexOf(
              document.activeElement as HTMLButtonElement,
            );
            buttons[
              (index + (event.key === "ArrowDown" ? 1 : buttons.length - 1)) %
                buttons.length
            ]?.focus();
          }
        }}
      >
        {options.map((option) => {
          const OptionIcon = option.icon;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={option.value === value}
              onClick={() => {
                onChange(option.value);
                root.current!.open = false;
              }}
            >
              <OptionIcon size={16} />
              <span>{option.label}</span>
              {option.value === value && <Check size={14} />}
            </button>
          );
        })}
      </div>
    </details>
  );
}
