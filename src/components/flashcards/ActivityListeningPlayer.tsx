// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  Headphones,
  Coffee,
  Bus,
  Car,
  Store,
  ShoppingCart,
  Armchair,
  Clapperboard,
  Building2,
  House,
  Trees,
  TrainFront,
  MapPin,
  Phone,
  Voicemail,
  Megaphone,
  Utensils,
  Landmark,
  ShoppingBag,
  GraduationCap,
  Plane,
  CloudRain,
  Waves,
} from "lucide-react";
import {
  AudioFileIcon,
  CollapseIcon,
  ConfirmIcon,
  CorrectIcon,
  CurrentLineIcon,
  DialogueIcon,
  DisclosureIcon,
  FastIcon,
  HideTranscriptIcon,
  ImmersiveIcon,
  LevelIcon,
  ListenIcon,
  ListeningNotesIcon,
  LoadingIcon,
  LoopEndIcon,
  LoopIcon,
  LoopStartIcon,
  MuteIcon,
  OptionsIcon,
  PlayIcon,
  PreviousLineIcon,
  QuietIcon,
  RestartIcon,
  SettingsIcon,
  SlowIcon,
  SpeedIcon,
  TranscriptIcon,
  VoiceIcon,
  iconSize,
} from "@/components/ui/icons";
import AudioTransport from "@/components/ui/AudioTransport";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import SkillMark from "@/components/ui/SkillMark";
import SoundBars from "@/components/ui/SoundBars";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import TextArea from "@/components/ui/TextArea";
import t from "@/components/ui/Type.module.css";
import { AUDIO_STATE_EVENT, stopFrenchAudio } from "@/lib/audioSettings";
import { useTrackedAudio } from "@/lib/now-playing";
import {
  listeningVoices,
  recommendedListeningSpeed,
  type ListeningAudio,
  type ListeningAudioProgress,
} from "@/lib/listening-audio";
import { refineSegments } from "@/lib/audio-segments";
import type { ListeningExercise } from "@/lib/schedule/listening-content";
import {
  listeningTypeLabels,
  listeningPresentationLabels,
  type ListeningPresentation,
} from "@/lib/schedule/listening-content";
import { cleanHeadline } from "@/lib/news-title";
import AmbienceVolumeControl from "./AmbienceVolumeControl";
import ListeningPreparationProgress from "./ListeningPreparationProgress";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import s from "./ActivityListeningPlayer.module.css";
import ActivityAudioStudio from "./ActivityAudioStudio";
import Avatar from "./ListeningAvatar";
import {
  sceneLabels,
  turnEmotion,
  channelLabels,
  listeningChannel,
  type ListeningChannel,
  type ListeningScene,
  type ListeningEmotion,
} from "@/lib/listening-scene";
import { listeningPreparationLabel } from "@/lib/listening-audio-progress";
import { createSceneAmbience } from "@/lib/scene-ambience";

type Preferences = {
  voices: Record<string, string>;
  speed: number | null;
  notes: string;
  ambience?: boolean;
  recordedAmbience?: boolean;
  channels?: Record<string, ListeningChannel>;
  scene?: ListeningScene;
  ambienceLevel?: number;
};
export type ListeningLayout = "dock" | "stacked";
const DOCK_KEY = "frenchprep:listening:dock-open";
type Phase = "preparing" | "ready" | "playing" | "paused" | "error";
/** Speakers take the voice colours --voice-0 to --voice-3 (tokens.css), by their order. */
const VOICE_COUNT = 4;
const sceneIcons = {
  studio: Headphones,
  cafe: Coffee,
  office: Building2,
  home: House,
  street: MapPin,
  station: TrainFront,
  nature: Trees,
  restaurant: Utensils,
  museum: Landmark,
  shop: ShoppingBag,
  school: GraduationCap,
  airport: Plane,
  rain: CloudRain,
  beach: Waves,
  busycafe: Coffee,
  busyrestaurant: Utensils,
  busystation: TrainFront,
  busystreet: MapPin,
  heavyrain: CloudRain,
  seaside: Waves,
  bus: Bus,
  train: TrainFront,
  market: Store,
  supermarket: ShoppingCart,
  reception: Armchair,
  car: Car,
  cinema: Clapperboard,
};
const clock = (time: number) =>
  `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, "0")}`;

export default function ActivityListeningPlayer({
  exercise,
  attemptId,
  level = "B1",
  completed,
  objectives,
  presentation,
  onReveal,
  storyKey,
  layout = "dock",
}: {
  /**
   * 12.3, the user's pick of three live takes: "dock", a slim bar with the cast that stays at the top
   * above the questions and unfolds to the scene. "stacked" is the full player, everything shown.
   */
  layout?: ListeningLayout;
  exercise: Omit<ListeningExercise, "questions">;
  attemptId: string;
  /** Shared by every version of an activity: a returning character keeps
   * the same face across versions. */
  storyKey?: string;
  level?: string;
  completed: boolean;
  objectives?: ListeningExercise["listeningType"][];
  presentation?: ListeningPresentation;
  onReveal: () => Promise<void>;
}) {
  const storageKey = `frenchprep:listening:${attemptId}`;
  // News, explainers and points of view are a talk, not a conversation.
  const talk = !!presentation && presentation !== "dialogue";
  const soloVoice = exercise.speakers.length === 1;
  const recommendedPreferences = (): Preferences => ({
    voices: {},
    speed: null,
    notes: "",
    ambience: true,
    recordedAmbience: true,
    ambienceLevel: 0.9,
  });
  const [preferences, setPreferences] = useState<Preferences>(
    recommendedPreferences,
  );
  const [loaded, setLoaded] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("preparing");
  const [preparation, setPreparation] = useState<ListeningAudioProgress>({
    stage: "checking",
    completed: 0,
    total: exercise.turns.length,
    cachedTurns: 0,
    startedAt: Date.now(),
  });
  const [manifest, setManifest] = useState<ListeningAudio | null>(null);
  const [sourceAudio, setSourceAudio] = useState<ListeningAudio | null>(null);
  // The studio has looked up the kept recordings: only then can "no audio yet" be said.
  const [audioChecked, setAudioChecked] = useState(false);
  const markAudioChecked = useCallback(() => setAudioChecked(true), []);
  const selectAudio = useCallback(
    (next: ListeningAudio | null) =>
      setSourceAudio((current) => (current?.id === next?.id ? current : next)),
    [],
  );
  const [time, setTime] = useState(0),
    [seekRevision, setSeekRevision] = useState(0),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  const [settingsTab, setSettingsTab] = useState<"voices" | "scene">("voices");
  const ambiencePreview = useRef<ReturnType<typeof createSceneAmbience>>(null);
  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false),
    [draft, setDraft] = useState<Preferences>(preferences);
  const [backgroundControlsOpen, setBackgroundControlsOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false),
    [revealed, setRevealed] = useState(false),
    [revealing, setRevealing] = useState(false);
  const [currentOnly, setCurrentOnly] = useState(false);
  // The bar stays as the learner left it, on this device.
  const [dockOpen, setDockOpenState] = useState(false);
  useEffect(() => {
    try {
      setDockOpenState(localStorage.getItem(DOCK_KEY) === "1");
    } catch {}
  }, []);
  const setDockOpen = (next: (open: boolean) => boolean) =>
    setDockOpenState((open) => {
      const value = next(open);
      try {
        localStorage.setItem(DOCK_KEY, value ? "1" : "0");
      } catch {}
      return value;
    });
  const [loop, setLoop] = useState<{ start: number; end: number } | null>(null);
  const loopRef = useRef(loop);
  loopRef.current = loop;
  const player = useRef<HTMLAudioElement | null>(null),
    transcript = useRef<HTMLDivElement | null>(null);
  const [ambienceFiles, setAmbienceFiles] = useState<
    Partial<Record<ListeningScene, string>>
  >({});
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/listening-ambience", {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((response) => (response.ok ? response.json() : {}))
      .then((files) => {
        if (!controller.signal.aborted) setAmbienceFiles(files);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [settingsOpen]);
  const ambience = useRef<ReturnType<typeof createSceneAmbience>>(null);
  const scene = preferences.scene || exercise.scene?.setting || "home";
  const SceneIcon = sceneIcons[scene];
  const ambienceUrl = ambienceFiles[scene];
  const activeAmbience = !!preferences.ambience && !!ambienceUrl;
  const speed = preferences.speed ?? recommendedListeningSpeed(level),
    speedRef = useRef(speed);
  speedRef.current = speed;
  const currentIndex =
    manifest?.segments.reduce(
      (index, segment, next) => (time >= segment.start ? next : index),
      0,
    ) || 0;
  const currentSpeaker = exercise.turns[currentIndex]?.speakerId,
    playing = phase === "playing";
  const segment = manifest?.segments[currentIndex];
  const speakingNow =
    playing && !!segment && time >= segment.start && time < segment.end;
  // A recorded document that is not loaded yet is still being prepared, even in the one render
  // before the effect below says so: the play button must not flash enabled with nothing to play.
  const preparing =
    phase === "preparing" || (!!sourceAudio && !manifest && phase !== "error");
  const ready = !!manifest && !preparing && phase !== "error";
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
      if (!saved) setPreferences(recommendedPreferences());
      else
        setPreferences({
          voices:
            saved.voices && typeof saved.voices === "object"
              ? saved.voices
              : {},
          speed:
            typeof saved.speed === "number" &&
            saved.speed >= 0.65 &&
            saved.speed <= 1.35
              ? saved.speed
              : null,
          notes: typeof saved.notes === "string" ? saved.notes : "",
          ambience:
            saved.recordedAmbience === true ? saved.ambience !== false : true,
          recordedAmbience: true,
          ambienceLevel:
            typeof saved.ambienceLevel === "number" &&
            saved.ambienceLevel >= 0 &&
            saved.ambienceLevel <= 1
              ? saved.ambienceLevel
              : 0.9,
          scene:
            typeof saved.scene === "string" &&
            Object.hasOwn(sceneLabels, saved.scene)
              ? (saved.scene as ListeningScene)
              : undefined,
          channels:
            saved.channels &&
            typeof saved.channels === "object" &&
            !Array.isArray(saved.channels)
              ? (Object.fromEntries(
                  Object.entries(saved.channels).filter(
                    ([id, channel]) =>
                      exercise.speakers.some((s) => s.id === id) &&
                      typeof channel === "string" &&
                      Object.hasOwn(channelLabels, channel),
                  ),
                ) as Record<string, ListeningChannel>)
              : {},
        });
    } catch {
      setPreferences(recommendedPreferences());
    }
    setLoaded(storageKey);
  }, [storageKey]);
  useEffect(() => {
    if (loaded !== storageKey) return;
    if (!sourceAudio) {
      setManifest(null);
      setPhase("ready");
      return;
    }
    const controller = new AbortController();
    let active = true,
      objectUrl: string | null = null;
    let rememberPosition: (() => void) | undefined;
    setPhase("preparing");
    setPreparation({
      stage: "checking",
      completed: 0,
      total: exercise.turns.length,
      cachedTurns: 0,
      startedAt: Date.now(),
    });
    setLoop(null);
    setManifest(null);
    setTime(0);
    setError("");
    void (async () => {
      try {
        const data = sourceAudio;
        if (active)
          setPreparation((current) => ({
            ...current,
            completed: exercise.turns.length,
            stage: "downloading",
          }));
        const asset = await fetch(data.url, { signal: controller.signal });
        if (!asset.ok)
          throw new Error(
            "Le document sonore est indisponible. Relancez sa préparation.",
          );
        const blob = await asset.blob();
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        const audio = new Audio(objectUrl);
        audio.preload = "auto";
        // A browser resets the rate to its default at `load()`, below, so the default holds it too.
        audio.defaultPlaybackRate = speedRef.current;
        audio.playbackRate = speedRef.current;
        const positionKey = `frenchprep:listening:position:${attemptId}:${data.id}`;
        let resumeAt = 0;
        try {
          const savedPosition = Number(localStorage.getItem(positionKey));
          if (
            Number.isFinite(savedPosition) &&
            savedPosition > 0 &&
            savedPosition < data.duration - 0.1
          )
            resumeAt = savedPosition;
        } catch {}
        let lastSaved = -1;
        rememberPosition = () => {
          try {
            localStorage.setItem(positionKey, String(audio.currentTime));
          } catch {}
        };
        audio.onloadedmetadata = () => {
          if (active && resumeAt > 0) {
            audio.currentTime = resumeAt;
            setTime(resumeAt);
          }
        };
        audio.ontimeupdate = () => {
          const range = loopRef.current;
          if (
            range &&
            audio.currentTime >= data.segments[range.end].end - 0.025
          )
            audio.currentTime = data.segments[range.start].start;
          setTime(audio.currentTime);
          if (Math.floor(audio.currentTime) !== lastSaved) {
            lastSaved = Math.floor(audio.currentTime);
            rememberPosition?.();
          }
        };
        audio.onended = () => {
          const range = loopRef.current;
          if (range) {
            audio.currentTime = data.segments[range.start].start;
            void audio.play().catch(() => setPhase("paused"));
            return;
          }
          setTime(data.duration);
          rememberPosition?.();
          setPhase("ready");
        };
        audio.onerror = () => {
          setError("La lecture a échoué. Relancez la préparation audio.");
          setPhase("error");
        };
        audio.load();
        player.current = audio;
        setManifest(data);
        setPhase(resumeAt > 0 ? "paused" : "ready");
        // Generated line boundaries can be a few hundred milliseconds off;
        // replays and loops cut in the real pause between voices instead.
        void (async () => {
          try {
            const bytes = await blob.arrayBuffer();
            const buffer = await new OfflineAudioContext(1, 1, 24000).decodeAudioData(bytes);
            const refined = refineSegments(
              buffer.getChannelData(0),
              buffer.sampleRate,
              data.segments,
            );
            if (!active) return;
            for (const segment of data.segments)
              Object.assign(segment, refined.get(segment.turnIndex));
            setManifest({ ...data });
          } catch {
            // The recorded boundaries remain usable.
          }
        })();
        window.addEventListener("pagehide", rememberPosition);
      } catch (cause) {
        if (!active) return;
        setError(
          cause instanceof Error ? cause.message : "Audio indisponible.",
        );
        setPhase("error");
      }
    })();
    return () => {
      active = false;
      controller.abort();
      if (rememberPosition) {
        rememberPosition();
        window.removeEventListener("pagehide", rememberPosition);
      }
      if (player.current) {
        player.current.onloadedmetadata = null;
        player.current.ontimeupdate = null;
        player.current.onended = null;
        player.current.onerror = null;
        player.current.pause();
        player.current.removeAttribute("src");
        player.current.load();
        player.current = null;
      }
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attemptId, sourceAudio, loaded, retry]);
  useEffect(() => {
    if (player.current) {
      player.current.defaultPlaybackRate = speed;
      player.current.playbackRate = speed;
    }
  }, [speed]);
  useEffect(() => {
    if (!playing || !loop || !manifest) return;
    let frame = 0;
    const tick = () => {
      const audio = player.current;
      if (
        audio &&
        audio.currentTime >= manifest.segments[loop.end].end - 0.015
      ) {
        audio.currentTime = manifest.segments[loop.start].start;
        setTime(audio.currentTime);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, loop, manifest]);
  useEffect(() => {
    const interrupt = (event: Event) => {
      if (
        (event as CustomEvent).detail?.playing &&
        player.current &&
        !player.current.paused
      ) {
        player.current.pause();
        setPhase("paused");
      }
    };
    window.addEventListener(AUDIO_STATE_EVENT, interrupt);
    return () => window.removeEventListener(AUDIO_STATE_EVENT, interrupt);
  }, []);
  useEffect(() => {
    if (!revealed || !transcript.current) return;
    const container = transcript.current;
    const item = transcript.current.querySelector<HTMLElement>(
      `[data-turn="${currentIndex}"]`,
    );
    if (item) {
      const box = container.getBoundingClientRect(),
        line = item.getBoundingClientRect();
      const top = container.scrollTop + line.top - box.top;
      container.scrollTo({
        top: Math.max(
          0,
          Math.min(
            container.scrollHeight - container.clientHeight,
            top - container.clientHeight * 0.22,
          ),
        ),
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    }
  }, [currentIndex, revealed, seekRevision, currentOnly]);
  useEffect(() => {
    const track = createSceneAmbience(ambienceUrl);
    ambience.current = track;
    return () => {
      track?.dispose();
      if (ambience.current === track) ambience.current = null;
    };
  }, [ambienceUrl]);
  useEffect(() => {
    ambience.current?.setLevel(preferences.ambienceLevel ?? 0.6);
    if (activeAmbience && playing) ambience.current?.start();
    else ambience.current?.stop();
  }, [activeAmbience, playing, ambienceUrl, preferences.ambienceLevel]);
  useEffect(
    () => () => {
      if (previewTimer.current) clearTimeout(previewTimer.current);
      ambiencePreview.current?.dispose();
      ambiencePreview.current = null;
    },
    [settingsOpen],
  );
  function previewScene() {
    if (previewTimer.current) clearTimeout(previewTimer.current);
    ambiencePreview.current?.dispose();
    ambiencePreview.current = createSceneAmbience(
      ambienceFiles[draft.scene || exercise.scene?.setting || "home"],
    );
    ambiencePreview.current?.setLevel(draft.ambienceLevel ?? 0.6);
    ambiencePreview.current?.start();
    previewTimer.current = setTimeout(
      () => ambiencePreview.current?.stop(),
      4000,
    );
  }
  function save(next: Preferences) {
    next = { ...next, recordedAmbience: true };
    setPreferences(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
  }
  function seek(next: number, keepLoop = false) {
    if (player.current && manifest) {
      const position = Math.max(0, Math.min(manifest.duration, next));
      if (
        !keepLoop &&
        loop &&
        (position < manifest.segments[loop.start].start ||
          position >= manifest.segments[loop.end].end)
      ) {
        loopRef.current = null;
        setLoop(null);
      }
      player.current.currentTime = position;
      setTime(position);
      setSeekRevision((value) => value + 1);
    }
  }
  async function play(at?: number) {
    if (!player.current || !ready) return;
    stopFrenchAudio();
    setError("");
    if (at !== undefined) seek(at);
    else if (time >= (manifest?.duration || 0) - 0.05) seek(0);
    try {
      const audio = player.current;
      if (preferences.ambience) {
        ambience.current?.setLevel(preferences.ambienceLevel ?? 0.6);
        ambience.current?.start();
      }
      await audio.play();
      if (player.current === audio) setPhase("playing");
    } catch {
      setError("Touchez à nouveau le bouton de lecture pour démarrer.");
    }
  }
  function pause() {
    player.current?.pause();
    if (phase === "playing") setPhase("paused");
  }
  // The popup and this screen are one player: each moves what the other shows. The transcript is
  // what's being tested until it's revealed here, so the popup's sentence waits for that too.
  useTrackedAudio(player, manifest?.id, {
    title: exercise.title,
    hideText: !revealed,
    duration: () => manifest?.duration || 0,
    sentence: (position) => {
      const segments = manifest?.segments ?? [];
      const index = segments.reduce(
        (found, item, next) => (position >= item.start ? next : found),
        0,
      );
      return exercise.turns[index]?.text ?? null;
    },
    speeds: [0.75, 0.85, 1, 1.15, 1.25],
    play: () => void play(),
    pause,
    stop: pause,
    seek: (next) => seek(next),
    setSpeed: (rate) => save({ ...preferences, speed: rate }),
  });
  const duration = manifest?.duration || 0;
  const tool = (
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
    // Inside a capsule a tool takes the capsule's size; pass size "row" where it stands alone.
    extra: Record<string, unknown> & { disabled?: boolean; size?: "row" } = {},
  ) => (
    <ControlButton
      variant="icon"
      tooltip={label}
      aria-label={label}
      onClick={onClick}
      {...extra}
    >
      {icon}
    </ControlButton>
  );
  // The dock folds the scene, the focus tools and the facts away until it's unfolded.
  const showBody = layout !== "dock" || dockOpen;
  const sceneValue = draft.scene || exercise.scene?.setting || "home";
  const sceneHasSound = !!ambienceFiles[sceneValue];
  const revealTranscript = (only: boolean) => {
    setRevealing(true);
    void (async () => {
      try {
        if (!completed) await onReveal();
        setCurrentOnly(only);
        setRevealed(true);
      } catch {
        setError(
          only
            ? "Impossible d’ouvrir cette aide."
            : "Impossible d’ouvrir la transcription. Réessayez.",
        );
      } finally {
        setRevealing(false);
      }
    })();
  };
  return (
    <Surface
      as="section"
      material="panel"
      padding="none"
      tint="listening"
      className={`${s.player} motion-fade-in`}
      aria-label="Document sonore"
      data-layout={layout}
      data-open={(layout === "dock" && dockOpen) || revealed || notesOpen || undefined}
    >
      <header className={s.header}>
        <div className={s.heading}>
          <SkillMark skill="listening" size="md" />
          <div className={s.headingText}>
            <span className={t.label}>Écoute guidée · {level}</span>
            <h3 className={t.panelTitle}>
              {presentation && presentation !== "dialogue"
                ? listeningPresentationLabels[presentation]
                : objectives && objectives.length > 1
                  ? objectives.map((id) => listeningTypeLabels[id]).join(" · ")
                  : listeningTypeLabels[exercise.listeningType]}
            </h3>
          </div>
          {layout === "dock" && (
            // The cast stays in the folded bar: who is in the document, and who is speaking now.
            <ul className={s.dockCast} aria-label="Personnages">
              {exercise.speakers.map((speaker, index) => {
                const talking = speakingNow && currentSpeaker === speaker.id;
                return (
                  <li
                    key={speaker.id}
                    data-voice={index % VOICE_COUNT}
                    data-speaking={talking || undefined}
                    className={s.dockPerson}
                  >
                    <span className={s.dockPortrait}>
                      <Avatar
                        seed={storyKey ? `${storyKey}:${speaker.name}` : `${attemptId}:${speaker.id}`}
                        speaking={talking}
                        gender={speaker.gender}
                        small
                      />
                    </span>
                    <span className={s.dockName}>{speaker.name}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <ControlGroup className={s.tools} aria-label="Outils de l’écoute">
          {tool(
            activeAmbience ? "Couper le fond sonore" : "Activer le fond sonore",
            activeAmbience ? <ListenIcon size={iconSize.md} /> : <MuteIcon size={iconSize.md} />,
            () =>
              save({
                ...preferences,
                ambience: !preferences.ambience,
                ambienceLevel:
                  (preferences.ambienceLevel ?? 0.6) > 0
                    ? preferences.ambienceLevel
                    : 0.6,
              }),
            { "aria-pressed": activeAmbience, disabled: !ambienceFiles[scene] },
          )}
          {tool(
            "Régler le volume du fond sonore",
            <OptionsIcon size={iconSize.md} />,
            () => setBackgroundControlsOpen(!backgroundControlsOpen),
            {
              "aria-expanded": backgroundControlsOpen,
              disabled: !ambienceUrl,
            },
          )}
          {tool(
            "Mes notes d’écoute",
            <ListeningNotesIcon size={iconSize.md} />,
            () => setNotesOpen(!notesOpen),
            { "aria-expanded": notesOpen, "aria-pressed": notesOpen },
          )}
          {tool(
            "Réglages de l’écoute",
            <SettingsIcon size={iconSize.md} />,
            () => {
              pause();
              setDraft(preferences);
              setSettingsOpen(true);
            },
            { disabled: !sourceAudio },
          )}
          <ActivityAudioStudio
            attemptId={attemptId}
            exercise={exercise}
            onSelect={selectAudio}
            onChecked={markAudioChecked}
          />
          {layout === "dock" &&
            tool(
              dockOpen ? "Replier le lecteur" : "Déplier le lecteur",
              dockOpen ? <CollapseIcon size={iconSize.md} /> : <DisclosureIcon size={iconSize.md} />,
              () => setDockOpen((open) => !open),
              { "aria-expanded": dockOpen },
            )}
        </ControlGroup>
      </header>

      {exercise.sources?.length ? (
        <details className={s.sourceReferences}>
          <summary>
            <DisclosureIcon size={iconSize.sm} aria-hidden="true" className={s.disclosure} />
            Sources du document
          </summary>
          {exercise.sources.map((source) => (
            <p key={source.url}>
              <a href={source.url} target="_blank" rel="noreferrer">
                {cleanHeadline(source.title)}
              </a>
              {source.publishedAt && (
                <span className={s.sourceDate}>
                  {" "}
                  · Publication :{" "}
                  {new Date(source.publishedAt).toLocaleDateString("fr-FR")}
                </span>
              )}
            </p>
          ))}
        </details>
      ) : null}
      {audioChecked && !sourceAudio && (
        <p className={`${s.noAudio} motion-fade-in`}>
          <AudioFileIcon size={iconSize.sm} aria-hidden="true" />
          Pas encore d’audio pour cette écoute : le studio audio, en haut à droite, en prépare un.
        </p>
      )}
      {sourceAudio && (
        <>
          {backgroundControlsOpen && (
            <AmbienceVolumeControl
              level={preferences.ambienceLevel ?? 0.6}
              disabled={!ambienceUrl}
              onChange={(level) =>
                save({
                  ...preferences,
                  ambienceLevel: level,
                  ambience: level > 0,
                })
              }
            />
          )}
          {showBody && (
          <div
            className={`${s.stage} ${playing ? s.stagePlaying : ""} ${phase === "paused" ? s.stagePaused : ""} motion-fade-in`}
            data-scene={scene}
          >
            <SceneIcon
              className={s.sceneDrawing}
              size={140}
              strokeWidth={0.7}
              aria-hidden="true"
            />
            {exercise.scene?.description && (
              <span className={s.sceneLabel}>{exercise.scene.description}</span>
            )}
            <div
              className={s.cast}
              data-cast-count={exercise.speakers.length}
              style={{ "--cast-count": exercise.speakers.length } as CSSProperties}
            >
              {exercise.speakers.map((speaker, index) => (
                <div
                  key={speaker.id}
                  data-speaker-id={speaker.id}
                  data-emotion={
                    currentSpeaker === speaker.id
                      ? turnEmotion(exercise.turns[currentIndex])
                      : "neutral"
                  }
                  data-voice={index % VOICE_COUNT}
                  className={`${s.person} ${speakingNow && currentSpeaker === speaker.id ? s.speaking : ""}`}
                >
                  <div className={s.portrait}>
                    <Avatar
                      seed={storyKey ? `${storyKey}:${speaker.name}` : `${attemptId}:${speaker.id}`}
                      speaking={speakingNow && currentSpeaker === speaker.id}
                      gender={speaker.gender}
                      emotion={
                        currentSpeaker === speaker.id
                          ? turnEmotion(exercise.turns[currentIndex])
                          : "neutral"
                      }
                    />
                    {speakingNow && currentSpeaker === speaker.id && (
                      <span className={s.speechBubble} aria-hidden="true">
                        <SoundBars />
                      </span>
                    )}
                  </div>
                  <span className={s.personName}>
                    {speaker.name}
                    {(() => {
                      const channel =
                        preferences.channels?.[speaker.id] ||
                        listeningChannel(
                          speaker,
                          currentSpeaker === speaker.id
                            ? exercise.turns[currentIndex]
                            : undefined,
                        );
                      const Icon = {
                        direct: null,
                        phone: Phone,
                        voicemail: Voicemail,
                        loudspeaker: Megaphone,
                      }[channel];
                      return Icon ? (
                        <Icon size={iconSize.xs} aria-label={channelLabels[channel]} />
                      ) : null;
                    })()}
                  </span>
                </div>
              ))}
            </div>
            <div className={s.stageCaption} role="status">
              {preparing ? (
                <>
                  <LoadingIcon size={iconSize.sm} className="spin" />{" "}
                  {listeningPreparationLabel(preparation)}
                </>
              ) : playing ? null : phase === "error" ? (
                "Audio à préparer"
              ) : phase === "paused" ? null : (
                <>
                  <CorrectIcon size={iconSize.sm} />
                  Prêt pour l’écoute
                </>
              )}
            </div>
          </div>
          )}
          {preparing && <ListeningPreparationProgress progress={preparation} />}
          <AudioTransport
            layout={layout === "dock" ? "row" : "centred"}
            className={s.transport}
            wave
            skill="listening"
            playing={playing}
            time={time}
            duration={ready ? duration : 0}
            preparing={preparing}
            playLabel={
              phase === "error"
                ? "Préparer à nouveau l’audio"
                : phase === "paused"
                  ? "Continuer l’écoute"
                  : "Écouter le document"
            }
            playIcon={phase === "error" ? <RestartIcon size={iconSize.lg} /> : undefined}
            onToggle={() => {
              if (phase === "error") setRetry((value) => value + 1);
              else if (playing) pause();
              else void play();
            }}
            onSeek={(next) => seek(next)}
            before={tool(
              "Recommencer l’écoute",
              <RestartIcon size={iconSize.md} />,
              () => void play(0),
              { disabled: !ready, size: "row" },
            )}
            after={tool(
              revealed ? "Masquer la transcription" : "Afficher la transcription",
              revealing ? (
                <LoadingIcon className="spin" size={iconSize.md} />
              ) : revealed ? (
                <HideTranscriptIcon size={iconSize.md} />
              ) : (
                <TranscriptIcon size={iconSize.md} />
              ),
              () => {
                if (revealed) setRevealed(false);
                else revealTranscript(false);
              },
              {
                disabled: revealing,
                size: "row",
                "aria-expanded": revealed,
                "aria-pressed": revealed,
              },
            )}
          />
          {showBody && (
          <div className={`${s.focusRow} motion-fade-in`}>
            <ControlGroup aria-label="Écoute ciblée">
              {tool(
                "Réécouter la réplique précédente",
                <PreviousLineIcon size={iconSize.md} />,
                () =>
                  void play(
                    manifest?.segments[Math.max(0, currentIndex - 1)]?.start || 0,
                  ),
                { disabled: !ready },
              )}
              {tool(
                loop ? "Désactiver la boucle" : "Boucler cet échange",
                <LoopIcon size={iconSize.md} />,
                () => {
                  if (loop) {
                    loopRef.current = null;
                    setLoop(null);
                  } else {
                    const range = {
                      start: currentIndex,
                      end: Math.min(
                        exercise.turns.length - 1,
                        currentIndex + (exercise.speakers.length > 1 ? 1 : 0),
                      ),
                    };
                    loopRef.current = range;
                    setLoop(range);
                    seek(manifest?.segments[range.start].start || 0, true);
                  }
                },
                { disabled: !ready, "aria-pressed": !!loop },
              )}
              {tool(
                currentOnly && revealed
                  ? talk
                    ? "Afficher tout le document"
                    : "Afficher toute la conversation"
                  : "Afficher seulement la réplique en cours",
                <CurrentLineIcon size={iconSize.md} />,
                () => {
                  if (revealed) setCurrentOnly(!currentOnly);
                  else revealTranscript(true);
                },
                { disabled: revealing, "aria-pressed": currentOnly && revealed },
              )}
            </ControlGroup>
            {loop && (
              <span className={`${s.loopLabel} motion-fade-in`} aria-live="polite">
                <LoopIcon size={iconSize.xs} aria-hidden="true" />
                Boucle · {clock(manifest?.segments[loop.start].start || 0)} –{" "}
                {clock(manifest?.segments[loop.end].end || 0)}
              </span>
            )}
          </div>
          )}
          {showBody && (
          <ul className={s.audioMeta} aria-label="Ce document sonore">
            {Object.values(manifest?.voices || {}).some((id) =>
              id.startsWith("qwen-design-"),
            ) && (
              <li>
                <VoiceIcon size={iconSize.xs} aria-hidden="true" />
                Voix françaises expressives locales
              </li>
            )}
            {Object.values(manifest?.voices || {}).some((id) =>
              id.startsWith("qwen-fr-"),
            ) && (
              <li>
                <VoiceIcon size={iconSize.xs} aria-hidden="true" />
                Voix francophones locales
              </li>
            )}
            {Object.values(manifest?.voices || {}).some((id) =>
              id.startsWith("qwen-custom-"),
            ) && (
              <li>
                <VoiceIcon size={iconSize.xs} aria-hidden="true" />
                Voix expressives locales
              </li>
            )}
            <li>
              <SceneIcon size={iconSize.xs} aria-hidden="true" />
              {sceneLabels[scene]}
            </li>
            <li>
              <DialogueIcon size={iconSize.xs} aria-hidden="true" />
              {exercise.speakers.length}{" "}
              {exercise.speakers.length === 1 ? "voix" : "interlocuteurs"}
            </li>
            <li>
              <SpeedIcon size={iconSize.xs} aria-hidden="true" />
              {speed}×{preferences.speed === null && " · adapté au niveau"}
            </li>
            {ready && (
              <li>
                <CorrectIcon size={iconSize.xs} aria-hidden="true" />
                Audio en mémoire
              </li>
            )}
          </ul>
          )}
          {error && (
            <p role="alert" className={s.error}>
              {error}
            </p>
          )}
          {notesOpen && (
            <TextArea
              className={`${s.notes} motion-fade-in`}
              id={`notes-${attemptId}`}
              label={
                <span className={s.notesLabel}>
                  <ListeningNotesIcon size={iconSize.sm} aria-hidden="true" />
                  Mes notes d’écoute
                </span>
              }
              status="Enregistrées sur cet appareil."
              rows={3}
              maxLength={10000}
              value={preferences.notes}
              onChange={(event) =>
                save({ ...preferences, notes: event.target.value })
              }
              placeholder="Étapes, différences, horaires, indices…"
            />
          )}
          {revealed && (
            <div className={`${s.transcriptPanel} motion-fade-in`}>
              <div className={s.transcriptHeading}>
                <span className={s.transcriptTitle}>
                  <TranscriptIcon size={iconSize.sm} aria-hidden="true" />
                  {currentOnly
                    ? "Réplique en cours"
                    : talk
                      ? "Au fil du document"
                      : "Au fil de la conversation"}
                </span>
                {!completed && <span className={s.helpUsed}>Aide consultée</span>}
              </div>
              <div
                ref={transcript}
                className={`${s.transcript} ${soloVoice ? s.soloTranscript : ""}`}
                role="region"
                aria-label={talk ? "Transcription du document" : "Transcription de la conversation"}
                tabIndex={0}
              >
                {exercise.turns.map((turn, index) => {
                  if (currentOnly && index !== currentIndex) return null;
                  const speakerIndex = exercise.speakers.findIndex(
                    (speaker) => speaker.id === turn.speakerId,
                  );
                  const speaker = exercise.speakers[speakerIndex];
                  return (
                    <article
                      data-turn={index}
                      aria-current={
                        manifest && currentIndex === index ? "true" : undefined
                      }
                      key={index}
                      data-voice={speakerIndex % VOICE_COUNT}
                      className={`${s.message} ${speakerIndex % 2 ? s.messageRight : ""} ${manifest && currentIndex === index ? s.currentMessage : ""}`}
                    >
                      <span className={s.messageAvatar}>
                        <Avatar
                          seed={storyKey ? `${storyKey}:${speaker.name}` : `${attemptId}:${speaker.id}`}
                          speaking={speakingNow && currentIndex === index}
                          gender={speaker.gender}
                          small
                        />
                      </span>
                      <div className={s.messageContent}>
                        <header>
                          <strong>{exercise.speakers[speakerIndex].name}</strong>
                          {manifest && (
                            <span className={s.messageTime}>
                              {clock(manifest.segments[index]?.start || 0)}
                            </span>
                          )}
                          <span className={s.messageTools}>
                            {tool(
                              "Écouter ce passage",
                              <PlayIcon size={iconSize.sm} />,
                              () =>
                                void play(manifest?.segments[index]?.start || 0),
                              { disabled: !ready, className: s.messageTool },
                            )}
                            {loop && (
                              <>
                                {tool(
                                  "Début de la boucle ici",
                                  <LoopStartIcon size={iconSize.sm} />,
                                  () => {
                                    const range = {
                                      start: index,
                                      end: Math.max(index, loop.end),
                                    };
                                    loopRef.current = range;
                                    setLoop(range);
                                    seek(
                                      manifest?.segments[index].start || 0,
                                      true,
                                    );
                                  },
                                  { disabled: !ready, className: s.messageTool },
                                )}
                                {tool(
                                  "Fin de la boucle ici",
                                  <LoopEndIcon size={iconSize.sm} />,
                                  () => {
                                    const range = {
                                      start: Math.min(loop.start, index),
                                      end: index,
                                    };
                                    loopRef.current = range;
                                    setLoop(range);
                                    seek(
                                      manifest?.segments[range.start].start || 0,
                                      true,
                                    );
                                  },
                                  { disabled: !ready, className: s.messageTool },
                                )}
                              </>
                            )}
                          </span>
                        </header>
                        <p>
                          <InteractiveText text={turn.text} />
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
          <Dialog
            open={settingsOpen}
            title="Réglages de l’écoute"
            icon={<SettingsIcon size={iconSize.lg} />}
            closeButton
            onClose={() => setSettingsOpen(false)}
            actions={
              <>
                <ControlButton
                  variant="icon"
                  size="row"
                  tooltip="Rétablir les réglages recommandés"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      voices: {},
                      channels: {},
                      speed: null,
                      ambience: true,
                      ambienceLevel: 0.9,
                      scene: undefined,
                    })
                  }
                >
                  <RestartIcon size={iconSize.md} />
                </ControlButton>
                <ControlButton
                  variant="icon"
                  size="row"
                  className={s.apply}
                  tooltip="Appliquer les réglages"
                  onClick={() => {
                    save(draft);
                    setSettingsOpen(false);
                  }}
                >
                  <ConfirmIcon size={iconSize.md} />
                </ControlButton>
              </>
            }
          >
            <div className={s.settings}>
              <Tabs
                label="Options de l’écoute"
                idPrefix={`listening-settings-${attemptId}`}
                value={settingsTab}
                onChange={setSettingsTab}
                items={[
                  {
                    id: "voices",
                    label: "Vitesse",
                    icon: <SpeedIcon size={iconSize.md} />,
                    ariaLabel: "Vitesse de lecture",
                  },
                  {
                    id: "scene",
                    label: "Décor",
                    icon: <SceneIcon size={iconSize.md} />,
                    ariaLabel: "Décor et ambiance",
                  },
                ]}
              />
              {settingsTab === "voices" ? (
                <>
                  <p className={t.meta}>
                    Les voix se choisissent dans le studio audio. Le rythme de
                    lecture peut changer instantanément, sans nouvelle
                    génération.
                  </p>
                  <h3 className={s.settingTitle}>Le rythme de votre écoute</h3>
                  <div className={s.tileGrid} role="group" aria-label="Vitesse d’écoute">
                    {[
                      { value: null, label: `Auto · ${recommendedListeningSpeed(level)}×`, icon: LevelIcon },
                      { value: 0.75, label: "0.75×", icon: SlowIcon },
                      { value: 0.85, label: "0.85×", icon: SlowIcon },
                      { value: 1, label: "1×", icon: SpeedIcon },
                      { value: 1.15, label: "1.15×", icon: FastIcon },
                      { value: 1.25, label: "1.25×", icon: FastIcon },
                    ].map(({ value, label, icon: Icon }) => (
                      <SurfaceButton
                        key={label}
                        className={s.tile}
                        aria-label={value === null ? "Vitesse automatique" : `Vitesse ${label}`}
                        title={value === null ? "Adapter la vitesse au niveau" : `Vitesse ${label}`}
                        aria-pressed={draft.speed === value}
                        onClick={() => setDraft({ ...draft, speed: value })}
                      >
                        <Icon size={iconSize.lg} aria-hidden="true" />
                        <span>{label}</span>
                      </SurfaceButton>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <div className={s.settingHead}>
                    <h3 className={s.settingTitle}>Ambiance de la scène</h3>
                    {tool(
                      "Écouter le décor sonore",
                      <PlayIcon size={iconSize.md} />,
                      previewScene,
                      { disabled: !sceneHasSound, size: "row" },
                    )}
                  </div>
                  <div className={s.tileGrid} role="group" aria-label="Fond sonore">
                    <SurfaceButton
                      className={s.tile}
                      aria-label="Sans fond sonore"
                      title="Sans fond sonore"
                      aria-pressed={!draft.ambience || !sceneHasSound}
                      onClick={() => setDraft({ ...draft, ambience: false })}
                    >
                      <MuteIcon size={iconSize.lg} aria-hidden="true" />
                      <span>Voix seules</span>
                    </SurfaceButton>
                    <SurfaceButton
                      className={s.tile}
                      aria-label="Activer le fond de scène"
                      title={`Fond discret · ${sceneLabels[scene]}`}
                      disabled={!sceneHasSound}
                      aria-pressed={!!draft.ambience && sceneHasSound}
                      onClick={() => setDraft({ ...draft, ambience: true })}
                    >
                      <SceneIcon size={iconSize.lg} aria-hidden="true" />
                      <span>Fond discret</span>
                    </SurfaceButton>
                  </div>
                  <div className={s.sceneGrid} role="group" aria-label="Décor sonore">
                    {(Object.keys(sceneLabels) as ListeningScene[]).map((value) => {
                      const Icon = sceneIcons[value];
                      return (
                        <ControlButton
                          key={value}
                          variant="icon"
                          size="row"
                          className={s.sceneChoice}
                          tooltip={sceneLabels[value]}
                          aria-pressed={sceneValue === value}
                          onClick={() =>
                            setDraft({
                              ...draft,
                              scene: value,
                              ambience: !!ambienceFiles[value],
                            })
                          }
                        >
                          <Icon size={iconSize.md} />
                        </ControlButton>
                      );
                    })}
                  </div>
                  <span className={s.sceneSummary}>{sceneLabels[sceneValue]}</span>
                  {!sceneHasSound && (
                    <p className={t.meta}>
                      Aucune ambiance enregistrée pour cette scène. Les voix
                      restent seules.
                    </p>
                  )}
                  <AmbienceVolumeControl
                    level={draft.ambienceLevel ?? 0.6}
                    disabled={!sceneHasSound}
                    onChange={(level) =>
                      setDraft({
                        ...draft,
                        ambienceLevel: level,
                        ambience: level > 0,
                      })
                    }
                  />
                  <div className={s.intensityGrid} role="group" aria-label="Volume du fond sonore">
                    {(
                      [
                        { level: 0.25, label: "Fond léger", Icon: QuietIcon },
                        { level: 0.6, label: "Fond équilibré", Icon: ListenIcon },
                        { level: 1, label: "Fond immersif", Icon: ImmersiveIcon },
                      ] as const
                    ).map(({ level, label, Icon }) => (
                      <ControlButton
                        key={label}
                        variant="icon"
                        size="row"
                        className={s.sceneChoice}
                        disabled={!sceneHasSound}
                        tooltip={label}
                        aria-pressed={(draft.ambienceLevel ?? 0.6) === level}
                        onClick={() =>
                          setDraft({
                            ...draft,
                            ambienceLevel: level,
                            ambience: true,
                          })
                        }
                      >
                        <Icon size={iconSize.md} />
                      </ControlButton>
                    ))}
                  </div>
                </>
              )}
            </div>
          </Dialog>
        </>
      )}
    </Surface>
  );
}
