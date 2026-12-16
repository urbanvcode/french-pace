// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { forwardRef, useRef, type ClipboardEvent, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Surface from "@/components/ui/Surface";
import { ImageIcon, SendIcon, iconSize } from "@/components/ui/icons";
import s from "./TutorPage.module.css";

/** Enter sends, Shift+Enter starts a new line. While a reply is on its way the text can still be edited. */
const Composer = forwardRef<
  HTMLTextAreaElement,
  {
    value: string;
    onChange: (next: string) => void;
    onSend: (text: string) => void;
    sending: boolean;
    disabled: boolean;
    waitingForConnection: boolean;
    attached: ReactNode;
    /** Given only on a connection that accepts pictures: the control, paste and drop all need it. */
    onImage?: (file: File) => void;
    placeholder?: string;
    /** Beside the send button: how deep the reply goes. */
    tools?: ReactNode;
  }
>(function Composer({ value, onChange, onSend, sending, disabled, waitingForConnection, attached, onImage, placeholder, tools }, ref) {
  const picker = useRef<HTMLInputElement>(null);
  const canSend = !disabled && !sending && !waitingForConnection && !!value.trim();
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (canSend) onSend(value);
  }
  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const file = [...event.clipboardData.items].find((item) => item.type.startsWith("image/"))?.getAsFile();
    if (!file || !onImage) return;
    event.preventDefault();
    onImage(file);
  }
  function onDrop(event: DragEvent<HTMLFormElement>) {
    const file = event.dataTransfer.files[0];
    if (!file || !onImage) return;
    event.preventDefault();
    onImage(file);
  }
  return (
    <Surface
      as="form"
      material="surface"
      padding="none"
      className={s.composer}
      data-composer
      onDragOver={onImage ? (event) => event.preventDefault() : undefined}
      onDrop={onImage ? (onDrop as never) : undefined}
      onSubmit={(event) => {
        event.preventDefault();
        if (canSend) onSend(value);
      }}
    >
      {attached}
      <div className={s.composerRow}>
        {onImage && (
          <>
            <input
              ref={picker}
              type="file"
              accept="image/*"
              hidden
              data-image-input
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onImage(file);
                event.target.value = "";
              }}
            />
            <ControlButton
              variant="icon"
              size="comfortable"
              tooltip="Joindre une image"
              data-image-control
              disabled={disabled}
              onClick={() => picker.current?.click()}
            >
              <ImageIcon size={iconSize.md} />
            </ControlButton>
          </>
        )}
        <textarea
          ref={ref}
          // Browsers without automatic sizing still grow with each line typed.
          rows={Math.min(6, value.split("\n").length)}
          className={s.input}
          aria-label="Votre message au tuteur"
          placeholder={disabled ? "Le tuteur a besoin d’une connexion" : (placeholder ?? "Écrivez au tuteur…")}
          disabled={disabled}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
        />
        {tools}
        <ControlButton variant="icon" size="comfortable" emphasis tooltip="Envoyer" type="submit" disabled={!canSend}>
          <SendIcon size={iconSize.md} />
        </ControlButton>
      </div>
    </Surface>
  );
});
export default Composer;
