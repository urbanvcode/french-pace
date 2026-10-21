"use client";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SlidersHorizontal, X } from "lucide-react";
import TooltipButton from "@/components/ui/TooltipButton";
import PreferenceToggle from "@/components/settings/PreferenceToggle";
import {
  suggestionTypes,
  suggestionTypeLabels,
} from "@/lib/writing/suggestion-types";
import type { useWritingSuggestionsPreference } from "@/lib/writing/suggestion-preferences";
import s from "./WritingSuggestions.module.css";

export default function WritingSuggestionOptions({
  preference,
  disabled,
}: {
  preference: ReturnType<typeof useWritingSuggestionsPreference>;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null),
    id = useId();
  useLayoutEffect(() => {
    if (!open || !panel.current) return;
    const box = panel.current;
    const place = () => {
      const anchor = trigger.current?.getBoundingClientRect();
      if (!anchor) return;
      box.style.left = `${Math.max(8, Math.min(anchor.right - box.offsetWidth, innerWidth - box.offsetWidth - 8))}px`;
      box.style.top = `${Math.max(8, Math.min(anchor.bottom + box.offsetHeight + 8 < innerHeight ? anchor.bottom + 8 : anchor.top - box.offsetHeight - 8, innerHeight - box.offsetHeight - 8))}px`;
    };
    box.showPopover();
    place();
    box.querySelector<HTMLButtonElement>("[role=switch]")?.focus();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);
  function close() {
    setOpen(false);
    requestAnimationFrame(() => trigger.current?.focus());
  }
  return (
    <>
      <TooltipButton
        ref={trigger}
        tooltip="Types de suggestions"
        aria-label="Types de suggestions"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-haspopup="dialog"
        disabled={disabled || !preference.ready}
        onClick={() => setOpen(!open)}
      >
        <SlidersHorizontal size={15} />
      </TooltipButton>
      {open &&
        createPortal(
          <div
            ref={panel}
            id={id}
            popover="auto"
            role="dialog"
            aria-label="Types de suggestions pour cet éditeur"
            className={s.options}
            onToggle={(event) => {
              if (event.newState === "closed") {
                const focus = document.activeElement;
                const restore =
                  focus === document.body || panel.current?.contains(focus);
                setOpen(false);
                if (restore)
                  requestAnimationFrame(() => trigger.current?.focus());
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                close();
              }
            }}
          >
            <div className={s.heading}>
              <b>Suggestions dans cet éditeur</b>
              <TooltipButton
                tooltip="Fermer les options"
                aria-label="Fermer les options"
                onClick={close}
              >
                <X size={14} />
              </TooltipButton>
            </div>
            <p className={s.optionsNote}>
              {preference.typesOverridden
                ? "Choix personnalisés pour cet éditeur."
                : "Utilise les types définis dans les réglages."}
            </p>
            <div className={s.optionsList}>
              {suggestionTypes.map((type) => (
                <PreferenceToggle
                  key={type}
                  title={suggestionTypeLabels[type].fr}
                  description={suggestionTypeLabels[type].description}
                  checked={preference.types[type]}
                  onChange={(value) => preference.setType(type, value)}
                />
              ))}
            </div>
            {!Object.values(preference.types).some(Boolean) && (
              <p className={s.optionsNote}>
                Aucun type sélectionné : aucune suggestion ne sera affichée.
              </p>
            )}
            {!preference.enabled && (
              <p className={s.optionsNote}>
                Les suggestions sont en pause dans cet éditeur.
              </p>
            )}
            <button
              type="button"
              className="button small"
              disabled={!preference.typesOverridden && !preference.overridden}
              onClick={preference.resetEditor}
            >
              Reprendre les réglages généraux
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
