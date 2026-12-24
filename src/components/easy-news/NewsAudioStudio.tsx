// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { PREMIUM_STABILITY } from "@/lib/audio/config";
import Link from "next/link";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  AudioLines,
  ChevronDown,
  Clapperboard,
  TvMinimalPlay,
} from "lucide-react";
import { AddIcon, AiIcon, CloseIcon, ContinueIcon, CorrectIcon, DisclosureIcon, iconSize, ListenIcon, LoadingIcon, OptionsIcon, PauseIcon, PlayIcon, RefreshIcon, RestartIcon } from "@/components/ui/icons";
import ControlButton from "@/components/ui/ControlButton";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { premiumSpend } from "@/lib/audio/premium-flow";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { post } from "@/components/ui";
import {
  stopFrenchAudio,
  getPersonaFromVoice,
  subscribeAudioSettings,
  AUDIO_STATE_EVENT,
  AVAILABLE_VOICES,
  type KaraokeProgress,
} from "@/lib/audioSettings";
import {
  easyNewsDailyDigestSpeechSegments,
  type EasyNewsDailyDigest,
} from "@/lib/easy-news-digest";
import type { NewsBroadcastSource } from "@/lib/news-broadcast";
import NewsBroadcast from "./NewsBroadcast";
import NewsIdentityPanel from "./NewsIdentityPanel";
import { unlockNewsSound } from "@/lib/news-sound";
import type { ElevenLabAccount } from "@/lib/audio-lab-elevenlabs";
import type {
  NewsAudioSettings,
  NewsAudioVersion,
  NewsDirection,
} from "@/lib/news-audio";
import { audioParts } from "@/lib/audio-work";
import { useTrackedAudio } from "@/lib/now-playing";
import { AudioCast, AudioCost, AudioPath, AudioTrouble, AudioVersions, audioCard as c, type AudioRow } from "@/components/audio/AudioCard";
import SoundBars from "@/components/ui/SoundBars";
import { creditsWord } from "@/lib/audio/premium-flow";
import AudioMaking, { audioStarted, type AudioStarted } from "@/components/flashcards/AudioMaking";
import s from "./NewsAudioStudio.module.css";
import { ReportFailureButton } from "@/components/ui/ProblemReport";

async function read<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Lecture indisponible.");
  return data;
}
const message = (error: unknown) =>
  error instanceof Error ? error.message : "Cette action n’a pas abouti.";

export default function NewsAudioStudio({
  dateKey,
  sourceScript,
  provider,
  playing,
  paused,
  onDefaultPlay,
  onStopDefault,
  panelTarget,
  onPanelChange,
  broadcastTarget,
  onBroadcastChange,
  digest,
  sources,
  activeText,
  progress,
  defaultError,
  onDefaultChapter,
  onReadSource,
  onReviewWords,
}: {
  dateKey: string;
  sourceScript: string;
  provider: string;
  playing: boolean;
  paused: boolean;
  onDefaultPlay: () => void;
  onStopDefault: () => void;
  panelTarget: HTMLElement | null;
  onPanelChange: (open: boolean) => void;
  broadcastTarget: HTMLElement | null;
  onBroadcastChange: (open: boolean) => void;
  digest: EasyNewsDailyDigest;
  sources: NewsBroadcastSource[];
  activeText: string;
  progress: KaraokeProgress | null;
  defaultError: string;
  onDefaultChapter: (segmentIndex: number) => void;
  onReadSource: (url: string) => void;
  onReviewWords: () => void;
}) {
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [appVoice, setAppVoice] = useState({
    name: "Le journal",
    gender: "female" as "female" | "male",
  });
  const broadcastTrigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const [panelPresent, setPanelPresent] = useState(false);
  const [panelClosing, setPanelClosing] = useState(false);
  const [recordingPlaying, setRecordingPlaying] = useState(false);
  const panel = useRef<HTMLElement>(null),
    elevenTrigger = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closing = useRef(false);
  const [engine, setEngine] = useState<"app" | "elevenlabs">("app");
  const [account, setAccount] = useState<ElevenLabAccount | null>(null);
  const [accountLoading, setAccountLoading] = useState(false);
  const [script, setScript] = useState(sourceScript);
  const [instructions, setInstructions] = useState(
    "Une présentation journalistique claire et sobre, avec des transitions nettes entre les sujets.",
  );
  const [settings, setSettings] = useState<NewsAudioSettings>({
    voiceId: "",
    stability: PREMIUM_STABILITY.steady,
    delivery: "measured",
    maxCredits: 5000,
  });
  const [direction, setDirection] = useState<NewsDirection>({ cues: [] });
  const [directed, setDirected] = useState(false);
  const [quote, setQuote] = useState<NewsAudioVersion | null>(null);
  const [versions, setVersions] = useState<NewsAudioVersion[]>([]);
  const [selected, setSelected] = useState("");
  const { confirm, confirmDialog } = useConfirmDialog();
  const [picking, setPicking] = useState(false);
  const [making, setMaking] = useState<AudioStarted | null>(null);
  const [busy, setBusy] = useState<"director" | "quote" | "generate" | null>(
    null,
  );
  const [error, setError] = useState("");
  const [pollPaused, setPollPaused] = useState(false);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const revision = useRef(0),
    preview = useRef<HTMLAudioElement | null>(null),
    audio = useRef<HTMLAudioElement>(null);
  const selectedVersion =
    versions.find((item) => item.id === selected) ||
    versions.find(
      (item) => item.status === "ready" && item.matchesCurrentDigest !== false,
    ) ||
    versions.find((item) => item.status === "ready");
  const working = versions.find((item) =>
    ["queued", "running"].includes(item.status),
  );
  const voices =
    account?.voices?.filter((voice) => voice.language === "fr") || [];
  const chosenVoice = voices.find((voice) => voice.id === settings.voiceId);
  const lastWorking = useRef<string | null>(null);
  useEffect(() => {
    setAppVoice(getPersonaFromVoice());
    return subscribeAudioSettings(() => setAppVoice(getPersonaFromVoice()));
  }, []);
  useEffect(() => {
    const sync = (event: Event) => {
      const detail = (
        event as CustomEvent<{ text?: string; modelName?: string }>
      ).detail;
      if (
        !detail?.text ||
        !easyNewsDailyDigestSpeechSegments(digest).includes(detail.text)
      )
        return;
      const voice = AVAILABLE_VOICES.find(
        (item) => item.name === detail.modelName,
      );
      if (voice) setAppVoice(getPersonaFromVoice(voice.id));
    };
    window.addEventListener(AUDIO_STATE_EVENT, sync);
    return () => window.removeEventListener(AUDIO_STATE_EVENT, sync);
  }, [digest]);
  useEffect(() => {
    if (!recordingPlaying) return;
    let frame = 0,
      last = 0;
    const tick = (now: number) => {
      if (now - last > 60) {
        setTime(audio.current?.currentTime || 0);
        last = now;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [recordingPlaying]);
  useEffect(() => {
    if (working) {
      lastWorking.current = working.id;
      return;
    }
    const finished = versions.find((item) => item.id === lastWorking.current);
    if (finished?.balanceAfter !== undefined)
      setAccount((old) =>
        old ? { ...old, remaining: finished.balanceAfter } : old,
      );
    lastWorking.current = null;
  }, [versions, working]);

  function invalidate(clearDirection = false) {
    revision.current++;
    setQuote(null);
    setError("");
    if (clearDirection) {
      setDirection({ cues: [] });
      setDirected(false);
    }
  }
  const loadVersions = useCallback(async () => {
    const result = await read<{ versions: NewsAudioVersion[] }>(
      `/api/easy-news/audio?dateKey=${dateKey}`,
    );
    setVersions(result.versions);
    return result.versions;
  }, [dateKey]);
  async function refresh() {
    setAccountLoading(true);
    setError("");
    setPollPaused(false);
    invalidate();
    const results = await Promise.allSettled([
      read<ElevenLabAccount>("/api/audio-lab/elevenlabs"),
      loadVersions(),
    ]);
    const accountResult = results[0];
    if (accountResult.status === "fulfilled") {
      const next = accountResult.value;
      setAccount(next);
      const available =
        next.voices?.filter((voice) => voice.language === "fr") || [];
      setSettings((old) => ({
        ...old,
        voiceId: available.some((voice) => voice.id === old.voiceId)
          ? old.voiceId
          : available.find((voice) =>
              ["ucMmKRQbfDEYyb2IIGax", "jfEwztGDkpbpy89xeku6"].includes(
                voice.id,
              ),
            )?.id ||
            available[0]?.id ||
            "",
      }));
    } else setError(message(accountResult.reason));
    if (results[1].status === "rejected") setError(message(results[1].reason));
    setAccountLoading(false);
  }
  useEffect(() => {
    if (engine === "elevenlabs" && !account) void refresh();
  }, [engine]);
  useEffect(() => {
    if (engine !== "elevenlabs" || !working || pollPaused) return;
    const timer = setInterval(() => {
      void loadVersions().catch((cause) => {
        setError(message(cause));
        setPollPaused(true);
      });
    }, 1200);
    return () => clearInterval(timer);
  }, [engine, !!working, pollPaused, loadVersions]);
  useEffect(() => {
    const element = audio.current;
    setTime(0);
    return () => element?.pause();
  }, [selectedVersion?.id, selectedVersion?.audio?.url]);
  useEffect(
    () => () => {
      preview.current?.pause();
      audio.current?.pause();
      revision.current++;
    },
    [],
  );

  function openPanel() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closing.current = false;
    setPanelClosing(false);
    setPanelPresent(true);
    onPanelChange(true);
  }
  function closePanel(restoreFocus = true) {
    if (!panelPresent || closing.current) return;
    closing.current = true;
    preview.current?.pause();
    setPreviewPlaying(false);
    setPanelClosing(true);
    const reduced =
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.dataset.reducedMotion === "true";
    closeTimer.current = setTimeout(
      () => {
        setPanelPresent(false);
        setPanelClosing(false);
        closing.current = false;
        onPanelChange(false);
        if (restoreFocus) elevenTrigger.current?.focus({ preventScroll: true });
      },
      reduced ? 0 : 180,
    );
  }
  useEffect(() => {
    if (!panelPresent) return;
    const frame = requestAnimationFrame(() =>
      panel.current?.focus({ preventScroll: true }),
    );
    const escape = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        broadcastOpen ||
        event.target instanceof HTMLSelectElement ||
        document.querySelector(".global-word-menu:popover-open")
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      closePanel();
    };
    document.addEventListener("keydown", escape, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", escape, true);
    };
  }, [panelPresent, broadcastOpen]);
  useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
      onPanelChange(false);
      onBroadcastChange(false);
    },
    [onPanelChange, onBroadcastChange],
  );
  function leaveBroadcast() {
    setBroadcastOpen(false);
    onBroadcastChange(false);
    requestAnimationFrame(() =>
      broadcastTrigger.current?.focus({ preventScroll: true }),
    );
  }
  function enterBroadcast() {
    if (engine === "elevenlabs" && !selectedVersion?.audio) {
      openPanel();
      return;
    }
    if (engine === "elevenlabs")
      void loadVersions().catch((cause) => setError(message(cause)));
    unlockNewsSound();
    if (
      engine === "elevenlabs" &&
      !recordingPlaying &&
      selectedVersion?.audio &&
      time >= selectedVersion.audio.duration - 0.05
    )
      seek(0);
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closing.current = false;
    setPanelClosing(false);
    setPanelPresent(false);
    onPanelChange(false);
    preview.current?.pause();
    setPreviewPlaying(false);
    setBroadcastOpen(true);
    onBroadcastChange(true);
  }
  useEffect(() => {
    if (!broadcastOpen || !broadcastTarget) return;
    const frame = requestAnimationFrame(() =>
      broadcastTarget
        .querySelector<HTMLElement>("[data-autofocus]")
        ?.focus({ preventScroll: true }),
    );
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.querySelector("[data-news-sound-settings]:popover-open"))
        return;
      event.preventDefault();
      event.stopPropagation();
      leaveBroadcast();
    };
    document.addEventListener("keydown", escape, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", escape, true);
    };
  }, [broadcastOpen, broadcastTarget]);
  function seek(time: number) {
    if (!audio.current || !selectedVersion?.audio) return;
    const next = Math.max(0, Math.min(time, selectedVersion.audio.duration));
    audio.current.currentTime = next;
    setTime(next);
  }
  // The popup moves the same recording as the journal's own bar, which follows the element.
  useTrackedAudio(audio, selectedVersion?.id, {
    title: "Journal du jour",
    hideText: true,
    duration: () => selectedVersion?.audio?.duration || 0,
    seek,
  });
  function chooseEngine(next: typeof engine) {
    if (engine !== next) {
      onStopDefault();
      preview.current?.pause();
      audio.current?.pause();
      setPreviewPlaying(false);
      setRecordingPlaying(false);
      setEngine(next);
    }
    if (next === "elevenlabs") openPanel();
    else closePanel(false);
  }
  async function togglePlayback() {
    if (engine === "app") {
      onDefaultPlay();
      return;
    }
    const element = audio.current;
    if (!element || !selectedVersion?.audio || working) {
      openPanel();
      return;
    }
    if (recordingPlaying) {
      element.pause();
      return;
    }
    try {
      setError("");
      await element.play();
    } catch {
      setError(
        "Lecture de l’enregistrement impossible. Réessayez depuis ce panneau.",
      );
      openPanel();
    }
  }
  async function playPreview() {
    if (previewPlaying) {
      preview.current?.pause();
      setPreviewPlaying(false);
      return;
    }
    if (!chosenVoice?.preview) return;
    onStopDefault();
    audio.current?.pause();
    preview.current?.pause();
    const element = new Audio(chosenVoice.preview);
    preview.current = element;
    element.onended = () => setPreviewPlaying(false);
    element.onerror = () => {
      setError("L’extrait de cette voix est indisponible.");
      setPreviewPlaying(false);
    };
    try {
      await element.play();
      setPreviewPlaying(true);
    } catch {
      setError("L’extrait de cette voix est indisponible.");
    }
  }
  async function direct() {
    const request = ++revision.current;
    setBusy("director");
    setError("");
    setQuote(null);
    try {
      const result = await post<{ direction: NewsDirection }>(
        "/api/easy-news/audio/direct",
        { script, settings, instructions, provider },
      );
      if (request === revision.current) {
        setDirection(result.direction);
        setDirected(true);
      }
    } catch (cause) {
      if (request === revision.current) setError(message(cause));
    } finally {
      setBusy(null);
    }
  }
  async function estimate() {
    const request = ++revision.current;
    setBusy("quote");
    setError("");
    setQuote(null);
    try {
      const result = await post<{ quote: NewsAudioVersion }>(
        "/api/easy-news/audio",
        { action: "quote", dateKey, sourceScript, script, settings, direction },
      );
      if (request === revision.current) {
        setQuote(result.quote);
        setAccount((old) =>
          old ? { ...old, remaining: result.quote.remaining } : old,
        );
      }
    } catch (cause) {
      if (request === revision.current) setError(message(cause));
    } finally {
      setBusy(null);
    }
  }
  async function generate() {
    if (!quote || !quote.canGenerate || working || busy) return;
    // The recording is paid: the cost is asked first, and the same amount goes to the server.
    const spend = premiumSpend({
      credits: quote.estimatedCredits,
      remaining: quote.remaining,
      subject: "ce journal",
    });
    if ("blocked" in spend) return setError(spend.blocked);
    if (!(await confirm(spend.request))) return;
    setBusy("generate");
    setError("");
    preview.current?.pause();
    setPreviewPlaying(false);
    try {
      const result = await post<{ version: NewsAudioVersion }>(
        "/api/easy-news/audio",
        {
          action: "generate",
          dateKey,
          id: quote.id,
          confirmedCredits: quote.estimatedCredits,
        },
      );
      setVersions((old) => [
        result.version,
        ...old.filter((item) => item.id !== result.version.id),
      ]);
      setSelected(result.version.id);
      setMaking(audioStarted(result.version.id));
      setPicking(false);
      setQuote(null);
      setPollPaused(false);
    } catch (cause) {
      setError(message(cause));
      setQuote(null);
    } finally {
      setBusy(null);
    }
  }

  // The card says one thing at a time: what is heard, the voice of a new version, its cost.
  const kept = versions.filter((item) => item.status !== "quoted");
  const step = quote ? "cost" : picking || !kept.length ? "pick" : "heard";
  const title = step === "cost" ? "Prête à créer" : step === "pick" ? "Quelle voix ?" : working ? "L’audio se crée" : selectedVersion?.audio ? selectedVersion.voiceName : "Pas encore de voix";
  const text = step === "cost" ? "Une dernière confirmation avant de dépenser." : step === "pick" ? (accountLoading ? "Vérification des voix et des crédits…" : account?.configured ? `Vous verrez le coût avant de dire oui. ${(account.remaining ?? 0).toLocaleString("fr-FR")} crédits disponibles.` : "") : working ? "Vous pouvez continuer pendant ce temps." : selectedVersion?.audio ? "C’est la voix de ce journal en ce moment." : "Donnez une voix à ce journal pour l’écouter.";
  const rows = kept.map((item): AudioRow => {
    const time = new Date(item.createdAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    const making = item.status === "queued" || item.status === "running", failed = item.status === "failed", parts = audioParts(item);
    return {
      id: item.id, voice: "elevenlabs", name: item.voiceName, state: making ? "working" : failed ? "stopped" : selectedVersion?.id === item.id ? "heard" : "ready",
      about: [time, item.matchesCurrentDigest === false && "résumé précédent", failed && item.chargedCredits !== undefined && `${creditsWord(item.chargedCredits)} facturés`].filter(Boolean).join(" · "),
      share: making && parts ? Math.round((parts.done / parts.total) * 100) : undefined,
      error: failed ? item.error : undefined, report: failed && <ReportFailureButton where="News audio" error={item.error} />,
      act: making || failed ? undefined : { label: "Écouter", name: `${item.voiceName}, ${time}`, run: () => setSelected(item.id) },
    };
  });
  const playbackLabel =
    engine === "app"
      ? playing
        ? paused
          ? "Reprendre la lecture du résumé"
          : "Mettre en pause le résumé"
        : "Écouter le résumé en français"
      : working
        ? "Voir la génération du journal"
        : selectedVersion?.audio
          ? recordingPlaying
            ? "Mettre en pause l’enregistrement en voix premium"
            : "Écouter l’enregistrement en voix premium"
          : "Configurer la voix premium";
  const playbackActive =
    engine === "app" ? playing && !paused : recordingPlaying;
  return (
    <>
      <div className={s.toolbar} role="group" aria-label="Audio du journal">
        <ControlButton
          variant="icon"
          tooltip="Son de l’app"
          aria-pressed={engine === "app"}
          onClick={() => chooseEngine("app")}
        >
          <ListenIcon size={16} />
        </ControlButton>
        <ControlButton
          ref={elevenTrigger}
          variant="icon"
          tooltip="Voix premium"
          aria-pressed={engine === "elevenlabs"}
          aria-expanded={panelPresent && !panelClosing}
          aria-controls={panelPresent ? panelId : undefined}
          onClick={() => chooseEngine("elevenlabs")}
        >
          <AudioLines size={16} />
        </ControlButton>
        <span className={s.separator} aria-hidden="true" />
        <ControlButton
          variant="icon"
          className={s.playback}
          tooltip={playbackLabel}
          aria-pressed={playbackActive}
          onClick={() => void togglePlayback()}
        >
          {engine === "elevenlabs" && working ? (
            <LoadingIcon size={16} className="spin" />
          ) : playbackActive ? (
            <PauseIcon size={16} />
          ) : (
            <PlayIcon size={16} />
          )}
        </ControlButton>
        <ControlButton
          ref={broadcastTrigger}
          variant="icon"
          tooltip="Regarder le journal"
          aria-pressed={broadcastOpen}
          onClick={enterBroadcast}
        >
          <TvMinimalPlay size={16} />
        </ControlButton>
        {selectedVersion?.status === "ready" && selectedVersion.audio && (
          <audio
            ref={audio}
            key={selectedVersion.id}
            hidden
            preload="none"
            src={selectedVersion.audio.url}
            aria-label={`Journal enregistré · ${selectedVersion.voiceName}`}
            onPlay={() => {
              stopFrenchAudio();
              onStopDefault();
              preview.current?.pause();
              setPreviewPlaying(false);
              setRecordingPlaying(true);
            }}
            onPause={() => setRecordingPlaying(false)}
            onEnded={() => {
              setRecordingPlaying(false);
              setTime(selectedVersion.audio?.duration || 0);
            }}
            onError={() => {
              setRecordingPlaying(false);
              setError(
                "L’enregistrement ne peut pas être lu. Réessayez la lecture ou choisissez une autre version.",
              );
            }}
            onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
          />
        )}
      </div>
      {broadcastOpen &&
        broadcastTarget &&
        createPortal(
          <NewsBroadcast
            digest={digest}
            sources={sources}
            dateKey={dateKey}
            engine={engine}
            voice={
              engine === "app"
                ? appVoice
                : {
                    name: selectedVersion?.voiceName || "Le journal",
                    gender:
                      selectedVersion?.voiceGender ||
                      (voices.find(
                        (voice) =>
                          voice.id === selectedVersion?.settings.voiceId,
                      )?.gender === "male"
                        ? "male"
                        : "female"),
                  }
            }
            active={playbackActive}
            defaultPlaying={playing}
            activeText={activeText}
            progress={progress}
            version={selectedVersion}
            time={time}
            error={engine === "app" ? defaultError : error}
            onToggle={() => void togglePlayback()}
            onStop={() => {
              if (engine === "app") onStopDefault();
              else audio.current?.pause();
            }}
            onReadSource={(url) => {
              onStopDefault();
              audio.current?.pause();
              leaveBroadcast();
              onReadSource(url);
            }}
            onReviewWords={() => {
              onStopDefault();
              audio.current?.pause();
              leaveBroadcast();
              onReviewWords();
            }}
            onExit={leaveBroadcast}
            onSeek={seek}
            onRestart={() => {
              if (engine === "app") onDefaultChapter(0);
              else {
                seek(0);
                if (!recordingPlaying) void togglePlayback();
              }
            }}
            onChapter={(index) =>
              onDefaultChapter(
                easyNewsDailyDigestSpeechSegments(digest).indexOf(
                  digest.sections[index].summary,
                ),
              )
            }
          />,
          broadcastTarget,
        )}
      {panelPresent &&
        panelTarget &&
        createPortal(
          <aside
            ref={panel}
            id={panelId}
            tabIndex={-1}
            className={`${c.card} ${s.panel}`}
            aria-label="Voix premium du journal"
            data-closing={panelClosing || undefined}
          >
            <header className={s.panelHeading}>
              {step === "heard" ? <small>{account?.configured && typeof account.remaining === "number" ? `${account.remaining.toLocaleString("fr-FR")} crédits disponibles` : "La voix du journal"}</small> : <AudioPath at={step === "cost" ? 1 : 0} onBack={() => { if (quote) return setQuote(null); setPicking(false); }} />}
              <ControlButton variant="icon" tooltip="Actualiser les voix et les crédits" disabled={accountLoading || !!busy} onClick={() => void refresh()}><RefreshIcon size={iconSize.md} className={accountLoading ? "motion-turn" : undefined} /></ControlButton>
              <ControlButton variant="icon" tooltip="Fermer le panneau audio" onClick={() => closePanel()}><CloseIcon size={iconSize.md} /></ControlButton>
            </header>
            <div key={step} className={`${c.step} ${s.eleven} motion-step-forward`}>
              {step !== "cost" && <AudioCast
                people={[{
                  id: "reporter",
                  name: "Votre journaliste",
                  gender: (step === "heard" ? selectedVersion?.voiceGender : chosenVoice?.gender) === "male" ? "male" : "female",
                  seed: `news:${step === "heard" ? selectedVersion?.settings.voiceId : settings.voiceId}`,
                  voice: (step === "heard" ? selectedVersion?.voiceName : chosenVoice?.name.split(" - ")[0]) || "Voix à choisir",
                  speaking: recordingPlaying || previewPlaying,
                  sample: step === "pick" && (
                    <ControlButton variant="icon" tooltip={previewPlaying ? "Arrêter l’extrait de la voix" : "Écouter un extrait existant de la voix · aucune génération"} disabled={!chosenVoice?.preview} onClick={() => void playPreview()}>
                      {previewPlaying ? <SoundBars /> : <PlayIcon size={iconSize.md} />}
                    </ControlButton>
                  ),
                }]}
              />}
              <h2>{title}</h2>
              {text && <p>{text}</p>}
              {error && <AudioTrouble>{error}</AudioTrouble>}
              {step === "heard" && (
                <section className={s.recordings} aria-label="Enregistrements du journal">
                  <AudioVersions rows={rows} disabled={!!busy} />
                  {selectedVersion?.status === "ready" &&
                    selectedVersion.audio && (
                      <div className={s.savedAudio} key={selectedVersion.id}>
                        <div className={s.seekRow}>
                          <input
                            type="range"
                            min={0}
                            max={selectedVersion.audio.duration}
                            step={0.1}
                            value={Math.min(
                              time,
                              selectedVersion.audio.duration,
                            )}
                            aria-label="Position dans l’enregistrement"
                            onChange={(event) => {
                              const value = Number(event.target.value);
                              if (audio.current)
                                audio.current.currentTime = value;
                              setTime(value);
                            }}
                          />
                          <span>
                            {Math.floor(time / 60)}:
                            {String(Math.floor(time % 60)).padStart(2, "0")} /{" "}
                            {Math.floor(selectedVersion.audio.duration / 60)}:
                            {String(
                              Math.floor(selectedVersion.audio.duration % 60),
                            ).padStart(2, "0")}
                          </span>
                        </div>
                        <p>
                          {selectedVersion.chargedCredits !== undefined
                            ? `${selectedVersion.chargedCredits.toLocaleString("fr-FR")} crédits facturés`
                            : `≈ ${selectedVersion.estimatedCredits.toLocaleString("fr-FR")} crédits estimés`}
                          {selectedVersion.balanceAfter !== undefined
                            ? ` · ${selectedVersion.balanceAfter.toLocaleString("fr-FR")} restants après génération`
                            : ""}
                        </p>
                        <details>
                          <summary>Script de cet enregistrement</summary>
                          {selectedVersion.audio.segments.map(
                            (segment, index) => (
                              <p
                                key={index}
                                className={
                                  time >= segment.start && time < segment.end
                                    ? s.activePassage
                                    : ""
                                }
                              >
                                <InteractiveText
                                  text={segment.text}
                                  showVocabularyLink={false}
                                />
                              </p>
                            ),
                          )}
                        </details>
                      </div>
                    )}
                </section>
              )}
              {step === "pick" && account && !account.configured && (
                <p>Connectez votre compte de voix premium dans <Link href="/settings?tab=audio">Réglages</Link> pour retrouver vos voix et votre solde ici.</p>
              )}
              {step === "pick" && account?.configured && (
                <>
                      <label className={s.voicePick}>
                        La voix du journal
                        <select
                          value={settings.voiceId}
                          disabled={!!busy}
                          onChange={(event) => {
                            invalidate();
                            preview.current?.pause();
                            setPreviewPlaying(false);
                            setSettings({
                              ...settings,
                              voiceId: event.target.value,
                            });
                          }}
                        >
                          <option value="" disabled>
                            Choisir une voix française
                          </option>
                          {voices.map((voice) => (
                            <option key={voice.id} value={voice.id}>
                              {voice.name}
                              {voice.accent ? ` · ${voice.accent}` : ""}
                            </option>
                          ))}
                        </select>
                      </label>
                    {!voices.length && <p className={s.help}>Aucune voix française disponible. Ajoutez-en une à votre compte de voix premium, puis actualisez.</p>}
                  <details className={s.settings}>
                    <summary>
                      <OptionsIcon size={iconSize.md} aria-hidden="true" />
                      <span><b>Réglages du journal</b><small>{settings.delivery === "measured" ? "Posé" : "Naturel"} · {settings.stability === PREMIUM_STABILITY.steady ? "régulière" : "souple"} · {settings.maxCredits.toLocaleString("fr-FR")} crédits au plus</small></span>
                      <DisclosureIcon size={iconSize.md} className={s.disclosure} aria-hidden="true" />
                    </summary>
                    <div className={s.scriptHeading}>
                      <label htmlFor="news-audio-script">
                        Script du journal
                      </label>
                      <span>
                        {[...script].length.toLocaleString("fr-FR")} caractères
                      </span>
                      <ControlButton
                        variant="icon"
                        tooltip="Reprendre le script du résumé"
                        disabled={!!busy || script === sourceScript}
                        onClick={() => {
                          invalidate(true);
                          setScript(sourceScript);
                        }}
                      >
                        <RestartIcon size={14} />
                      </ControlButton>
                    </div>
                    <textarea
                      id="news-audio-script"
                      value={script}
                      maxLength={20000}
                      rows={4}
                      lang="fr"
                      disabled={!!busy}
                      onChange={(event) => {
                        invalidate(true);
                        setScript(event.target.value);
                      }}
                    />
                    <div className={s.options}>
                      <fieldset>
                        <legend>Rythme de lecture</legend>
                        <div>
                          {[
                            ["measured", "Posé"],
                            ["natural", "Naturel"],
                          ].map(([id, label]) => (
                            <ControlButton
                              key={id}
                              aria-pressed={settings.delivery === id}
                              disabled={!!busy}
                              onClick={() => {
                                invalidate(true);
                                setSettings({
                                  ...settings,
                                  delivery: id as NewsAudioSettings["delivery"],
                                });
                              }}
                            >
                              {label}
                            </ControlButton>
                          ))}
                        </div>
                      </fieldset>
                      <fieldset>
                        <legend>Interprétation</legend>
                        <div>
                          <ControlButton
                            aria-pressed={settings.stability === PREMIUM_STABILITY.steady}
                            disabled={!!busy}
                            onClick={() => {
                              invalidate();
                              setSettings({ ...settings, stability: PREMIUM_STABILITY.steady });
                            }}
                          >
                            Régulière
                          </ControlButton>
                          <ControlButton
                            aria-pressed={settings.stability === PREMIUM_STABILITY.natural}
                            disabled={!!busy}
                            onClick={() => {
                              invalidate();
                              setSettings({ ...settings, stability: PREMIUM_STABILITY.natural });
                            }}
                          >
                            Souple
                          </ControlButton>
                        </div>
                      </fieldset>
                      <label>
                        Plafond de crédits
                        <input
                          type="number"
                          min={1}
                          max={50000}
                          step={1}
                          value={settings.maxCredits}
                          disabled={!!busy}
                          onChange={(event) => {
                            invalidate();
                            setSettings({
                              ...settings,
                              maxCredits: Number(event.target.value),
                            });
                          }}
                        />
                      </label>
                    </div>
                    {settings.voiceId && (
                      <NewsIdentityPanel
                        voiceId={settings.voiceId}
                        dateKey={dateKey}
                        sourceScript={sourceScript}
                        onBalance={(remaining) =>
                          setAccount((old) =>
                            old ? { ...old, remaining } : old,
                          )
                        }
                      />
                    )}
                    <details className={s.director}>
                      <summary className={s.directorHeading}>
                        <Clapperboard size={18} />
                        <div>
                          <h3>Voice Director</h3>
                          <p>
                            Des transitions et une diction de journal radio. Vos
                            mots restent intacts.
                          </p>
                        </div>
                        {directed && (
                          <span>
                            <CorrectIcon size={13} /> Préparé
                          </span>
                        )}
                        <ChevronDown size={14} className={s.disclosure} />
                      </summary>
                      <label>
                        Votre intention vocale
                        <textarea
                          value={instructions}
                          maxLength={700}
                          rows={2}
                          disabled={!!busy}
                          onChange={(event) => {
                            invalidate(true);
                            setInstructions(event.target.value);
                          }}
                        />
                      </label>
                      <ControlButton
                        disabled={
                          !!busy ||
                          !settings.voiceId ||
                          script.trim().length < 20 ||
                          provider === "manual"
                        }
                        onClick={() => void direct()}
                      >
                        {busy === "director" ? (
                          <LoadingIcon size={15} className="spin" />
                        ) : (
                          <AiIcon size={15} />
                        )}
                        {busy === "director"
                          ? "Préparation de la mise en voix…"
                          : "Préparer avec Voice Director"}
                      </ControlButton>
                      {provider === "manual" && (
                        <p className={s.help}>
                          Choisissez un fournisseur IA dans les réglages pour
                          utiliser Voice Director.
                        </p>
                      )}
                      {directed && (
                        <details>
                          <summary>
                            {direction.cues.length} indication
                            {direction.cues.length === 1 ? "" : "s"} de mise en
                            voix
                          </summary>
                          {direction.cues.length ? (
                            <ol>
                              {direction.cues.map((cue, index) => (
                                <li key={index}>
                                  <b>{cue.tag}</b>
                                  <span>{cue.before}</span>
                                  <small>{cue.reason}</small>
                                </li>
                              ))}
                            </ol>
                          ) : (
                            <p>
                              La ponctuation et le rythme choisi suffisent pour
                              ce script.
                            </p>
                          )}
                        </details>
                      )}
                    </details>
                  </details>
                </>
              )}
              {step === "cost" && quote && (
                <div aria-label="Estimation des crédits" role="group">
                  <AudioCost paid credits={quote.estimatedCredits} remaining={quote.remaining} />
                  <p className={s.costNote}>{quote.characters.toLocaleString("fr-FR")} caractères, indications comprises. {quote.blocker || "Le solde et le tarif seront revérifiés avant l’enregistrement."}</p>
                </div>
              )}
              <footer className={c.foot}>
                {step === "heard" && <ControlButton variant="primary" size="row" icon={<AddIcon size={iconSize.md} />} disabled={!!working} onClick={() => { setError(""); setPicking(true); }}>Nouvelle version</ControlButton>}
                {step === "pick" && account?.configured && (
                  <ControlButton variant="primary" size="row" icon={busy === "quote" ? <LoadingIcon size={iconSize.md} className="motion-turn" /> : <ContinueIcon size={iconSize.md} />} disabled={!!busy || !settings.voiceId || script.trim().length < 20} onClick={() => void estimate()}>{busy === "quote" ? "Calcul du coût…" : "Voir le coût"}</ControlButton>
                )}
                {step === "cost" && <ControlButton variant="primary" size="row" icon={busy === "generate" ? <LoadingIcon size={iconSize.md} className="motion-turn" /> : <AiIcon size={iconSize.md} />} disabled={!!busy || !quote?.canGenerate || !!working} onClick={() => void generate()}>Créer l’audio</ControlButton>}
              </footer>
            </div>
          </aside>,
          panelTarget,
        )}
      {confirmDialog}
      <AudioMaking
        started={making}
        work={versions.find((item) => item.id === making?.id) ?? null}
        url={`/api/easy-news/audio?dateKey=${dateKey}`}
        tone="var(--tint-flag-a)"
        onClose={() => setMaking(null)}
      />
    </>
  );
}
