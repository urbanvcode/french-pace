// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Popover from "@/components/ui/Popover";
import { TranslateIcon, iconSize } from "@/components/ui/icons";
import s from "./TranslationPopover.module.css";

/**
 * « Voir la traduction » beside a French sentence: the shared round inline icon tool, opening the
 * shared frost popup with the English (12 Nov: it was an old white box and a legacy button).
 * The wrapper keeps its old class so the pages that place it (absolute corners) still do.
 */
export default function TranslationPopover({ children }: { children: ReactNode }) {
  return (
    <span className="grammar-translation-control">
      <Popover
        label="Traduction anglaise"
        trigger={(trigger) => (
          <ControlButton
            variant="icon"
            size="inline"
            tooltip="Voir la traduction"
            aria-label="Voir la traduction anglaise"
            {...trigger}
          >
            <TranslateIcon size={iconSize.sm} />
          </ControlButton>
        )}
      >
        <div lang="en" className={s.text}>
          {children}
        </div>
      </Popover>
    </span>
  );
}
