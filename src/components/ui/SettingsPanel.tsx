"use client";

import { useId, type ReactNode } from "react";
import ControlButton from "./ControlButton";
import { InfoIcon, iconSize } from "./icons";
import Surface from "./Surface";
import t from "./Type.module.css";
import s from "./SettingsPanel.module.css";

/**
 * A settings section (12.10): one glass panel, its title and a meta line, then rows with dividers.
 * Never a card inside it; a row is a SettingRow, a `Toggle layout="row"`, or plain content.
 */
export default function SettingsPanel({
  icon,
  title,
  meta,
  actions,
  children,
  className = "",
  ...data
}: {
  title: ReactNode;
  meta?: ReactNode;
  /** Utilities for the whole section, top right: a refresh, a reset. */
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  /**
   * A plain icon from icons.ts for what the section is about, in a flag colour (12.10). A shared
   * heading-with-icon pattern is coming from home's chunk; this is the one place to swap it in.
   */
  icon?: ReactNode;
} & { [key: `data-${string}`]: string | boolean | undefined }) {
  const id = useId();
  return (
    <Surface
      as="section"
      material="panel"
      padding="none"
      aria-labelledby={id}
      className={`${s.panel} motion-enter ${className}`}
      {...data}
    >
      <header className={s.head}>
        <div className={s.headText}>
          <h2 id={id} className={`${t.panelTitle} ${s.title}`}>
            {icon && (
              <span className={s.icon} aria-hidden="true">
                {icon}
              </span>
            )}
            {title}
          </h2>
          {meta && <p className={t.meta}>{meta}</p>}
        </div>
        {actions && <div className={s.actions}>{actions}</div>}
      </header>
      {children && <div className={s.rows}>{children}</div>}
    </Surface>
  );
}

/**
 * One setting: its name and a quiet line on the left, the control on the right. `stack` puts a
 * wide control (choice cards, a slider, a list) under the text instead.
 */
export function SettingRow({
  label,
  meta,
  info,
  icon,
  control,
  children,
  stack = false,
  labelId,
  ...data
}: {
  label?: ReactNode;
  meta?: ReactNode;
  control?: ReactNode;
  children?: ReactNode;
  stack?: boolean;
  labelId?: string;
  /** The rest of a long explanation, behind a round info button with a tooltip. */
  info?: string;
  /** Only where the icon says what the setting is about (theme, glass, menu, AI, audio, data). */
  icon?: ReactNode;
} & { [key: `data-${string}`]: string | boolean | undefined }) {
  return (
    <div className={`${s.row} ${stack ? s.stack : ""}`} {...data}>
      {(label || meta) && (
        <div className={s.text}>
          {label && (
            <span id={labelId} className={`${t.body} ${s.label}`}>
              {icon && (
                <span className={s.rowIcon} aria-hidden="true">
                  {icon}
                </span>
              )}
              {label}
              {info && (
                <ControlButton variant="icon" tooltip={info} className={s.info}>
                  <InfoIcon size={iconSize.sm} />
                </ControlButton>
              )}
            </span>
          )}
          {meta && <span className={t.meta}>{meta}</span>}
        </div>
      )}
      {control && <div className={s.control}>{control}</div>}
      {children && <div className={s.body}>{children}</div>}
    </div>
  );
}

/**
 * Rows with dividers outside a SettingsPanel (the queue's own panel), or a group of rows inside one
 * that a shared component renders as a block. Inside a panel, it adds no padding of its own.
 */
export function SettingRows({ children, label, ...data }: { children: ReactNode; label?: string } & {
  [key: `data-${string}`]: string | boolean | undefined;
}) {
  return (
    <div className={s.group} role={label ? "group" : undefined} aria-label={label} {...data}>
      {children}
    </div>
  );
}

/** A quiet line inside a panel, as a row of its own: a status, an error, a footnote. */
export function SettingNote({
  children,
  role,
}: {
  children: ReactNode;
  role?: "status" | "alert";
}) {
  return (
    <p role={role} className={`${t.meta} ${s.note}`}>
      {children}
    </p>
  );
}
