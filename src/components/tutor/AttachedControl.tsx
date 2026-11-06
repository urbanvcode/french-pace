"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AttachedChip } from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import {
  EditIcon,
  RestartIcon,
  SavedWordIcon,
  TodayIcon,
  WarningIcon,
  iconSize,
} from "@/components/ui/icons";
import { fetchAttached, type AttachedItem } from "@/lib/tutor/client";
import s from "./TutorPage.module.css";

const icons: Record<string, typeof TodayIcon> = {
  plan: TodayIcon,
  mistakes: WarningIcon,
  words: SavedWordIcon,
  writing: EditIcon,
};

export function useAttachedContext(provider: string, enabled: boolean) {
  const [items, setItems] = useState<AttachedItem[]>([]);
  const [excluded, setExcluded] = useState<string[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    fetchAttached(provider)
      .then((next) => live && setItems(next))
      .catch(() => {
        // No chips: the server still reads what it can with each message.
      });
    return () => {
      live = false;
    };
  }, [provider, enabled]);
  const remove = useCallback((key: string) => setExcluded((now) => [...now, key]), []);
  const restore = useCallback(() => setExcluded([]), []);
  return useMemo(() => ({ items, excluded, remove, restore }), [items, excluded, remove, restore]);
}

/** What the tutor sees, each removable. Taken-off items stay off until restored or a new conversation. */
export default function AttachedControl({ state }: { state: ReturnType<typeof useAttachedContext> }) {
  const shown = state.items.filter((item) => !state.excluded.includes(item.key));
  if (!state.items.length) return null;
  return (
    <div className={s.attached} data-attached>
      {shown.map((item) => {
        const Icon = icons[item.key] ?? TodayIcon;
        return (
          <AttachedChip
            key={item.key}
            icon={<Icon size={iconSize.sm} />}
            removeLabel={`Retirer : ${item.label}`}
            onRemove={() => state.remove(item.key)}
          >
            {item.label}
          </AttachedChip>
        );
      })}
      {!shown.length && <span className={s.quiet}>Le tuteur ne voit que vos messages.</span>}
      {state.excluded.length > 0 && (
        <ControlButton
          variant="icon"
          tooltip="Remettre ce que j’ai retiré"
          className={s.toolButton}
          onClick={state.restore}
        >
          <RestartIcon size={iconSize.sm} />
        </ControlButton>
      )}
    </div>
  );
}
