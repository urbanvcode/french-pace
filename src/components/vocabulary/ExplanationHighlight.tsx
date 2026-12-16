// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookOpen } from "lucide-react";
import ControlButton from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { CloseIcon, iconSize } from "@/components/ui/icons";
import s from "./ExplanationHighlight.module.css";
export default function ExplanationHighlight({
  word,
  explanation,
  kind,
  onDictionary,
}: {
  word: string;
  explanation: string;
  kind: "connector" | "word";
  onDictionary: (anchor: HTMLButtonElement) => void;
}) {
  const id = useId(),
    anchor = useRef<HTMLButtonElement>(null),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [position, setPosition] = useState<{
      left: number;
      top: number;
    } | null>(null),
    [portal, setPortal] = useState<HTMLElement | null>(null);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
  };
  const hide = () => {
    clear();
    setPosition(null);
  };
  function show() {
    clear();
    const node = anchor.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const width = Math.min(340, window.innerWidth - 24);
    setPortal(node.closest("dialog") || document.body);
    setPosition({
      left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
      top:
        rect.bottom + 220 > window.innerHeight
          ? Math.max(12, rect.top - 210)
          : rect.bottom + 10,
    });
  }
  function leave() {
    clear();
    timer.current = setTimeout(() => setPosition(null), 180);
  }
  useEffect(() => {
    const dismiss = () => setPosition(null);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      clear();
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, []);
  return (
    <>
      <SurfaceButton
        ref={anchor}
        className={`${s.highlight} ${kind === "connector" ? s.connector : s.word}`}
        aria-haspopup="dialog"
        aria-expanded={Boolean(position)}
        aria-controls={position ? id : undefined}
        onMouseEnter={show}
        onMouseLeave={leave}
        onFocus={show}
        onBlur={(event) => {
          if (
            !(event.relatedTarget instanceof Element) ||
            !event.relatedTarget.closest(`[id="${id}"]`)
          )
            leave();
        }}
        onClick={show}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            hide();
          }
        }}
      >
        {word}
      </SurfaceButton>
      {position &&
        portal &&
        createPortal(
          <div
            id={id}
            role="dialog"
            aria-label={`Pourquoi utiliser « ${word} »`}
            className={s.card}
            style={position}
            onMouseEnter={clear}
            onMouseLeave={leave}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) leave();
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                anchor.current?.focus();
                hide();
              }
            }}
          >
            <div className={s.heading}>
              <span>
                {kind === "connector"
                  ? "Connecteur · son rôle"
                  : "Mot utile · pourquoi ce choix"}
              </span>
              <ControlButton
                variant="icon"
                tooltip="Fermer l’explication"
                onClick={() => {
                  anchor.current?.focus();
                  hide();
                }}
              >
                <CloseIcon size={iconSize.md} aria-hidden />
              </ControlButton>
            </div>
            <strong lang="fr">{word}</strong>
            <p>
              {explanation ||
                "Explorez ce mot dans le dictionnaire pour en savoir plus."}
            </p>
            <SurfaceButton
              className={s.dictionary}
              onClick={(event) => {
                event.preventDefault();
                onDictionary(anchor.current!);
                hide();
              }}
            >
              <BookOpen size={16} /> Ouvrir le dictionnaire
            </SurfaceButton>
          </div>,
          portal,
        )}
    </>
  );
}
