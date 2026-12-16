// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpen, Languages } from "lucide-react";
import { CloseIcon } from "@/components/ui/icons";
import TooltipButton from "@/components/ui/TooltipButton";
import s from "./ActivityResourcePreview.module.css";

export default function ActivityResourcePreview({
  href,
  title,
  skill,
  onClose,
}: {
  href: string;
  title: string;
  skill: "grammar" | "vocabulary";
  onClose: () => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  function prepareFrame() {
    setLoading(false);
    try {
      const doc = frame.current?.contentDocument;
      if (!doc || doc.getElementById("activity-resource-preview-style")) return;
      const style = doc.createElement("style");
      style.id = "activity-resource-preview-style";
      style.textContent = `
        .app-menu, .compact-menu, .topbar, .footer, [data-tutor-launcher], [data-tutor-dock], .selection-tutor-action,
        a[href="/grammar#lecons-enregistrees"] { display: none !important; }
        .main { margin: 0 !important; min-height: 100vh !important; padding: 0 !important; }
        .page { max-width: 1440px !important; padding: 30px 40px !important; }
        html { scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--green) 48%, var(--line)) transparent; scroll-behavior: smooth; }
        html::-webkit-scrollbar { width: 10px; }
        html::-webkit-scrollbar-track { background: transparent; }
        html::-webkit-scrollbar-thumb { border: 3px solid transparent; border-radius: 999px; background: color-mix(in srgb, var(--green) 48%, var(--line)); background-clip: padding-box; }
        html::-webkit-scrollbar-thumb:hover { background: color-mix(in srgb, var(--green) 68%, var(--line)); background-clip: padding-box; }
        html::-webkit-scrollbar-button { display: none; width: 0; height: 0; }
        @media (max-width: 700px) { .page { padding: 20px 18px !important; } }
      `;
      doc.head.append(style);
    } catch {
      // The embedded preview stays usable if the browser blocks frame styling.
    }
  }

  return (
    <div
      className={s.backdrop}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className={s.dialog}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header className={s.header}>
          <div className={s.heading}>
            {skill === "grammar" ? <BookOpen size={16} /> : <Languages size={16} />}
            <span>{skill === "grammar" ? "Leçon de grammaire" : "Série de vocabulaire"}</span>
          </div>
          <TooltipButton
            className={s.close}
            tooltip="Fermer et revenir à l’activité"
            aria-label="Fermer et revenir à l’activité"
            onClick={onClose}
          >
            <CloseIcon size={19} />
          </TooltipButton>
        </header>
        <div className={s.content}>
          {loading && <div className={s.loading}>Chargement du support…</div>}
          <iframe
            ref={frame}
            key={href}
            title={title}
            src={href}
            onLoad={prepareFrame}
          />
        </div>
      </section>
    </div>
  );
}
