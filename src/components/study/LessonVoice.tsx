// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LessonAudioVersion } from "@/lib/activity-audio-versions";
import { LESSON_APP_VOICE } from "@/lib/audio/config";
import { LESSON_NARRATOR_ID } from "@/lib/audio/lesson-script";
import {
  PREMIUM_VOICE_NAME,
  premiumRetryRequest,
  premiumSpend,
} from "@/lib/audio/premium-flow";
import { useVoiceDefault } from "@/lib/use-voice-default";
import type { ListeningAudio } from "@/lib/listening-audio";
import { useAIProvider } from "@/lib/use-ai-provider";
import { AudioTrouble, AudioVersions, audioCard as c, type AudioRow } from "@/components/audio/AudioCard";
import ListeningAvatar from "@/components/flashcards/ListeningAvatar";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import ControlButton from "@/components/ui/ControlButton";
import {
  ListenIcon,
  PremiumVoiceIcon,
  iconSize,
} from "@/components/ui/icons";
import AudioMaking, { audioStarted, type AudioStarted } from "@/components/flashcards/AudioMaking";
import s from "./LessonVoice.module.css";
import { ReportFailureButton } from "@/components/ui/ProblemReport";

const POLL_MS = 1500;
const choiceKey = (lessonId: string) => `frenchprep:lesson-voice:${lessonId}`;
function savedChoice(lessonId: string) {
  try {
    return localStorage.getItem(choiceKey(lessonId));
  } catch {
    return null;
  }
}
function saveChoice(lessonId: string, id: string) {
  try {
    localStorage.setItem(choiceKey(lessonId), id);
  } catch {
    // Only a convenience: the lesson opens on its usual audio next time.
  }
}
const voiceLabel = (version: LessonAudioVersion) =>
  version.provider === "elevenlabs"
    ? PREMIUM_VOICE_NAME
    : `Voix ${version.voiceNames[LESSON_NARRATOR_ID] || ""}`.trim();
const ORIGINAL = "original";

async function post(lessonId: string, body: object) {
  const response = await fetch(`/api/lessons/${lessonId}/audio`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(data.error || "La voix n’a pas pu être préparée.");
  return data;
}

/**
 * What lets a lesson be heard in a voice: making one, following it, and choosing between it and
 * the lesson's real audio, which always stays. Two voices can be made: the free one, on this
 * machine, and the premium one, which shows its cost and asks before anything is spent. Réglages
 * says which one is offered first; the learner can pick the other on any lesson.
 */
export default function LessonVoice({
  lessonId,
  hasMedia,
  onSelect,
}: {
  lessonId: string;
  /** The lesson has real audio or video of its own. */
  hasMedia: boolean;
  /** The recording to play instead of the lesson's own audio, or null for its own audio. */
  onSelect: (audio: ListeningAudio | null) => void;
}) {
  const { provider } = useAIProvider();
  const { confirm, confirmDialog } = useConfirmDialog();
  const [voiceDefault] = useVoiceDefault();
  const [estimating, setEstimating] = useState(false);
  const [versions, setVersions] = useState<LessonAudioVersion[] | null>(null);
  const [blocker, setBlocker] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [making, setMaking] = useState<AudioStarted | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const choose = useCallback(
    (id: string, list: LessonAudioVersion[]) => {
      const version = list.find((item) => item.id === id && item.audio);
      setSelected(version ? id : ORIGINAL);
      onSelectRef.current(version?.audio ?? null);
    },
    [],
  );
  const refresh = useCallback(async () => {
    const response = await fetch(`/api/lessons/${lessonId}/audio`, {
      cache: "no-store",
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok)
      throw new Error(data.error || "Les voix n’ont pas pu être lues.");
    setVersions(data.versions);
    setBlocker(data.blocker);
    return data.versions as LessonAudioVersion[];
  }, [lessonId]);

  useEffect(() => {
    let live = true;
    refresh()
      .then((list) => {
        if (!live) return;
        const ready = list.filter((item) => item.status === "ready");
        const saved = savedChoice(lessonId);
        // Real audio stays the lesson's audio unless the learner chose otherwise.
        if (saved && ready.some((item) => item.id === saved)) choose(saved, list);
        else if (!hasMedia && ready[0]) choose(ready[0].id, list);
        else setSelected(ORIGINAL);
      })
      .catch((error: Error) => live && setProblem(error.message));
    return () => {
      live = false;
    };
  }, [choose, hasMedia, lessonId, refresh]);

  const working = versions?.find((item) =>
    ["queued", "running"].includes(item.status),
  );
  const latestFree = versions?.find((item) => item.provider !== "elevenlabs");
  const failed =
    !working && latestFree?.status === "failed" ? latestFree : undefined;
  // Going on with a paid recording can spend, so it asks first (see `resumePremium`).
  const latestPremium = versions?.find((item) => item.provider === "elevenlabs");
  const premiumFailed =
    !working && latestPremium?.status === "failed" ? latestPremium : undefined;
  useEffect(() => {
    if (!working) return;
    const timer = setInterval(() => {
      refresh()
        .then((list) => {
          const done = list.find(
            (item) => item.id === working.id && item.status === "ready",
          );
          if (done) {
            saveChoice(lessonId, done.id);
            choose(done.id, list);
          }
        })
        .catch(() => {});
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [choose, lessonId, refresh, working]);

  async function act(run: () => Promise<unknown>) {
    setBusy(true);
    setProblem("");
    try {
      await run();
      await refresh();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Action impossible.");
    } finally {
      setBusy(false);
    }
  }
  const create = () =>
    act(async () => {
      const { version } = await post(lessonId, {
        action: "quote",
        aiProvider: provider,
        choice: { provider: LESSON_APP_VOICE, voices: {} },
      });
      await post(lessonId, { action: "generate", id: version.id });
      setMaking(audioStarted(version.id));
    });
  const resume = (id: string) =>
    act(async () => {
      await post(lessonId, { action: "generate", id });
      setMaking(audioStarted(id));
    });
  /** The cost first, then the yes. A quote nobody confirmed is deleted so none are left behind. */
  const createPremium = () =>
    act(async () => {
      setEstimating(true);
      let quoted: { id: string; estimatedCredits: number };
      let remaining: number | undefined;
      try {
        const answer = await post(lessonId, {
          action: "quote",
          aiProvider: provider,
          narrator: "female",
          choice: { provider: "elevenlabs", voices: {} },
        });
        quoted = answer.version;
        remaining = answer.remaining;
      } finally {
        setEstimating(false);
      }
      const spend = premiumSpend({
        credits: quoted.estimatedCredits,
        remaining,
        subject: "cette leçon",
      });
      const confirmed = "request" in spend && (await confirm(spend.request));
      if (!confirmed) {
        await post(lessonId, { action: "delete", id: quoted.id }).catch(() => {});
        if ("blocked" in spend) throw new Error(spend.blocked);
        return;
      }
      await post(lessonId, {
        action: "generate",
        id: quoted.id,
        confirmedCredits: quoted.estimatedCredits,
      });
      setMaking(audioStarted(quoted.id));
    });
  /** A stopped premium recording: says what would be paid, and if a block may be paid twice. */
  const resumePremium = (version: LessonAudioVersion) =>
    act(async () => {
      const state = await post(lessonId, { action: "resume-state", id: version.id });
      const asked = await confirm(
        premiumRetryRequest({
          received: state.received,
          total: state.total,
          payAgain: state.payAgain,
          estimatedCredits: version.estimatedCredits,
        }),
      );
      if (!asked) return;
      await post(lessonId, {
        action: "generate",
        id: version.id,
        confirmedCredits: version.estimatedCredits,
        ...(state.payAgain ? { payAgain: true } : {}),
      });
      setMaking(audioStarted(version.id));
    });

  if (!versions)
    return problem ? <p className={s.problem}>{problem}</p> : null;
  const ready = versions.filter((item) => item.status === "ready");
  const canCreate = !blocker && !working && !ready.length;
  const canCreatePremium =
    !blocker &&
    !working &&
    !premiumFailed &&
    !ready.some((item) => item.provider === "elevenlabs");
  const message = !hasMedia && !ready.length;
  const showChoices = ready.length > 0 && (hasMedia || ready.length > 1);
  if (
    !message &&
    !showChoices &&
    !working &&
    !failed &&
    !premiumFailed &&
    !canCreate &&
    !canCreatePremium &&
    !problem
  )
    return null;
  const premiumFirst = voiceDefault === "premium";
  const made = versions.find((item) => item.id === making?.id);
  const heard = ready.find((item) => item.id === selected);
  const dateOf = (version: LessonAudioVersion) => new Date(version.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  const resuming = [failed, premiumFailed].filter((item) => !!item);
  const rows: AudioRow[] = [
    ...(hasMedia && ready.length ? [{
      id: ORIGINAL, voice: "original", state: selected === ORIGINAL ? "heard" as const : "ready" as const, about: "avec la leçon",
      act: { label: "Écouter", name: "Audio d’origine", run: () => { saveChoice(lessonId, ORIGINAL); choose(ORIGINAL, versions); } },
    }] : []),
    ...(showChoices ? ready : []).map((item): AudioRow => ({
      id: item.id, voice: item.provider, name: voiceLabel(item), state: selected === item.id ? "heard" : "ready", about: dateOf(item),
      act: { label: "Écouter", name: voiceLabel(item), run: () => { saveChoice(lessonId, item.id); choose(item.id, versions); } },
    })),
    ...(working ? [{ id: working.id, voice: working.provider, state: "working" as const, share: working.total ? Math.round((working.completed / working.total) * 100) : undefined, about: working.stage }] : []),
    ...resuming.map((item): AudioRow => ({
      id: item.id, voice: item.provider, state: "stopped", error: item.error, report: item.error && <ReportFailureButton where="Lesson voice" error={item.error} />,
      act: item.provider === "elevenlabs" ? { label: "Reprendre", name: "Reprendre la voix premium", run: () => void resumePremium(item) } : { label: "Reprendre", name: "Reprendre la voix", run: () => void resume(item.id) },
    })),
  ];
  const free = canCreate && !failed && (
    <ControlButton key="free" size="row" variant={premiumFirst ? "secondary" : "primary"} icon={<ListenIcon size={iconSize.md} aria-hidden="true" />} disabled={busy} onClick={create}>Créer une voix</ControlButton>
  );
  const premium = canCreatePremium && (
    <ControlButton key="premium" size="row" variant={premiumFirst ? "primary" : "secondary"} icon={<PremiumVoiceIcon size={iconSize.md} aria-hidden="true" />} disabled={busy} onClick={createPremium}>{PREMIUM_VOICE_NAME}</ControlButton>
  );
  const offers = [premiumFirst ? premium : free, premiumFirst ? free : premium].filter(Boolean);
  const [title, text] = working ? ["L’audio se crée", "Vous pouvez continuer pendant ce temps."]
    : heard ? [voiceLabel(heard), "C’est la voix de cette leçon en ce moment."]
    : hasMedia ? ["Audio d’origine", offers.length ? "Vous pouvez aussi donner une autre voix à cette leçon." : ""]
    : ["Pas encore de voix", blocker || "Cette leçon n’a pas d’audio. Donnez-lui une voix pour l’écouter."];
  return (
    <section className={`${c.card} ${s.voice}`} aria-label="Voix de la leçon">
      <div className={s.line}>
        <span className={c.face}><ListeningAvatar seed={`lesson:${lessonId}`} gender="female" small /></span>
        <div><h2>{title}</h2>{text && <p>{text}</p>}</div>
        {(offers.length > 0 || estimating) && <footer className={c.foot}>{estimating ? <small role="status">Calcul du coût de la voix premium…</small> : offers}</footer>}
      </div>
      {problem && <AudioTrouble>{problem}</AudioTrouble>}
      {rows.length > 0 && <AudioVersions rows={rows} disabled={busy} />}
      {confirmDialog}
      <AudioMaking
        started={making}
        work={made ?? null}
        url={`/api/lessons/${lessonId}/audio`}
        retry={made && (() => void (made.provider === "elevenlabs" ? resumePremium(made) : resume(made.id)))}
        onClose={() => setMaking(null)}
      />
    </section>
  );
}
