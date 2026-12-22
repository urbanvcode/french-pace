// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties } from "react";
import Chip from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import { HelpTip } from "@/components/ui/InfoTip";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import TextField from "@/components/ui/TextField";
import {
  AiIcon,
  CancelIcon,
  CorrectIcon,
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

const KINDS: { id: FreeKind; label: string; icon: typeof FreeListenIcon; tone: string }[] = [
  { id: "listen", label: "Écouter", icon: FreeListenIcon, tone: "var(--skill-listening)" },
  { id: "watch", label: "Regarder", icon: FreeWatchIcon, tone: "var(--tint-flag-b)" },
  { id: "read", label: "Lire", icon: FreeReadIcon, tone: "var(--skill-reading)" },
  { id: "speak", label: "Parler", icon: FreeSpeakIcon, tone: "var(--skill-speaking)" },
];
const MINUTES = [10, 20, 30, 45];
import { STREAK_MINUTES } from "@/lib/streak/engine";
/** « RFI · Journal en français facile »: the name that goes on the cover, then what it is. */
const names = (source: string) => {
  const [name, ...rest] = source.split(/\s*·\s*/);
  return { name, rest: rest.join(" · ") };
};

/**
 * « Français libre » (22 Dec 2026): on one side the flame inside its ring, which fills toward the 20
 * minutes that keep the streak; on the other a few covers from the learner's sources, the day's AI
 * pick first and larger. It takes the colour of the way in: to listen, watch, read or speak.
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
  const tone = KINDS.find((item) => item.id === kind)!.tone;

  return (
    <section className={`${s.panel} motion-enter`} data-part="free-french" aria-label="Français libre" style={{ "--tone": tone } as CSSProperties}>
      <Confetti trigger={party} reach={180} />
      <header className={s.side}>
        <span className={s.goal} role="img" aria-label={`${today} minutes sur ${STREAK_MINUTES}`} data-secured={secured || undefined}>
          <svg viewBox="0 0 36 36">
            <circle className={s.goalTrack} cx="18" cy="18" r="16.5" pathLength={100} />
            {ring > 0 && <circle className={s.goalFill} cx="18" cy="18" r="16.5" pathLength={100} style={{ strokeDasharray: `${Math.round(ring * 100)} 100` }} />}
          </svg>
          <FlameMascot days={Math.max(1, secured ? streak + 1 : streak)} mood={secured ? "cheer" : today > 0 ? "happy" : "worried"} size={64} play={reward?.n || 0} />
          {reward && (
            <span key={reward.n} className={s.reward}>
              +{reward.minutes} min
            </span>
          )}
        </span>
        <h2 className={s.name}>
          Français libre <HelpTip text="French you choose yourself, outside the programme: a podcast, a video, an article, or speaking aloud. It doesn't add to the programme's hours, but 20 minutes or more in a day keeps your streak going." />
        </h2>
        <p className={s.title}>{secured ? "Série assurée pour aujourd’hui" : `${STREAK_MINUTES - Math.min(today, STREAK_MINUTES - 1)} min pour garder votre série`}</p>
      </header>
      <div className={s.main}>
        <div className={s.bar}>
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
          {onRefresh && (
            <ControlButton variant="icon" size="row" tooltip="Actualiser les suggestions" disabled={loading} onClick={onRefresh}>
              <RefreshIcon size={iconSize.md} />
            </ControlButton>
          )}
        </div>
      {doing ? (
        <div className={`${s.finish} motion-step-forward`} data-part="free-french-finish">
          <p className={s.doing}>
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
        <ul className={s.covers} key={kind}>
          {shown.map((option, i) => {
            const isPick = option.id === pick?.id;
            const { name, rest } = names(option.source);
            const Go = option.href ? GoIcon : PlayIcon;
            return (
              <li key={option.id} className="motion-enter" data-pick={isPick || undefined} style={{ "--motion-order": i } as CSSProperties}>
                <SurfaceButton className={s.cover} onClick={() => start(option)}>
                  <span className={s.source}>{name}</span>
                  <span className={s.about}>
                    {isPick && (
                      <span className={s.pick}>
                        <AiIcon size={iconSize.sm} aria-hidden="true" /> Suggestion du jour
                      </span>
                    )}
                    <strong>{option.title}</strong>
                    {isPick ? <small>{pick!.reason}</small> : option.prompt ? <small>{option.prompt}</small> : rest ? <small>{rest}</small> : null}
                  </span>
                  <span className={s.foot}>
                    <small>
                      {formatMinutes(option.minutes)}
                      {option.level ? ` · ${option.level}` : ""}
                    </small>
                    <span className={s.go}>
                      <Go size={iconSize.sm} aria-hidden="true" />
                      {option.href ? "Ouvrir" : "C’est parti"}
                    </span>
                  </span>
                </SurfaceButton>
              </li>
            );
          })}
        </ul>
      )}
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

      </div>
    </section>
  );
}
