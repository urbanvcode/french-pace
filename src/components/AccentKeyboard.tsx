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
  revealOnFocus = false,
}: {
  scope: RefObject<HTMLElement | null>;
  onInsert: (
    value: string,
    field: HTMLInputElement | HTMLTextAreaElement,
  ) => void;
  disabled?: boolean;
  suggestionsKey?: string;
  suggestionContext?: WritingActivityContext;
  revealOnFocus?: boolean;
}) {
  const active = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [uppercase, setUppercase] = useState(false);
  const [fieldActive, setFieldActive] = useState(false);
  useEffect(() => {
    const root = scope.current;
    let blurTimer: ReturnType<typeof setTimeout>;
    const focus = (event: Event) => {
      clearTimeout(blurTimer);
      const field = event.target;
      if (
        field instanceof HTMLInputElement ||
        field instanceof HTMLTextAreaElement
      ) {
        active.current = field;
        setFieldActive(true);
      }
    };
    const blur = (event: FocusEvent) => {
      if (!root?.contains(event.relatedTarget as Node | null))
        blurTimer = setTimeout(() => {
          if (!root?.contains(document.activeElement)) setFieldActive(false);
        }, 150);
    };
    root?.addEventListener("focusin", focus);
    root?.addEventListener("focusout", blur);
    return () => {
      clearTimeout(blurTimer);
      root?.removeEventListener("focusin", focus);
      root?.removeEventListener("focusout", blur);
    };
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
      style={revealOnFocus && !fieldActive ? { display: "none" } : undefined}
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
