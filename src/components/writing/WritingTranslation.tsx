"use client";

import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Languages, X } from "lucide-react";
import TooltipButton from "@/components/ui/TooltipButton";
import s from "./WritingAssistance.module.css";

export default function WritingTranslation({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    if (!open || !panel.current || !anchor.current) return;
    const popup = panel.current;
    popup.showPopover();
    const position = () => {
      const rect = anchor.current!.getBoundingClientRect();
      const box = popup.getBoundingClientRect();
      popup.style.left = `${Math.max(12, Math.min(rect.right - box.width, innerWidth - box.width - 12))}px`;
      popup.style.top = `${Math.max(12, Math.min(rect.bottom + box.height + 8 <= innerHeight ? rect.bottom + 8 : rect.top - box.height - 8, innerHeight - box.height - 12))}px`;
    };
    position();
    const close = (event: PointerEvent) => {
      if (
        !popup.contains(event.target as Node) &&
        !anchor.current?.contains(event.target as Node)
      )
        setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        anchor.current?.focus({ preventScroll: true });
      }
    };
    const scroll = (event: Event) => {
      if (!(event.target instanceof Node) || !popup.contains(event.target))
        position();
    };
    const resize = position;
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", resize);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", resize);
    };
  }, [open]);
  return (
    <>
      <TooltipButton
        ref={anchor}
        className={className || s.aidTool}
        tooltip="Traduction anglaise"
        aria-label="Afficher la traduction anglaise"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
      >
        <Languages size={18} />
      </TooltipButton>
      {open &&
        createPortal(
          <div
            ref={panel}
            id={id}
            popover="manual"
            role="dialog"
            aria-label="Traduction anglaise"
            className={s.translationPopover}
          >
            <header>
              <strong>English translation</strong>
              <button
                type="button"
                aria-label="Fermer la traduction"
                onClick={() => {
                  setOpen(false);
                  anchor.current?.focus({ preventScroll: true });
                }}
              >
                <X size={17} />
              </button>
            </header>
            <div lang="en" className={s.translationBody}>
              {children}
            </div>
          </div>,
          anchor.current?.closest("dialog[open]") || document.body,
        )}
    </>
  );
}
