// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { type ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Popover from "@/components/ui/Popover";
import { CloseIcon, TranslateIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import a from "./WritingAids.module.css";

/**
 * The English translation of a brief, a model text or a reading passage, in the shared Popover
 * (12.5). The trigger is a round icon button; `inGroup` when it sits in a ControlGroup capsule.
 */
export default function WritingTranslation({
  children,
  className = "",
  inGroup = false,
}: {
  children: ReactNode;
  className?: string;
  inGroup?: boolean;
}) {
  return (
    <Popover
      label="Traduction anglaise"
      className={a.translation}
      trigger={(props) => (
        <ControlButton
          {...props}
          variant="icon"
          size={inGroup ? "default" : "row"}
          className={className}
          tooltip="Traduction anglaise"
          aria-label="Afficher la traduction anglaise"
        >
          <TranslateIcon size={iconSize.md} />
        </ControlButton>
      )}
    >
      {(close) => (
        <>
          <header className={a.translationHead}>
            <strong className={t.label}>English translation</strong>
            <ControlButton
              variant="icon"
              size="row"
              tooltip="Fermer la traduction"
              aria-label="Fermer la traduction"
              onClick={() => close()}
            >
              <CloseIcon size={iconSize.md} />
            </ControlButton>
          </header>
          <div lang="en" className={`${t.body} ${a.translationBody}`}>
            {children}
          </div>
        </>
      )}
    </Popover>
  );
}
