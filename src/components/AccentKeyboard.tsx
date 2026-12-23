// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import type { WritingActivityContext } from "@/lib/writing/activity-context";
import { useEffect, useRef, useState, type RefObject } from "react";

import WritingSuggestions from "./writing/WritingSuggestions";
import ControlButton from "./ui/ControlButton";
import SurfaceButton from "./ui/SurfaceButton";
import { CapitalsIcon, iconSize } from "./ui/icons";
import k from "./AccentKeyboard.module.css";

/**
 * The workshop look (12.5): the keys grouped by the letter they accent. Typing that letter and then
 * clicking one of its accents replaces it (« e » then « é » gives « é », never « eé »): in French a
 * plain letter is never followed by an accented form of itself, so this never takes a wanted letter.
 */
const groups: { base: string; keys: string[] }[] = [
  { base: "e", keys: ["é", "è", "ê", "ë"] },
  { base: "a", keys: ["à", "â", "æ"] },
  { base: "c", keys: ["ç"] },
  { base: "u", keys: ["ù", "û", "ü"] },
  { base: "i", keys: ["î", "ï"] },
  { base: "o", keys: ["ô", "œ"] },
  { base: "y", keys: ["ÿ"] },
];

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
  look = "row",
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
  /** "workshop": grouped keys, a capitals switch, replacing the letter just typed (12.5). */
  look?: "row" | "workshop";
}) {
  const active = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [uppercase, setUppercase] = useState(false);
  const [fieldActive, setFieldActive] = useState(false);
  const [capitals, setCapitals] = useState(false);
  // The plain letter just before the caret, so its group lights up and its accents replace it.
  const [near, setNear] = useState("");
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
  useEffect(() => {
    if (look !== "workshop") return;
    const root = scope.current;
    const read = () => {
      const field = active.current;
      if (!field || !root?.contains(field)) return setNear("");
      const start = field.selectionStart ?? 0;
      const end = field.selectionEnd ?? start;
      const before = start === end && start > 0 ? field.value[start - 1] : "";
      setNear(groups.some((group) => group.base === before.toLowerCase()) ? before : "");
    };
    // Read once the field's own handler has kept the letter: a render in the middle of a keystroke
    // could put the field's old text back.
    let frame = 0;
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(read);
    };
    document.addEventListener("selectionchange", later);
    root?.addEventListener("input", later);
    root?.addEventListener("keyup", read);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("selectionchange", later);
      root?.removeEventListener("input", later);
      root?.removeEventListener("keyup", read);
    };
  }, [look, scope]);
  function insert(letter: string, replaceBase = "") {
    const field =
      active.current && scope.current?.contains(active.current)
        ? active.current
        : scope.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(
            "input:not(:disabled), textarea:not(:disabled)",
          );
    if (!field || field.disabled || field.readOnly) return;
    let start = field.selectionStart ?? field.value.length;
    const end = field.selectionEnd ?? start;
    if (
      replaceBase &&
      start === end &&
      start > 0 &&
      field.value[start - 1].toLowerCase() === replaceBase
    ) {
      // The typed letter's case wins: « E » then « é » gives « É ».
      letter =
        field.value[start - 1] !== field.value[start - 1].toLowerCase()
          ? letter.toLocaleUpperCase("fr")
          : letter.toLocaleLowerCase("fr");
      start -= 1;
    }
    const value = field.value.slice(0, start) + letter + field.value.slice(end);
    if (field.maxLength >= 0 && value.length > field.maxLength) return;
    onInsert(value, field);
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(start + letter.length, start + letter.length);
    });
  }
  if (look === "workshop") {
    const upper = uppercase !== capitals;
    return (
      <div
        className={k.keyboard}
        role="group"
        aria-label="Caractères accentués"
        style={revealOnFocus && !fieldActive ? { display: "none" } : undefined}
      >
        <div className={k.groups}>
          {groups.map((group) => {
            const isNear = near.toLowerCase() === group.base;
            return (
              <span
                key={group.base}
                className={k.group}
                data-near={isNear || undefined}
                title={isNear ? `Remplace le « ${near} » que vous venez de taper` : undefined}
              >
                {group.keys.map((letter) => {
                  const character = upper ? letter.toLocaleUpperCase("fr") : letter;
                  return (
                    <SurfaceButton
                      key={letter}
                      className={k.key}
                      disabled={disabled}
                      aria-label={`Insérer ${character}`}
                      aria-description={isNear ? `Remplace le « ${near} » tapé juste avant` : undefined}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) =>
                        insert(
                          (e.shiftKey !== e.getModifierState("CapsLock")) !== capitals
                            ? letter.toLocaleUpperCase("fr")
                            : letter,
                          group.base,
                        )
                      }
                    >
                      {character}
                    </SurfaceButton>
                  );
                })}
              </span>
            );
          })}
          <ControlButton
            variant="icon"
            size="row"
            className={k.capitals}
            tooltip={capitals ? "Majuscules activées" : "Majuscules"}
            aria-label="Majuscules"
            aria-pressed={capitals}
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setCapitals(!capitals)}
          >
            <CapitalsIcon size={iconSize.md} />
          </ControlButton>
        </div>
        {suggestionsKey && (
          <span className={k.tools}>
            <WritingSuggestions
              scope={scope}
              editorKey={suggestionsKey}
              activity={suggestionContext}
              disabled={disabled}
              onInsert={onInsert}
            />
          </span>
        )}
      </div>
    );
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
          <SurfaceButton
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
          </SurfaceButton>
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
