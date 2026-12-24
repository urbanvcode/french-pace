// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { createElement, Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FreeListenIcon, LocalEngineIcon, OnlineEngineIcon } from "@/components/ui/icons";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { activityVoiceCast, type VoiceCastMemory } from "@/lib/activity-voice-cast";
import { premiumRetryRequest, premiumSpend } from "@/lib/audio/premium-flow";
import { useVoiceDefault } from "@/lib/use-voice-default";
import { useAIProvider } from "@/lib/use-ai-provider";
import type { ElevenLabAccount } from "@/lib/audio-lab-elevenlabs";
import type { ActivityAudioChoice, ActivityAudioVersion } from "@/lib/activity-audio-versions";
import { activityAudioExercise, type AudioExercise } from "@/lib/activity-audio-exercise";
import type { ListeningAudio } from "@/lib/listening-audio";
import AudioMaking, { audioStarted, type AudioStarted } from "./AudioMaking";

export const engines = [
  {
    id: "elevenlabs",
    name: "Voix premium",
    detail: "Dialogue expressif · utilise des crédits",
    icon: OnlineEngineIcon,
    paid: true,
  },
  {
    id: "local-natural",
    name: "Local · Naturel",
    detail: "Expressif réglé · sans crédit",
    icon: LocalEngineIcon,
    paid: false,
  },
  {
    id: "local-design",
    name: "Local · Voix décrites",
    detail: "Identités décrites · sans crédit",
    icon: LocalEngineIcon,
    paid: false,
  },
  {
    id: "standard",
    name: "Français standard",
    detail: "Voix du système · sans crédit",
    icon: FreeListenIcon,
    paid: false,
  },
] as const;

type PremiumVoice = NonNullable<ElevenLabAccount["voices"]>[number];

/**
 * The recorded voices of an activity: its engine, who speaks, a new version with its cost, and the
 * versions kept. The listening player's studio and the speaking activity's « Choisissez la voix »
 * both draw it.
 */
export function useActivityAudioStudio({
  attemptId,
  exercise: inputExercise,
  onSelect,
  onChecked,
  onEstimate,
  onStarted,
}: {
  attemptId: string;
  exercise: AudioExercise;
  onSelect: (audio: ListeningAudio | null) => void;
  /** Once the kept recordings have been looked up, whether or not one was chosen (12.3). */
  onChecked?: () => void;
  /** A new version is being prepared. */
  onEstimate?: () => void;
  /** Its recording has begun. */
  onStarted?: () => void;
}) {
  const exercise = useMemo(() => activityAudioExercise(inputExercise), [inputExercise]);
  // Opens on the free voice. The paid one is only preselected when Réglages says so, and nothing
  // is spent until its cost has been confirmed.
  const [provider, setProvider] =
      useState<ActivityAudioChoice["provider"]>("local-natural"),
    [versions, setVersions] = useState<ActivityAudioVersion[]>([]),
    [selected, setSelected] = useState("");
  const [account, setAccount] = useState<ElevenLabAccount>({
      configured: false,
    }),
    [voices, setVoices] = useState<Record<string, string>>({}),
    inheritedApplied = useRef(false),
    // Voices kept for the same people and voices heard lately, read once per activity.
    [memory, setMemory] = useState<VoiceCastMemory>({}),
    // The learner's own picks: they win over every automatic choice.
    picked = useRef<Record<string, string>>({}),
    [maxCredits] = useState(20000);
  const [quote, setQuote] = useState<ActivityAudioVersion | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const { provider: aiProvider, ready: aiReady } = useAIProvider();
  const { confirm, confirmDialog } = useConfirmDialog();
  // The recording begun here, while its popup is up.
  const [making, setMaking] = useState<AudioStarted | null>(null);
  const [voiceDefault] = useVoiceDefault();
  const engineKey = `frenchprep:audio-engine:${attemptId}`;
  const engineChosen = useRef<string | null>(null);
  useEffect(() => {
    // This activity's own choice wins over the default set in Réglages.
    if (engineChosen.current === engineKey) return;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(engineKey);
    } catch {}
    const known = engines.find((option) => option.id === saved);
    setProvider(
      known ? known.id : voiceDefault === "premium" ? "elevenlabs" : "local-natural",
    );
  }, [engineKey, voiceDefault]);
  // The saved versions and the voice account arrive after the first paint. A new version asks for
  // voices and its quote is dropped when they change, so it waits until both have answered.
  const [loaded, setLoaded] = useState({ versions: false, connection: false });
  const ready = loaded.versions && loaded.connection;
  const [refining, setRefining] = useState(false);
  const [estimating, setEstimating] = useState(false);
  const selectedRef = useRef(""),
    requestRevision = useRef(0);
  const creditedVersions = useRef(new Set<string>());
  useEffect(() => {
    const fresh = versions.filter(
      (v) =>
        v.provider === "elevenlabs" &&
        v.status === "ready" &&
        !creditedVersions.current.has(v.id),
    );
    if (fresh.length) {
      fresh.forEach((v) => creditedVersions.current.add(v.id));
      void connection();
    }
  }, [versions]);
  const active = versions.some(
    (version) => version.status === "queued" || version.status === "running",
  );
  const choose = useCallback(
    (version: ActivityAudioVersion) => {
      if (!version.audio) return;
      selectedRef.current = version.id;
      setSelected(version.id);
      onSelect(version.audio);
      try {
        localStorage.setItem(
          `frenchprep:audio-version:${attemptId}`,
          version.id,
        );
      } catch {}
    },
    [attemptId, onSelect],
  );
  const refresh = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/scheduled-activities/audio/versions?attemptId=${encodeURIComponent(attemptId)}`,
        { cache: "no-store" },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setVersions(data.versions);
      // The same person keeps their voice (a new version, a « Nouvelle pratique », the rest of
      // the day); voices heard lately wait their turn in the automatic pick.
      if (!inheritedApplied.current) {
        inheritedApplied.current = true;
        setMemory({
          kept: data.inherited || {},
          recent: Array.isArray(data.recentVoices) ? data.recentVoices : [],
        });
      }
      const current = data.versions.find(
        (version: ActivityAudioVersion) => version.id === selectedRef.current,
      );
      if (current?.status === "ready" && current.audio) choose(current);
      else if (!selectedRef.current) {
        let saved = "";
        try {
          saved =
            localStorage.getItem(`frenchprep:audio-version:${attemptId}`) || "";
        } catch {}
        const ready =
          data.versions.find(
            (v: ActivityAudioVersion) => v.id === saved && v.status === "ready",
          ) ||
          data.versions.find((v: ActivityAudioVersion) => v.status === "ready");
        if (ready) choose(ready);
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Chargement impossible.",
      );
    } finally {
      setLoaded((state) =>
        state.versions ? state : { ...state, versions: true },
      );
      onChecked?.();
    }
  }, [attemptId, choose, onChecked]);
  useEffect(() => {
    selectedRef.current = "";
    setSelected("");
    setVersions([]);
    setQuote(null);
    setMaking(null);
    setVoices({});
    setMemory({});
    picked.current = {};
    inheritedApplied.current = false;
    setLoaded((state) => ({ ...state, versions: false }));
    onSelect(null);
    void refresh();
  }, [attemptId, onSelect, refresh]);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => void refresh(), 1500);
    return () => clearInterval(timer);
  }, [active, refresh]);
  async function connection() {
    try {
      const response = await fetch("/api/audio-lab/elevenlabs", {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setAccount(data);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Connexion indisponible.",
      );
    } finally {
      setLoaded((state) =>
        state.connection ? state : { ...state, connection: true },
      );
    }
  }
  useEffect(() => {
    void connection();
  }, []);
  useEffect(
    () =>
      setVoices((current) => {
        const next = activityVoiceCast(
          exercise.speakers,
          account.voices || [],
          picked.current,
          exercise.dialoguePlan?.speakerGoals,
          attemptId,
          memory,
        );
        return JSON.stringify(current) === JSON.stringify(next)
          ? current
          : next;
      }),
    [account, exercise.speakers, exercise.dialoguePlan, attemptId, memory],
  );

  useEffect(() => {
    requestRevision.current++;
  }, [provider, voices, maxCredits, exercise, aiProvider]);
  async function command(body: unknown) {
    const response = await fetch("/api/scheduled-activities/audio/versions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    return data;
  }
  async function estimate() {
    if (!ready) return;
    const revision = ++requestRevision.current;
    setBusy(true);
    setError("");
    setQuote(null);
    setRefining(provider === "elevenlabs");
    setEstimating(true);
    onEstimate?.();
    try {
      const data = await command({
        action: "quote",
        attemptId,
        choice: {
          provider,
          voices: provider === "elevenlabs" ? voices : {},
          maxCredits,
        },
        aiProvider,
      });
      if (revision === requestRevision.current) {
        setQuote(data.version);
        setVersions((current) => [
          data.version,
          ...current.filter((version) => version.id !== data.version.id),
        ]);
        if (typeof data.remaining === "number")
          setAccount((current) => ({ ...current, remaining: data.remaining }));
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Estimation impossible.",
      );
    } finally {
      setBusy(false);
      setRefining(false);
      setEstimating(false);
    }
  }
  async function generate() {
    if (!quote) return;
    setError("");
    // A free voice spends nothing. The paid one never starts before the learner has said yes
    // to the amount shown, and the same amount goes to the server, which refuses without it.
    let confirmedCredits: number | undefined;
    if (quote.provider === "elevenlabs") {
      const spend = premiumSpend({
        credits: quote.estimatedCredits,
        remaining: account.remaining,
      });
      if ("blocked" in spend) return setError(spend.blocked);
      if (!(await confirm(spend.request))) return;
      confirmedCredits = quote.estimatedCredits;
    }
    setBusy(true);
    try {
      const data = await command({
        action: "generate",
        attemptId,
        id: quote.id,
        ...(confirmedCredits === undefined ? {} : { confirmedCredits }),
      });
      selectedRef.current = data.version.id;
      setSelected(data.version.id);
      setQuote(null);
      setMaking(audioStarted(data.version.id));
      onStarted?.();
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Génération interrompue.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function removeVersion(version: ActivityAudioVersion) {
    setBusy(true);
    setError("");
    try {
      await command({ action: "delete", attemptId, id: version.id });
      if (quote?.id === version.id) setQuote(null);
      if (selectedRef.current === version.id) {
        selectedRef.current = "";
        setSelected("");
        onSelect(null);
        localStorage.removeItem(`frenchprep:audio-version:${attemptId}`);
      }
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Suppression impossible.",
      );
    } finally {
      setBusy(false);
    }
  }
  /** Picks a stopped or failed version up. A paid one asks first, and says if a block may be paid twice. */
  async function retryVersion(version: ActivityAudioVersion) {
    setBusy(true);
    setError("");
    try {
      let body: Record<string, unknown> = {
        action: "generate",
        attemptId,
        id: version.id,
      };
      if (version.provider === "elevenlabs") {
        const state = await command({
          action: "resume-state",
          attemptId,
          id: version.id,
        });
        const asked = await confirm(
          premiumRetryRequest({
            received: state.received,
            total: state.total,
            payAgain: state.payAgain,
            estimatedCredits: version.estimatedCredits,
          }),
        );
        if (!asked) return;
        body = {
          ...body,
          confirmedCredits: version.estimatedCredits,
          ...(state.payAgain ? { payAgain: true } : {}),
        };
      }
      await command(body);
      setMaking(audioStarted(version.id));
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Reprise impossible.",
      );
    } finally {
      setBusy(false);
    }
  }
  const percent = (version: ActivityAudioVersion) =>
    version.total > 0
      ? Math.round((Math.min(version.completed, version.total) / version.total) * 100)
      : 0;
  /** The engine for this activity, remembered on this device. */
  function pickEngine(id: ActivityAudioChoice["provider"]) {
    engineChosen.current = engineKey;
    try {
      localStorage.setItem(engineKey, id);
    } catch {}
    setProvider(id);
    setQuote(null);
  }
  /** Back to no recording: the live voice speaks. */
  function clear() {
    selectedRef.current = "";
    setSelected("");
    onSelect(null);
  }
  /** Another premium voice for one person: it wins over every automatic choice. */
  function pickVoice(speakerId: string, voice: PremiumVoice) {
    setQuote(null);
    picked.current = { ...picked.current, [speakerId]: voice.id };
    setAccount((current) => ({
      ...current,
      voices: [...(current.voices || []).filter((v) => v.id !== voice.id), voice],
    }));
    setVoices((current) => ({ ...current, [speakerId]: voice.id }));
  }
  const made = versions.find((version) => version.id === making?.id);
  const dialogs = createElement(
    Fragment,
    null,
    confirmDialog,
    createElement(AudioMaking, {
      started: making,
      work: made ?? null,
      url: `/api/scheduled-activities/audio/versions?attemptId=${encodeURIComponent(attemptId)}`,
      skill: inputExercise.format === "speaking" ? "speaking" : "listening",
      retry: made && (() => void retryVersion(made)),
      onClose: () => setMaking(null),
    }),
  );
  return {
    exercise, provider, versions, selected, account, voices, quote, setQuote, busy, error, setError, aiReady, ready, refining, estimating, active,
    choose, estimate, generate, removeVersion, retryVersion, percent, pickEngine, pickVoice, clear, confirmDialog: dialogs,
  };
}
export type AudioStudio = ReturnType<typeof useActivityAudioStudio>;
