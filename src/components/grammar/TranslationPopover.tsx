"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Languages, X } from "lucide-react";

export default function TranslationPopover({
  children,
}: {
  children: ReactNode;
}) {
  const [position, setPosition] = useState<{
    left: number;
    top: number;
  } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!position) return;
    panel.current?.showPopover();
    if (panel.current && button.current) {
      const anchor = button.current.getBoundingClientRect();
      const height = panel.current.getBoundingClientRect().height;
      panel.current.style.top = `${anchor.bottom + height + 8 <= window.innerHeight ? anchor.bottom + 8 : Math.max(12, anchor.top - height - 8)}px`;
    }
    const close = (event: PointerEvent) => {
      if (
        !panel.current?.contains(event.target as Node) &&
        !button.current?.contains(event.target as Node)
      )
        setPosition(null);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setPosition(null);
        button.current?.focus();
      }
    };
    const reposition = () => setPosition(null);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", key);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [position]);
  return (
    <span className="grammar-translation-control">
      <button
        ref={button}
        type="button"
        className="grammar-translation-button app-tooltip-trigger"
        aria-label="Voir la traduction anglaise"
        data-tooltip="Voir la traduction"
        aria-expanded={!!position}
        aria-controls={position ? id : undefined}
        onClick={() => {
          if (position) return setPosition(null);
          const rect = button.current!.getBoundingClientRect();
          setPosition({
            left: Math.max(
              12,
              Math.min(rect.right - 340, window.innerWidth - 352),
            ),
            top:
              rect.bottom + 8 + 220 > window.innerHeight
                ? Math.max(12, rect.top - 228)
                : rect.bottom + 8,
          });
        }}
      >
        <Languages size={16} />
      </button>
      {position &&
        createPortal(
          <div
            ref={panel}
            id={id}
            role="dialog"
            popover="manual"
            aria-label="Traduction anglaise"
            className="grammar-translation-popover"
            style={position}
          >
            <div className="grammar-translation-popover-heading">
              <span>Traduction anglaise</span>
              <button
                type="button"
                aria-label="Fermer la traduction"
                onClick={() => {
                  setPosition(null);
                  button.current?.focus();
                }}
              >
                <X size={14} />
              </button>
            </div>
            <div lang="en">{children}</div>
          </div>,
          button.current?.closest("dialog[open]") || document.body,
        )}
    </span>
  );
}
