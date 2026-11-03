"use client";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BookOpen,
  MessageSquareText,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  SpellCheck,
  X,
} from "lucide-react";
import ControlButton from "@/components/ui/ControlButton";
import {
  suggestionTypes,
  suggestionTypeLabels,
} from "@/lib/writing/suggestion-types";
import type { useWritingSuggestionsPreference } from "@/lib/writing/suggestion-preferences";
import s from "./WritingSuggestionOptions.module.css";

const typeIcons = {
  word: BookOpen,
  expression: MessageSquareText,
  construction: SpellCheck,
};

export default function WritingSuggestionOptions({
  preference,
  disabled,
}: {
  preference: ReturnType<typeof useWritingSuggestionsPreference>;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  useLayoutEffect(() => {
    if (!open || !panel.current) return;
    const box = panel.current;
    const place = () => {
      const anchor = trigger.current?.getBoundingClientRect();
      if (!anchor) return;
      const viewport = window.visualViewport;
      const left = viewport?.offsetLeft ?? 0,
        top = viewport?.offsetTop ?? 0;
      const width = viewport?.width ?? innerWidth,
        height = viewport?.height ?? innerHeight;
      box.style.maxHeight = `${Math.max(80, height - 24)}px`;
      box.style.width = `${Math.min(380, width - 24)}px`;
      const below = top + height - anchor.bottom;
      const above = anchor.top - top;
      const onTop = below < box.offsetHeight + 12 && above > below;
      const x = Math.max(
        left + 12,
        Math.min(
          anchor.right - box.offsetWidth,
          left + width - box.offsetWidth - 12,
        ),
      );
      const y = Math.max(
        top + 12,
        Math.min(
          onTop ? anchor.top - box.offsetHeight - 10 : anchor.bottom + 10,
          top + height - box.offsetHeight - 12,
        ),
      );
      box.style.left = `${x}px`;
      box.style.top = `${y}px`;
      box.style.setProperty(
        "--options-origin",
        `${Math.max(20, Math.min(anchor.left + anchor.width / 2 - x, box.offsetWidth - 20))}px ${onTop ? "bottom" : "top"}`,
      );
      box.style.setProperty("--options-entry", onTop ? "8px" : "-8px");
    };
    place();
    // Keep the initial focus ring off the first setting; Tab reaches every control.
    box.focus({ preventScroll: true });
    const observer = new ResizeObserver(place);
    observer.observe(box);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    window.visualViewport?.addEventListener("resize", place);
    window.visualViewport?.addEventListener("scroll", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.visualViewport?.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("scroll", place);
    };
  }, [open]);

  function close() {
    panel.current?.hidePopover();
  }

  return (
    <>
      <ControlButton
        ref={trigger}
        variant="icon"
        tooltip="Types de suggestions"
        aria-expanded={open}
        aria-controls={id}
        aria-haspopup="dialog"
        popoverTarget={id}
        popoverTargetAction="toggle"
        disabled={disabled || !preference.ready}
      >
        <SlidersHorizontal size={17} />
      </ControlButton>
      {preference.ready &&
        createPortal(
          <div
            ref={panel}
            id={id}
            popover="auto"
            role="dialog"
            tabIndex={-1}
            aria-label="Types de suggestions pour cet éditeur"
            aria-describedby={`${id}-description`}
            className={s.options}
            onToggle={(event) => {
              const next = event.newState === "open";
              setOpen(next);
              if (
                !next &&
                (document.activeElement === document.body ||
                  panel.current?.contains(document.activeElement))
              )
                trigger.current?.focus({ preventScroll: true });
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                close();
              }
            }}
          >
            <header className={s.heading}>
              <span className={s.emblem}>
                <Sparkles size={20} strokeWidth={1.5} />
              </span>
              <div>
                <span className={s.eyebrow}>À votre rythme</span>
                <h2>Suggestions d’écriture</h2>
              </div>
              <ControlButton
                variant="icon"
                tooltip="Fermer les options"
                onClick={close}
              >
                <X size={16} />
              </ControlButton>
            </header>
            <p id={`${id}-description`} className={s.intro}>
              Choisissez les aides qui accompagnent votre texte.
            </p>
            <div className={s.optionsList}>
              {suggestionTypes.map((type) => {
                const Icon = typeIcons[type];
                return (
                  <ControlButton
                    key={type}
                    className={s.typeOption}
                    role="switch"
                    aria-label={suggestionTypeLabels[type].fr}
                    aria-checked={preference.types[type]}
                    onClick={() =>
                      preference.setType(type, !preference.types[type])
                    }
                  >
                    <span
                      className={`${s.typeIcon} ${s[type]}`}
                      aria-hidden="true"
                    >
                      <Icon size={18} strokeWidth={1.6} />
                    </span>
                    <span className={s.copy}>
                      <b>{suggestionTypeLabels[type].fr}</b>
                      <small>{suggestionTypeLabels[type].description}</small>
                    </span>
                    <span className={s.switch} aria-hidden="true">
                      <span />
                    </span>
                  </ControlButton>
                );
              })}
            </div>
            {(!Object.values(preference.types).some(Boolean) ||
              !preference.enabled) && (
              <p className={s.notice} role="status">
                {!Object.values(preference.types).some(Boolean)
                  ? "Aucun type sélectionné : aucune suggestion ne sera affichée."
                  : "Les suggestions sont en pause dans cet éditeur."}
              </p>
            )}
            <footer className={s.footer}>
              <span>
                {preference.typesOverridden || preference.overridden
                  ? "Personnalisé pour cet éditeur"
                  : "Suit vos réglages généraux"}
              </span>
              <ControlButton
                aria-label="Reprendre les réglages généraux"
                disabled={!preference.typesOverridden && !preference.overridden}
                onClick={preference.resetEditor}
              >
                <RotateCcw size={14} /> Réinitialiser
              </ControlButton>
            </footer>
          </div>,
          document.body,
        )}
    </>
  );
}
