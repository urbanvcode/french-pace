// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import ControlButton from "@/components/ui/ControlButton";
import { CorrectIcon, DepthDetailedIcon, DepthFastIcon, DepthNormalIcon, iconSize } from "@/components/ui/icons";
import Popover, { MenuItem } from "@/components/ui/Popover";
import type { TutorDepth } from "@/lib/tutor/prompt";
import s from "./TutorPage.module.css";

const DEPTHS: Record<TutorDepth, { name: string; detail: string; icon: typeof DepthFastIcon }> = {
  fast: { name: "Rapide", detail: "L’essentiel, en quelques lignes", icon: DepthFastIcon },
  normal: { name: "Normal", detail: "Une réponse et ce qui aide", icon: DepthNormalIcon },
  detailed: { name: "Détaillé", detail: "La règle complète, des exemples, les pièges", icon: DepthDetailedIcon },
};

/** How deep the tutor answers, by the writing box, as a chat app's model picker. Kept in the browser. */
export default function DepthControl({ depth, onDepth }: { depth: TutorDepth; onDepth: (next: TutorDepth) => void }) {
  const current = DEPTHS[depth];
  const Icon = current.icon;
  return (
    <Popover
      label="Longueur des réponses"
      kind="menu"
      align="end"
      trigger={(props) => (
        <ControlButton
          {...props}
          variant="quiet"
          size="comfortable"
          icon={<Icon size={iconSize.md} />}
          className={s.depthButton}
          aria-label={`Réponses : ${current.name}`}
          data-depth-control={depth}
        >
          {current.name}
        </ControlButton>
      )}
    >
      {(close) => (
        <div className={s.depthMenu}>
          {(Object.keys(DEPTHS) as TutorDepth[]).map((id) => {
            const { name, detail, icon: ItemIcon } = DEPTHS[id];
            return (
              <MenuItem
                key={id}
                icon={<ItemIcon size={iconSize.md} />}
                aria-current={id === depth || undefined}
                data-depth={id}
                onClick={() => {
                  onDepth(id);
                  close();
                }}
              >
                <span className={s.depthName}>
                  {name}
                  {id === depth && <CorrectIcon size={iconSize.sm} className={s.mutedIcon} />}
                </span>
                <span className={s.depthDetail}>{detail}</span>
              </MenuItem>
            );
          })}
        </div>
      )}
    </Popover>
  );
}
