"use client";
import QuotedText from "@/components/ui/QuotedText";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ShieldQuestion, Sparkle, Trash2, X } from "lucide-react";
import ControlButton, { ControlGroup } from "./ControlButton";
import s from "./ConfirmDialog.module.css";

export type ConfirmDialogRequest = {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
};

function ConfirmDialog({
  request,
  onResolve,
}: {
  request: ConfirmDialogRequest | null;
  onResolve: (confirmed: boolean) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const closingRef = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [closing, setClosing] = useState(false);
  const titleId = useId();
  const messageId = useId();

  useEffect(() => {
    if (!request) return;
    const element = dialogRef.current;
    const opener = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    closingRef.current = false;
    setClosing(false);
    document.body.style.overflow = "hidden";
    element?.showModal();
    cancelRef.current?.focus({ preventScroll: true });
    return () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
      element?.close();
      document.body.style.overflow = previousOverflow;
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, [request]);

  const settle = useCallback(
    (confirmed: boolean) => {
      if (closingRef.current) return;
      closingRef.current = true;
      setClosing(true);
      const reduceMotion =
        window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        document.documentElement.dataset.reducedMotion === "true";
      closeTimer.current = setTimeout(
        () => onResolve(confirmed),
        reduceMotion ? 0 : 170,
      );
    },
    [onResolve],
  );

  if (!request || typeof document === "undefined") return null;

  return createPortal(
    <dialog
      ref={dialogRef}
      className={`app-confirm-backdrop ${s.dialog}`}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={messageId}
      aria-busy={closing}
      data-destructive={request.destructive || undefined}
      data-closing={closing || undefined}
      onCancel={(event) => {
        event.preventDefault();
        settle(false);
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        )
          settle(false);
      }}
    >
      <div className={s.graphic} aria-hidden="true">
        <span className={s.halo} />
        <span className={s.medallion}>
          {request.destructive ? (
            <Trash2 size={29} strokeWidth={1.45} />
          ) : (
            <ShieldQuestion size={30} strokeWidth={1.45} />
          )}
        </span>
        <span className={s.glint}>
          <Sparkle size={12} strokeWidth={1.5} />
        </span>
      </div>
      <div className={s.copy}>
        <h2 id={titleId}>
          <QuotedText text={request.title} />
        </h2>
        <p id={messageId}>
          <QuotedText text={request.message} />
        </p>
      </div>
      <ControlGroup className={s.actions} aria-label="Confirmer votre choix">
        <ControlButton
          ref={cancelRef}
          variant="icon"
          tooltip={request.cancelLabel || "Annuler"}
          className={`${s.action} ${s.cancel}`}
          disabled={closing}
          onClick={() => settle(false)}
        >
          <X size={21} />
        </ControlButton>
        <ControlButton
          variant="icon"
          tooltip={request.confirmLabel || "Confirmer"}
          className={`${s.action} ${s.accept}`}
          disabled={closing}
          onClick={() => settle(true)}
        >
          <Check size={22} />
        </ControlButton>
      </ControlGroup>
    </dialog>,
    document.body,
  );
}

export function useConfirmDialog() {
  const [request, setRequest] = useState<ConfirmDialogRequest | null>(null);
  const resolver = useRef<((confirmed: boolean) => void) | null>(null);

  const confirm = useCallback((nextRequest: ConfirmDialogRequest) => {
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
      setRequest(nextRequest);
    });
  }, []);

  const resolve = useCallback((confirmed: boolean) => {
    resolver.current?.(confirmed);
    resolver.current = null;
    setRequest(null);
  }, []);

  return {
    confirm,
    confirmDialog: <ConfirmDialog request={request} onResolve={resolve} />,
  };
}
