// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ControlButton from "@/components/ui/ControlButton";
import { CloseIcon, iconSize } from "@/components/ui/icons";
import { wordDetailsSchema } from "@/lib/vocabulary";
import type { CollectionWord } from "./WordCard";

const WordCard = dynamic(() => import("./WordCard"));

/** Shared destination for card links, including links in the generation queue. */
export default function WordCardOverlay() {
  const [id, setId] = useState<string | null>(null);
  const [word, setWord] = useState<CollectionWord | null>(null);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const open = (event: Event) => {
      const next = (event as CustomEvent).detail?.id;
      if (typeof next === "string" && next) setId(next);
    };
    // Capture before Next's link handler so every saved-card link keeps its page.
    const click = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const anchor = (event.target as Element).closest<HTMLAnchorElement>(
        "a[href]",
      );
      if (
        !anchor ||
        anchor.target === "_blank" ||
        anchor.hasAttribute("download")
      )
        return;
      const url = new URL(anchor.href, location.href);
      const next = url.searchParams.get("open");
      if (
        url.origin !== location.origin ||
        url.pathname !== "/vocabulary" ||
        !next
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      setId(next);
    };
    window.addEventListener("frenchprep:open-word-card", open);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("frenchprep:open-word-card", open);
      document.removeEventListener("click", click, true);
    };
  }, []);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setWord(null);
    setError("");
    void (async () => {
      try {
        const response = await fetch(
          `/api/vocabulary/${encodeURIComponent(id)}`,
          { signal: controller.signal, cache: "no-store" },
        );
        if (!response.ok)
          throw new Error("Impossible d’ouvrir cette fiche. Réessayez.");
        const row = await response.json();
        let details = null;
        try {
          const parsed = wordDetailsSchema.safeParse(
            JSON.parse(row.detailsJson || "null"),
          );
          if (parsed.success) details = parsed.data;
        } catch {}
        if (!controller.signal.aborted)
          setWord({
            ...row,
            learned: Boolean(row.learnedAt) || row.status === "mastered",
            details,
          });
      } catch (cause) {
        if (!controller.signal.aborted) setError((cause as Error).message);
      }
    })();
    return () => controller.abort();
  }, [id]);
  useEffect(() => {
    const element = dialog.current;
    if (!id || !element) return;
    element.showModal();
    return () => element.close();
  }, [id]);
  if (!id) return null;
  return createPortal(
    <dialog
      ref={dialog}
      role="presentation"
      className="word-card-overlay-host"
      onCancel={(event) => {
        event.preventDefault();
        setId(null);
      }}
    >
      {word?.id === id ? (
        <WordCard
          key={id}
          word={word}
          modalOnly
          initialOpen
          onClose={() => setId(null)}
        />
      ) : (
        <div
          className="panel"
          role="dialog"
          aria-modal="true"
          aria-label="Ouvrir la fiche"
        >
          <p role={error ? "alert" : "status"}>
            {error || "Ouverture de la fiche…"}
          </p>
          <ControlButton icon={<CloseIcon size={iconSize.md} aria-hidden />} onClick={() => setId(null)}>
            Fermer
          </ControlButton>
        </div>
      )}
    </dialog>,
    document.body,
  );
}
