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
  ConfirmIcon,
  DisclosureIcon,
  ImmersiveIcon,
  ListenIcon,
  ListeningNotesIcon,
  LoadingIcon,
  LoopIcon,
  MuteIcon,
  OptionsIcon,
  PlayIcon,
  QuietIcon,
  RestartIcon,
  SpeedIcon,
  TranscriptIcon,
  VoiceIcon,
  iconSize,
} from "@/components/ui/icons";
import Chip from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import PlayPauseMark from "@/components/ui/PlayPauseMark";
import Popover from "@/components/ui/Popover";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TextArea from "@/components/ui/TextArea";
import t from "@/components/ui/Type.module.css";
import { AUDIO_STATE_EVENT, stopFrenchAudio } from "@/lib/audioSettings";
import { useTrackedAudio } from "@/lib/now-playing";
import {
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
import s from "./ActivityListeningPlayer.module.css";
import u from "./ListeningScene.module.css";
import ListeningSoundLine, { loudness } from "./ListeningSoundLine";
import ListeningTranscript from "./ListeningTranscript";
import { clock, useListeningStage, voiceTone } from "./listening-stage";
import ActivityAudioStudio from "./ActivityAudioStudio";
import Avatar from "./ListeningAvatar";
import {
  sceneLabels,
  turnEmotion,
  channelLabels,
  listeningChannel,
  type ListeningChannel,
  type ListeningScene,
} from "@/lib/listening-scene";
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
type Phase = "preparing" | "ready" | "playing" | "paused" | "error";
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
export default function ActivityListeningPlayer({
  exercise,
  attemptId,
  level = "B1",
  completed,
  objectives,
  presentation,
  onReveal,
  storyKey,
  once = false,
}: {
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
  /** As in the exam: heard once, start to end, with no text. Ends with the correction. */
  once?: boolean;
}) {
  const strict = once && !completed, onceKey = `frenchprep:listening:once:${attemptId}`;
  const [spent, setSpent] = useState(false);
  const strictRef = useRef(strict);
  strictRef.current = strict;
  useEffect(() => {
    try { setSpent(localStorage.getItem(onceKey) === "1"); } catch {}
  }, [onceKey]);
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
  const ambiencePreview = useRef<ReturnType<typeof createSceneAmbience>>(null);
  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false),
    [draft, setDraft] = useState<Preferences>(preferences);
  const [notesOpen, setNotesOpen] = useState(false),
    [revealed, setRevealed] = useState(false),
    [revealing, setRevealing] = useState(false);
  const [loop, setLoop] = useState<{ start: number; end: number } | null>(null);
  const loopRef = useRef(loop);
  loopRef.current = loop;
  const player = useRef<HTMLAudioElement | null>(null);
  // One reply heard alone stops at its end.
  const until = useRef<number | null>(null);
  const [levels, setLevels] = useState<number[] | null>(null);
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
  const speed = strict ? 1 : preferences.speed ?? recommendedListeningSpeed(level),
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
    setLevels(null);
    until.current = null;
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
        const positionKey = `frenchprep:listening:position:${attemptId}:${data.id}${strictRef.current ? ":once" : ""}`;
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
          if (until.current !== null && audio.currentTime >= until.current) {
            until.current = null;
            audio.pause();
            setPhase("paused");
          }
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
          if (strictRef.current) {
            setSpent(true);
            try { localStorage.setItem(onceKey, "1"); } catch {}
          }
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
            if (active) setLevels(loudness(buffer.getChannelData(0)));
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
    if (!playing || !manifest) return;
    let frame = 0;
    const tick = () => {
      const audio = player.current;
      // The line moves with the voice, not in the quarter-second steps the browser reports.
      if (audio) {
        setTime(audio.currentTime);
        if (until.current !== null && audio.currentTime >= until.current) {
          until.current = null;
          audio.pause();
          setPhase("paused");
          return;
        }
      }
      if (
        audio &&
        loop &&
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
    if (strict) return;
    until.current = null;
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
  async function play(at?: number, to: number | null = null) {
    if (!player.current || !ready || (strict && spent)) return;
    stopFrenchAudio();
    setError("");
    if (at !== undefined) seek(at);
    else if (time >= (manifest?.duration || 0) - 0.05) seek(0);
    until.current = to;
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
  const sceneValue = draft.scene || exercise.scene?.setting || "home";
  const sceneHasSound = !!ambienceFiles[sceneValue];
  const revealTranscript = () => {
    setRevealing(true);
    void (async () => {
      try {
        if (!completed) await onReveal();
        setRevealed(true);
      } catch {
        setError("Impossible d’ouvrir la transcription. Réessayez.");
      } finally {
        setRevealing(false);
      }
    })();
  };
  const setLoopRange = (range: { start: number; end: number } | null) => {
    loopRef.current = range;
    setLoop(range);
    if (range) seek(manifest?.segments[range.start]?.start || 0, true);
  };
  const face = (speakerId: string) => {
    const speaker = exercise.speakers.find((item) => item.id === speakerId);
    return storyKey ? `${storyKey}:${speaker?.name}` : `${attemptId}:${speakerId}`;
  };
  // The correction beside this player shows who said the answer, and plays it here.
  const stage = useListeningStage();
  const publish = stage?.publish;
  const speaking = speakingNow ? currentIndex : null;
  const actions = useRef({ replay: (turn: number) => void turn, pause: () => {} });
  useEffect(() => {
    actions.current = {
      replay: (turn) => {
        const part = manifest?.segments.find((item) => item.turnIndex === turn);
        // Just short of the end, so the next voice isn't clipped in.
        if (part) void play(part.start, part.end - 0.06);
      },
      pause,
    };
  });
  useEffect(() => {
    publish?.({
      speakers: exercise.speakers,
      turns: exercise.turns,
      face,
      starts: Object.fromEntries((manifest?.segments ?? []).map((part) => [part.turnIndex, part.start])),
      speaking,
      replay: (turn) => actions.current.replay(turn),
      pause: () => actions.current.pause(),
    });
    // The faces and the text belong to the attempt: only the recording and the voice change them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publish, manifest, speaking, attemptId]);
  const engines = Object.values(manifest?.voices || {});
  const engine = engines.some((id) => id.startsWith("qwen-design-"))
    ? "Voix françaises expressives locales"
    : engines.some((id) => id.startsWith("qwen-fr-"))
      ? "Voix francophones locales"
      : engines.some((id) => id.startsWith("qwen-custom-"))
        ? "Voix expressives locales"
        : "";
  const noAudio = audioChecked && !sourceAudio;
  const menuRow = (label: string, icon: React.ReactNode, onClick: () => void, extra: { disabled?: boolean; "aria-pressed"?: boolean } = {}) => (
    <SurfaceButton className={u.menuRow} onClick={onClick} {...extra}>
      {icon}
      {label}
    </SurfaceButton>
  );
  return (
    <>
      <section className={u.scene} aria-label="Document sonore">
        <header className={u.head}>
          <div>
            <span className={u.place}>
              {exercise.scene?.description ||
                (presentation && presentation !== "dialogue"
                  ? listeningPresentationLabels[presentation]
                  : objectives && objectives.length > 1
                    ? objectives.map((id) => listeningTypeLabels[id]).join(" · ")
                    : listeningTypeLabels[exercise.listeningType])}
            </span>
            <h3>{cleanHeadline(exercise.title)}</h3>
          </div>
          <ul className={u.cast} aria-label="Personnages">
            {exercise.speakers.map((speaker, index) => {
              const talking = speakingNow && currentSpeaker === speaker.id;
              const channel = preferences.channels?.[speaker.id] || listeningChannel(speaker, currentSpeaker === speaker.id ? exercise.turns[currentIndex] : undefined);
              const Channel = { direct: null, phone: Phone, voicemail: Voicemail, loudspeaker: Megaphone }[channel];
              return (
                <li key={speaker.id} data-speaker-id={speaker.id} data-speaking={talking || undefined} className={u.face} style={{ "--tone": voiceTone(index) } as CSSProperties}>
                  <Avatar seed={face(speaker.id)} gender={speaker.gender} speaking={talking} emotion={currentSpeaker === speaker.id ? turnEmotion(exercise.turns[currentIndex]) : "neutral"} />
                  <b>
                    {speaker.name}
                    {Channel && <Channel size={iconSize.xs} aria-label={channelLabels[channel]} />}
                  </b>
                </li>
              );
            })}
          </ul>
        </header>
        {noAudio ? (
          <p className={`${u.quiet} motion-fade-in`}>
            <AudioFileIcon size={iconSize.md} aria-hidden="true" />
            Pas encore d’audio pour cette écoute : le studio audio en prépare un.
          </p>
        ) : preparing && sourceAudio ? (
          <ListeningPreparationProgress progress={preparation} />
        ) : (
          <ListeningSoundLine speakerIds={exercise.speakers.map((speaker) => speaker.id)} audio={manifest} levels={levels} time={time} proof={stage?.proof ?? null} onSeek={(next) => seek(next)} />
        )}
        <div className={u.controls}>
          <span className={u.time}>
            {ready && (
              <span>
                <b>{clock(time)}</b> / {clock(duration)}
              </span>
            )}
            {loop && (
              <span className="motion-fade-in" aria-live="polite">
                <LoopIcon size={iconSize.xs} aria-hidden="true" /> Boucle · {clock(manifest?.segments[loop.start].start || 0)} – {clock(manifest?.segments[loop.end].end || 0)}
              </span>
            )}
          </span>
          {!noAudio && (
            <div className={u.transport}>
              {!strict && <ControlButton variant="icon" size="comfortable" className={u.skip} tooltip="Reculer de 5 secondes" disabled={!ready} onClick={() => seek(time - 5)}>
                <Skip />
              </ControlButton>}
              <ControlButton
                variant="icon"
                size="hero"
                className={u.play}
                tooltip={strict && spent ? "Une seule écoute, comme à l’examen" : playing ? "Pause" : phase === "error" ? "Préparer à nouveau l’audio" : phase === "paused" ? "Continuer l’écoute" : "Écouter le document"}
                disabled={(!ready && phase !== "error") || (strict && spent)}
                aria-busy={preparing || undefined}
                onClick={() => {
                  if (phase === "error") setRetry((value) => value + 1);
                  else if (playing) pause();
                  else void play();
                }}
              >
                {phase === "error" ? <RestartIcon size={iconSize.lg} aria-hidden="true" /> : preparing ? <LoadingIcon size={iconSize.lg} className="spin" aria-hidden="true" /> : <PlayPauseMark playing={playing} />}
              </ControlButton>
              {!strict && <ControlButton variant="icon" size="comfortable" className={u.skip} tooltip="Avancer de 5 secondes" disabled={!ready} onClick={() => seek(time + 5)}>
                <Skip forward />
              </ControlButton>}
            </div>
          )}
          <div className={u.tools}>
            {strict ? <span className={u.time}>{spent ? "Écoute utilisée" : "Une seule écoute"}</span> : <>
            <ControlButton
              size="row"
              variant="quiet"
              icon={revealing ? <LoadingIcon size={iconSize.md} className="spin" aria-hidden="true" /> : <TranscriptIcon size={iconSize.md} aria-hidden="true" />}
              aria-label={revealed ? "Masquer la transcription" : "Afficher la transcription"}
              aria-pressed={revealed}
              disabled={revealing}
              onClick={() => (revealed ? setRevealed(false) : revealTranscript())}
            >
              Texte
            </ControlButton>
            <Popover
              label="Réglages de l’écoute"
              trigger={(trigger) => (
                <ControlButton size="row" variant="quiet" icon={<OptionsIcon size={iconSize.md} aria-hidden="true" />} {...trigger}>
                  Réglages
                </ControlButton>
              )}
            >
              {(close) => (
                <div className={u.menu}>
                  <span className={u.menuLabel}>
                    <SpeedIcon size={iconSize.sm} aria-hidden="true" /> Vitesse
                  </span>
                  <div className={u.speeds} role="group" aria-label="Vitesse d’écoute">
                    {[null, 0.75, 0.85, 1, 1.15, 1.25].map((value) => (
                      <Chip key={value ?? "auto"} selected={preferences.speed === value} aria-label={value === null ? "Vitesse automatique" : `Vitesse ${value}×`} title={value === null ? `Adaptée au niveau ${level}` : undefined} onClick={() => save({ ...preferences, speed: value })}>
                        {value === null ? `Auto · ${String(recommendedListeningSpeed(level)).replace(".", ",")}×` : `${String(value).replace(".", ",")}×`}
                      </Chip>
                    ))}
                  </div>
                  {menuRow("Recommencer l’écoute", <RestartIcon size={iconSize.md} aria-hidden="true" />, () => (close(), void play(0)), { disabled: !ready })}
                  {menuRow(
                    loop ? "Désactiver la boucle" : "Boucler cet échange",
                    <LoopIcon size={iconSize.md} aria-hidden="true" />,
                    () => setLoopRange(loop ? null : { start: currentIndex, end: Math.min(exercise.turns.length - 1, currentIndex + (exercise.speakers.length > 1 ? 1 : 0)) }),
                    { disabled: !ready, "aria-pressed": !!loop },
                  )}
                  {menuRow("Mes notes d’écoute", <ListeningNotesIcon size={iconSize.md} aria-hidden="true" />, () => (close(), setNotesOpen(!notesOpen)), { "aria-pressed": notesOpen })}
                  {menuRow(
                    activeAmbience ? "Couper le fond sonore" : "Activer le fond sonore",
                    activeAmbience ? <ListenIcon size={iconSize.md} aria-hidden="true" /> : <MuteIcon size={iconSize.md} aria-hidden="true" />,
                    () => save({ ...preferences, ambience: !preferences.ambience, ambienceLevel: (preferences.ambienceLevel ?? 0.6) > 0 ? preferences.ambienceLevel : 0.6 }),
                    { "aria-pressed": activeAmbience, disabled: !ambienceFiles[scene] },
                  )}
                  {activeAmbience && <AmbienceVolumeControl level={preferences.ambienceLevel ?? 0.6} onChange={(next) => save({ ...preferences, ambienceLevel: next, ambience: next > 0 })} />}
                  {menuRow(
                    "Décor et ambiance",
                    <SceneIcon size={iconSize.md} aria-hidden="true" />,
                    () => {
                      close();
                      pause();
                      setDraft(preferences);
                      setSettingsOpen(true);
                    },
                    { disabled: !sourceAudio },
                  )}
                  {engine && (
                    <span className={u.menuLabel}>
                      <VoiceIcon size={iconSize.sm} aria-hidden="true" /> {engine}
                    </span>
                  )}
                </div>
              )}
            </Popover>
            </>}
            <ActivityAudioStudio attemptId={attemptId} exercise={exercise} face={face} onSelect={selectAudio} onChecked={markAudioChecked} />
          </div>
        </div>
        {error && (
          <p role="alert" className={u.error}>
            {error}
          </p>
        )}
        {notesOpen && (
          <TextArea
            className="motion-fade-in"
            id={`notes-${attemptId}`}
            label={
              <span className={u.menuLabel}>
                <ListeningNotesIcon size={iconSize.sm} aria-hidden="true" />
                Mes notes d’écoute
              </span>
            }
            status="Enregistrées sur cet appareil."
            rows={3}
            maxLength={10000}
            value={preferences.notes}
            onChange={(event) => save({ ...preferences, notes: event.target.value })}
            placeholder="Étapes, différences, horaires, indices…"
          />
        )}
        {exercise.sources?.length ? (
          <details className={u.sources}>
            <summary>
              <DisclosureIcon size={iconSize.sm} aria-hidden="true" />
              Sources du document
            </summary>
            {exercise.sources.map((source) => (
              <p key={source.url}>
                <a href={source.url} target="_blank" rel="noreferrer">
                  {cleanHeadline(source.title)}
                </a>
                {source.publishedAt && ` · Publication : ${new Date(source.publishedAt).toLocaleDateString("fr-FR")}`}
              </p>
            ))}
          </details>
        ) : null}
          <Dialog
            open={settingsOpen}
            title="Décor et ambiance"
            icon={<SceneIcon size={iconSize.lg} />}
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
            </div>
          </Dialog>
      </section>
      {revealed && (
        <ListeningTranscript
          speakers={exercise.speakers}
          turns={exercise.turns}
          segments={manifest?.segments ?? []}
          face={face}
          talk={talk || soloVoice}
          current={manifest && (playing || time > 0 || seekRevision > 0) ? currentIndex : null}
          playing={playing}
          moved={seekRevision}
          helpUsed={!completed}
          loop={loop}
          onLoop={setLoopRange}
          onGo={(turn) => void play(manifest?.segments.find((part) => part.turnIndex === turn)?.start || 0)}
          onClose={() => setRevealed(false)}
        />
      )}
    </>
  );
}

/** A turning arrow around its number of seconds, so the button says how far it goes. */
function Skip({ forward = false }: { forward?: boolean }) {
  return (
    <span className={u.skipMark} data-forward={forward || undefined} aria-hidden="true">
      <RestartIcon size={iconSize.xl} strokeWidth={1.6} />
      <b>5</b>
    </span>
  );
}
