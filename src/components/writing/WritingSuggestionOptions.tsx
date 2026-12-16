// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import {
  CloseIcon,
  ExpressionIcon,
  HintIcon,
  OptionsIcon,
  RestartIcon,
  SettingsIcon,
  WordIcon,
  WritingAidIcon,
  ConstructionIcon,
  iconSize,
} from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import {
  suggestionTypes,
  suggestionTypeLabels,
} from "@/lib/writing/suggestion-types";
import type { useWritingSuggestionsPreference } from "@/lib/writing/suggestion-preferences";
import s from "./WritingSuggestionOptions.module.css";

const typeIcons = {
  word: WordIcon,
  expression: ExpressionIcon,
  construction: ConstructionIcon,
};

/** One setting as a row that is its own switch: its mark, its name and what it does, the switch. */
function SwitchRow({
  icon,
  label,
  hint,
  checked,
  onToggle,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  hint: string;
  checked: boolean;
  onToggle: () => void;
  tone?: string;
}) {
  return (
    <ControlButton
      className={s.row}
      role="switch"
      aria-label={label}
      aria-checked={checked}
      onClick={onToggle}
    >
      <span className={`${s.mark} ${tone ? s[tone] : ""}`} aria-hidden="true">
        {icon}
      </span>
      <span className={s.copy}>
        <span className={`${t.body} ${s.name}`}>{label}</span>
        <span className={t.meta}>{hint}</span>
      </span>
      <span className={s.switch} aria-hidden="true">
        <span />
      </span>
    </ControlButton>
  );
}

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
            className={`material-frost ${s.options}`}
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
              <span className={s.emblem} aria-hidden="true">
                <WritingAidIcon size={iconSize.lg} />
              </span>
              <div className={s.titles}>
                <h2 className={t.panelTitle}>Suggestions d’écriture</h2>
                <span id={`${id}-description`} className={t.meta}>
                  Les aides qui accompagnent votre texte, dans cet éditeur.
                </span>
              </div>
              <ControlButton
                variant="icon"
                size="row"
                tooltip="Fermer les options"
                aria-label="Fermer les options"
                onClick={close}
              >
                <CloseIcon size={iconSize.md} />
              </ControlButton>
            </header>
            <div className={s.list}>
              <SwitchRow
                icon={<WritingAidIcon size={iconSize.md} />}
                label="Suggestions pendant l’écriture"
                hint={
                  preference.overridden
                    ? "Choix propre à cet éditeur"
                    : "Suit votre réglage général"
                }
                checked={preference.enabled}
                onToggle={preference.toggle}
              />
            </div>
            <div className={s.group} data-off={!preference.enabled || undefined}>
              <span className={t.label}>Ce qui est proposé</span>
              <div className={s.list}>
                {suggestionTypes.map((type) => {
                  const Icon = typeIcons[type];
                  return (
                    <SwitchRow
                      key={type}
                      tone={type}
                      icon={<Icon size={iconSize.md} />}
                      label={suggestionTypeLabels[type].fr}
                      hint={suggestionTypeLabels[type].description}
                      checked={preference.types[type]}
                      onToggle={() =>
                        preference.setType(type, !preference.types[type])
                      }
                    />
                  );
                })}
              </div>
            </div>
            <div className={s.group} data-off={!preference.enabled || undefined}>
              <span className={t.label}>Dans la liste</span>
              <div className={s.list}>
                <SwitchRow
                  icon={<HintIcon size={iconSize.md} />}
                  label="Expliquer chaque suggestion"
                  hint="Une courte explication sous la suggestion choisie"
                  checked={preference.hints}
                  onToggle={preference.toggleHints}
                />
              </div>
            </div>
            {(!Object.values(preference.types).some(Boolean) ||
              !preference.enabled) && (
              <p className={`${t.meta} ${s.notice}`} role="status">
                {!preference.enabled
                  ? "Les suggestions sont en pause dans cet éditeur."
                  : "Aucun type sélectionné : aucune suggestion ne sera affichée."}
              </p>
            )}
            <footer className={s.footer}>
              <span className={t.meta}>
                {preference.typesOverridden || preference.overridden
                  ? "Personnalisé pour cet éditeur"
                  : "Suit vos réglages généraux"}
              </span>
              <span className={s.footerActions}>
                <ControlButton
                  size="row"
                  variant="quiet"
                  icon={<RestartIcon size={iconSize.md} />}
                  aria-label="Reprendre les réglages généraux"
                  disabled={!preference.typesOverridden && !preference.overridden}
                  onClick={preference.resetEditor}
                >
                  Réinitialiser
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
              </span>
            </footer>
          </div>,
          document.body,
        )}
    </>
  );
}
