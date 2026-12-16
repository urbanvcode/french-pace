// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import {
  CopyIcon,
  HintIcon,
  ListenIcon,
  OptionsIcon,
} from "@/components/ui/icons";
import LiquidGlass from "@/components/ui/LiquidGlass";
import { skillColors } from "@/lib/skill-appearance";
import s from "../../_samples/samples.module.css";

const text =
  "Six mois plus tard, la fréquentation a doublé, surtout le soir. Les bibliothécaires, eux, n’ont pas disparu : ils consacrent désormais leurs journées aux ateliers de lecture et aux visites dans les écoles. La mairie teste depuis septembre une bibliothèque sans horaires : les habitants y entrent avec leur carte, empruntent seuls et laissent un mot s’ils ne trouvent pas un livre. Six mois plus tard, la fréquentation a doublé, surtout le soir.";

function Stage({ mode, title }: { mode: "auto" | "fallback"; title: string }) {
  return (
    <div className={s.compareCell} data-compare={mode}>
      <h2 className={s.sectionTitle}>{title}</h2>
      <div className={s.compareStage}>
        <div className={s.compareBars}>
          {Object.values(skillColors).map((colour) => (
            <span key={colour} style={{ background: colour }} />
          ))}
        </div>
        <p className={s.compareText}>{text}</p>
        <LiquidGlass mode={mode} className={s.compareLens}>
          <ControlGroup bare aria-label="Outils">
            <ControlButton variant="icon" tooltip="Écouter">
              <ListenIcon size={16} />
            </ControlButton>
            <ControlButton variant="icon" tooltip="Indice">
              <HintIcon size={16} />
            </ControlButton>
            <ControlButton variant="icon" tooltip="Copier">
              <CopyIcon size={16} />
            </ControlButton>
            <ControlButton variant="icon" tooltip="Options">
              <OptionsIcon size={16} />
            </ControlButton>
          </ControlGroup>
        </LiquidGlass>
        <LiquidGlass mode={mode} className={s.compareSquare} aria-hidden="true" />
      </div>
    </div>
  );
}

export default function GlassCompare() {
  return (
    <div className={s.compareGrid}>
      {/* A demonstration only: on real screens, bending never sits over reading text. */}
      <Stage mode="auto" title="Chromium : le fond se courbe sur les bords" />
      <Stage mode="fallback" title="Autres navigateurs : flou et reflet" />
    </div>
  );
}
