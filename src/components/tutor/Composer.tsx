"use client";

import { forwardRef, type KeyboardEvent, type ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
import { SendIcon, iconSize } from "@/components/ui/icons";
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
  }
>(function Composer({ value, onChange, onSend, sending, disabled, waitingForConnection, attached }, ref) {
  const canSend = !disabled && !sending && !waitingForConnection && !!value.trim();
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (canSend) onSend(value);
  }
  return (
    <form
      className={s.composer}
      data-composer
      onSubmit={(event) => {
        event.preventDefault();
        if (canSend) onSend(value);
      }}
    >
      {attached}
      <div className={s.composerRow}>
        <textarea
          ref={ref}
          // Browsers without automatic sizing still grow with each line typed.
          rows={Math.min(6, value.split("\n").length)}
          className={s.input}
          aria-label="Votre message au tuteur"
          placeholder={disabled ? "Le tuteur a besoin d’une connexion" : "Écrivez au tuteur…"}
          disabled={disabled}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <ControlButton variant="icon" emphasis tooltip="Envoyer" type="submit" disabled={!canSend}>
          <SendIcon size={iconSize.md} />
        </ControlButton>
      </div>
    </form>
  );
});
export default Composer;
