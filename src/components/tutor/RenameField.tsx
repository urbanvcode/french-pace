// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import TextField from "@/components/ui/TextField";
import { CloseIcon, CorrectIcon, iconSize } from "@/components/ui/icons";
import s from "./TutorPage.module.css";

/** A conversation's name, edited in place: Enter or the tick saves, Escape or the cross leaves it. */
export default function RenameField({
  title,
  onSave,
  onClose,
}: {
  title: string;
  onSave: (title: string) => Promise<boolean> | boolean;
  onClose: () => void;
}) {
  const [value, setValue] = useState(title);
  const [saving, setSaving] = useState(false);
  const clean = value.replace(/\s+/gu, " ").trim();
  const save = async () => {
    if (!clean || clean === title) return onClose();
    setSaving(true);
    const done = await onSave(clean.slice(0, 120));
    setSaving(false);
    if (done) onClose();
  };
  return (
    <form
      className={s.rename}
      data-rename
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <TextField
        autoFocus
        onFocus={(event) => event.currentTarget.select()}
        label={<span className="visually-hidden-text">Nom de la conversation</span>}
        value={value}
        maxLength={120}
        disabled={saving}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          // The docked panel closes on Escape: here it only leaves the name as it was.
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }}
        className={s.renameField}
      />
      <ControlButton variant="icon" size="comfortable" tooltip="Enregistrer le nom" type="submit" disabled={saving || !clean}>
        <CorrectIcon size={iconSize.md} />
      </ControlButton>
      <ControlButton variant="icon" size="comfortable" tooltip="Annuler" onClick={onClose}>
        <CloseIcon size={iconSize.md} />
      </ControlButton>
    </form>
  );
}
