// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useId, useState, type ReactNode } from "react";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import {
  DismissIcon,
  ExpandIcon,
  GroupByKindIcon,
  GroupBySessionIcon,
  MinimizeIcon,
  MoreIcon,
  iconSize,
} from "@/components/ui/icons";
import { usePanelPrefs } from "@/lib/panel-prefs";
import type { RowGroup } from "@/lib/row-groups";
import s from "./GroupedList.module.css";

/**
 * One list for the bottom row's panels (generations, notifications, messages later): single rows
 * as each panel draws them, and similar rows folded into one group row with a count that opens to
 * show them. A group can be taken off the list in one go. The rule that folds them is
 * lib/row-groups.ts.
 */
export default function GroupedList<T>({
  groups,
  renderRow,
  head,
  onDismissGroup,
  dismissLabel,
  className = "",
  ...props
}: {
  groups: RowGroup<T>[];
  /** One row, as an `li`. */
  renderRow: (item: T) => ReactNode;
  /** What a group row says: its mark, its name and a line under it. */
  head: (group: RowGroup<T>) => { mark?: ReactNode; title: string; line: string };
  /** Takes the whole group off the list. */
  onDismissGroup?: (group: RowGroup<T>) => void;
  dismissLabel?: (group: RowGroup<T>) => string;
  className?: string;
  "aria-label"?: string;
} & Record<`data-${string}`, string | boolean | undefined>) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const id = useId();
  const toggle = (key: string) =>
    setOpen((now) => {
      const next = new Set(now);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  return (
    <ul className={`${s.list} ${className}`} {...props}>
      {groups.map((group, index) => {
        if (group.items.length === 1) return renderRow(group.items[0]);
        const shown = open.has(group.key);
        const words = head(group);
        const items = `${id}-${index}`;
        return (
          <li key={group.key} className={s.group} data-row-group data-open={shown || undefined}>
            <div className={s.groupRow}>
              <SurfaceButton
                className={s.groupHead}
                aria-expanded={shown}
                aria-controls={shown ? items : undefined}
                onClick={() => toggle(group.key)}
              >
                {words.mark && (
                  <span className={s.mark} aria-hidden="true">
                    {words.mark}
                  </span>
                )}
                <span className={s.words}>
                  <span className={s.name}>{words.title}</span>
                  <span className={s.line}>{words.line}</span>
                </span>
                <Badge className={s.count} data-group-count>
                  {group.items.length}
                </Badge>
                <MoreIcon size={iconSize.sm} className={s.chevron} aria-hidden="true" />
              </SurfaceButton>
              {onDismissGroup && (
                <ControlButton
                  variant="icon"
                  size="inline"
                  className={s.dismiss}
                  tooltip={dismissLabel?.(group) ?? "Retirer de la liste"}
                  onClick={() => onDismissGroup(group)}
                >
                  <DismissIcon size={iconSize.sm} />
                </ControlButton>
              )}
            </div>
            {shown && (
              <ul id={items} className={`${s.items} motion-unfold`} data-group-items>
                {group.items.map((item) => renderRow(item))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The round button that takes one row off a list, the same in every panel. */
export function DismissButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <ControlButton variant="icon" size="inline" className={s.dismiss} tooltip={label} onClick={onClick} data-dismiss>
      <DismissIcon size={iconSize.sm} />
    </ControlButton>
  );
}

/**
 * A panel's view tools, the same in every panel of the bottom row: how rows fold (by kind or by
 * work session) and the compact popup or the long panel. Both are remembered on this device.
 */
export function ListViewTools({ grouping = true }: { grouping?: boolean }) {
  const [prefs, change] = usePanelPrefs();
  const long = prefs.size === "long";
  return (
    <>
      {grouping && (
      <ControlGroup aria-label="Regrouper les lignes" data-grouping={prefs.grouping}>
        <ControlButton
          variant="icon"
          tooltip="Regrouper par type"
          aria-pressed={prefs.grouping === "kind"}
          onClick={() => change({ grouping: "kind" })}
        >
          <GroupByKindIcon size={iconSize.sm} />
        </ControlButton>
        <ControlButton
          variant="icon"
          tooltip="Regrouper par séance de travail"
          aria-pressed={prefs.grouping === "session"}
          onClick={() => change({ grouping: "session" })}
        >
          <GroupBySessionIcon size={iconSize.sm} />
        </ControlButton>
      </ControlGroup>
      )}
      <ControlButton
        variant="icon"
        size="row"
        tooltip={long ? "Réduire en fenêtre compacte" : "Agrandir le panneau"}
        data-panel-size={prefs.size}
        onClick={() => change({ size: long ? "compact" : "long" })}
      >
        {long ? <MinimizeIcon size={iconSize.sm} /> : <ExpandIcon size={iconSize.sm} />}
      </ControlButton>
    </>
  );
}
