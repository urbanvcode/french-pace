"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  Captions,
  CaptionsOff,
  Cpu,
  Gauge,
  Globe2,
  Headphones,
  Mars,
  MessageCircle,
  NotebookPen,
  Rabbit,
  Settings2,
  SkipBack,
  SkipForward,
  Snail,
  UserRound,
  Venus,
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
  Volume1,
  Repeat2,
  StepBack,
  Focus,
  FlagTriangleLeft,
  FlagTriangleRight,
} from "lucide-react";
import { AiIcon, CorrectIcon, ListenIcon, LoadingIcon, MuteIcon, OptionsIcon, PauseIcon, PlayIcon, RestartIcon } from "@/components/ui/icons";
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
import { PlannerDialog } from "@/components/schedule/PlannerPrimitives";
import AmbienceVolumeControl from "./AmbienceVolumeControl";
import ListeningPreparationProgress from "./ListeningPreparationProgress";
import TooltipButton from "@/components/ui/TooltipButton";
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
import { skillColors } from "@/lib/skill-appearance";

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
const colors = [skillColors.listening, "#d79a70", "#a785c7", "#6c9da8"];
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
  const duration = manifest?.duration || 0,
    progress = duration ? Math.min(100, (time / duration) * 100) : 0;
  const tools = (
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
    extra: Record<string, unknown> = {},
  ) => (
    <TooltipButton
      className={s.iconButton}
      tooltip={label}
      aria-label={label}
      onClick={onClick}
      {...extra}
    >
      {icon}
    </TooltipButton>
  );
  return (
    <section className={s.player} aria-label="Document sonore">
      <header className={s.header}>
        <div className={s.heading}>
          <span className={s.headphone}>
            <Headphones size={20} />
          </span>
          <div>
            <small>ÉCOUTE GUIDÉE · {level}</small>
            <h3>
              {presentation && presentation !== "dialogue"
                ? listeningPresentationLabels[presentation]
                : objectives && objectives.length > 1
                  ? objectives.map((id) => listeningTypeLabels[id]).join(" · ")
                  : listeningTypeLabels[exercise.listeningType]}
            </h3>
          </div>
        </div>
        <div className={s.tools}>
          {tools(
            activeAmbience ? "Couper le fond sonore" : "Activer le fond sonore",
            activeAmbience ? <ListenIcon size={20} /> : <MuteIcon size={20} />,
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
          {tools(
            "Régler le volume du fond sonore",
            <OptionsIcon size={20} />,
            () => setBackgroundControlsOpen(!backgroundControlsOpen),
            {
              "aria-expanded": backgroundControlsOpen,
              disabled: !ambienceUrl,
            },
          )}
          {tools(
            "Mes notes d’écoute",
            <NotebookPen size={20} />,
            () => setNotesOpen(!notesOpen),
            { "aria-expanded": notesOpen, "aria-pressed": notesOpen },
          )}
          {tools(
            "Réglages de l’écoute",
            <Settings2 size={20} />,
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
          />
        </div>
      </header>

      {exercise.sources?.length ? (
        <details className={s.sourceReferences}>
          <summary>Sources du document</summary>
          {exercise.sources.map((source) => (
            <p key={source.url}>
              <a href={source.url} target="_blank" rel="noreferrer">
                {cleanHeadline(source.title)}
              </a>
              {source.publishedAt && (
                <small>
                  {" "}
                  · Publication :{" "}
                  {new Date(source.publishedAt).toLocaleDateString("fr-FR")}
                </small>
              )}
            </p>
          ))}
        </details>
      ) : null}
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
          <div
            className={`${s.stage} ${playing ? s.stagePlaying : ""} ${phase === "paused" ? s.stagePaused : ""}`}
            data-scene={scene}
          >
            <span className={s.orbitOne} />
            <span className={s.orbitTwo} />
            <SceneIcon
              className={s.sceneDrawing}
              size={140}
              strokeWidth={0.7}
              aria-hidden="true"
            />
            {exercise.scene?.description && (
              <small className={s.sceneLabel}>
                {exercise.scene.description}
              </small>
            )}
            {
              <div
                className={s.cast}
                data-cast-count={exercise.speakers.length}
                style={
                  { "--cast-count": exercise.speakers.length } as CSSProperties
                }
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
                    className={`${s.person} ${speakingNow && currentSpeaker === speaker.id ? s.speaking : ""}`}
                    style={
                      {
                        "--speaker": colors[index % colors.length],
                      } as CSSProperties
                    }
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
                      <span className={s.speechBubble}>
                        <MessageCircle size={44} strokeWidth={1.2} />
                        <span className={s.dots}>
                          <i />
                          <i />
                          <i />
                        </span>
                      </span>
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
                          <Icon size={13} aria-label={channelLabels[channel]} />
                        ) : null;
                      })()}
                      <span className={s.speakerDot} />
                    </span>
                  </div>
                ))}
              </div>
            }
            <div className={s.stageCaption} role="status">
              {preparing ? (
                <>
                  <Cpu size={14} /> {listeningPreparationLabel(preparation)}
                </>
              ) : playing ? null : phase === "error" ? (
                "Audio à préparer"
              ) : phase === "paused" ? null : (
                <>
                  <CorrectIcon size={14} />
                  Prêt pour l’écoute
                </>
              )}
            </div>
          </div>
          {preparing && (
            <ListeningPreparationProgress progress={preparation} />
          )}
          <div className={s.timeline}>
            <div className={s.waveform} aria-hidden="true">
              {Array.from({ length: 64 }, (_, index) => (
                <i
                  key={index}
                  style={{
                    height: `${14 + Math.abs(Math.sin(index * 1.7) * Math.cos(index * 0.4)) * 30}px`,
                    opacity: (index / 64) * 100 < progress ? 1 : 0.45,
                  }}
                />
              ))}
            </div>
            <input
              type="range"
              min="0"
              max={duration || 1}
              step="0.1"
              value={Math.min(time, duration || 1)}
              disabled={!ready}
              aria-label="Position d’écoute"
              aria-valuetext={`${clock(time)} sur ${clock(duration)}`}
              onChange={(event) => seek(Number(event.target.value))}
            />
            <div className={s.timeLabels}>
              <span>{clock(time)}</span>
              <span>{clock(duration)}</span>
            </div>
          </div>
          <div className={s.transport}>
            {tools(
              "Recommencer l’écoute",
              <RestartIcon size={20} />,
              () => void play(0),
              { disabled: !ready },
            )}
            {tools(
              "Reculer de cinq secondes",
              <SkipBack size={21} />,
              () => seek(time - 5),
              { disabled: !ready },
            )}
            <TooltipButton
              className={s.playButton}
              tooltip={
                playing
                  ? "Pause"
                  : phase === "error"
                    ? "Préparer à nouveau l’audio"
                    : "Écouter le document"
              }
              aria-label={
                playing
                  ? "Pause"
                  : phase === "error"
                    ? "Préparer à nouveau l’audio"
                    : phase === "paused"
                      ? "Continuer l’écoute"
                      : "Écouter le document"
              }
              disabled={preparing}
              onClick={() => {
                if (phase === "error") setRetry((value) => value + 1);
                else if (playing) pause();
                else void play();
              }}
            >
              {preparing ? (
                <LoadingIcon className="spin" size={28} />
              ) : playing ? (
                <PauseIcon size={28} fill="currentColor" />
              ) : phase === "error" ? (
                <RestartIcon size={28} />
              ) : (
                <PlayIcon size={28} fill="currentColor" />
              )}
            </TooltipButton>
            {tools(
              "Avancer de cinq secondes",
              <SkipForward size={21} />,
              () => seek(time + 5),
              { disabled: !ready },
            )}
            {tools(
              revealed
                ? "Masquer la transcription"
                : "Afficher la transcription",
              revealing ? (
                <LoadingIcon className="spin" size={20} />
              ) : revealed ? (
                <CaptionsOff size={21} />
              ) : (
                <Captions size={21} />
              ),
              () => {
                if (revealed) {
                  setRevealed(false);
                  return;
                }
                setRevealing(true);
                void (async () => {
                  try {
                    if (!completed) await onReveal();
                    setCurrentOnly(false);
                    setRevealed(true);
                  } catch {
                    setError(
                      "Impossible d’ouvrir la transcription. Réessayez.",
                    );
                  } finally {
                    setRevealing(false);
                  }
                })();
              },
              {
                disabled: revealing,
                "aria-expanded": revealed,
                "aria-pressed": revealed,
              },
            )}
          </div>
          <div className={s.focusTools} role="group" aria-label="Écoute ciblée">
            {tools(
              "Réécouter la réplique précédente",
              <StepBack size={19} />,
              () =>
                void play(
                  manifest?.segments[Math.max(0, currentIndex - 1)]?.start || 0,
                ),
              { disabled: !ready },
            )}
            {tools(
              loop ? "Désactiver la boucle" : "Boucler cet échange",
              <Repeat2 size={19} />,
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
            {tools(
              currentOnly && revealed
                ? talk
                  ? "Afficher tout le document"
                  : "Afficher toute la conversation"
                : "Afficher seulement la réplique en cours",
              <Focus size={19} />,
              () => {
                if (revealed) {
                  setCurrentOnly(!currentOnly);
                  return;
                }
                setRevealing(true);
                void (async () => {
                  try {
                    if (!completed) await onReveal();
                    setCurrentOnly(true);
                    setRevealed(true);
                  } catch {
                    setError("Impossible d’ouvrir cette aide.");
                  } finally {
                    setRevealing(false);
                  }
                })();
              },
              { disabled: revealing, "aria-pressed": currentOnly && revealed },
            )}
            <small className={s.loopLabel} aria-live="polite">
              {loop
                ? `Boucle · ${clock(manifest?.segments[loop.start].start || 0)} – ${clock(manifest?.segments[loop.end].end || 0)}`
                : "\u00a0"}
            </small>
          </div>
          <div className={s.audioMeta}>
            {Object.values(manifest?.voices || {}).some((id) =>
              id.startsWith("qwen-design-"),
            ) && (
              <span>
                <AiIcon size={13} />
                Voix françaises expressives locales
              </span>
            )}
            {Object.values(manifest?.voices || {}).some((id) =>
              id.startsWith("qwen-fr-"),
            ) && (
              <span>
                <Cpu size={13} />
                Voix francophones locales
              </span>
            )}
            {Object.values(manifest?.voices || {}).some((id) =>
              id.startsWith("qwen-custom-"),
            ) && (
              <span>
                <AiIcon size={13} />
                Voix expressives locales
              </span>
            )}
            <span>
              <SceneIcon size={13} />
              {sceneLabels[scene]}
            </span>
            <span>
              <MessageCircle size={13} />
              {exercise.speakers.length}{" "}
              {exercise.speakers.length === 1 ? "voix" : "interlocuteurs"}
            </span>
            <span>
              <Gauge size={13} />
              {speed}×{preferences.speed === null && " · adapté au niveau"}
            </span>
            {ready && (
              <span>
                <CorrectIcon size={13} />
                Audio en mémoire
              </span>
            )}
          </div>
          {error && (
            <p role="alert" className={s.error}>
              {error}
            </p>
          )}
          {notesOpen && (
            <div className={s.notes}>
              <label htmlFor={`notes-${attemptId}`}>
                <NotebookPen size={17} />
                Mes notes d’écoute
              </label>
              <textarea
                id={`notes-${attemptId}`}
                rows={3}
                maxLength={10000}
                value={preferences.notes}
                onChange={(event) =>
                  save({ ...preferences, notes: event.target.value })
                }
                placeholder="Étapes, différences, horaires, indices…"
              />
              <small>Enregistrées sur cet appareil.</small>
            </div>
          )}
          {revealed && (
            <div className={s.transcriptPanel}>
              <div className={s.transcriptHeading}>
                <span>
                  <Captions size={17} />
                  {currentOnly
                    ? "Réplique en cours"
                    : talk
                      ? "Au fil du document"
                      : "Au fil de la conversation"}
                </span>
                {!completed && <small>Aide consultée</small>}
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
                      className={`${s.message} ${speakerIndex % 2 ? s.messageRight : ""} ${manifest && currentIndex === index ? s.currentMessage : ""}`}
                      style={
                        {
                          "--speaker": colors[speakerIndex % colors.length],
                        } as CSSProperties
                      }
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
                          <strong>
                            {exercise.speakers[speakerIndex].name}
                          </strong>
                          {manifest && (
                            <span>
                              {clock(manifest.segments[index]?.start || 0)}
                            </span>
                          )}
                          {tools(
                            "Écouter ce passage",
                            <PlayIcon size={14} />,
                            () =>
                              void play(manifest?.segments[index]?.start || 0),
                            { disabled: !ready },
                          )}
                          {loop && (
                            <>
                              {tools(
                                "Début de la boucle ici",
                                <FlagTriangleLeft size={14} />,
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
                                { disabled: !ready },
                              )}
                              {tools(
                                "Fin de la boucle ici",
                                <FlagTriangleRight size={14} />,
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
                                { disabled: !ready },
                              )}
                            </>
                          )}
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
          {settingsOpen && (
            <PlannerDialog
              title="Réglages de l’écoute"
              titleIcon={<Settings2 size={24} />}
              onClose={() => setSettingsOpen(false)}
            >
              <div className={s.settings}>
                <div
                  className={s.voiceFilter}
                  role="tablist"
                  aria-label="Options de l’écoute"
                >
                  <TooltipButton
                    role="tab"
                    aria-selected={settingsTab === "voices"}
                    tooltip="Vitesse de lecture"
                    aria-label="Vitesse de lecture"
                    className={`${s.iconButton} ${settingsTab === "voices" ? s.selected : ""}`}
                    onClick={() => setSettingsTab("voices")}
                  >
                    <UserRound size={21} />
                  </TooltipButton>
                  <TooltipButton
                    role="tab"
                    aria-selected={settingsTab === "scene"}
                    tooltip="Décor et ambiance"
                    aria-label="Décor et ambiance"
                    className={`${s.iconButton} ${settingsTab === "scene" ? s.selected : ""}`}
                    onClick={() => setSettingsTab("scene")}
                  >
                    <SceneIcon size={21} />
                  </TooltipButton>
                </div>
                {settingsTab === "voices" ? (
                  <>
                    <p className={s.settingsHint}>
                      Les voix se choisissent dans le studio audio. Le rythme de
                      lecture peut changer instantanément, sans nouvelle
                      génération.
                    </p>
                    <div className={s.settingTitle}>
                      <Gauge size={18} />
                      <h3>Le rythme de votre écoute</h3>
                    </div>
                    <div
                      className={s.speedGrid}
                      role="group"
                      aria-label="Vitesse d’écoute"
                    >
                      {[
                        {
                          value: null,
                          label: `Auto · ${recommendedListeningSpeed(level)}×`,
                          icon: AiIcon,
                        },
                        { value: 0.75, label: "0.75×", icon: Snail },
                        { value: 0.85, label: "0.85×", icon: Snail },
                        { value: 1, label: "1×", icon: Gauge },
                        { value: 1.15, label: "1.15×", icon: Rabbit },
                        { value: 1.25, label: "1.25×", icon: Rabbit },
                      ].map(({ value, label, icon: Icon }) => (
                        <TooltipButton
                          key={label}
                          tooltip={
                            value === null
                              ? "Adapter la vitesse au niveau"
                              : `Vitesse ${label}`
                          }
                          aria-label={
                            value === null
                              ? "Vitesse automatique"
                              : `Vitesse ${label}`
                          }
                          aria-pressed={draft.speed === value}
                          className={`${s.speedTile} ${draft.speed === value ? s.selected : ""}`}
                          onClick={() => setDraft({ ...draft, speed: value })}
                        >
                          <Icon size={21} />
                          <span>{label}</span>
                        </TooltipButton>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <div className={s.settingTitle}>
                      <SceneIcon size={18} />
                      <h3>Ambiance de la scène</h3>
                      {tools(
                        "Écouter le décor sonore",
                        <PlayIcon size={20} />,
                        previewScene,
                        {
                          style: { marginLeft: "auto" },
                          disabled:
                            !ambienceFiles[
                              draft.scene || exercise.scene?.setting || "home"
                            ],
                        },
                      )}
                    </div>
                    <div
                      className={s.speedGrid}
                      role="group"
                      aria-label="Fond sonore"
                    >
                      <TooltipButton
                        tooltip="Sans fond sonore"
                        aria-label="Sans fond sonore"
                        aria-pressed={
                          !draft.ambience ||
                          !ambienceFiles[
                            draft.scene || exercise.scene?.setting || "home"
                          ]
                        }
                        className={`${s.speedTile} ${!draft.ambience || !ambienceFiles[draft.scene || exercise.scene?.setting || "home"] ? s.selected : ""}`}
                        onClick={() => setDraft({ ...draft, ambience: false })}
                      >
                        <MuteIcon size={21} />
                        <span>Voix seules</span>
                      </TooltipButton>
                      <TooltipButton
                        tooltip={`Fond discret · ${sceneLabels[scene]}`}
                        aria-label="Activer le fond de scène"
                        disabled={
                          !ambienceFiles[
                            draft.scene || exercise.scene?.setting || "home"
                          ]
                        }
                        aria-pressed={
                          !!draft.ambience &&
                          !!ambienceFiles[
                            draft.scene || exercise.scene?.setting || "home"
                          ]
                        }
                        className={`${s.speedTile} ${draft.ambience && ambienceFiles[draft.scene || exercise.scene?.setting || "home"] ? s.selected : ""}`}
                        onClick={() => setDraft({ ...draft, ambience: true })}
                      >
                        <SceneIcon size={21} />
                        <span>Fond discret</span>
                      </TooltipButton>
                    </div>
                    <div
                      className={s.sceneGrid}
                      role="group"
                      aria-label="Décor sonore"
                    >
                      {(Object.keys(sceneLabels) as ListeningScene[]).map(
                        (value) => {
                          const Icon = sceneIcons[value];
                          return (
                            <TooltipButton
                              key={value}
                              tooltip={sceneLabels[value]}
                              aria-label={sceneLabels[value]}
                              aria-pressed={
                                (draft.scene ||
                                  exercise.scene?.setting ||
                                  "home") === value
                              }
                              className={`${s.speedTile} ${(draft.scene || exercise.scene?.setting || "home") === value ? s.selected : ""}`}
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  scene: value,
                                  ambience: !!ambienceFiles[value],
                                })
                              }
                            >
                              <Icon size={22} />
                            </TooltipButton>
                          );
                        },
                      )}
                    </div>
                    <small className={s.sceneSummary}>
                      {
                        sceneLabels[
                          draft.scene || exercise.scene?.setting || "home"
                        ]
                      }
                    </small>
                    {!ambienceFiles[
                      draft.scene || exercise.scene?.setting || "home"
                    ] && (
                      <p className={s.sceneSummary}>
                        Aucune ambiance enregistrée pour cette scène. Les voix
                        restent seules.
                      </p>
                    )}
                    <AmbienceVolumeControl
                      level={draft.ambienceLevel ?? 0.6}
                      disabled={
                        !ambienceFiles[
                          draft.scene || exercise.scene?.setting || "home"
                        ]
                      }
                      onChange={(level) =>
                        setDraft({
                          ...draft,
                          ambienceLevel: level,
                          ambience: level > 0,
                        })
                      }
                    />
                    <div
                      className={s.intensityGrid}
                      role="group"
                      aria-label="Volume du fond sonore"
                    >
                      {(
                        [
                          { level: 0.25, label: "Fond léger", Icon: Volume1 },
                          {
                            level: 0.6,
                            label: "Fond équilibré",
                            Icon: ListenIcon,
                          },
                          { level: 1, label: "Fond immersif", Icon: Waves },
                        ] as const
                      ).map(({ level, label, Icon }) => (
                        <TooltipButton
                          key={label}
                          disabled={
                            !ambienceFiles[
                              draft.scene || exercise.scene?.setting || "home"
                            ]
                          }
                          tooltip={label}
                          aria-label={label}
                          aria-pressed={(draft.ambienceLevel ?? 0.6) === level}
                          className={`${s.speedTile} ${(draft.ambienceLevel ?? 0.6) === level ? s.selected : ""}`}
                          onClick={() =>
                            setDraft({
                              ...draft,
                              ambienceLevel: level,
                              ambience: true,
                            })
                          }
                        >
                          <Icon size={22} />
                        </TooltipButton>
                      ))}
                    </div>
                  </>
                )}
                <div className={s.settingsFooter}>
                  {tools(
                    "Rétablir les réglages recommandés",
                    <RestartIcon size={20} />,
                    () =>
                      setDraft({
                        ...draft,
                        voices: {},
                        channels: {},
                        speed: null,
                        ambience: true,
                        ambienceLevel: 0.9,
                        scene: undefined,
                      }),
                  )}
                  <TooltipButton
                    className={`${s.iconButton} ${s.applyButton}`}
                    tooltip="Appliquer les réglages"
                    aria-label="Appliquer les réglages"
                    onClick={() => {
                      save(draft);
                      setSettingsOpen(false);
                    }}
                  >
                    <CorrectIcon size={22} />
                  </TooltipButton>
                </div>
              </div>
            </PlannerDialog>
          )}
        </>
      )}
    </section>
  );
}
