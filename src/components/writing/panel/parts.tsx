// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Popover from "@/components/ui/Popover";
import QuotedText from "@/components/ui/QuotedText";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { AskQuizIcon, ConnectorIcon, ConstructionIcon, CorrectIcon, EditIcon, FlagIcon, GroupBySessionIcon, HintIcon, MoreActionsIcon, NextIcon, PhrasesIcon, ProfileIcon, RatingIcon, StoryTaskIcon, WarningIcon, iconSize } from "@/components/ui/icons";
import s from "./panel.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const;
const sm = { size: iconSize.sm, "aria-hidden": true } as const;
export type Icon = typeof HintIcon;
export const toned = (tone: string) => ({ "--tone": tone }) as CSSProperties;

/* ------------------------- one structure and one button for every section of the panel ------------------------- */

type ActProps = { icon: ReactNode; children: ReactNode; onClick: () => void; disabled?: boolean; pressed?: boolean };
export const Act = ({ icon, children, onClick, disabled, pressed }: ActProps) => <ControlButton variant="quiet" size="row" className={s.act} icon={icon} disabled={disabled} aria-expanded={pressed} onClick={onClick}>{children}</ControlButton>;
export const Dot = ({ tip, icon, onClick, disabled, ...rest }: { tip: string; icon: ReactNode; onClick?: () => void; disabled?: boolean }) => <ControlButton {...rest} variant="icon" size="row" className={s.act} disabled={disabled} tooltip={tip} onClick={onClick}>{icon}</ControlButton>;
/** A section: its title in colour, the rest of its options behind one mark, then its content. */
export function Section({ title, menu, menuName, children }: { title: string; menu?: (close: () => void) => ReactNode; menuName?: string; children: ReactNode }) {
  return (
    <section className={s.stack} aria-label={title}>
      <header className={s.head}>
        <h2><InteractiveText text={title} /></h2>
        {menu && <Popover kind="menu" label={menuName!} trigger={(props) => <Dot {...props} tip={menuName!} icon={<MoreActionsIcon {...md} />} />}>{menu}</Popover>}
      </header>
      {children}
    </section>
  );
}
export function Choice<T extends string>({ label, value, onPick, items }: { label: string; value: T; onPick: (id: T) => void; items: { id: T; name: string }[] }) {
  return <div className={s.choice} role="group" aria-label={label}>{items.map((one) => <SurfaceButton key={one.id} aria-pressed={one.id === value} onClick={() => onPick(one.id)}>{one.name}</SurfaceButton>)}</div>;
}
export const Said = ({ children }: { children: string }) => <blockquote lang="fr"><InteractiveText text={children} /></blockquote>;
/** A reason or a use, named, with its mark. */
export const Why = ({ name, icon: Mark = HintIcon, children }: { name?: string; icon?: Icon; children: string }) => <p className={s.why}><Mark {...md} /><span>{name && <><b>{name}</b> </>}<InteractiveText text={children} /></span></p>;
export const Links = ({ words }: { words: string[] }) => <ul className={s.links}>{words.map((word) => <li key={word}><ConnectorIcon {...sm} /><InteractiveText text={word} /></li>)}</ul>;

/* ----------------------------- one compact path for everything that comes in steps ----------------------------- */

const SIGNS: [RegExp, Icon][] = [
  [/^le ton/i, PhrasesIcon],
  [/^la longueur/i, EditIcon],
  [/^(?:les )?accords/i, ConstructionIcon],
  [/salu|ouvr|présent|qui êtes|situation/i, ProfileIcon],
  [/question|renseign/i, AskQuizIcon],
  [/difficult|imprév|problème|retard/i, WarningIcon],
  [/horaire|date|quand/i, GroupBySessionIcon],
  [/appris|leçon|retenir/i, HintIcon],
  [/avis|opinion|expérience|bilan/i, RatingIcon],
  [/termin|conclu|congé|fin\b/i, FlagIcon],
  [/déroul|racont|décri|récit/i, StoryTaskIcon],
];
const signOf = (text: string): Icon => SIGNS.find(([pattern]) => pattern.test(text))?.[1] ?? NextIcon;
export type Step = { title: string; body?: ReactNode; state?: "met" | "partial"; note?: string };
/**
 * Everything in sight; the open one becomes a card with room for its text. `onTick` makes the stops
 * tickable instead. A line joins them only where their order counts.
 */
export function Steps({ items, onTick, numbered = false, line = false, name }: { items: Step[]; onTick?: (index: number) => void; numbered?: boolean; line?: boolean; name?: string }) {
  const [open, setOpen] = useState(0);
  return (
    <ol className={s.steps} data-line={line || undefined} aria-label={name}>
      {items.map(({ title, body, state, note }, index) => {
        const Sign = signOf(title);
        const on = !!body && open === index;
        const inside = <><i>{state === "met" ? <CorrectIcon {...md} /> : numbered ? index + 1 : <Sign {...md} />}</i><span>{(body && !on) || onTick ? title : <InteractiveText text={title} />}{note && <small><QuotedText text={note} /></small>}</span></>;
        return (
          <li key={index} data-state={state} data-open={on || undefined}>
            {body || onTick
              ? <SurfaceButton aria-expanded={body ? on : undefined} aria-pressed={onTick ? state === "met" : undefined} onClick={(event) => { if (onTick) onTick(index); /* A word of the open title is looked up, it does not close it. */ else if (!on || !(event.target as Element).closest(".interactive-word")) setOpen(on ? -1 : index); }}>{inside}</SurfaceButton>
              : <div className={s.still}>{inside}</div>}
            {on && <div className={`${s.body} motion-unfold`}>{body}</div>}
          </li>
        );
      })}
    </ol>
  );
}

/* ------------------------------------------------ the panel itself ------------------------------------------------ */

export type Door<T extends string> = { id: T; name: string; tone: string; Icon: Icon; /** Not made yet. */ empty?: boolean; making?: boolean; /** A small count or a tick on the mark. */ badge?: ReactNode; badgeName?: string };
const FOLDED = "frenchprep:writing-panel-folded";
/** The text on the left, the panel on the right. It folds to a column of marks from its own edge; this device remembers it. */
export function Sides<T extends string>({ doors, value, onPick, label, text, textLabel, children }: { doors: Door<T>[]; value: T; onPick: (id: T) => void; label: string; text: ReactNode; textLabel: string; children?: ReactNode }) {
  const [folded, setFolded] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- readable only once the page is there
  useEffect(() => setFolded(localStorage.getItem(FOLDED) === "1"), []);
  const fold = (next: boolean) => {
    setFolded(next);
    try { localStorage.setItem(FOLDED, next ? "1" : "0"); } catch { /* it lasts until the page is left */ }
  };
  const open = doors.find((one) => one.id === value);
  const tip = folded ? "Ouvrir le panneau" : "Replier le panneau";
  return (
    <div className={s.sides} data-folded={(folded && !!open) || undefined} data-alone={!open || undefined}>
      <section className={`${s.card} ${s.text}`} aria-label={textLabel}>{text}</section>
      {open && (
        <aside className={`${s.card} ${s.panel}`} style={toned(open.tone)} aria-label={label}>
          <TooltipButton data-grip="" className={s.grip} tooltip={tip} aria-label={tip} aria-expanded={!folded} onClick={() => fold(!folded)}><i /></TooltipButton>
          {(doors.length > 1 || folded) && (
            <ul className={s.doors} data-down={folded || undefined} aria-label={label}>
              {doors.map(({ id, name, tone, Icon, empty, making, badge, badgeName }) => (
                <li key={id} style={toned(tone)}>
                  <SurfaceButton aria-current={!folded && value === id ? "true" : undefined} onClick={() => { onPick(id); if (folded) fold(false); }}>
                    <i data-empty={empty || undefined} data-making={making || undefined}><Icon size={iconSize.lg} aria-hidden="true" /></i>
                    {name}
                    {badge !== undefined && <em aria-label={badgeName}>{badge}</em>}
                  </SurfaceButton>
                </li>
              ))}
            </ul>
          )}
          {!folded && <div key={value} className={`${s.inside} motion-fade-in`} tabIndex={-1}>{children}</div>}
        </aside>
      )}
    </div>
  );
}
