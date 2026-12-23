// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { forwardRef, useRef, type ClipboardEvent, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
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
    /** Under the field: how deep the reply goes. */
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
  const taking = onImage ? { onDragOver: (event: DragEvent<HTMLFormElement>) => event.preventDefault(), onDrop } : {};
  return (
    <form
      className={s.composer}
      data-composer
      {...taking}
      onSubmit={(event) => {
        event.preventDefault();
        if (canSend) onSend(value);
      }}
    >
      {/* A press anywhere in the field writes. */}
      <label className={s.field} data-off={disabled || undefined}>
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
        <ControlButton variant="icon" size="row" tooltip="Envoyer" type="submit" className={s.send} disabled={!canSend}>
          <SendIcon size={iconSize.lg} aria-hidden="true" />
        </ControlButton>
      </label>
      {/* What goes with the message, on a line of its own. */}
      <div className={s.setup}>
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
            <ControlButton variant="icon" size="comfortable" className={s.setting} tooltip="Joindre une image" data-image-control disabled={disabled} onClick={() => picker.current?.click()}>
              <ImageIcon size={iconSize.md} aria-hidden="true" />
            </ControlButton>
          </>
        )}
        {tools}
        {attached}
      </div>
    </form>
  );
});
export default Composer;
