"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import {
  CopyIcon,
  HintIcon,
  ListenIcon,
  RestartIcon,
} from "@/components/ui/icons";
import LiquidGlass from "@/components/ui/LiquidGlass";
import Slider from "@/components/ui/Slider";
import Toggle from "@/components/ui/Toggle";
import {
  FROST_DEFAULT,
  readFrost,
  readPageGlass,
  readWashStrength,
  saveFrost,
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
  const [washStrength, setWashStrength] = useState(WASH_STRENGTH_DEFAULT);
  useEffect(() => {
    setFrost(readFrost());
    setPageGlass(readPageGlass());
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
    <section className="panel settings-option-section" data-frost-setting>
      <div className={s.heading}>
        <div>
          <h3>{en ? "Glass" : "Verre"}</h3>
          <p className="small muted">
            {en
              ? "How frosted floating panels and menus look. Text stays readable at every setting."
              : "L’aspect dépoli des panneaux et des menus flottants. Le texte reste lisible à chaque réglage."}
          </p>
        </div>
        {frost !== FROST_DEFAULT && !lessGlass && (
          <ControlButton
            variant="icon"
            tooltip={en ? "Back to the default" : "Revenir au réglage par défaut"}
            onClick={() => change(FROST_DEFAULT)}
          >
            <RestartIcon size={16} />
          </ControlButton>
        )}
      </div>
      <div className={s.scene} aria-hidden="true">
        <div className={s.backdrop}>
          <span className={s.band} data-skill="listening" />
          <span className={s.band} data-skill="speaking" />
          <span className={s.band} data-skill="writing" />
          <span className={s.block} />
          <p className={s.copy}>
            La mairie teste depuis septembre une bibliothèque sans horaires : les
            habitants y entrent avec leur carte, empruntent seuls et laissent un
            mot s’ils ne trouvent pas un livre. Six mois plus tard, la
            fréquentation a doublé, surtout le soir.
          </p>
        </div>
        <div className={`material-frost ${s.panel}`}>
          <b>{en ? "Frosted panel" : "Panneau dépoli"}</b>
          <span>{en ? "Menus, dialogs and sidebars" : "Menus, dialogues et barres latérales"}</span>
        </div>
        <LiquidGlass className={s.capsule}>
          <ControlGroup bare>
            <ControlButton variant="icon" tooltip={en ? "Listen" : "Écouter"} tabIndex={-1}>
              <ListenIcon size={16} />
            </ControlButton>
            <ControlButton variant="icon" tooltip={en ? "Hint" : "Indice"} tabIndex={-1}>
              <HintIcon size={16} />
            </ControlButton>
            <ControlButton variant="icon" tooltip={en ? "Copy" : "Copier"} tabIndex={-1}>
              <CopyIcon size={16} />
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
        <p className="small muted">
          {en
            ? "Your device asks for less transparency, so glass stays solid."
            : "Votre appareil demande moins de transparence : le verre reste opaque."}
        </p>
      )}
      <Toggle
        className={s.pageGlass}
        checked={pageGlass}
        onChange={(event) => {
          setPageGlass(event.target.checked);
          savePageGlass(event.target.checked);
        }}
        label={en ? "Glass and colour wash" : "Verre et voile de couleur"}
        hint={
          en
            ? "Pages use clear glass panels over a soft wash of colour. Off: white cards on a plain background."
            : "Les pages en panneaux de verre clair sur un léger voile de couleur. Désactivé : des cartes blanches sur un fond uni."
        }
      />
      <Slider
        className={`${s.slider} ${s.washSlider}`}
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
    </section>
  );
}
