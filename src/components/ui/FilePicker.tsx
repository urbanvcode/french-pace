// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useRef, type ReactNode } from "react";
import ControlButton from "./ControlButton";
import { AttachedChip } from "./Chip";
import { AudioFileIcon, iconSize } from "./icons";
import s from "./FilePicker.module.css";

/**
 * The one way to choose a file (12.18): a labelled pill that opens the system's picker, and the
 * chosen file as an attached chip with its own remove button. The native input is never shown.
 */
export default function FilePicker({
  file,
  onFile,
  accept,
  label,
  changeLabel,
  inputLabel,
  removeLabel = "Retirer le fichier",
  icon = <AudioFileIcon size={iconSize.md} />,
  size = "comfortable",
  disabled,
}: {
  file: File | null;
  onFile: (file: File | null) => void;
  accept?: string;
  /** The pill's words with no file, for example « Joindre un fichier audio ». */
  label: string;
  /** The pill's words once a file is chosen. */
  changeLabel?: string;
  /** The hidden input's name, for assistive technology and tests. */
  inputLabel?: string;
  removeLabel?: string;
  icon?: ReactNode;
  size?: "comfortable" | "row";
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className={s.picker}>
      <ControlButton size={size} icon={icon} disabled={disabled} onClick={() => input.current?.click()}>
        {file ? changeLabel || label : label}
      </ControlButton>
      {file && (
        <AttachedChip icon={icon} removeLabel={removeLabel} onRemove={() => onFile(null)}>
          {file.name} · {(file.size / 1024 / 1024).toFixed(1)} Mo
        </AttachedChip>
      )}
      <input
        ref={input}
        className={s.input}
        type="file"
        accept={accept}
        tabIndex={-1}
        aria-label={inputLabel || label}
        disabled={disabled}
        onChange={(event) => {
          onFile(event.target.files?.[0] || null);
          event.target.value = "";
        }}
      />
    </div>
  );
}
