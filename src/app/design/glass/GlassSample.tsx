// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { SkipForward } from "lucide-react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import {
  AiIcon,
  CopyIcon,
  HistoryIcon,
  ListenIcon,
  OptionsIcon,
  PlayIcon,
  RefreshIcon,
} from "@/components/ui/icons";
import LiquidGlass from "@/components/ui/LiquidGlass";
import SampleDashboard from "../_samples/SampleDashboard";
import s from "../_samples/samples.module.css";

/**
 * "auto" follows the rule: pieces over reading text keep blur and rim, and only the piece over the
 * photo bends. "stress" bends everything, floating over everything, to measure the hardest case.
 * "none" is the solid baseline for the speed test.
 */
export type GlassMode = "auto" | "fallback" | "none" | "stress";

function Piece({
  mode,
  className,
  carriesText,
  overReading,
  children,
}: {
  mode: GlassMode;
  className: string;
  carriesText?: boolean;
  overReading?: boolean;
  children: React.ReactNode;
}) {
  if (mode === "none")
    return <div className={`${s.solid} ${className}`}>{children}</div>;
  return (
    <LiquidGlass
      mode={mode === "fallback" ? "fallback" : "auto"}
      className={className}
      carriesText={carriesText}
      overReading={mode === "auto" && overReading}
    >
      {children}
    </LiquidGlass>
  );
}

export default function GlassSample({ mode }: { mode: GlassMode }) {
  const tools = (
    <Piece
      mode={mode}
      className={mode === "auto" || mode === "fallback" ? s.heroTools : s.floatTop}
    >
      <ControlGroup bare aria-label="Outils">
        <ControlButton variant="icon" tooltip="Actualiser">
          <RefreshIcon size={16} />
        </ControlButton>
        <ControlButton variant="icon" tooltip="Historique">
          <HistoryIcon size={16} />
        </ControlButton>
        <ControlButton variant="icon" tooltip="Options">
          <OptionsIcon size={16} />
        </ControlButton>
      </ControlGroup>
    </Piece>
  );
  return (
    <>
      <SampleDashboard
        onPhoto={mode === "auto" || mode === "fallback" ? tools : undefined}
        selection={
          <Piece mode={mode} className={s.floatSelection} overReading>
            <ControlGroup bare aria-label="Actions sur la sélection">
              <ControlButton variant="icon" tooltip="Écouter">
                <ListenIcon size={16} />
              </ControlButton>
              <ControlButton variant="icon" tooltip="Copier">
                <CopyIcon size={16} />
              </ControlButton>
              <ControlButton variant="icon" tooltip="Expliquer avec l’IA">
                <AiIcon size={16} />
              </ControlButton>
            </ControlGroup>
          </Piece>
        }
      />
      {mode !== "auto" && mode !== "fallback" && tools}
      <Piece mode={mode} className={s.floatPill} carriesText overReading>
        <ControlButton
          variant="primary"
          size="comfortable"
          aria-label="Lire"
          icon={<PlayIcon size={17} />}
        />
        <span className={s.pillText}>
          <span className={s.pillTitle}>Le journal de 8 heures</span>
          <span className={s.pillNote}>2:14 sur 12:30</span>
        </span>
        <ControlGroup bare aria-label="Lecture">
          <ControlButton variant="icon" tooltip="Vitesse">
            <OptionsIcon size={16} />
          </ControlButton>
          <ControlButton variant="icon" tooltip="Suivant">
            <SkipForward size={16} />
          </ControlButton>
        </ControlGroup>
      </Piece>
    </>
  );
}
