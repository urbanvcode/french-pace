// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AttachedChip } from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import {
  EditIcon,
  ExpressionIcon,
  ImageIcon,
  QuestionsIcon,
  RestartIcon,
  SavedWordIcon,
  ScreenIcon,
  TodayIcon,
  WarningIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
import Popover from "@/components/ui/Popover";
import TooltipButton from "@/components/ui/TooltipButton";
import { fetchTutorContext, type AttachedItem } from "@/lib/tutor/client";
import type { ContextPack } from "@/lib/tutor/context";
import s from "./TutorPage.module.css";

const icons: Record<string, typeof TodayIcon> = {
  plan: TodayIcon,
  mistakes: WarningIcon,
  words: SavedWordIcon,
  writing: EditIcon,
  screen: ScreenIcon,
  image: ImageIcon,
  selection: ExpressionIcon,
  "lesson-sentence": ExpressionIcon,
  word: WordIcon,
  "quiz-question": QuestionsIcon,
  activity: QuestionsIcon,
};

export function useAttachedContext(provider: string, enabled: boolean) {
  const [items, setItems] = useState<AttachedItem[]>([]);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [imagesAccepted, setImagesAccepted] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    fetchTutorContext(provider)
      .then((next) => {
        if (!live) return;
        setItems(next.attached);
        setImagesAccepted(next.imagesAccepted);
      })
      .catch(() => {
        // No chips: the server still reads what it can with each message.
      });
    return () => {
      live = false;
    };
  }, [provider, enabled]);
  const remove = useCallback((key: string) => setExcluded((now) => [...now, key]), []);
  const restore = useCallback(() => setExcluded([]), []);
  return useMemo(
    () => ({ items, excluded, imagesAccepted, remove, restore }),
    [items, excluded, imagesAccepted, remove, restore],
  );
}

type Chip = { key: string; label: string; onRemove: () => void };

/**
 * What the tutor sees, each removable: what the screen attached, then the study snapshot. Snapshot
 * items taken off stay off until restored or a new conversation. `limit` keeps a narrow panel to the
 * first few, with the rest behind "+3".
 */
export default function AttachedControl({
  state,
  pack,
  onRemovePack,
  limit,
  image,
  onRemoveImage,
}: {
  state: ReturnType<typeof useAttachedContext>;
  pack: ContextPack | null;
  onRemovePack: () => void;
  limit?: number;
  image?: { name: string } | null;
  onRemoveImage?: () => void;
}) {
  const chips: Chip[] = [
    ...(image ? [{ key: "image", label: image.name, onRemove: onRemoveImage ?? (() => {}) }] : []),
    ...(pack ? [{ key: pack.kind, label: pack.title, onRemove: onRemovePack }] : []),
    ...state.items
      .filter((item) => !state.excluded.includes(item.key))
      .map((item) => ({ key: item.key, label: item.label, onRemove: () => state.remove(item.key) })),
  ];
  if (!state.items.length && !pack && !image) return null;
  const shown = limit === undefined ? chips : chips.slice(0, limit);
  const rest = limit === undefined ? [] : chips.slice(limit);
  const chip = ({ key, label, onRemove }: Chip) => {
    const Icon = icons[key] ?? TodayIcon;
    return (
      <AttachedChip key={key} icon={<Icon size={iconSize.sm} />} removeLabel={`Retirer : ${label}`} onRemove={onRemove}>
        {label}
      </AttachedChip>
    );
  };
  return (
    <div className={s.attached} data-attached>
      {shown.map(chip)}
      {rest.length > 0 && (
        <Popover
          label="Ce que le tuteur voit aussi"
          align="start"
          trigger={(props) => (
            <TooltipButton
              {...props}
              tooltip="Voir tout ce que le tuteur voit"
              aria-label={`Voir tout ce que le tuteur voit, ${rest.length} de plus`}
              className={s.moreAttached}
            >
              +{rest.length}
            </TooltipButton>
          )}
        >
          <div className={s.attachedPopover}>
            <span className={s.quiet}>Le tuteur voit aussi</span>
            {rest.map(chip)}
          </div>
        </Popover>
      )}
      {!chips.length && <span className={s.quiet}>Le tuteur ne voit que vos messages.</span>}
      {state.excluded.length > 0 && (
        <ControlButton
          variant="icon"
          tooltip="Remettre ce que j’ai retiré"
          size="inline"
          className={s.toolButton}
          onClick={state.restore}
        >
          <RestartIcon size={iconSize.sm} />
        </ControlButton>
      )}
    </div>
  );
}
