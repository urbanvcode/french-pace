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
  Coins,
  Headphones,
  TvMinimalPlay,
} from "lucide-react";
import { AiIcon, CloseIcon, CorrectIcon, ListenIcon, LoadingIcon, PauseIcon, PlayIcon, RefreshIcon, RestartIcon } from "@/components/ui/icons";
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
import { useTrackedAudio } from "@/lib/now-playing";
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
      setQuote(null);
      setPollPaused(false);
    } catch (cause) {
      setError(message(cause));
      setQuote(null);
    } finally {
      setBusy(null);
    }
  }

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
            className={s.panel}
            aria-label="Voix premium du journal"
            data-closing={panelClosing || undefined}
          >
            <header className={s.panelHeading}>
              <div>
                <span className={s.eyebrow}>
                  <AudioLines size={12} /> Voix premium · Français
                </span>
                <h2>La voix du journal</h2>
              </div>
              <ControlButton
                variant="icon"
                tooltip="Fermer le panneau audio"
                onClick={() => closePanel()}
              >
                <CloseIcon size={17} />
              </ControlButton>
            </header>
            <div className={s.eleven}>
              <div className={s.connection}>
                <div>
                  <span className={s.eyebrow}>Voix premium · Journal radio</span>
                  <p>
                    {accountLoading ? (
                      "Vérification des voix et des crédits…"
                    ) : account?.configured ? (
                      <>
                        <Coins size={13} />{" "}
                        {account.remaining?.toLocaleString("fr-FR") ?? "—"}{" "}
                        crédits disponibles
                      </>
                    ) : (
                      "Votre compte de voix premium habituel"
                    )}
                  </p>
                </div>
                <ControlButton
                  variant="icon"
                  tooltip="Actualiser les voix et les crédits"
                  disabled={accountLoading || !!busy}
                  onClick={() => void refresh()}
                >
                  <RefreshIcon
                    size={16}
                    className={accountLoading ? "spin" : undefined}
                  />
                </ControlButton>
              </div>
              {account && !account.configured ? (
                <div className={s.connect}>
                  <p>
                    Connectez votre compte de voix premium dans les réglages audio pour retrouver
                    vos voix et votre solde ici.
                  </p>
                  <Link href="/settings?tab=audio">
                    Ouvrir les réglages <Headphones size={14} />
                  </Link>
                </div>
              ) : (
                account?.configured && (
                  <>
                    <div className={s.voiceRow}>
                      <label>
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
                      <ControlButton
                        variant="icon"
                        tooltip={
                          previewPlaying
                            ? "Arrêter l’extrait de la voix"
                            : "Écouter un extrait existant de la voix · aucune génération"
                        }
                        disabled={!chosenVoice?.preview}
                        onClick={() => void playPreview()}
                      >
                        {previewPlaying ? (
                          <PauseIcon size={16} />
                        ) : (
                          <PlayIcon size={16} />
                        )}
                      </ControlButton>
                      <span>Voix premium · Français</span>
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
                    {!voices.length && (
                      <p className={s.help}>
                        Aucune voix française disponible. Ajoutez une voix
                        française à votre compte de voix premium, puis actualisez.
                      </p>
                    )}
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
                    {quote && (
                      <div
                        className={s.quote}
                        aria-label="Estimation des crédits"
                      >
                        <div>
                          <span>Solde actuel</span>
                          <strong>
                            {quote.remaining.toLocaleString("fr-FR")}
                          </strong>
                        </div>
                        <div>
                          <span>Estimation</span>
                          <strong>
                            ≈ {quote.estimatedCredits.toLocaleString("fr-FR")}
                          </strong>
                        </div>
                        <div>
                          <span>Solde estimé après</span>
                          <strong>
                            {Math.max(
                              0,
                              quote.remaining - quote.estimatedCredits,
                            ).toLocaleString("fr-FR")}
                          </strong>
                        </div>
                        <p>
                          {quote.characters.toLocaleString("fr-FR")} caractères,
                          indications comprises.{" "}
                          {quote.blocker ||
                            "Le solde et le tarif seront revérifiés avant la génération."}
                        </p>
                      </div>
                    )}
                    <div className={s.generateActions}>
                      <span>
                        La vérification du coût ne génère aucun audio.
                      </span>
                      <ControlButton
                        disabled={
                          !!busy ||
                          !settings.voiceId ||
                          script.trim().length < 20
                        }
                        onClick={() => void estimate()}
                      >
                        <Coins size={15} />
                        {busy === "quote"
                          ? "Vérification…"
                          : quote
                            ? "Actualiser l’estimation"
                            : "Vérifier le coût"}
                      </ControlButton>
                      {quote && (
                        <ControlButton
                          variant="primary"
                          disabled={!!busy || !quote.canGenerate || !!working}
                          onClick={() => void generate()}
                        >
                          {busy === "generate" ? (
                            <LoadingIcon size={15} className="spin" />
                          ) : (
                            <AudioLines size={15} />
                          )}
                          Générer · ≈{" "}
                          {quote.estimatedCredits.toLocaleString("fr-FR")}{" "}
                          crédits
                        </ControlButton>
                      )}
                    </div>
                  </>
                )
              )}
              {working && (
                <div className={s.progress} role="status">
                  <LoadingIcon size={16} className="spin" />
                  <div>
                    <b>Le journal prend voix…</b>
                    <span>
                      {working.stage || "Génération en cours"}. Vous pouvez
                      revenir : l’enregistrement est conservé.
                    </span>
                  </div>
                </div>
              )}
              {versions.some(
                (item) => item.status === "ready" || item.status === "failed",
              ) && (
                <section
                  className={s.recordings}
                  aria-label="Enregistrements du journal"
                >
                  <h3>Vos enregistrements</h3>
                  <div
                    className={s.versions}
                    role="group"
                    aria-label="Choisir un enregistrement"
                  >
                    {versions
                      .filter((item) => item.status === "ready")
                      .map((item, index) => (
                        <ControlButton
                          key={item.id}
                          aria-pressed={selectedVersion?.id === item.id}
                          onClick={() => setSelected(item.id)}
                        >
                          <Headphones size={13} />
                          {item.voiceName} ·{" "}
                          {new Date(item.createdAt).toLocaleTimeString(
                            "fr-FR",
                            {
                              hour: "2-digit",
                              minute: "2-digit",
                            },
                          )}
                          <span>
                            {item.matchesCurrentDigest === false
                              ? "Résumé précédent"
                              : index + 1}
                          </span>
                        </ControlButton>
                      ))}
                  </div>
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
                  {versions
                    .filter((item) => item.status === "failed")
                    .slice(0, 2)
                    .map((item) => (
                      <p className={s.error} key={item.id} role="status">
                        {item.error}
                        {item.chargedCredits !== undefined
                          ? ` · ${item.chargedCredits.toLocaleString("fr-FR")} crédits facturés`
                          : ""}
                        <ReportFailureButton where="News audio" error={item.error} />
                      </p>
                    ))}
                </section>
              )}
              {error && (
                <p role="alert" className={s.error}>
                  {error}
                </p>
              )}
            </div>
          </aside>,
          panelTarget,
        )}
      {confirmDialog}
    </>
  );
}
