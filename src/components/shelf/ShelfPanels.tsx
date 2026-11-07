"use client";

import ControlButton from "@/components/ui/ControlButton";
import { CloseIcon, iconSize } from "@/components/ui/icons";
import { ShelfMark } from "@/components/ui/GlassMarks";
import s from "./ShelfButtons.module.css";

export function PanelHead({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <header className={s.head}>
      <h2 className={s.title}>{title}</h2>
      <ControlButton variant="icon" tooltip="Fermer" onClick={onClose}>
        <CloseIcon size={iconSize.sm} />
      </ControlButton>
    </header>
  );
}

/** Ready for partners and the community after 2.0. No fake conversations until then. */
export function LaterPanel({ onClose }: { onClose: () => void }) {
  return (
    <>
      <PanelHead title="Messages" onClose={onClose} />
      <div className={s.later} data-messages-later>
        <ShelfMark kind="mail" />
        <p className={s.laterWords}>Bientôt : échanger avec d’autres apprenants et des enseignants.</p>
      </div>
    </>
  );
}
