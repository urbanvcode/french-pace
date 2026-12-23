// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useMemo, useState, type CSSProperties } from "react";
import Chip from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import PageWash from "@/components/ui/PageWash";
import SectionHeading from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import { CorrectIcon, RestartIcon, StreakIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import FlameMascot, { TIER_NAMES, flameTier, type FlameMood } from "@/components/game/FlameMascot";
import WelcomeMoment, { type WelcomeData, type WelcomeKind } from "@/components/game/WelcomeMoment";
import FreeFrench, { type FreeOption } from "@/components/game/FreeFrench";
import StreakBadge from "@/components/game/StreakBadge";
import WonBand from "@/components/game/WonBand";
import { winsOf } from "@/components/game/won";
import type { WeekDay } from "@/components/game/GameBits";
import s from "./page.module.css";

/* Sample data only: example titles from real French sources, nothing read or saved. */
const base = {
  today: { minutes: 210, theme: "un entretien d’embauche" },
  yesterday: { minutes: 130, words: 14 },
  free: { label: "RFI hier", minutes: 10 },
  expression: { french: "Avoir le vent en poupe", meaning: "Tout vous réussit en ce moment." },
};
const runningWeek: WeekDay[] = ["done", "done", "today-done", "later", "later", "rest", "later"];
const WELCOMES: Record<WelcomeKind, { label: string; data: WelcomeData }> = {
  running: { label: "Série en cours", data: { ...base, kind: "running", days: 12, previousDays: 11, week: runningWeek } },
  first: { label: "Premier jour", data: { ...base, kind: "first", days: 1, previousDays: 0, week: ["later", "later", "today-done", "later", "later", "later", "later"], yesterday: null, free: null } },
  joker: { label: "Joker", data: { ...base, kind: "joker", days: 9, previousDays: 9, week: ["done", "joker", "today-done", "later", "later", "rest", "later"] } },
  comeback: { label: "Retour après une pause", data: { ...base, kind: "comeback", days: 0, previousDays: 0, daysAway: 4, week: ["missed", "missed", "today", "later", "later", "rest", "later"], yesterday: null } },
  milestone: { label: "Palier 30", data: { ...base, kind: "milestone", days: 30, previousDays: 29, week: runningWeek } },
  sunday: { label: "Dimanche", data: { ...base, kind: "sunday", days: 20, previousDays: 19, week: runningWeek, weekMinutes: [180, 210, 95, 240, 150, 0, 40] } },
};
const TIERS: { days: number; mood: FlameMood; label: string }[] = [
  { days: 0, mood: "asleep", label: "Pas encore aujourd’hui" },
  { days: 5, mood: "worried", label: "Série en danger" },
  { days: 3, mood: "happy", label: TIER_NAMES[flameTier(3)] },
  { days: 7, mood: "happy", label: TIER_NAMES[flameTier(7)] },
  { days: 30, mood: "happy", label: TIER_NAMES[flameTier(30)] },
  { days: 100, mood: "cheer", label: TIER_NAMES[flameTier(100)] },
];
const OPTIONS: FreeOption[] = ([
  { id: "rfi", kind: "listen", source: "RFI · Journal en français facile", title: "Le journal du jour", minutes: 10, level: "B1", href: "https://francaisfacile.rfi.fr/fr/podcasts/journal-en-fran%C3%A7ais-facile/" },
  { id: "inner", kind: "listen", source: "InnerFrench (podcast)", title: "Changer de métier à 30 ans", minutes: 25, level: "B1–B2", href: "https://innerfrench.com/" },
  { id: "culture", kind: "listen", source: "France Culture", title: "Le travail après la pandémie", minutes: 30, level: "B2", href: "https://www.radiofrance.fr/franceculture" },
  { id: "easy", kind: "watch", source: "Easy French (YouTube)", title: "« Quel est votre métier ? »", minutes: 12, level: "B1", href: "https://www.youtube.com/@EasyFrench" },
  { id: "tv5", kind: "watch", source: "TV5Monde Apprendre", title: "Réussir un entretien", minutes: 8, level: "B1", href: "https://apprendre.tv5monde.com/" },
  { id: "news", kind: "read", source: "Easy News", title: "L’article du jour, simplifié", minutes: 10, level: "B1", href: "/easy-news" },
  { id: "franceinfo", kind: "read", source: "franceinfo", title: "Le marché de l’emploi en hausse", minutes: 8, level: "B2", href: "https://www.franceinfo.fr/" },
  { id: "speak-day", kind: "speak", source: "À voix haute", title: "Racontez votre journée", minutes: 5, prompt: "5 minutes sans vous arrêter." },
  { id: "speak-shadow", kind: "speak", source: "Shadowing RFI", title: "Répétez le journal", minutes: 10, prompt: "Une phrase, pause, répétez." },
] as Omit<FreeOption, "sourceId">[]).map((o) => ({ ...o, sourceId: o.id }));
const PICK = { id: "rfi", reason: "Le journal parle d’emploi aujourd’hui : parfait pour votre entretien." };

/**
 * Sample for the encouragement plan (30 Nov 2026), in the app's own style with a playful touch: the
 * welcome moment in each situation, the mascot's tiers and moods, the streak badge, « Français libre ».
 * Nothing here reads or saves the learner's data.
 */
export default function StreakSample() {
  const [welcome, setWelcome] = useState<{ kind: WelcomeKind; n: number } | null>(null);
  const close = useCallback(() => setWelcome(null), []);
  const [days, setDays] = useState(6);
  const [counted, setCounted] = useState(false);
  const [freeMinutes, setFreeMinutes] = useState(0);
  const [secured, setSecured] = useState(0);
  const example = useMemo(() => winsOf(days + 1, []), [days]);
  const week: WeekDay[] = ["done", "done", "done", "done", "done", "rest", counted ? "today-done" : "today"];
  return (
    <div className={s.page}>
      <PageWash />
      <header className={s.head}>
        <SectionHeading as="span" icon={StreakIcon} tone="flag-1">
          Échantillon
        </SectionHeading>
        <h1 className={t.pageTitle}>Série et Français libre</h1>
      </header>

      <Surface as="section" material="panel" padding="none" className={s.section} aria-label="Bienvenue du jour">
        <h2 className={s.blockTitle}>
          <span className={s.step}>1</span> La bienvenue du jour
        </h2>
        <div className={s.chips} role="group" aria-label="Situation">
          {(Object.keys(WELCOMES) as WelcomeKind[]).map((kind) => (
            <Chip key={kind} selected={welcome?.kind === kind} onClick={() => setWelcome({ kind, n: Date.now() })}>
              {WELCOMES[kind].label}
            </Chip>
          ))}
        </div>
      </Surface>

      <Surface as="section" material="panel" padding="none" className={s.section} aria-label="La flamme">
        <h2 className={s.blockTitle}>
          <span className={s.step}>2</span> La flamme grandit avec vous
        </h2>
        <ul className={s.tiers}>
          {TIERS.map((tier, i) => (
            <li key={tier.label} className="motion-enter" style={{ "--motion-order": i } as CSSProperties}>
              <FlameMascot days={tier.days} mood={tier.mood} size={88} />
              <strong>{tier.days} j</strong>
              <span className={t.meta}>{tier.label}</span>
            </li>
          ))}
        </ul>
      </Surface>

      <Surface as="section" material="panel" padding="none" className={s.section} aria-label="Dans le Planifier">
        <h2 className={s.blockTitle}>
          <span className={s.step}>3</span> Dans le Planifier
        </h2>
        <div className={s.row}>
          <StreakBadge days={counted ? days + 1 : days} todayCounted={counted} week={week} />
          <ControlButton variant="primary" size="row" icon={<CorrectIcon size={iconSize.md} />} disabled={counted} onClick={() => {
              setCounted(true);
              setSecured(Date.now());
            }}>
            Objectif du jour atteint
          </ControlButton>
          <ControlButton
            variant="secondary"
            size="row"
            icon={<RestartIcon size={iconSize.md} />}
            onClick={() => {
              setCounted(false);
              setDays(days === 6 ? 29 : 6);
            }}
          >
            {days === 6 ? "Essayer à 29 jours" : "Revenir à 6 jours"}
          </ControlButton>
        </div>
      </Surface>

      <section className={s.block} aria-label="Français libre">
        <h2 className={s.blockTitle}>
          <span className={s.step}>4</span> Français libre, dans « Aujourd’hui »
        </h2>
        <div className={s.free}>
          <FreeFrench
            options={OPTIONS}
            pick={PICK}
            streak={6}
            minutes={freeMinutes}
            todayCounted={false}
            onLog={async ({ minutes }) => setFreeMinutes((m) => m + minutes)}
          />
        </div>
      </section>

      {secured > 0 && <WonBand key={secured} wins={example} onClose={() => setSecured(0)} />}
      {welcome && <WelcomeMoment key={welcome.n} data={WELCOMES[welcome.kind].data} onClose={close} />}
    </div>
  );
}
