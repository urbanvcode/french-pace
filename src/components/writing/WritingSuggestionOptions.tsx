// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { CloseIcon, HintIcon, OptionsIcon, RestartIcon, SettingsIcon, iconSize } from "@/components/ui/icons";
import { suggestionTypeLabels, type SuggestionType } from "@/lib/writing/suggestion-types";
import type { useWritingSuggestionsPreference } from "@/lib/writing/suggestion-preferences";
import s from "./WritingSuggestionOptions.module.css";

type Tile = { id: SuggestionType | "why"; name: string; start: string; end: string; tone: string };
const TILES: Tile[] = [
  { id: "word", name: suggestionTypeLabels.word.fr, start: "entre", end: "tien", tone: "var(--tint-flag-a)" },
  { id: "expression", name: suggestionTypeLabels.expression.fr, start: "à mon ", end: "avis", tone: "var(--skill-writing)" },
  { id: "construction", name: suggestionTypeLabels.construction.fr, start: "il faut ", end: "que", tone: "var(--skill-grammar)" },
  { id: "why", name: "Expliquer chaque suggestion", start: "", end: "Le pourquoi", tone: "var(--tint-flag-b)" },
];

/** What is offered while you write, chosen from four small examples. For this editor only, until it is reset. */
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
        size="row"
        tooltip="Types de suggestions"
        aria-expanded={open}
        aria-controls={id}
        aria-haspopup="dialog"
        popoverTarget={id}
        popoverTargetAction="toggle"
        disabled={disabled || !preference.ready}
      >
        <OptionsIcon size={iconSize.md} />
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
              <h2>Pendant que vous écrivez</h2>
              <ControlButton variant="icon" size="row" tooltip="Fermer les options" onClick={close}><CloseIcon size={iconSize.md} /></ControlButton>
            </header>
            <ul className={s.tiles}>
              {TILES.map(({ id: tile, name, start, end, tone }) => {
                const on = tile === "why" ? preference.hints : preference.types[tile];
                return (
                  <li key={tile} style={{ "--tone": tone } as CSSProperties}>
                    <SurfaceButton role="switch" aria-checked={on} aria-label={name} onClick={() => (tile === "why" ? preference.toggleHints() : preference.setType(tile, !on))}>
                      <span>{tile === "why" && <HintIcon size={iconSize.md} aria-hidden="true" />}{start}<b>{end}</b></span>
                      <small>{tile === "why" ? "Une note sous le mot" : name}</small>
                    </SurfaceButton>
                  </li>
                );
              })}
            </ul>
            <p id={`${id}-description`} className={s.notice} role="status">
              {!preference.enabled ? "Les suggestions sont en pause dans cet éditeur." : !Object.values(preference.types).some(Boolean) ? "Aucun type sélectionné : aucune suggestion ne sera affichée." : preference.typesOverridden || preference.overridden ? "Choisi pour cet éditeur." : "Suit vos réglages généraux."}
            </p>
            <footer className={s.footer}>
                <ControlButton
                  size="row"
                  variant="quiet"
                  icon={<RestartIcon size={iconSize.md} />}
                  aria-label="Reprendre les réglages généraux"
                  disabled={!preference.typesOverridden && !preference.overridden}
                  onClick={preference.resetEditor}
                >
                  Tout remettre
                </ControlButton>
                <ControlLink
                  href="/settings?tab=learning"
                  variant="quiet"
                  size="row"
                  icon={<SettingsIcon size={iconSize.md} />}
                  aria-label="Tous les réglages des suggestions"
                >
                  Tous les réglages
                </ControlLink>
            </footer>
          </div>,
          document.body,
        )}
    </>
  );
}
