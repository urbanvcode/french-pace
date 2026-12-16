// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useRef, useState } from "react";
import QuotedText from "@/components/ui/QuotedText";
import { Confirmation } from "./Dialog";
import { AskIcon, DeleteIcon } from "./icons";

export type ConfirmDialogRequest = {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  /** The name of the cancel and confirm pair, for a screen in another language. */
  choiceLabel?: string;
};

/**
 * Asks one question and resolves with the answer: `if (await confirm({ ... }))`. It is the shared
 * `Confirmation` (circular X and check, focus on cancel); render `confirmDialog` once in the page.
 */
export function useConfirmDialog() {
  const [request, setRequest] = useState<ConfirmDialogRequest | null>(null);
  const [open, setOpen] = useState(false);
  const resolver = useRef<((confirmed: boolean) => void) | null>(null);

  const confirm = useCallback((nextRequest: ConfirmDialogRequest) => {
    return new Promise<boolean>((resolve) => {
      resolver.current?.(false);
      resolver.current = resolve;
      setRequest(nextRequest);
      setOpen(true);
    });
  }, []);

  const resolve = useCallback((confirmed: boolean) => {
    resolver.current?.(confirmed);
    resolver.current = null;
    // The request stays set so the dialog can play its exit with its text.
    setOpen(false);
  }, []);

  return {
    confirm,
    confirmDialog: request ? (
      <Confirmation
        open={open}
        onCancel={() => resolve(false)}
        onConfirm={() => resolve(true)}
        title={<QuotedText text={request.title} />}
        description={<QuotedText text={request.message} />}
        icon={request.destructive ? <DeleteIcon size={26} /> : <AskIcon size={26} />}
        cancelLabel={request.cancelLabel}
        confirmLabel={request.confirmLabel}
        destructive={request.destructive}
        choiceLabel={request.choiceLabel}
      />
    ) : null,
  };
}
