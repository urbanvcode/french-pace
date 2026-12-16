// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties } from "react";
import Chip from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import { HelpTip } from "@/components/ui/InfoTip";
import SectionHeading from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import TextField from "@/components/ui/TextField";
import {
  AiIcon,
  CancelIcon,
  CorrectIcon,
  FreeFrenchIcon,
  FreeListenIcon,
  FreeReadIcon,
  FreeSpeakIcon,
  FreeWatchIcon,
  GoIcon,
  LaterIcon,
  PlayIcon,
  RefreshIcon,
  iconSize,
} from "@/components/ui/icons";
import { formatMinutes } from "@/lib/schedule/planner";
import FlameMascot from "./FlameMascot";
import { Confetti } from "./GameBits";
import s from "./FreeFrench.module.css";

import type { FreeKind, FreeLog, FreeOption, FreePick } from "@/lib/free-french";
export type { FreeKind, FreeOption };

const KINDS: { id: FreeKind; label: string; icon: typeof FreeListenIcon }[] = [
  { id: "listen", label: "Écouter", icon: FreeListenIcon },
  { id: "watch", label: "Regarder", icon: FreeWatchIcon },
  { id: "read", label: "Lire", icon: FreeReadIcon },
  { id: "speak", label: "Parler", icon: FreeSpeakIcon },
];
const MINUTES = [10, 20, 30, 45];
import { STREAK_MINUTES } from "@/lib/streak/engine";
const initials = (source: string) =>
  source
    .replace(/\(.*?\)|·.*$/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

/**
 * « Français libre » (30 Nov 2026), in the app's own style with a playful touch: the flame mascot
 * and a ring filling toward the 20 minutes that secure the streak. Tabs for the four ways in, a few
 * rows from the learner's sources with the day's AI pick first, Chips for the minutes.
 */
export default function FreeFrench({
  options,
  pick,
  streak,
  minutes: today,
  todayCounted,
  onLog,
  loading = false,
  onRefresh,
  logs = [],
  onRemove,
}: {
  options: FreeOption[];
  pick: Pick<FreePick, "id" | "reason"> | null;
  /** The streak before today's Français libre. */
  streak: number;
  /** Français libre minutes logged today. */
  minutes: number;
  /** Today already counts (by the plan's goal or earlier minutes). */
  todayCounted: boolean;
  onLog: (entry: { option: FreeOption; minutes: number; note: string }) => Promise<void>;
  loading?: boolean;
  /** « Actualiser les suggestions »: read the sources again. */
  onRefresh?: () => void;
  /** Today's Français libre, each with its undo. */
  logs?: FreeLog[];
  onRemove?: (id: string) => Promise<void>;
}) {
  const picked = options.find((o) => o.id === pick?.id);
  const [kind, setKind] = useState<FreeKind>(picked?.kind || "listen");
  const [doing, setDoing] = useState<FreeOption | null>(null);
  const [minutes, setMinutes] = useState(20);
  const [note, setNote] = useState("");
  const [reward, setReward] = useState<{ n: number; minutes: number } | null>(null);
  const [party, setParty] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const secured = todayCounted || today >= STREAK_MINUTES;
  const shown = options
    .filter((o) => o.kind === kind)
    .sort((a, b) => Number(b.id === pick?.id) - Number(a.id === pick?.id))
    .slice(0, 4);

  function start(option: FreeOption) {
    setDoing(option);
    setMinutes(MINUTES.reduce((best, m) => (Math.abs(m - option.minutes) < Math.abs(best - option.minutes) ? m : best), 20));
    setNote("");
    if (option.href) window.open(option.href, "_blank", "noopener,noreferrer");
  }
  async function finish() {
    if (!doing) return;
    setSaving(true);
    setError("");
    try {
      await onLog({ option: doing, minutes, note });
      setReward({ n: (reward?.n || 0) + 1, minutes });
      setDoing(null);
    } catch {
      setError("Ce moment n’a pas pu être enregistré. Réessayez.");
    } finally {
      setSaving(false);
    }
  }
  const ring = Math.min(1, today / STREAK_MINUTES);

  return (
    <Surface as="section" material="panel" padding="none" className={s.panel} data-part="free-french" aria-label="Français libre">
      <Confetti trigger={party} reach={180} />
      <header className={s.head}>
        <FlameMascot
          days={Math.max(1, secured ? streak + 1 : streak)}
          mood={secured ? "cheer" : today > 0 ? "happy" : "worried"}
          size={56}
          play={reward?.n || 0}
        />
        <div className={s.titles}>
          <SectionHeading as="span" icon={FreeFrenchIcon} tone="flag-1">
            Français libre
          </SectionHeading>
          <h3 className={s.title}>
            {secured ? "Série assurée pour aujourd’hui" : `${STREAK_MINUTES - Math.min(today, STREAK_MINUTES - 1)} min pour garder votre série`}
            <HelpTip text="French you choose yourself, outside the programme: a podcast, a video, an article, or speaking aloud. It doesn't add to the programme's hours, but 20 minutes or more in a day keeps your streak going." />
          </h3>
        </div>
        {onRefresh && (
          <ControlButton variant="icon" tooltip="Actualiser les suggestions" disabled={loading} onClick={onRefresh}>
            <RefreshIcon size={iconSize.md} />
          </ControlButton>
        )}
        <span className={s.goal} role="img" aria-label={`${today} minutes sur ${STREAK_MINUTES}`} data-secured={secured || undefined}>
          <svg viewBox="0 0 36 36">
            <circle className={s.goalTrack} cx="18" cy="18" r="15" pathLength={100} />
            <circle className={s.goalFill} cx="18" cy="18" r="15" pathLength={100} style={{ strokeDasharray: `${Math.round(ring * 100)} 100` }} />
          </svg>
          <strong>{Math.min(today, 99)}</strong>
          <small>/ {STREAK_MINUTES}</small>
          {reward && (
            <span key={reward.n} className={s.reward}>
              +{reward.minutes} min
            </span>
          )}
        </span>
      </header>

      {logs.length > 0 && (
        <ul className={s.logs} aria-label="Votre Français libre aujourd’hui" data-part="free-french-logs">
          {logs.map((log) => (
            <li key={log.id} className={`${s.log} motion-enter`}>
              <CorrectIcon size={iconSize.sm} aria-hidden="true" />
              <span className={s.logText}>
                {log.title} · {formatMinutes(log.minutes)}
              </span>
              {onRemove && (
                <ControlButton
                  variant="icon"
                  size="inline"
                  tooltip="Retirer ce moment"
                  aria-label={`Retirer ${log.title}`}
                  onClick={() => void onRemove(log.id).catch(() => setError("Ce moment n’a pas pu être retiré. Réessayez."))}
                >
                  <CancelIcon size={iconSize.sm} />
                </ControlButton>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && !doing && (
        <p role="alert" className={s.prompt}>
          {error}
        </p>
      )}

      <Tabs<FreeKind>
        size="row"
        label="Type de pratique"
        value={kind}
        onChange={(next) => {
          setKind(next);
          setDoing(null);
        }}
        items={KINDS.map((k) => ({ id: k.id, label: k.label, icon: <k.icon size={iconSize.sm} /> }))}
      />

      {doing ? (
        <div className={`${s.finish} motion-step-forward`} data-part="free-french-finish">
          <p className={s.doing}>
            <span className={s.logo}>{initials(doing.source)}</span>
            <span>
              <strong>{doing.title}</strong>
              <small>{doing.source}</small>
            </span>
          </p>
          <div className={s.field}>
            <span className={s.ask}>Combien de temps ?</span>
            <div className={s.chips} role="group" aria-label="Temps passé">
              {MINUTES.map((m) => (
                <Chip key={m} selected={minutes === m} onClick={() => setMinutes(m)}>
                  {m === 45 ? "45 min et +" : formatMinutes(m)}
                </Chip>
              ))}
            </div>
          </div>
          <TextField label="Une note (facultatif)" placeholder="Épisode 3, deux expressions…" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className={s.actions}>
            <ControlButton variant="secondary" size="row" icon={<LaterIcon size={iconSize.md} />} onClick={() => setDoing(null)}>
              Plus tard
            </ControlButton>
            <ControlButton variant="primary" size="row" icon={<CorrectIcon size={iconSize.md} />} disabled={saving} onClick={() => void finish()}>
              {saving ? "Enregistrement…" : "J’ai terminé"}
            </ControlButton>
          </div>
          {error && (
            <p role="alert" className={s.prompt}>
              {error}
            </p>
          )}
        </div>
      ) : loading ? (
        <p className={s.prompt} role="status">
          Recherche des épisodes, vidéos et articles du jour…
        </p>
      ) : (
        <ul className={s.rows} key={kind}>
          {shown.map((option, i) => {
            const isPick = option.id === pick?.id;
            return (
              <li key={option.id} className={`${s.row} motion-enter`} data-pick={isPick || undefined} style={{ "--motion-order": i } as CSSProperties}>
                <span className={s.logo}>{initials(option.source)}</span>
                <span className={s.rowText}>
                  {isPick && (
                    <span className={s.pick}>
                      <AiIcon size={iconSize.sm} aria-hidden="true" /> Suggestion du jour
                    </span>
                  )}
                  <strong>{option.title}</strong>
                  <small>
                    {option.source} · {formatMinutes(option.minutes)}
                    {option.level ? ` · ${option.level}` : ""}
                  </small>
                  {isPick && <em className={s.reason}>{pick!.reason}</em>}
                  {option.prompt && <span className={s.prompt}>{option.prompt}</span>}
                </span>
                <ControlButton
                  variant={isPick ? "primary" : "secondary"}
                  size="row"
                  icon={option.href ? <GoIcon size={iconSize.md} /> : <PlayIcon size={iconSize.md} />}
                  onClick={() => start(option)}
                >
                  {option.href ? "Ouvrir" : "C’est parti"}
                </ControlButton>
              </li>
            );
          })}
        </ul>
      )}
    </Surface>
  );
}
