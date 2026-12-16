// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import {
  CopyIcon,
  HintIcon,
  ListenIcon,
  RestartIcon,
  ScreenIcon,
  iconSize,
} from "@/components/ui/icons";
import SettingsPanel, { SettingNote } from "@/components/ui/SettingsPanel";
import LiquidGlass from "@/components/ui/LiquidGlass";
import Slider from "@/components/ui/Slider";
import Toggle from "@/components/ui/Toggle";
import {
  FROST_DEFAULT,
  readFrost,
  readLiquidBend,
  readPageGlass,
  readWashStrength,
  saveFrost,
  saveLiquidBend,
  savePageGlass,
  saveWashStrength,
  WASH_STRENGTH_DEFAULT,
} from "@/lib/frost";
import s from "./FrostSetting.module.css";

const LESS_GLASS = "(prefers-reduced-transparency: reduce)";

function subscribeLessGlass(onChange: () => void) {
  const media = matchMedia(LESS_GLASS);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/** The frost slider and its preview. Every glass surface in the app follows --frost live. */
export default function FrostSetting({ en }: { en: boolean }) {
  const [frost, setFrost] = useState(FROST_DEFAULT);
  const [pageGlass, setPageGlass] = useState(true);
  const [liquidBend, setLiquidBend] = useState(true);
  const [washStrength, setWashStrength] = useState(WASH_STRENGTH_DEFAULT);
  useEffect(() => {
    setFrost(readFrost());
    setPageGlass(readPageGlass());
    setLiquidBend(readLiquidBend());
    setWashStrength(readWashStrength());
  }, []);
  const lessGlass = useSyncExternalStore(
    subscribeLessGlass,
    () => matchMedia(LESS_GLASS).matches,
    () => false,
  );
  const change = (next: number) => {
    setFrost(next);
    saveFrost(next);
  };
  return (
    <SettingsPanel
      icon={<ScreenIcon size={iconSize.md} />}
      title={en ? "Glass and colour" : "Verre et couleur"}
      meta={
        en
          ? "How frosted panels and menus look. Text stays readable."
          : "L’aspect dépoli des panneaux et des menus. Le texte reste lisible."
      }
      actions={
        frost !== FROST_DEFAULT && !lessGlass ? (
          <ControlButton
            variant="icon"
            tooltip={en ? "Back to the default" : "Revenir au réglage par défaut"}
            onClick={() => change(FROST_DEFAULT)}
          >
            <RestartIcon size={iconSize.md} />
          </ControlButton>
        ) : undefined
      }
      data-frost-setting
    >
      <div className={s.scene} aria-hidden="true">
        <div className={s.backdrop}>
          <span className={s.band} data-skill="listening" />
          <span className={s.band} data-skill="speaking" />
          <span className={s.band} data-skill="writing" />
          <span className={s.block} />
          <span className={s.copy} lang="fr">
            La mairie teste depuis septembre une bibliothèque sans horaires : les
            habitants y entrent avec leur carte, empruntent seuls et laissent un
            mot s’ils ne trouvent pas un livre. Six mois plus tard, la
            fréquentation a doublé, surtout le soir.
          </span>
        </div>
        <div className={`material-frost ${s.panel}`}>
          <span className={s.panelTitle}>{en ? "Frosted panel" : "Panneau dépoli"}</span>
          <span>{en ? "Menus, dialogs and sidebars" : "Menus, dialogues et barres latérales"}</span>
        </div>
        <LiquidGlass className={s.capsule}>
          <ControlGroup bare>
            <ControlButton variant="icon" tooltip={en ? "Listen" : "Écouter"} tabIndex={-1}>
              <ListenIcon size={iconSize.md} />
            </ControlButton>
            <ControlButton variant="icon" tooltip={en ? "Hint" : "Indice"} tabIndex={-1}>
              <HintIcon size={iconSize.md} />
            </ControlButton>
            <ControlButton variant="icon" tooltip={en ? "Copy" : "Copier"} tabIndex={-1}>
              <CopyIcon size={iconSize.md} />
            </ControlButton>
          </ControlGroup>
        </LiquidGlass>
      </div>
      <Slider
        className={s.slider}
        label={en ? "Frost" : "Dépoli"}
        value={frost}
        onChange={change}
        disabled={lessGlass}
        startLabel={en ? "Clear" : "Clair"}
        endLabel={en ? "Frosted" : "Dépoli"}
        valueLabel={`${Math.round(frost * 100)} %`}
      />
      {lessGlass && (
        <SettingNote>
          {en
            ? "Your device asks for less transparency, so glass stays solid."
            : "Votre appareil demande moins de transparence : le verre reste opaque."}
        </SettingNote>
      )}
      <Toggle
        layout="row"
        checked={pageGlass}
        onChange={(event) => {
          setPageGlass(event.target.checked);
          savePageGlass(event.target.checked);
        }}
        label={en ? "Glass and colour wash" : "Verre et voile de couleur"}
        hint={
          en
            ? "Glass panels over a soft colour wash. Off: white cards."
            : "Des panneaux de verre sur un léger voile de couleur. Désactivé : des cartes blanches."
        }
      />
      <Slider
        className={s.slider}
        label={en ? "Colour wash" : "Voile de couleur"}
        value={washStrength}
        onChange={(next) => {
          setWashStrength(next);
          saveWashStrength(next);
        }}
        disabled={!pageGlass || lessGlass}
        startLabel={en ? "None" : "Aucun"}
        endLabel={en ? "Full" : "Plein"}
        valueLabel={`${Math.round(washStrength * 100)} %`}
      />
      <Toggle
        layout="row"
        checked={liquidBend}
        disabled={lessGlass}
        onChange={(event) => {
          setLiquidBend(event.target.checked);
          saveLiquidBend(event.target.checked);
        }}
        data-liquid-bend-setting
        label={en ? "Glass that bends the background" : "Verre qui courbe le fond"}
        hint={
          en
            ? "The menu’s circle and the bottom row bend the page at their edges, never over text."
            : "Le cercle du menu et la rangée du bas courbent la page sur leurs bords, jamais sur du texte."
        }
      />
    </SettingsPanel>
  );
}
