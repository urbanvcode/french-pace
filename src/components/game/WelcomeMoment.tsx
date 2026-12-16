// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type CSSProperties } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Surface from "@/components/ui/Surface";
import {
  ChartIcon,
  CloseIcon,
  ContinueIcon,
  DurationIcon,
  FreeListenIcon,
  JokerIcon,
  LaterIcon,
  MilestoneIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
import { WEEKDAYS, formatMinutes } from "@/lib/schedule/planner";
import StreakCount from "./StreakCount";
import FlameMascot, { TIER_NAMES, flameTier, type FlameMood } from "./FlameMascot";
import { Confetti, SpeechBubble, StatTile, WeekFlames, type WeekDay } from "./GameBits";
import s from "./WelcomeMoment.module.css";

export type WelcomeKind = "running" | "first" | "joker" | "comeback" | "milestone" | "sunday";
export type WelcomeData = {
  kind: WelcomeKind;
  days: number;
  previousDays: number;
  week: WeekDay[];
  /** Minutes per day this week, Monday first (Sunday's recap). */
  weekMinutes?: number[];
  daysAway?: number;
  today: { minutes: number; theme: string };
  yesterday?: { minutes: number; words: number } | null;
  free?: { label: string; minutes: number } | null;
  expression: { french: string; meaning: string };
};

const greet = (hour: number) => (hour < 12 ? "Bonjour !" : hour < 18 ? "Bon après-midi !" : "Bonsoir !");

/**
 * The day's first moment (30 Nov 2026): a glass card in the app's own style, centred over the page.
 * The flame mascot wakes and says the expression of the day; a big streak number in the flame's
 * colour turns over; the week shows as small flames; three quiet tiles give today, yesterday and
 * Français libre. A Bouclier, a comeback, a milestone (with confetti) and Sunday's recap each change it.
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
  const [count, setCount] = useState(data.previousDays);
  const [play, setPlay] = useState(0);
  const [party, setParty] = useState(0);
  const comeback = data.kind === "comeback";
  const tier = flameTier(Math.max(1, data.days));
  const mood: FlameMood = comeback ? "asleep" : data.kind === "milestone" || data.kind === "first" ? "cheer" : "happy";
  // It starts asleep and wakes into today's mood; the number turns and a milestone throws confetti.
  const [shownMood, setShownMood] = useState<FlameMood>("asleep");
  useEffect(() => {
    const timer = setTimeout(() => {
      setShownMood(mood);
      setPlay((n) => n + 1);
      setCount(data.days);
      if (data.kind === "milestone") setParty((n) => n + 1);
    }, 500);
    return () => clearTimeout(timer);
  }, [data, mood]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const weekMinutes = data.weekMinutes || [];
  const maxMinutes = Math.max(1, ...weekMinutes);

  return (
    <div className={s.layer} data-part="welcome-moment">
      {/* A click beside the card closes it too; « Fermer » and Escape are the keyboard's ways. */}
      <div className={s.backdrop} aria-hidden="true" onClick={onClose} />
      <Surface
        as="section"
        material="panel"
        padding="none"
        className={`${s.card} motion-enter`}
        data-tier={tier}
        role="dialog"
        aria-label={greet(hour)}
      >
        <div className={s.close}>
          <ControlButton variant="icon" tooltip="Fermer" aria-label="Fermer" onClick={onClose}>
            <CloseIcon size={iconSize.md} />
          </ControlButton>
        </div>
        <Confetti trigger={party} reach={240} />
        <div className={s.hero}>
          <FlameMascot days={Math.max(1, data.days)} mood={shownMood} size={120} play={play} />
          <SpeechBubble>
            <strong lang="fr">« {data.expression.french} »</strong>
            <span className={s.meaning}>{data.expression.meaning}</span>
          </SpeechBubble>
        </div>

        <div className={s.body}>
          {data.kind === "milestone" && (
            <span className={`${s.badge} motion-ignite`} style={{ "--motion-order": 6 } as CSSProperties}>
              <MilestoneIcon size={iconSize.sm} aria-hidden="true" /> Palier {data.days} · {TIER_NAMES[tier]}
            </span>
          )}
          {data.kind === "joker" && (
            <span className={`${s.badge} ${s.joker} motion-ignite`} style={{ "--motion-order": 6 } as CSSProperties}>
              <JokerIcon size={iconSize.sm} aria-hidden="true" /> Un Bouclier a sauvé votre série
            </span>
          )}
          <p className={s.greet}>{greet(hour)}</p>
          {comeback ? (
            <h2 className={s.headline}>Vous revoilà !</h2>
          ) : data.kind === "sunday" ? (
            <h2 className={s.headline}>Votre semaine</h2>
          ) : (
            <h2 className={s.number}>
              <StreakCount value={count} />
              <span className={s.unit}>{data.days > 1 ? "jours d’affilée" : "premier jour"}</span>
            </h2>
          )}
          {comeback && <p className={s.sub}>{data.daysAway ?? 2} jours de pause. On reprend doucement ?</p>}

          {data.kind === "sunday" ? (
            <div className={s.chart} role="img" aria-label="Minutes par jour cette semaine">
              {weekMinutes.map((m, i) => (
                <span key={i} className={s.barCell}>
                  <span
                    className={`${s.bar} motion-grow`}
                    style={{ "--share": m / maxMinutes, "--motion-order": i } as CSSProperties}
                    data-best={m === maxMinutes || undefined}
                  />
                  <span className={s.barLabel}>{WEEKDAYS[i].charAt(0)}</span>
                </span>
              ))}
            </div>
          ) : (
            <WeekFlames days={data.week} streak={Math.max(1, data.days)} />
          )}

          <div className={s.tiles}>
            {data.kind === "sunday" ? (
              <>
                <StatTile icon={<DurationIcon size={iconSize.md} />} value={formatMinutes(weekMinutes.reduce((a, b) => a + b, 0))} label="cette semaine" order={1} />
                <StatTile icon={<WordIcon size={iconSize.md} />} value="86" label="mots revus" tone="flag-3" order={2} />
                <StatTile icon={<ChartIcon size={iconSize.md} />} value={WEEKDAYS[weekMinutes.indexOf(maxMinutes)] || "—"} label="meilleur jour" tone="ember" order={3} />
              </>
            ) : (
              <>
                <StatTile icon={<DurationIcon size={iconSize.md} />} value={formatMinutes(data.today.minutes)} label="aujourd’hui" order={1} />
                {data.yesterday && (
                  <StatTile icon={<WordIcon size={iconSize.md} />} value={`${data.yesterday.words}`} label="mots revus hier" tone="flag-3" order={2} />
                )}
                {data.free && (
                  <StatTile icon={<FreeListenIcon size={iconSize.md} />} value={formatMinutes(data.free.minutes)} label={data.free.label} tone="ember" order={3} />
                )}
              </>
            )}
          </div>

          <div className={s.actions}>
            {comeback ? (
              <>
                <ControlButton variant="secondary" size="row" icon={<ContinueIcon size={iconSize.md} />} onClick={onClose}>
                  Plan normal
                </ControlButton>
                <ControlButton
                  variant="primary"
                  size="row"
                  icon={<LaterIcon size={iconSize.md} />}
                  onClick={() => {
                    onGentle?.();
                    onClose();
                  }}
                >
                  Reprendre en douceur
                </ControlButton>
              </>
            ) : data.kind === "sunday" ? (
              <ControlButton
                variant="primary"
                size="row"
                icon={<ChartIcon size={iconSize.md} />}
                onClick={() => {
                  onWeek?.();
                  onClose();
                }}
              >
                Voir le détail
              </ControlButton>
            ) : (
              <ControlButton variant="primary" size="row" icon={<ContinueIcon size={iconSize.md} />} onClick={onClose}>
                C’est parti
              </ControlButton>
            )}
          </div>
        </div>
      </Surface>
    </div>
  );
}
