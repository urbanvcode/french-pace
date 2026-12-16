// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { DisclosureIcon, iconSize } from "@/components/ui/icons";
import s from "./RailSections.module.css";

export type RailSection = {
  id: string;
  title: string;
  icon: LucideIcon;
  body: ReactNode;
  count?: number;
};

/**
 * Speaking's side rail (12.8, as 12.6's activity rail): one glass panel of named sections that open
 * one at a time and close on a second click. The lesson and the conversation share it.
 */
export default function RailSections({
  sections,
  initial,
  label,
  id,
  className = "",
}: {
  sections: RailSection[];
  /** The section open at first; none when left out. */
  initial?: string;
  label: string;
  id?: string;
  className?: string;
}) {
  const [open, setOpen] = useState<string | null>(initial ?? null);
  return (
    <Surface as="aside" id={id} material="panel" padding="none" className={`${s.rail} motion-enter ${className}`} aria-label={label}>
      {sections.map(({ id: key, title, icon: Icon, body, count }) => (
        <section key={key} className={s.section}>
          <SurfaceButton
            className={s.toggle}
            aria-expanded={open === key}
            aria-controls={open === key ? `rail-section-${key}` : undefined}
            onClick={() => setOpen((current) => (current === key ? null : key))}
          >
            <span className={s.icon} aria-hidden="true">
              <Icon size={iconSize.md} />
            </span>
            <span className={s.name}>{title}</span>
            {count !== undefined && count > 0 && (
              <span className={s.count} aria-hidden="true">
                {count}
              </span>
            )}
            <DisclosureIcon size={iconSize.md} aria-hidden="true" className={s.chevron} />
          </SurfaceButton>
          {open === key && (
            <div id={`rail-section-${key}`} className={`${s.body} motion-unfold`}>
              {body}
            </div>
          )}
        </section>
      ))}
    </Surface>
  );
}
