// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import ControlButton from "@/components/ui/ControlButton";
import { CloseIcon, iconSize } from "@/components/ui/icons";
import QuotedText from "@/components/ui/QuotedText";
import type { WordContextResult } from "@/lib/word-context-result";
import s from "./WordContextResultDialog.module.css";

export default function WordContextResultDialog({
  result,
  onClose,
}: {
  result: WordContextResult;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return createPortal(
    <dialog
      ref={dialog}
      className={`material-dialog ${s.dialog}`}
      aria-labelledby="saved-context-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className={s.content}>
        <header>
          <div>
            <span className="eyebrow">EXPLICATION ENREGISTRÉE</span>
            <h2 id="saved-context-title">Dans cette phrase</h2>
          </div>
          <ControlButton
            icon={<CloseIcon size={iconSize.md} aria-hidden />}
            onClick={onClose}
            aria-label="Fermer l’explication"
          >
            Fermer
          </ControlButton>
        </header>
        <p className={s.word}>{result.word}</p>
        <p className={s.sentence}>
          <QuotedText text={result.sentence} />
        </p>
        <h3>
          <QuotedText text={result.help.construction} />
        </h3>
        <p>
          <QuotedText text={result.help.role} />
        </p>
        <p lang="en">
          <QuotedText text={result.help.meaning} />
        </p>
        <p>
          <QuotedText text={result.help.explanation} />
        </p>
      </section>
    </dialog>,
    document.body,
  );
}
