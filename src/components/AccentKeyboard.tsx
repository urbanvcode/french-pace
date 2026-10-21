"use client";
import type { WritingActivityContext } from "@/lib/writing/activity-context";
import { useEffect, useRef, useState, type RefObject } from "react";

import WritingSuggestions from "./writing/WritingSuggestions";

const letters = [
  "à",
  "â",
  "æ",
  "ç",
  "é",
  "è",
  "ê",
  "ë",
  "î",
  "ï",
  "ô",
  "œ",
  "ù",
  "û",
  "ü",
  "ÿ",
];
export default function AccentKeyboard({
  scope,
  onInsert,
  disabled,
  suggestionsKey,
  suggestionContext,
}: {
  scope: RefObject<HTMLElement | null>;
  onInsert: (
    value: string,
    field: HTMLInputElement | HTMLTextAreaElement,
  ) => void;
  disabled?: boolean;
  suggestionsKey?: string;
  suggestionContext?: WritingActivityContext;
}) {
  const active = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [uppercase, setUppercase] = useState(false);
  useEffect(() => {
    const root = scope.current;
    const focus = (event: Event) => {
      const field = event.target;
      if (
        field instanceof HTMLInputElement ||
        field instanceof HTMLTextAreaElement
      )
        active.current = field;
    };
    root?.addEventListener("focusin", focus);
    return () => root?.removeEventListener("focusin", focus);
  }, [scope]);
  useEffect(() => {
    const modifiers = (event: KeyboardEvent) =>
      setUppercase(event.shiftKey !== event.getModifierState("CapsLock"));
    document.addEventListener("keydown", modifiers);
    document.addEventListener("keyup", modifiers);
    return () => {
      document.removeEventListener("keydown", modifiers);
      document.removeEventListener("keyup", modifiers);
    };
  }, []);
  function insert(letter: string) {
    const field =
      active.current && scope.current?.contains(active.current)
        ? active.current
        : scope.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(
            "input:not(:disabled), textarea:not(:disabled)",
          );
    if (!field || field.disabled || field.readOnly) return;
    const start = field.selectionStart ?? field.value.length,
      end = field.selectionEnd ?? start;
    const value = field.value.slice(0, start) + letter + field.value.slice(end);
    if (field.maxLength >= 0 && value.length > field.maxLength) return;
    onInsert(value, field);
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(start + letter.length, start + letter.length);
    });
  }
  return (
    <div
      className="accent-keyboard"
      role="group"
      aria-label="Caractères accentués"
    >
      <span>Accents</span>
      {letters.map((letter) => {
        const character = uppercase ? letter.toLocaleUpperCase("fr") : letter;
        return (
          <button
            key={letter}
            type="button"
            disabled={disabled}
            aria-label={`Insérer ${character}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) =>
              insert(
                e.shiftKey !== e.getModifierState("CapsLock")
                  ? letter.toLocaleUpperCase("fr")
                  : letter,
              )
            }
          >
            {character}
          </button>
        );
      })}
      {suggestionsKey && (
        <WritingSuggestions
          scope={scope}
          editorKey={suggestionsKey}
          activity={suggestionContext}
          disabled={disabled}
          onInsert={onInsert}
        />
      )}
    </div>
  );
}
