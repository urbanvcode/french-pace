"use client";
import { Check } from "lucide-react";
import s from "./LearningControls.module.css";

export default function LearningChoices({
  label,
  value,
  options,
  onChange,
  size = false,
  columns,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string; description: string }>;
  onChange: (value: string) => void;
  size?: boolean;
  /** Three tiles side by side, for a short question. */
  columns?: 3;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`${columns === 3 ? s.threeTiles : size ? s.sizes : s.levels} ${size ? s.sizeRow : ""}`}
    >
      {options.map((option, index) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-label={option.label}
          aria-checked={value === option.value}
          tabIndex={value === option.value ? 0 : -1}
          className={s.tile}
          onClick={() => onChange(option.value)}
          onKeyDown={(event) => {
            if (
              ![
                "ArrowRight",
                "ArrowLeft",
                "ArrowDown",
                "ArrowUp",
                "Home",
                "End",
              ].includes(event.key)
            )
              return;
            event.preventDefault();
            const next =
              event.key === "Home"
                ? 0
                : event.key === "End"
                  ? options.length - 1
                  : (index +
                      (["ArrowRight", "ArrowDown"].includes(event.key)
                        ? 1
                        : options.length - 1)) %
                    options.length;
            onChange(options[next].value);
            (
              event.currentTarget.parentElement?.children[
                next
              ] as HTMLButtonElement
            )?.focus();
          }}
        >
          {size ? (
            <>
              <strong className={s.sizePreview} data-size={option.value}>
                Aa
              </strong>
              <b>{option.label}</b>
            </>
          ) : (
            <strong>{option.label}</strong>
          )}
          <small>{option.description}</small>
          {value === option.value && <Check size={14} />}
        </button>
      ))}
    </div>
  );
}
