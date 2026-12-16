// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import s from "./DictionaryCollection.module.css";
export default function DictionaryActionMenu({ label, icon, options, disabled, onChoose }: {
  label: string; icon: ReactNode; options: { value: string; label: string; icon?: ReactNode }[];
  disabled?: boolean; onChoose: (value: string) => void;
}) {
  const id = useId(), trigger = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    if (!open || !menu.current || !trigger.current) return;
    const node = menu.current;
    node.showPopover();
    const rect = trigger.current.getBoundingClientRect(), box = node.getBoundingClientRect();
    node.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - box.width - 8))}px`;
    node.style.top = `${rect.bottom + box.height + 8 < window.innerHeight ? rect.bottom + 6 : Math.max(8, rect.top - box.height - 6)}px`;
    node.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
  }, [open]);
  function close() { menu.current?.hidePopover(); setOpen(false); trigger.current?.focus({ preventScroll: true }); }
  return <>
    <SurfaceButton ref={trigger} className={s.actionMenuTrigger} disabled={disabled} aria-haspopup="menu" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{icon}{label}<ChevronDown size={12} /></SurfaceButton>
    {open && <div id={id} ref={menu} className={s.actionMenu} popover="auto" role="menu" aria-label={label}
      onToggle={(event) => { if (!event.currentTarget.matches(":popover-open")) setOpen(false); }}
      onKeyDown={(event) => {
        if (event.key === "Escape") { event.preventDefault(); close(); }
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault(); const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
          const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
          buttons[(current + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length]?.focus({ preventScroll: true });
        }
      }}>
      {options.map((option) => <SurfaceButton key={option.value} type="button" role="menuitem" onClick={() => { close(); onChoose(option.value); }}>{option.icon || icon}<span>{option.label}</span></SurfaceButton>)}
    </div>}
  </>;
}
