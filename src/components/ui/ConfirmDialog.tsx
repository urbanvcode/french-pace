"use client";
import QuotedText from "@/components/ui/QuotedText";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Check, X } from "lucide-react";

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
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!request) return;
    cancelRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [request]);

  if (!request || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="app-confirm-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onResolve(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onResolve(false);
        }
      }}
    >
      <section
        className={`app-confirm-dialog ${request.destructive ? "is-destructive" : ""}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="app-confirm-title"
        aria-describedby="app-confirm-message"
      >
        <div className="app-confirm-icon" aria-hidden="true">
          {request.destructive ? (
            <AlertTriangle size={21} />
          ) : (
            <Check size={21} />
          )}
        </div>
        <span className="eyebrow">CONFIRMATION</span>
        <h2 id="app-confirm-title">
          <QuotedText text={request.title} />
        </h2>
        <p id="app-confirm-message">
          <QuotedText text={request.message} />
        </p>
        <div className="app-confirm-actions">
          <button
            ref={cancelRef}
            type="button"
            className="app-confirm-cancel"
            onClick={() => onResolve(false)}
          >
            <X size={15} /> {request.cancelLabel || "Annuler"}
          </button>
          <button
            type="button"
            className="app-confirm-accept"
            onClick={() => onResolve(true)}
          >
            {request.destructive && <AlertTriangle size={15} />}
            {request.confirmLabel || "Confirmer"}
          </button>
        </div>
      </section>
    </div>,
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
