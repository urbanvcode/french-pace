"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, Check, Lightbulb, X } from "lucide-react";
import type { Evaluation } from "@/lib/writing/evaluation";
import s from "./WritingWorkspace.module.css";

export default function CorrectionHighlight({
  correction,
  index,
  onSelect,
}: {
  correction: Evaluation["corrections"][number];
  index: number;
  onSelect: () => void;
}) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const pinned = useRef(false);
  const id = useId();
  const show = () => {
    document.dispatchEvent(
      new CustomEvent("writing-correction-open", { detail: id }),
    );
    setOpen(true);
  };
  const leave = (next: EventTarget | null) => {
    if (
      next instanceof Node &&
      (panel.current?.contains(next) || anchor.current?.contains(next))
    )
      return;
    if (pinned.current) return;
    close();
  };
  const close = () => {
    pinned.current = false;
    if (panel.current?.matches(":popover-open")) panel.current.hidePopover();
    setOpen(false);
  };
  useEffect(() => {
    const replace = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== id) close();
    };
    document.addEventListener("writing-correction-open", replace);
    return () =>
      document.removeEventListener("writing-correction-open", replace);
  }, [id]);
  useEffect(() => {
    if (!open || !panel.current || !anchor.current) return;
    panel.current.showPopover();
    const position = () => {
      if (!panel.current || !anchor.current) return;
      const rect = anchor.current.getBoundingClientRect();
      const box = panel.current.getBoundingClientRect();
      panel.current.style.left = `${Math.max(12, Math.min(rect.left, window.innerWidth - box.width - 12))}px`;
      panel.current.style.top = `${Math.max(12, Math.min(rect.bottom + box.height <= window.innerHeight - 12 ? rect.bottom : rect.top - box.height, window.innerHeight - box.height - 12))}px`;
    };
    position();
    const outside = (event: PointerEvent) => {
      if (
        !panel.current?.contains(event.target as Node) &&
        !anchor.current?.contains(event.target as Node)
      )
        close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        anchor.current?.focus();
        close();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", position);
    const scroll = (event: Event) => {
      if (!panel.current?.contains(event.target as Node)) position();
    };
    window.addEventListener("scroll", scroll, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", scroll, true);
    };
  }, [open]);
  const optional = correction.kind === "suggestion";
  return (
    <>
      <button
        ref={anchor}
        type="button"
        className={`${s.annotation} ${optional ? s.optional : ""}`}
        aria-label={`Voir le point ${index + 1} : ${correction.original}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onPointerEnter={(event) => {
          if (event.pointerType !== "touch") show();
        }}
        onPointerLeave={(event) => leave(event.relatedTarget)}
        onFocus={show}
        onBlur={(event) => {
          if (!panel.current?.contains(event.relatedTarget as Node)) close();
        }}
        onClick={(event) => {
          pinned.current =
            event.detail === 0 ||
            (event.nativeEvent instanceof PointerEvent &&
              event.nativeEvent.pointerType === "touch");
          show();
          onSelect();
        }}
      >
        {correction.original}
        <sup>{index + 1}</sup>
      </button>
      {open &&
        createPortal(
          <div
            ref={panel}
            id={id}
            popover="manual"
            role="dialog"
            aria-label={`Correction ${index + 1}`}
            className={s.correctionPopover}
            onPointerLeave={(event) => leave(event.relatedTarget)}
            onBlur={(event) => {
              if (
                !event.currentTarget.contains(event.relatedTarget as Node) &&
                event.relatedTarget !== anchor.current
              )
                close();
            }}
          >
            <header className={s.correctionPopoverHeading}>
              <span>
                {optional ? <Lightbulb size={17} /> : <Check size={17} />}
                {optional
                  ? "Suggestion facultative"
                  : correction.kind === "error"
                    ? "Erreur à corriger"
                    : "Point à revoir"}{" "}
                · {index + 1}
              </span>
              <button
                type="button"
                aria-label="Fermer la correction"
                onClick={() => {
                  anchor.current?.focus();
                  close();
                }}
              >
                <X size={17} />
              </button>
            </header>
            <div className={s.correctionPopoverChange} lang="fr">
              <del>{correction.original}</del>
              <ArrowDown size={17} aria-hidden="true" />
              <ins>{correction.corrected}</ins>
            </div>
            <p className={s.correctionPopoverExplanation}>
              {correction.explanation}
            </p>
          </div>,
          anchor.current?.closest("dialog[open]") || document.body,
        )}
    </>
  );
}
