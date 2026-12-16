// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { countGameEvent } from "@/lib/game-events";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ExpressionIcon,
  HintIcon,
  PremiumVoiceIcon,
  iconSize,
  LoadingIcon,
  PlayIcon,
  RefreshIcon,
  AiIcon,
  ListenIcon,
  CorrectIcon,
  DurationIcon,
  CopyIcon,
  RecordIcon,
  SwapRoleIcon,
} from "@/components/ui/icons";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Surface from "@/components/ui/Surface";
import PageWash from "@/components/ui/PageWash";
import SoundBars from "@/components/ui/SoundBars";
import t from "@/components/ui/Type.module.css";
import { SpeakingHeadDetail } from "./speaking/SpeakingHeadDetail";
import QuotedText from "@/components/ui/QuotedText";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { premiumSpend } from "@/lib/audio/premium-flow";
import ConversationText, {
  ConversationContext,
  FrenchWords,
  useConversationAudio,
} from "@/components/daily-french/ConversationText";
import { post } from "@/components/ui";
import { AVAILABLE_VOICES, getAudioSettings } from "@/lib/audioSettings";
import { useAIProvider } from "@/lib/use-ai-provider";
import {
  chosenOption,
  secondOf,
  secondPhraseDone,
  emptySpeakingProgress,
  normalizeSpeakingPhrase,
  speakingScript,
  type PublicSpeakingExercise,
  type SpeakingAnswer,
  type SpeakingProgress,
  type SpeakingStage,
} from "@/lib/schedule/speaking-content";
import { speakingTaskSpec } from "@/lib/schedule/speaking-task";
import {
  canSwapRoles,
  emptySwapProgress,
  swappedExercise,
  swappedScript,
  type SpeakingSwap,
} from "@/lib/schedule/speaking-swap";
import type { activityAttemptView } from "@/lib/server/scheduled-activities";
import type { ListeningAudio } from "@/lib/listening-audio";
import ListeningAvatar from "./ListeningAvatar";
import ActivityAudioStudio from "./ActivityAudioStudio";
import LearnStage from "./speaking/LearnStage";
import RepeatStage from "./speaking/RepeatStage";
import SceneStage from "./speaking/SceneStage";
import ExamStage from "./speaking/ExamStage";
import SideCard, {
  AddWord,
  type MarkKind,
  type SideTab,
} from "./speaking/SideCard";
import type { SpeakingNotes } from "@/lib/speaking-notes";
import {
  practiceSpeaker,
  useSpeakingAudio,
  type Gender,
} from "./speaking/useSpeakingAudio";
import s from "./speaking/Speaking.module.css";

type Attempt = Awaited<ReturnType<typeof activityAttemptView>>;
type View = SpeakingStage | "summary";

const steps: { id: SpeakingStage; label: string }[] = [
  { id: "build", label: "Apprendre" },
  { id: "repeat", label: "Répéter" },
  { id: "roleplay", label: "Jouer la scène" },
  { id: "simulate", label: "Simuler" },
];

const duration = (seconds: number) =>
  seconds % 60
    ? `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, "0")}`
    : `${seconds / 60} min`;

export default function SpeakingActivityPlayer({
  attempt,
  exercise,
  onUpdate,
}: {
  attempt: Attempt;
  exercise: PublicSpeakingExercise;
  onUpdate: (attempt: Attempt) => void;
}) {
  const { provider } = useAIProvider();
  const completed = attempt.status === "completed";
  const [progress, setProgress] = useState<SpeakingProgress>(
    attempt.speakingProgress || emptySpeakingProgress(exercise),
  );
  const progressRef = useRef(progress);
  const revision = useRef(attempt.revision);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [phrasesInline, setPhrasesInline] = useState(false);
  const [railTab, setRailTab] = useState<SideTab>("mission");
  // Per-viewer conveniences: which kinds are marked and the conversation voice.
  const [marks, setMarks] = useState<Record<MarkKind, boolean>>(() => {
    const all = { phrases: true, grammar: true, vocabulary: true };
    try {
      return { ...all, ...JSON.parse(localStorage.getItem("frenchprep:oral-marks") || "{}") };
    } catch {
      return all;
    }
  });
  function toggleMark(kind: MarkKind) {
    const next = { ...marks, [kind]: !marks[kind] };
    setMarks(next);
    try {
      localStorage.setItem("frenchprep:oral-marks", JSON.stringify(next));
    } catch {}
  }
  const [notes, setNotes] = useState<SpeakingNotes | null>(null);
  const [notesBusy, setNotesBusy] = useState(false);
  const [notesError, setNotesError] = useState("");
  useEffect(() => {
    let live = true;
    fetch(
      `/api/scheduled-activities/speaking-notes?attemptId=${encodeURIComponent(attempt.id)}`,
      { cache: "no-store" },
    )
      .then((response) => response.json())
      .then((data) => {
        if (live && data.notes) setNotes(data.notes);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [attempt.id]);
  async function analyse(refresh = false) {
    setNotesBusy(true);
    setNotesError("");
    try {
      const data = await post<{ notes: SpeakingNotes }>(
        "/api/scheduled-activities/speaking-notes",
        { attemptId: attempt.id, provider, refresh },
      );
      setNotes(data.notes);
    } catch (cause) {
      setNotesError(
        cause instanceof Error ? cause.message : "Analyse impossible.",
      );
    } finally {
      setNotesBusy(false);
    }
  }
  const voiceKey = `frenchprep:oral-voice:${attempt.id}`;
  const [voice, setVoice] = useState<"app" | "eleven">(() => {
    try {
      return localStorage.getItem(voiceKey) === "eleven" ? "eleven" : "app";
    } catch {
      return "app";
    }
  });
  const [studioAudio, setStudioAudio] = useState<ListeningAudio | null>(null);
  function chooseVoice(next: "app" | "eleven") {
    setVoice(next);
    try {
      localStorage.setItem(voiceKey, next);
    } catch {}
  }
  const translations = useRef(new Map<string, string>());
  // « Changer de rôle »: the learner plays the partner. Remembered per activity, on this device.
  const roleKey = `frenchprep:oral-role:${attempt.id}`;
  const canSwap = canSwapRoles(exercise);
  const [swapped, setSwapped] = useState(() => {
    try {
      return localStorage.getItem(roleKey) === "partner";
    } catch {
      return false;
    }
  });
  // The swapped role's own record: the AI adaptation, once made, and its progress.
  const [adaptation, setAdaptation] = useState<SpeakingSwap | null>(null);
  const [swapProgress, setSwapProgress] = useState<SpeakingProgress>(() =>
    emptySwapProgress(exercise.turns.length),
  );
  const swapProgressRef = useRef(swapProgress);
  const swapQueue = useRef<Promise<unknown>>(Promise.resolve());
  const [adapting, setAdapting] = useState(false);
  const swapLoaded = useRef(false);
  useEffect(() => {
    if (!canSwap || !swapped || swapLoaded.current) return;
    swapLoaded.current = true;
    fetch(
      `/api/scheduled-activities/speaking-swap?attemptId=${encodeURIComponent(attempt.id)}`,
      { cache: "no-store" },
    )
      .then((response) => response.json())
      .then((data: { adaptation?: SpeakingSwap | null; progress?: SpeakingProgress | null }) => {
        if (data.adaptation) setAdaptation(data.adaptation);
        if (data.progress?.turns.length === exercise.turns.length) {
          swapProgressRef.current = data.progress;
          setSwapProgress(data.progress);
        }
      })
      .catch(() => {
        swapLoaded.current = false;
      });
  }, [attempt.id, canSwap, swapped, exercise.turns.length]);
  function saveSwap(next: SpeakingProgress) {
    swapProgressRef.current = next;
    setSwapProgress(next);
    const job = swapQueue.current
      .catch(() => {})
      .then(() =>
        post("/api/scheduled-activities/speaking-swap", {
          action: "save",
          attemptId: attempt.id,
          progress: swapProgressRef.current,
        }),
      );
    swapQueue.current = job;
    job
      .then(() => setError(""))
      .catch((cause) =>
        setError(cause instanceof Error ? cause.message : "Sauvegarde impossible."),
      );
  }
  async function adapt() {
    setAdapting(true);
    setError("");
    try {
      const data = await post<{ adaptation: SpeakingSwap }>(
        "/api/scheduled-activities/speaking-swap",
        { action: "adapt", attemptId: attempt.id, provider },
      );
      setAdaptation(data.adaptation);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Adaptation impossible.");
    } finally {
      setAdapting(false);
    }
  }
  function swapRoles() {
    const next = !swapped;
    audio.stop();
    live.stop();
    setSwapped(next);
    try {
      if (next) localStorage.setItem(roleKey, "partner");
      else localStorage.removeItem(roleKey);
    } catch {}
  }

  const settledAt = (index: number, value = progress) => {
    const turn = exercise.turns[index];
    const answer = value.turns[index];
    return (
      chosenOption(turn, answer) !== null &&
      (answer.tilesChecked || answer.revealed) &&
      secondPhraseDone(turn, answer)
    );
  };
  const settledCount = exercise.turns.filter((_, index) => settledAt(index)).length;
  const built = settledCount === exercise.turns.length;
  const firstOpen = exercise.turns.findIndex((_, index) => !settledAt(index));
  const [view, setView] = useState<View>(
    completed ? "summary" : built ? "repeat" : "build",
  );
  const [moment, setMoment] = useState(Math.max(0, firstOpen));

  const spec = speakingTaskSpec(exercise.task);
  const partnerName = exercise.partner?.name || "Votre partenaire";
  const partnerGender: Gender = exercise.partner?.gender || "female";
  const learnerGender: Gender =
    (AVAILABLE_VOICES.find((voice) => voice.id === getAudioSettings().voice)
      ?.gender as Gender | undefined) || "male";
  const script = useMemo(
    () => speakingScript(exercise, progress),
    [exercise, progress],
  );
  // Swapped, Apprendre, Répéter and Jouer la scène follow the partner's side; Simuler keeps the exam's role.
  const swapStage = view === "build" || view === "repeat" || view === "roleplay";
  const swapActive = canSwap && swapped && swapStage;
  const swapView = useMemo(
    () => swappedExercise(exercise, script, adaptation),
    [exercise, script, adaptation],
  );
  const activeExercise = swapActive ? swapView.exercise : exercise;
  const activeScript = useMemo(
    () => (swapActive ? swappedScript(script, swapView.exercise, swapProgress) : script),
    [swapActive, script, swapView, swapProgress],
  );
  /** The side the learner plays, and the voice their lines were recorded in. */
  const ownSide = swapActive ? "partner" : "you";
  const audio = useSpeakingAudio({ title: exercise.title, script: activeScript, partnerGender, learnerGender });
  const missingLearnOptions = useMemo(() => {
    const options = Array.from(
      new Set(
        exercise.turns.flatMap((turn) =>
          turn.options.map((option) => option.french),
        ),
      ),
    );
    return audio.cached
      ? options.filter(
          (text) => !audio.cached!.extras?.some((extra) => extra.text === text),
        )
      : [];
  }, [audio.cached, exercise.turns]);
  // The default voice plays everything unless ElevenLabs is chosen and a
  // generated version exists.
  const useCached = audio.useCached;
  useEffect(() => {
    useCached(voice === "eleven" ? studioAudio : null);
  }, [voice, studioAudio, useCached]);
  const highlightPhrases = useMemo(
    () =>
      activeExercise.phraseBank
        .map((phrase) =>
          phrase.french
            .replace(/(?:\.\.\.|…)\s*$/u, "")
            .replace(/[\s.!?;:,]+$/u, "")
            .trim(),
        )
        .filter((phrase) => phrase.length > 2),
    [activeExercise.phraseBank],
  );
  // How many places each kind marks across the whole scene, for the status
  // shown in its tab (the current moment may hold none of them).
  const markCounts = useMemo(() => {
    const scene = [
      exercise.situation,
      ...exercise.turns.flatMap((turn) => [
        turn.partnerFrench || "",
        ...turn.options.map((option) => option.french),
      ]),
    ]
      .join("\n")
      .toLocaleLowerCase("fr")
      .replace(/[’‘]/gu, "'");
    const count = (quotes: string[]) =>
      quotes.reduce((total, quote) => {
        const needle = quote.toLocaleLowerCase("fr").replace(/[’‘]/gu, "'").trim();
        if (!needle) return total;
        let found = 0;
        for (let at = scene.indexOf(needle); at >= 0; at = scene.indexOf(needle, at + needle.length))
          found++;
        return total + found;
      }, 0);
    return {
      phrases: count(highlightPhrases),
      grammar: notes ? count(notes.grammar.map((item) => item.text)) : 0,
      vocabulary: notes ? count(notes.vocabulary.map((item) => item.french)) : 0,
    };
  }, [exercise, highlightPhrases, notes]);
  const people = useMemo(
    () => [
      {
        name: partnerName,
        gender: partnerGender,
        roleFrench: exercise.partner?.role || "Votre interlocuteur",
        seed: `${attempt.id}:partner`,
      },
      {
        name: "Vous",
        gender: learnerGender,
        roleFrench: "Vous",
        seed: `${attempt.id}:you`,
      },
      {
        // Ways of saying a moment, in the voice of the side the learner plays.
        name: practiceSpeaker,
        gender: swapActive ? partnerGender : learnerGender,
        roleFrench: "Vous",
        seed: `${attempt.id}:you`,
      },
    ],
    [partnerName, partnerGender, learnerGender, exercise.partner?.role, attempt.id, swapActive],
  ) as unknown as Parameters<typeof useConversationAudio>[0];
  const live = useConversationAudio(people);
  const [clip, setClip] = useState<{
    key: string;
    speaker?: string;
    playing: boolean;
  } | null>(null);
  // A chosen ElevenLabs version includes the conversation and the answer
  // choices from Apprendre. Key phrases, expressions and instructions use
  // the app voice; a newly chosen free-form reply can be recorded on request.
  // Chosen variants the generated version does not hold yet.
  // Swapped, the AI adaptation's other ways need recording too (its model way is the partner's
  // recorded line).
  const missingVoices = useMemo(() => {
    if (!audio.cached) return [];
    const has = (text: string) => !!audio.cached!.extras?.some((extra) => extra.text === text);
    const lines = [
      ...activeScript
        .filter((line) => line.text !== line.modelText && !has(line.text))
        .map((line) => ({ speakerId: line.speakerId, text: line.text })),
      ...(swapActive && adaptation
        ? activeExercise.turns.flatMap((turn, index) =>
            turn.options
              .filter(
                (option) =>
                  option.french !== exercise.turns[index].partnerFrench && !has(option.french),
              )
              .map((option) => ({ speakerId: "partner" as const, text: option.french })),
          )
        : []),
    ];
    return lines.filter(
      (line, index) => lines.findIndex((other) => other.text === line.text) === index,
    );
  }, [audio.cached, activeScript, swapActive, adaptation, activeExercise, exercise.turns]);
  const missingCharacters = missingVoices.reduce(
    (sum, line) => sum + line.text.length,
    0,
  );
  const { confirm, confirmDialog } = useConfirmDialog();
  const [recording, setRecording] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  async function recordMissing() {
    if (!audio.cached) return;
    setVoiceError("");
    // These lines are paid for: the cost is shown and confirmed first, and the same amount goes
    // to the server, which refuses without it.
    const spend = premiumSpend({
      credits: missingCharacters,
      subject: missingVoices.length === 1 ? "cette réplique" : "ces répliques",
    });
    if ("request" in spend && !(await confirm(spend.request))) return;
    setRecording(true);
    try {
      // Ten lines per request; each request carries its own share of the confirmed amount.
      for (let start = 0; start < missingVoices.length; start += 10) {
        const lines = missingVoices.slice(start, start + 10);
        const data = await post<{ version: { audio?: ListeningAudio } }>(
          "/api/scheduled-activities/audio/versions",
          {
            action: "record-lines",
            attemptId: attempt.id,
            audioId: audio.cached.id,
            lines,
            confirmedCredits: lines.reduce((sum, line) => sum + line.text.length, 0),
          },
        );
        if (data.version.audio) setStudioAudio(data.version.audio);
      }
    } catch (cause) {
      setVoiceError(
        cause instanceof Error ? cause.message : "Enregistrement impossible.",
      );
    } finally {
      setRecording(false);
    }
  }
  const playback = {
    audio: live.audio ?? clip,
    play: async (key: string, text: string, speaker?: string) => {
      audio.stop();
      live.stop();
      const preparedOption =
        speaker === practiceSpeaker
          ? audio.cached?.extras?.find(
              (extra) => extra.speakerId === ownSide && extra.text === text,
            )
          : undefined;
      if (preparedOption) {
        setClip({ key, speaker, playing: true });
        try {
          await audio.playExtra(preparedOption.url);
        } finally {
          setClip(null);
        }
        return;
      }
      const index = activeScript.findIndex(
        (line) =>
          line.text === text &&
          (line.text === line.modelText ||
            !!audio.cached?.extras?.some((extra) => extra.text === line.text)) &&
          (line.speakerId === "you"
            ? speaker === "Vous"
            : speaker === partnerName),
      );
      if (audio.cached && index >= 0) {
        setClip({ key, speaker, playing: true });
        try {
          await audio.playOne(index);
        } finally {
          setClip(null);
        }
      } else await live.play(key, text, speaker);
    },
    stop: () => {
      audio.stop();
      live.stop();
      setClip(null);
    },
  };

  async function save(next: SpeakingProgress) {
    progressRef.current = next;
    setProgress(next);
    setSaving(true);
    const job = queue.current
      .catch(() => {})
      .then(async () => {
        const saved = await post<{ revision: number }>(
          "/api/scheduled-activities",
          {
            action: "save",
            attemptId: attempt.id,
            responses: progressRef.current,
            revision: revision.current,
          },
        );
        revision.current = saved.revision;
        const response = await fetch(
          `/api/scheduled-activities?attempt=${encodeURIComponent(attempt.id)}`,
          { cache: "no-store" },
        );
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.error || "Sauvegarde impossible.");
        const stored = (data.attempt as Attempt).speakingProgress;
        // The server keeps tries append-only; adopt its record of them.
        if (stored) {
          const merged = {
            ...progressRef.current,
            turns: progressRef.current.turns.map((answer, index) => ({
              ...answer,
              tried: stored.turns[index].tried,
              revealed: stored.turns[index].revealed,
            })),
          };
          progressRef.current = merged;
          setProgress(merged);
        }
        onUpdate(data.attempt);
      });
    queue.current = job;
    try {
      await job;
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Sauvegarde impossible.",
      );
      throw cause;
    } finally {
      if (queue.current === job) setSaving(false);
    }
  }
  function answer(index: number, patch: Partial<SpeakingAnswer>) {
    if (completed) return;
    void save({
      ...progressRef.current,
      turns: progressRef.current.turns.map((value, position) =>
        position === index ? { ...value, ...patch } : value,
      ),
    }).catch(() => {});
  }
  function answerSwap(index: number, patch: Partial<SpeakingAnswer>) {
    saveSwap({
      ...swapProgressRef.current,
      turns: swapProgressRef.current.turns.map((value, position) =>
        position === index ? { ...value, ...patch } : value,
      ),
    });
  }
  function markDone(stage: SpeakingStage) {
    if (swapActive && stage !== "simulate") {
      const current = swapProgressRef.current;
      if (!current.stagesDone.includes(stage))
        saveSwap({ ...current, stagesDone: [...current.stagesDone, stage] });
      return;
    }
    const current = progressRef.current;
    if (!completed && !current.stagesDone.includes(stage))
      void save({
        ...current,
        stagesDone: [...current.stagesDone, stage],
      }).catch(() => {});
  }
  function open(next: View) {
    audio.stop();
    live.stop();
    setView(next);
  }
  async function finish() {
    setBusy(true);
    setError("");
    audio.stop();
    try {
      await save({
        ...progressRef.current,
        stagesDone: [
          ...new Set([...progressRef.current.stagesDone, "simulate" as const]),
        ],
      });
      const data = await post<{ attempt: Attempt }>(
        "/api/scheduled-activities",
        { action: "evaluate", attemptId: attempt.id, provider: "manual" },
      );
      onUpdate(data.attempt);
      setView("summary");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Validation impossible.",
      );
    } finally {
      setBusy(false);
    }
  }

  const feedback = attempt.feedback as {
    firstTry?: number;
    rebuilt?: number;
    spoken?: number;
    score?: number;
    total?: number;
    summary?: string;
    nextStep?: string;
  } | null;
  // Expressions not rebuilt from memory, offered for spaced review.
  const review = exercise.turns.flatMap((turn, index) => {
    const answer = progress.turns[index];
    const missed = (
      phrase: typeof turn.keyPhrase,
      slot: { tiles: number[]; tilesChecked: boolean; revealed: boolean },
    ) => {
      if (!phrase) return false;
      const words = [...phrase.tiles, ...phrase.distractors];
      const rebuilt =
        slot.tilesChecked &&
        normalizeSpeakingPhrase(slot.tiles.map((id) => words[id]).join(" ")) ===
          normalizeSpeakingPhrase(phrase.french);
      return slot.revealed || !rebuilt;
    };
    const sentence =
      turn.options[chosenOption(turn, answer) ?? 0]?.french;
    return [
      ...(turn.keyPhrase && missed(turn.keyPhrase, answer) ? [{ phrase: turn.keyPhrase, sentence }] : []),
      ...(turn.keyPhrase2 && missed(turn.keyPhrase2, secondOf(answer)) ? [{ phrase: turn.keyPhrase2, sentence }] : []),
    ];
  });
  const stageTitle =
    view === "summary"
      ? "Bilan"
      : steps.find((step) => step.id === view)?.label;

  // Whoever the learner plays, the partner's avatar shows the other side speaking, in its recorded voice.
  const otherVoice = swapActive ? "Vous" : partnerName;
  const partnerSpeaking =
    live.audio?.speaker === otherVoice ||
    (audio.active !== null && activeScript[audio.active]?.speakerId !== ownSide);
  // The person in the scene, as the first row of the rail's one panel.
  const personaRow = (
    <div className={s.personaRow}>
      <span className={`${s.personaSmall} ${exercise.partner ? "" : s.personaSolo}`}>
        {exercise.partner ? (
          <ListeningAvatar small seed={`${attempt.id}:partner`} gender={partnerGender} speaking={partnerSpeaking} />
        ) : (
          <RecordIcon size={iconSize.lg} aria-hidden="true" />
        )}
      </span>
      <span className={s.personaRowText}>
        <span className={t.label}>
          {swapActive ? "Vous jouez" : exercise.partner ? "Dans la scène" : "Prise de parole seule"}
        </span>
        <strong className={s.personaName}>
          {exercise.partner ? partnerName : "Vous"}
          {exercise.partner && partnerSpeaking && <SoundBars />}
        </strong>
        <span className={t.meta}>
          {exercise.partner
            ? exercise.partner.role || "Votre interlocuteur"
            : `${duration(spec.timeSec)} pour développer votre propos`}
        </span>
      </span>
    </div>
  );
  return (
    <ConversationContext.Provider
      value={{
        provider,
        playback: playback as ReturnType<typeof useConversationAudio>,
        translations: translations.current,
        highlightPhrases: marks.phrases ? highlightPhrases : undefined,
        grammarPhrases:
          marks.grammar && notes
            ? notes.grammar.map((item) => ({
                text: item.text,
                title: item.title,
                explanation: item.explanation,
              }))
            : undefined,
        vocabulary: marks.vocabulary && notes ? notes.vocabulary : undefined,
        onAddWord: async (word, french, english) => {
          await post("/api/vocabulary/search", {
            query: word,
            provider: provider === "manual" ? "gemini" : provider,
            level: attempt.activity.cefrLevel || "B1",
            requireFullDetails: true,
            contextSentence: french,
            contextSentenceEnglish: english,
            tags: ["Expression orale", spec.examLabel],
          });
        },
      }}
    >
      <section className={s.oral} aria-label="Atelier d’expression orale">
        {/* The open activity is one competence, so its wash covers the list's flag wash (the user, 12.6). */}
        <PageWash skill="speaking" />
        {/* The stages as one bar across the page; the task line and mission live in the rail (12.6, « C »). */}
        <header className={s.top}>
          <div className={s.steps}>
          <Surface
            as="ol"
            material="panel"
            padding="none"
            className={s.stepper}
            aria-label="Étapes de l’atelier"
            aria-describedby={!built && !completed ? "oral-steps-hint" : undefined}
          >
            {steps.map((step, index) => {
              const done = (
                swapActive && step.id !== "simulate" ? swapProgress : progress
              ).stagesDone.includes(step.id);
              return (
                <li key={step.id}>
                  <SurfaceButton
                    aria-current={view === step.id ? "step" : undefined}
                    disabled={step.id !== "build" && !built && !completed}
                    onClick={() => {
                      if (view === "build" && step.id !== "build") markDone("build");
                      open(step.id);
                    }}
                  >
                    <span className={`${s.stepNumber} ${done ? s.stepDone : ""}`}>
                      {done && view !== step.id ? (
                        <CorrectIcon size={iconSize.xs} aria-label="terminé" />
                      ) : (
                        index + 1
                      )}
                    </span>
                    <span className={s.stepLabel}>{step.label}</span>
                  </SurfaceButton>
                </li>
              );
            })}
            {completed && (
              <li>
                <SurfaceButton
                  aria-current={view === "summary" ? "step" : undefined}
                  onClick={() => open("summary")}
                >
                  <span className={s.stepNumber}>
                    <CorrectIcon size={iconSize.xs} aria-hidden="true" />
                  </span>
                  Bilan
                </SurfaceButton>
              </li>
            )}
          </Surface>
          {!built && !completed && (
            <small id="oral-steps-hint" className={s.stepsHint}>
              Les étapes 2 à 4 s’ouvrent quand vos {exercise.turns.length}{" "}
              répliques sont prêtes · {settledCount}/{exercise.turns.length}
            </small>
          )}
          </div>
        </header>

        {error && (
          <p role="alert" className={s.error}>
            {error}
            <ControlButton
              icon={<RefreshIcon size={iconSize.sm} />}
              disabled={saving}
              onClick={() => void save(progressRef.current).catch(() => {})}
            >
              Réessayer
            </ControlButton>
          </p>
        )}

        <div className={s.workspace}>
          <Surface material="panel" padding="none" className={s.card}>
            <div className={s.cardHead}>
              <span className={s.headTitle}>
                <span>
                  <RecordIcon size={iconSize.md} aria-hidden="true" /> {stageTitle}
                </span>
                {canSwap && swapStage && (
                  <ControlButton
                    size="row"
                    className={s.swapRole}
                    icon={<SwapRoleIcon size={iconSize.sm} />}
                    aria-pressed={swapped}
                    tooltip={
                      swapped
                        ? "Reprendre votre rôle"
                        : `Jouer ${partnerName} : vous dites ses répliques`
                    }
                    onClick={swapRoles}
                  >
                    Changer de rôle
                  </ControlButton>
                )}
              </span>
              <div className={s.headTools}>
                <small role="status">
                  {saving
                    ? "Enregistrement…"
                    : completed
                      ? "Activité terminée"
                      : "Votre voix n’est jamais enregistrée"}
                </small>
                <ControlGroup aria-label="Outils de l’atelier">
                  <ControlButton
                    variant="icon"
                    tooltip={
                      phrasesInline
                        ? "Masquer les expressions utiles"
                        : "Expressions utiles"
                    }
                    aria-expanded={phrasesInline}
                    aria-controls={phrasesInline ? "oral-phrases" : undefined}
                    onClick={() => setPhrasesInline(!phrasesInline)}
                  >
                    <ExpressionIcon size={iconSize.md} />
                  </ControlButton>
                </ControlGroup>
                <ControlGroup
                  className={s.voiceGroup}
                  aria-label="Voix de la conversation"
                  data-voice={voice}
                >
                  {/* One highlight slides between the two voices. */}
                  <span className={s.voiceThumb} aria-hidden="true" />
                  <ControlButton
                    variant="icon"
                    className={s.voiceOption}
                    tooltip="Voix de l’application (gratuite)"
                    aria-pressed={voice === "app"}
                    onClick={() => chooseVoice("app")}
                  >
                    <ListenIcon size={iconSize.md} />
                  </ControlButton>
                  <ControlButton
                    variant="icon"
                    className={s.voiceOption}
                    tooltip="Voix premium pour la conversation et les choix"
                    aria-pressed={voice === "eleven"}
                    onClick={() => chooseVoice("eleven")}
                  >
                    <AiIcon size={iconSize.md} />
                  </ControlButton>
                  {/* The studio keeps its slot and slides open, so nothing jumps. */}
                  <span
                    className={s.studioSlot}
                    data-open={voice === "eleven"}
                    inert={voice !== "eleven"}
                  >
                    <span>
                      <ActivityAudioStudio
                        attemptId={attempt.id}
                        exercise={exercise}
                        onSelect={setStudioAudio}
                      />
                    </span>
                  </span>
                </ControlGroup>
              </div>
            </div>
            {swapActive && !adaptation && (
              <div className={s.voiceGap} role="status">
                <span>
                  Vous jouez {partnerName} : vous dites ses répliques telles
                  qu’écrites, sans façons de dire ni expression à reconstruire.
                </span>
                <ControlButton
                  disabled={adapting}
                  icon={
                    adapting ? (
                      <LoadingIcon size={iconSize.sm} className="motion-turn" />
                    ) : (
                      <AiIcon size={iconSize.sm} />
                    )
                  }
                  onClick={() => void adapt()}
                >
                  {adapting ? "Adaptation…" : "Adapter avec l’IA"}
                </ControlButton>
              </div>
            )}
            {voice === "eleven" && !swapActive && missingLearnOptions.length > 0 && (
              <div className={s.voiceGap} role="status">
                Cette version ne contient pas encore {missingLearnOptions.length} choix
                d’« Apprendre ». Générez-en une nouvelle dans Studio audio pour
                les écouter avec la voix premium.
              </div>
            )}
            {voice === "eleven" && audio.cached && missingVoices.length > 0 && (
              <div className={s.voiceGap} role="status">
                {swapActive ? (
                  <span>
                    Cette adaptation demande de nouvelles voix :{" "}
                    {missingVoices.length === 1
                      ? "une réplique n’a pas encore la voix premium et passe"
                      : `${missingVoices.length} répliques n’ont pas encore la voix premium et passent`}{" "}
                    avec la voix de l’application.
                  </span>
                ) : (
                  <span>
                    {missingVoices.length === 1
                      ? "Une de vos répliques n’a pas encore la voix premium"
                      : `${missingVoices.length} de vos répliques n’ont pas encore la voix premium`}{" "}
                    : vous avez choisi une autre façon de dire que le modèle
                    enregistré.
                  </span>
                )}
                <ControlButton
                  disabled={recording}
                  onClick={() => void recordMissing()}
                >
                  {recording ? <LoadingIcon size={iconSize.sm} className="motion-turn" /> : <PremiumVoiceIcon size={iconSize.sm} />}
                  {recording
                    ? "Enregistrement…"
                    : `Les enregistrer · ≈ ${missingCharacters} crédits`}
                </ControlButton>
              </div>
            )}
            {voiceError && (
              <p className={s.error} role="alert">
                {voiceError}
              </p>
            )}
            {confirmDialog}
            {phrasesInline && (
              <section
                id="oral-phrases"
                className={s.inlinePhrases}
                aria-label="Expressions utiles"
              >
                {activeExercise.phraseBank.map((phrase, index) => (
                  <div className={s.phrase} key={index}>
                    <ConversationText
                      className={s.phraseText}
                      text={phrase.french}
                      english={phrase.english}
                      label={`expression utile ${index + 1}`}
                    >
                      <FrenchWords text={phrase.french} highlight={false} />
                    </ConversationText>
                    <small>
                      <QuotedText text={phrase.use} />
                    </small>
                  </div>
                ))}
              </section>
            )}
            {view === "build" && (
              <LearnStage
                exercise={activeExercise}
                answers={swapActive ? swapProgress.turns : progress.turns}
                index={moment}
                onIndex={(index) => {
                  audio.stop();
                  live.stop();
                  setMoment(index);
                }}
                onAnswer={swapActive ? answerSwap : answer}
                onDone={() => {
                  markDone("build");
                  open("repeat");
                }}
                attemptId={attempt.id}
                partnerName={partnerName}
                partnerGender={partnerGender}
                speaking={live.audio?.speaker === otherVoice}
                locked={swapActive ? false : completed}
                pending={swapActive ? false : saving}
                swapped={swapActive}
                closing={swapActive ? swapView.closing : null}
              />
            )}
            {view === "repeat" && (
              <RepeatStage
                exercise={activeExercise}
                script={activeScript}
                audio={audio}
                attemptId={attempt.id}
                partnerName={partnerName}
                partnerGender={partnerGender}
                swapped={swapActive}
                onDone={() => {
                  markDone("repeat");
                  open("roleplay");
                }}
              />
            )}
            {view === "roleplay" && (
              <SceneStage
                key={ownSide}
                script={activeScript}
                turns={exercise.turns.length}
                followUps={activeExercise.turns.map((turn) => turn.followUp)}
                learnerSide={ownSide}
                audio={audio}
                attemptId={attempt.id}
                partnerName={partnerName}
                partnerGender={partnerGender}
                onDone={() => {
                  // A scene played to the end, and the pressure held in it, count toward badges.
                  const kinds = activeExercise.turns.map((turn) => turn.followUp?.kind).filter(Boolean);
                  countGameEvent("scenes");
                  countGameEvent("pressure", kinds.filter((k) => k === "interrupt" || k === "pushback").length);
                  countGameEvent("rescues", kinds.filter((k) => k === "clarify").length);
                  markDone("roleplay");
                  open("simulate");
                }}
              />
            )}
            {view === "simulate" && (
              <ExamStage
                exercise={exercise}
                spec={spec}
                script={script}
                checks={progress.selfChecks}
                onCheck={(index) => {
                  if (completed) return;
                  void save({
                    ...progressRef.current,
                    selfChecks: progressRef.current.selfChecks.map(
                      (value, position) => (position === index ? !value : value),
                    ),
                  }).catch(() => {});
                }}
                onFinish={() => void finish()}
                busy={busy}
                locked={completed}
                examiner={exercise.partner?.name || "L’examinateur"}
                say={(text) => audio.sayFree(text, "partner")}
                stopVoice={audio.stop}
              />
            )}
            {view === "summary" && feedback && (
              <>
                <div className={s.body}>
                  <div className={s.stats}>
                    <div className={s.stat}>
                      <strong>
                        {feedback.firstTry ?? 0}/{exercise.turns.length}
                      </strong>
                      <span>moments trouvés du premier coup</span>
                    </div>
                    <div className={s.stat}>
                      <strong>
                        {feedback.rebuilt ?? 0}/{exercise.turns.length}
                      </strong>
                      <span>expressions reconstruites de mémoire</span>
                    </div>
                    <div className={s.stat}>
                      <strong>
                        {feedback.spoken ?? 0}/{exercise.turns.length}
                      </strong>
                      <span>répliques dites à voix haute</span>
                    </div>
                  </div>
                  {feedback.summary && (
                    <p className={s.summaryNote}>
                      <QuotedText text={feedback.summary} />
                    </p>
                  )}
                  {feedback.nextStep && (
                    <p className={s.tip}>
                      <HintIcon size={iconSize.md} aria-hidden="true" />
                      <QuotedText text={feedback.nextStep} />
                    </p>
                  )}
                  {review.length > 0 && (
                    <section className={s.reviewList} aria-label="Expressions à revoir">
                      <span className={s.eyebrow}>À revoir</span>
                      <p className={s.status}>
                        Ces expressions n’ont pas été reconstruites de mémoire.
                        Ajoutez-les à votre vocabulaire pour les retrouver en
                        Révision.
                      </p>
                      <div className={s.phrases}>
                        {review.map(({ phrase, sentence }, index) => (
                          <div className={`${s.phrase} ${s.wordRow}`} key={index}>
                            <ConversationText
                              className={s.phraseText}
                              text={phrase.french}
                              english={phrase.english}
                              label={`expression à revoir ${index + 1}`}
                            />
                            <AddWord
                              word={phrase.french}
                              english={phrase.english || ""}
                              sentence={sentence || phrase.french}
                            />
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                  <div className={s.sectionHead}>
                    <span className={s.eyebrow}>Votre script</span>
                    <ControlButton
                      onClick={() => {
                        void navigator.clipboard
                          ?.writeText(
                            script
                              .map(
                                (line) =>
                                  `${line.speakerId === "you" ? "Vous" : partnerName} : ${line.text}`,
                              )
                              .join("\n"),
                          )
                          .then(() => setCopied(true))
                          .catch(() => setCopied(false));
                      }}
                    >
                      {copied ? <CorrectIcon size={iconSize.md} /> : <CopyIcon size={iconSize.md} />}
                      {copied ? "Script copié" : "Copier mon script"}
                    </ControlButton>
                  </div>
                  <div className={s.script}>
                    {script.map((line, index) =>
                      line.speakerId === "you" ? (
                        <div className={s.youRow} key={index}>
                          <div className={`${s.bubble} ${s.youBubble}`}>
                            <span className={s.sender}>Vous · {line.intent}</span>
                            <ConversationText
                              text={line.text}
                              english={line.english}
                              speaker="Vous"
                              label={`votre ligne ${index + 1}`}
                            />
                          </div>
                        </div>
                      ) : (
                        <div className={s.partnerRow} key={index}>
                          <span className={s.portrait}>
                            <ListeningAvatar
                              small
                              seed={`${attempt.id}:partner`}
                              gender={partnerGender}
                            />
                          </span>
                          <div className={`${s.bubble} ${s.partnerBubble}`}>
                            <span className={s.sender}>{partnerName}</span>
                            <ConversationText
                              text={line.text}
                              english={line.english}
                              speaker={partnerName}
                              label={`${partnerName}, ligne ${index + 1}`}
                            />
                          </div>
                        </div>
                      ),
                    )}
                  </div>
                </div>
                <div className={s.foot}>
                  <span>Rejouez la scène quand vous voulez.</span>
                  <ControlButton
                    icon={<PlayIcon size={iconSize.sm} />}
                    onClick={() => open("roleplay")}
                  >
                    Jouer la scène
                  </ControlButton>
                </div>
              </>
            )}
          </Surface>

          <aside className={s.rail} aria-label="Repères de la scène">
            <SideCard
              persona={personaRow}
              intro={
                <>
                  <SpeakingHeadDetail exercise={activeExercise} level={attempt.activity.cefrLevel || "B1"} />
                  {swapActive && !adaptation && (
                    <p className={`${t.meta} ${s.swapNote}`}>
                      Vous jouez {partnerName}. Le rôle et l’objectif ci-dessous restent ceux
                      d’origine tant que l’activité n’est pas adaptée avec l’IA.
                    </p>
                  )}
                </>
              }
              exercise={activeExercise}
              tab={railTab}
              onTab={setRailTab}
              marks={marks}
              markCounts={markCounts}
              onMark={toggleMark}
              notes={notes}
              notesBusy={notesBusy}
              notesError={notesError}
              onAnalyse={(refresh) => void analyse(refresh)}
            />
          </aside>
        </div>
      </section>
    </ConversationContext.Provider>
  );
}
