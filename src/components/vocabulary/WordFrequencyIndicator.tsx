// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import "./WordFrequency.css";
import { useEffect, useId, useRef, useState } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import ControlButton from "@/components/ui/ControlButton";
import { CloseIcon, iconSize } from "@/components/ui/icons";
import { frequencyLabel } from "@/lib/frequency";

type UsageFrequency = "very_common" | "common" | "occasional" | "rare";
const estimates: Record<UsageFrequency, { label: string; segments: number }> = {
  very_common: { label: "Très fréquent", segments: 4 },
  common: { label: "Courant", segments: 3 },
  occasional: { label: "Occasionnel", segments: 2 },
  rare: { label: "Rare", segments: 1 },
};

export default function WordFrequencyIndicator({
  rank,
  estimate,
  detailed = false,
}: {
  rank?: number;
  estimate?: UsageFrequency;
  detailed?: boolean;
}) {
  const popupId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const position = () => {
      if (!popup.current || !trigger.current) return;
      const rect = trigger.current.getBoundingClientRect(),
        box = popup.current.getBoundingClientRect();
      popup.current.style.left = `${Math.max(12, Math.min(rect.left, window.innerWidth - box.width - 12))}px`;
      popup.current.style.top = `${Math.max(12, Math.min(rect.bottom + 8, window.innerHeight - box.height - 12))}px`;
    };
    const scroll = (event: Event) => {
      if (!popup.current?.contains(event.target as Node)) position();
    };
    window.addEventListener("resize", position);
    document.addEventListener("scroll", scroll, true);
    return () => {
      window.removeEventListener("resize", position);
      document.removeEventListener("scroll", scroll, true);
    };
  }, [open]);
  const activeSegments = rank
    ? rank <= 500
      ? 4
      : rank <= 1500
        ? 3
        : rank <= 3000
          ? 2
          : 1
    : estimate
      ? estimates[estimate].segments
      : 0;
  const label = rank
    ? frequencyLabel(rank)
    : estimate
      ? estimates[estimate].label
      : frequencyLabel();
  const source = rank
    ? "Classement du catalogue de l’application"
    : estimate
      ? "Estimation lexicale de l’IA"
      : "Fréquence inconnue";
  if (detailed)
    return (
      <span className="word-frequency-detail">
        <SurfaceButton
          ref={trigger}
          aria-expanded={open}
          aria-controls={popupId}
          aria-haspopup="dialog"
          onClick={() => {
            const surface = popup.current;
            if (!surface || !trigger.current) return;
            if (surface.matches(":popover-open")) {
              surface.hidePopover();
              return;
            }
            surface.showPopover();
            const rect = trigger.current.getBoundingClientRect(),
              box = surface.getBoundingClientRect();
            surface.style.left = `${Math.max(12, Math.min(rect.left, window.innerWidth - box.width - 12))}px`;
            surface.style.top = `${Math.max(12, Math.min(rect.bottom + 8, window.innerHeight - box.height - 12))}px`;
          }}
          aria-label={`Fréquence d’usage : ${label}. Afficher les repères`}
        >
          <span className="word-frequency-scale" aria-hidden="true">
            {[1, 2, 3, 4].map((segment) => (
              <i key={segment} data-active={segment <= activeSegments} />
            ))}
          </span>
          <span className="word-frequency-detail-value">{label}</span>
        </SurfaceButton>
        <div
          ref={popup}
          id={popupId}
          popover="auto"
          role="dialog"
          aria-label="Fréquence d’usage"
          className="word-frequency-explanation"
          onToggle={(event) => setOpen(event.newState === "open")}
        >
          <ControlButton
            variant="icon"
            size="inline"
            className="word-frequency-close"
            aria-label="Fermer les repères de fréquence"
            tooltip="Fermer"
            onClick={() => popup.current?.hidePopover()}
          >
            <CloseIcon size={iconSize.sm} />
          </ControlButton>
          <span className="word-frequency-caption">Fréquence d’usage</span>
          <strong>{source}</strong>
          <p>
            {rank
              ? `Rang ${rank.toLocaleString("fr-FR")} dans le catalogue de fréquence de l’application. Un rang plus bas indique un mot plus fréquent dans cette source.`
              : estimate
                ? "Repère qualitatif estimé par l’IA, sans rang de corpus disponible."
                : "Aucune donnée disponible : la rareté n’est pas déduite de cette absence."}
          </p>
          <p>
            Échelle : peu fréquent → courant → fréquent → très fréquent. La
            fréquence dépend du contexte et ne mesure pas la difficulté.
          </p>
        </div>
      </span>
    );
  return (
    <span
      className={`word-frequency-indicator ${rank || estimate ? "is-ranked" : "is-unknown"}`}
      role="img"
      aria-label={`Fréquence d’usage : ${label}${estimate && !rank ? " (estimation IA)" : ""}`}
      title={`${source} : ${label}`}
    >
      <span className="word-frequency-bars" aria-hidden="true">
        {[1, 2, 3, 4].map((segment) => (
          <i
            key={segment}
            className={segment <= activeSegments ? "active" : ""}
          />
        ))}
      </span>
      <span className="word-frequency-label">{label}</span>
    </span>
  );
}
