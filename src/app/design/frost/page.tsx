// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import ControlButton from "@/components/ui/ControlButton";
import { CloseIcon, CorrectIcon } from "@/components/ui/icons";
import SampleDashboard from "../_samples/SampleDashboard";
import s from "../_samples/samples.module.css";

/** Frost as it will look on a dialog and a menu, over a busy page. Follows the Réglages slider. */
export default function FrostSample() {
  return (
    <div className={s.frostStage}>
      <SampleDashboard />
      <div className={`material-frost ${s.frostDialog}`} data-frost-sample="dialog">
        <h2 className={s.sectionTitle} data-contrast-text="ink">
          Supprimer cette activité ?
        </h2>
        <p className={s.frostBody} data-contrast-text="ink">
          Vos réponses et votre score disparaîtront. Les mots que vous avez
          enregistrés restent dans votre vocabulaire.
        </p>
        <span className={s.frostNote} data-contrast-text="muted">
          Cette action ne peut pas être annulée.
        </span>
        <div className={s.actions}>
          <span className={s.spring} />
          <ControlButton variant="icon" tooltip="Annuler">
            <CloseIcon size={16} />
          </ControlButton>
          <ControlButton variant="icon" tooltip="Confirmer">
            <CorrectIcon size={16} />
          </ControlButton>
        </div>
      </div>
      <div className={`material-frost ${s.frostMenu}`} data-frost-sample="menu">
        <span data-contrast-text="ink">Renommer</span>
        <span data-contrast-text="ink">Dupliquer</span>
        <span data-contrast-text="muted">Déplacer vers…</span>
      </div>
    </div>
  );
}
