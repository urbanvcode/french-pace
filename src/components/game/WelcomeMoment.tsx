// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { LucideIcon } from "lucide-react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { ChartIcon, CloseIcon, ContinueIcon, LaterIcon, ShieldIcon, iconSize } from "@/components/ui/icons";
import { WEEKDAYS, formatMinutes } from "@/lib/schedule/planner";
import FlameMascot, { TIER_NAMES, flameTier } from "./FlameMascot";
import { Confetti, type WeekDay } from "./GameBits";
import StreakCount from "./StreakCount";
import s from "./WelcomeMoment.module.css";

export type WelcomeKind = "running" | "first" | "joker" | "comeback" | "milestone" | "sunday";
export type WelcomeData = {
  kind: WelcomeKind;
  days: number;
  previousDays: number;
  week: WeekDay[];
  /** Minutes per day this week, Monday first (Sunday's recap). */
  weekMinutes?: number[];
  /** Words reviewed this week (Sunday's recap). */
  weekWords?: number;
  daysAway?: number;
  today: { minutes: number; theme: string };
  yesterday?: { minutes: number; words: number } | null;
  free?: { label: string; minutes: number } | null;
  expression: { french: string; meaning: string };
};

const LONG = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const SAID: Record<WeekDay, string> = { done: "compté", "today-done": "aujourd’hui, compté", today: "aujourd’hui", missed: "manqué", rest: "repos", joker: "protégé par un Bouclier", booked: "Bouclier réservé", later: "à venir" };
const greet = (hour: number) => (hour < 12 ? "Bonjour" : hour < 18 ? "Bon après-midi" : "Bonsoir");
const words = (count: number, when: string) => [String(count), `${count > 1 ? "mots revus" : "mot revu"} ${when}`];

/** What the day says, for each kind of day. */
function sayingsOf(data: WelcomeData, hour: number) {
  const { kind, days } = data, minutes = data.weekMinutes ?? [], total = minutes.reduce((sum, one) => sum + one, 0), done = data.week.includes("today-done"), first = kind === "first";
  /** The number shows, unless the day is about something else or there is none yet. */
  const counted = first || (kind !== "comeback" && kind !== "sunday" && days > 0);
  return {
    counted,
    title: kind === "comeback" ? "Vous revoilà !" : kind === "sunday" ? "Votre semaine" : counted ? greet(hour) : "On repart ?",
    unit: first ? "premier jour" : days > 1 ? "jours d’affilée" : "jour d’affilée",
    line: kind === "comeback" ? `${data.daysAway ?? 2} jours de pause. On reprend doucement ?`
      : kind === "joker" ? "Un Bouclier a sauvé votre série."
        : kind === "milestone" ? `Un nouveau palier : ${TIER_NAMES[flameTier(days)]}.`
          : first ? "Votre flamme s’allume aujourd’hui."
            : kind === "sunday" ? (total ? `${formatMinutes(total)} de français, sur ${minutes.filter(Boolean).length} jour${minutes.filter(Boolean).length > 1 ? "s" : ""}.` : "Une semaine calme. La prochaine commence demain.")
              : done ? "Aujourd’hui compte déjà." : counted ? "Une activité aujourd’hui, et elle continue." : "Une activité aujourd’hui, et votre flamme se rallume.",
    facts: (kind === "sunday"
      ? [...(total ? [[LONG[minutes.indexOf(Math.max(...minutes))], "votre meilleur jour"]] : []), words(data.weekWords ?? 0, "cette semaine")]
      : [...(data.today.minutes ? [[formatMinutes(data.today.minutes), "prévues aujourd’hui"]] : []), ...(data.yesterday ? [words(data.yesterday.words, "hier")] : []), ...(data.free ? [[formatMinutes(data.free.minutes), data.free.label]] : [])]),
  };
}

/** The week: a flame for each day that counted, on one line of fire; on Sunday, its minutes instead. */
function Week({ data }: { data: WelcomeData }) {
  const minutes = data.weekMinutes ?? [], most = Math.max(1, ...minutes);
  if (data.kind === "sunday") return <ol className={s.bars} aria-label="Minutes par jour cette semaine">{minutes.map((one, at) => <li key={WEEKDAYS[at]} aria-label={`${LONG[at]} : ${formatMinutes(one)}`} style={{ "--share": one / most, "--motion-order": at } as CSSProperties}><i data-best={one === most || undefined} /><small>{WEEKDAYS[at].charAt(0)}</small></li>)}</ol>;
  return (
    <ol className={s.week} style={{ "--flame": "48px" } as CSSProperties} aria-label="Votre semaine">
      {data.week.map((state, at) => {
        const lit = state === "done" || state === "today-done", next = data.week[at + 1];
        return (
          <li key={WEEKDAYS[at]} data-state={state} data-joined={((lit || state === "joker") && next && next !== "later" && next !== "missed" && next !== "booked") || undefined} aria-label={`${LONG[at]} : ${SAID[state]}`}>
            <i>{lit ? <FlameMascot days={Math.max(1, data.days)} size={35} /> : state === "joker" || state === "booked" ? <ShieldIcon size={iconSize.xl} aria-hidden="true" /> : null}</i>
            <small>{WEEKDAYS[at].charAt(0)}</small>
          </li>
        );
      })}
    </ol>
  );
}

const Act = ({ name, icon: Icon, quiet, onClick }: { name: string; icon: LucideIcon; quiet?: boolean; onClick: () => void }) => <SurfaceButton className={s.act} data-quiet={quiet || undefined} onClick={onClick}>{name}<i><Icon size={iconSize.xl} aria-hidden="true" /></i></SurfaceButton>;

/**
 * The day's first moment (30 Nov 2026, redrawn 24 Dec 2026): a wide window over the page. On one half the
 * flame wakes under the number of the streak; on the other, the week, the day's expression and its figures.
 * A Bouclier, a comeback, a milestone (with confetti) and Sunday's recap each change it.
 */
export default function WelcomeMoment({
  data,
  onClose,
  onGentle,
  onWeek,
  hour = new Date().getHours(),
}: {
  data: WelcomeData;
  onClose: () => void;
  onGentle?: () => void;
  onWeek?: () => void;
  hour?: number;
}) {
  // It starts asleep; then it wakes, the number turns and a milestone throws confetti.
  const [awake, setAwake] = useState(false), card = useRef<HTMLElement>(null);
  const { kind } = data, days = Math.max(1, data.days), d = sayingsOf(data, hour);
  useEffect(() => {
    card.current?.focus({ preventScroll: true });
    const timer = setTimeout(() => setAwake(true), 500);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className={s.layer} data-part="welcome-moment">
      {/* A click beside the window closes it too; « Fermer » and Escape are the keyboard's ways. */}
      <div className={s.veil} aria-hidden="true" onClick={onClose} />
      <section ref={card} tabIndex={-1} className={s.door} data-kind={kind} role="dialog" aria-label={greet(hour)}>
        <Confetti trigger={kind === "milestone" && awake ? 1 : 0} reach={320} />
        <div className={s.fire}>
          {d.counted && <strong><StreakCount value={awake ? days : data.previousDays} /></strong>}
          <FlameMascot days={days} mood={!awake || kind === "comeback" ? "asleep" : kind === "milestone" || kind === "first" ? "cheer" : "happy"} size={d.counted ? 270 : 330} play={awake ? 1 : 0} />
          {d.counted && <b>{d.unit}</b>}
        </div>
        <div className={s.day}>
          <div className={s.title}><h2>{d.title}</h2><p>{d.line}</p></div>
          <Week data={data} />
          <figure className={s.saying}><figcaption>L’expression du jour</figcaption><b lang="fr">{data.expression.french}</b><p lang="fr">{data.expression.meaning}</p></figure>
          {d.facts.length > 0 && <ul className={s.facts}>{d.facts.map(([value, name]) => <li key={name}><strong>{value}</strong><span>{name}</span></li>)}</ul>}
        </div>
        <footer>
          {kind === "comeback" ? <><Act quiet name="Plan normal" icon={ContinueIcon} onClick={onClose} /><Act name="Reprendre en douceur" icon={LaterIcon} onClick={() => { onGentle?.(); onClose(); }} /></>
            : kind === "sunday" ? <Act name="Voir le détail" icon={ChartIcon} onClick={() => { onWeek?.(); onClose(); }} />
              : <Act name="C’est parti" icon={ContinueIcon} onClick={onClose} />}
        </footer>
        <TooltipButton className={s.close} tooltip="Fermer" aria-label="Fermer" onClick={onClose}><CloseIcon size={iconSize.lg} aria-hidden="true" /></TooltipButton>
      </section>
    </div>
  );
}
