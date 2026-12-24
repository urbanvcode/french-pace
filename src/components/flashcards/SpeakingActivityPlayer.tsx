// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import WorkshopPath, { type Stage } from "@/components/atelier/WorkshopPath";
import { ConversationContext, type useConversationAudio } from "@/components/daily-french/ConversationText";
import { post } from "@/components/ui";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import PageWash from "@/components/ui/PageWash";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { CorrectIcon, DialogueIcon, DurationIcon, LessonIcon, LoadingIcon, LoopIcon, MissionIcon, RefreshIcon, WarningIcon, iconSize } from "@/components/ui/icons";
import { premiumSpend } from "@/lib/audio/premium-flow";
import { AVAILABLE_VOICES, getAudioSettings } from "@/lib/audioSettings";
import { countGameEvent } from "@/lib/game-events";
import type { ListeningAudio } from "@/lib/listening-audio";
import {
  chosenOption,
  emptySpeakingProgress,
  normalizeSpeakingPhrase,
  secondOf,
  speakingScript,
  type PublicSpeakingExercise,
  type SpeakingAnswer,
  type SpeakingOption,
  type SpeakingProgress,
  type SpeakingScriptLine,
  type SpeakingStage,
} from "@/lib/schedule/speaking-content";
import { canSwapRoles, emptySwapProgress, swappedExercise, swappedScript, type SpeakingSwap } from "@/lib/schedule/speaking-swap";
import { speakingTaskSpec } from "@/lib/schedule/speaking-task";
import type { activityAttemptView } from "@/lib/server/scheduled-activities";
import type { SpeakingNotes } from "@/lib/speaking-notes";
import { useAIProvider } from "@/lib/use-ai-provider";
import Exam from "./speaking/Exam";
import Help, { type Door, type MarkKind } from "./speaking/Help";
import Learn from "./speaking/Learn";
import { LookButton, LookChoice, useLooks, type Section } from "./speaking/Looks";
import { RoleMark } from "./speaking/Mark";
import Mission from "./speaking/Mission";
import { fromSaved, isReady, phrasesOf, sentencesOf, toSaved, type Answer, type Gender, type Line, type Speaker } from "./speaking/model";
import { Now, Script } from "./speaking/RepeatDuo";
import RepeatPrompter from "./speaking/RepeatPrompter";
import Report, { type Feedback } from "./speaking/Report";
import Scene from "./speaking/Scene";
import Side from "./speaking/Side";
import Talk from "./speaking/Talk";
import Turn from "./speaking/Turn";
import { useExam } from "./speaking/useExam";
import { useRepeat } from "./speaking/useRepeat";
import { useScene } from "./speaking/useScene";
import { useSpeakingAudio } from "./speaking/useSpeakingAudio";
import { useVoice } from "./speaking/voice";
import type { VoiceTab } from "./speaking/VoicePanel";
import { useActivityAudioStudio } from "./useActivityAudioStudio";
import s from "./speaking/Speaking.module.css";

type Attempt = Awaited<ReturnType<typeof activityAttemptView>>;
type Step = "mission" | "learn" | "repeat" | "scene" | "exam" | "report";
type ModelLine = Pick<SpeakingOption, "french" | "english" | "parts">;
const md = { size: iconSize.md, "aria-hidden": true } as const;
const messageOf = (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback);
const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const keep = (key: string, value: string | null) => { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* it lasts until the page is left */ } };
/** The script as the steps read it: whose line it is, and the sentences it is repeated by. */
const linesOf = (script: SpeakingScriptLine[], mine: Speaker, others: Speaker): Line[] =>
  script.map((line) => ({ ...line, me: line.speakerId === mine.id, by: line.speakerId === mine.id ? mine : others, chunks: line.chunks.length > 1 ? line.chunks : sentencesOf(line.text) }));

/** A speaking activity: its mission, then learn it, repeat it, play it from memory and time it. */
export default function SpeakingActivityPlayer({ attempt, exercise, onUpdate }: { attempt: Attempt; exercise: PublicSpeakingExercise; onUpdate: (attempt: Attempt) => void }) {
  const { provider } = useAIProvider();
  const id = encodeURIComponent(attempt.id), completed = attempt.status === "completed", count = exercise.turns.length, alone = !exercise.partner, spec = speakingTaskSpec(exercise.task), level = attempt.activity.cefrLevel || "B1";
  const [error, setError] = useState(""), [voiceError, setVoiceError] = useState("");

  // ---- progress, for each of the two roles
  const [progress, setProgress] = useState<SpeakingProgress>(attempt.speakingProgress || emptySpeakingProgress(exercise));
  const progressRef = useRef(progress), revision = useRef(attempt.revision), queue = useRef<Promise<unknown>>(Promise.resolve());
  const [saving, setSaving] = useState(false), [busy, setBusy] = useState(false);
  const roleKey = `frenchprep:oral-role:${attempt.id}`, canSwap = canSwapRoles(exercise);
  const [swapped, setSwapped] = useState(() => canSwap && read(roleKey) === "partner");
  const [adaptation, setAdaptation] = useState<SpeakingSwap | null>(null), [adapting, setAdapting] = useState(false);
  const [swapProgress, setSwapProgress] = useState<SpeakingProgress>(() => emptySwapProgress(count));
  const swapRef = useRef(swapProgress), swapQueue = useRef<Promise<unknown>>(Promise.resolve()), swapLoaded = useRef(false);
  /** Times each line was said here: one is kept on the server, the rounds are this visit's. */
  const [said, setSaid] = useState<number[][]>([[], []]);
  const side = swapped ? 1 : 0;

  async function save(next: SpeakingProgress) {
    progressRef.current = next;
    setProgress(next);
    setSaving(true);
    const job = queue.current.catch(() => {}).then(async () => {
      const saved = await post<{ revision: number }>("/api/scheduled-activities", { action: "save", attemptId: attempt.id, responses: progressRef.current, revision: revision.current });
      revision.current = saved.revision;
      const response = await fetch(`/api/scheduled-activities?attempt=${id}`, { cache: "no-store" }), data = await response.json();
      if (!response.ok) throw new Error(data.error || "Sauvegarde impossible.");
      const stored = (data.attempt as Attempt).speakingProgress;
      // The server keeps tries append-only; its record of them stands, unless more was done meanwhile.
      if (stored) {
        const merged = { ...progressRef.current, turns: progressRef.current.turns.map((one, index) => ({ ...one, tried: one.tried.length > stored.turns[index].tried.length ? one.tried : stored.turns[index].tried, revealed: one.revealed || stored.turns[index].revealed })) };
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
      setError(messageOf(cause, "Sauvegarde impossible."));
      throw cause;
    } finally {
      if (queue.current === job) setSaving(false);
    }
  }
  function saveSwap(next: SpeakingProgress) {
    swapRef.current = next;
    setSwapProgress(next);
    const job = swapQueue.current.catch(() => {}).then(() => post("/api/scheduled-activities/speaking-swap", { action: "save", attemptId: attempt.id, progress: swapRef.current }));
    swapQueue.current = job;
    job.then(() => setError(""), (cause) => setError(messageOf(cause, "Sauvegarde impossible.")));
  }
  useEffect(() => {
    if (!swapped || swapLoaded.current) return;
    swapLoaded.current = true;
    fetch(`/api/scheduled-activities/speaking-swap?attemptId=${id}`, { cache: "no-store" })
      .then((response) => response.json())
      .then((data: { adaptation?: SpeakingSwap | null; progress?: SpeakingProgress | null }) => {
        if (data.adaptation) setAdaptation(data.adaptation);
        if (data.progress?.turns.length === count) {
          swapRef.current = data.progress;
          setSwapProgress(data.progress);
        }
      })
      .catch(() => { swapLoaded.current = false; });
  }, [id, swapped, count]);
  async function adapt() {
    setAdapting(true);
    setError("");
    try {
      setAdaptation((await post<{ adaptation: SpeakingSwap }>("/api/scheduled-activities/speaking-swap", { action: "adapt", attemptId: attempt.id, provider })).adaptation);
    } catch (cause) {
      setError(messageOf(cause, "Adaptation impossible."));
    } finally {
      setAdapting(false);
    }
  }

  // ---- who speaks
  const learnerGender: Gender = (AVAILABLE_VOICES.find((one) => one.id === getAudioSettings().voice)?.gender as Gender | undefined) || "male";
  const partnerGender: Gender = exercise.partner?.gender ?? (learnerGender === "female" ? "male" : "female");
  const you = useMemo<Speaker>(() => ({ id: "you", gender: learnerGender, seed: `${attempt.id}:you` }), [learnerGender, attempt.id]);
  const partner = useMemo<Speaker>(() => ({ id: "partner", gender: partnerGender, seed: `${attempt.id}:partner` }), [partnerGender, attempt.id]);
  const mine = swapped ? partner : you, theirs = swapped ? you : partner, name = exercise.partner?.name ?? "L’examinateur";
  const names = { me: swapped ? `Vous, ${name}` : "Vous", them: swapped ? "Votre partenaire" : name };

  // ---- the script, with the ways chosen; the model stands where nothing is chosen yet
  const [models, setModels] = useState<ModelLine[] | null>(null), [modelsFailed, setModelsFailed] = useState(false);
  const [step, setStep] = useState<Step>(completed ? "report" : "mission");
  const settled = exercise.turns.every((turn, index) => chosenOption(turn, progress.turns[index]) !== null);
  const complete = completed || settled || models !== null, needModels = !complete && (swapped || step === "repeat" || step === "scene" || step === "exam");
  useEffect(() => {
    if (!needModels || modelsFailed) return;
    let live = true;
    fetch(`/api/scheduled-activities/speaking-model?attemptId=${id}`, { cache: "no-store" })
      .then(async (response) => { if (!response.ok) throw new Error(); return response.json(); })
      .then((data: { lines: ModelLine[] }) => { if (live) setModels(data.lines); })
      .catch(() => { if (live) setModelsFailed(true); });
    return () => { live = false; };
  }, [needModels, modelsFailed, id]);
  const script = useMemo(
    () => speakingScript({ turns: exercise.turns.map((turn, index) => (models && chosenOption(turn, progress.turns[index]) === null ? { ...turn, options: [{ ...models[index], fits: true }] } : turn)) }, progress),
    [exercise, progress, models],
  );
  const view = useMemo(() => (swapped ? swappedExercise(exercise, script, adaptation) : { exercise, closing: null }), [swapped, exercise, script, adaptation]);
  const own = useMemo(() => linesOf(script, you, partner), [script, you, partner]);
  const lines = useMemo(() => (swapped ? linesOf(swappedScript(script, view.exercise, swapProgress), partner, you) : own), [swapped, script, view, swapProgress, partner, you, own]);
  const turns = view.exercise.turns, saved = swapped ? swapProgress : progress;
  const answers = saved.turns.map((one, index) => fromSaved(one, said[side][index]));
  const missing = completed ? 0 : exercise.turns.filter((turn, index) => !isReady(turn, fromSaved(progress.turns[index]))).length;

  // ---- sound
  const audio = useSpeakingAudio({ title: exercise.title, script: step === "exam" || step === "report" ? own : lines, partnerGender, learnerGender });
  const voice = useVoice(audio, setVoiceError);
  const voiceKey = `frenchprep:oral-voice:${attempt.id}`;
  const [recorded, setRecorded] = useState(() => read(voiceKey) === "eleven"), [studioAudio, setStudioAudio] = useState<ListeningAudio | null>(null), [voiceTab, setVoiceTab] = useState<VoiceTab>("voice");
  const studio = useActivityAudioStudio({ attemptId: attempt.id, exercise, onSelect: setStudioAudio });
  const useCached = audio.useCached, cached = audio.cached;
  useEffect(() => { useCached(recorded ? studioAudio : null); }, [recorded, studioAudio, useCached]);
  // Ways chosen, or adapted, that the version in use does not hold yet.
  const gapLines = useMemo(() => {
    if (!cached) return [];
    const has = (text: string) => !!cached.extras?.some((extra) => extra.text === text);
    const all: { speakerId: Speaker["id"]; text: string }[] = [
      ...lines.filter((line) => line.text !== line.modelText && !has(line.text)).map(({ speakerId, text }) => ({ speakerId, text })),
      ...(swapped && adaptation ? turns.flatMap((turn, index) => turn.options.filter((option) => option.french !== exercise.turns[index].partnerFrench && !has(option.french)).map((option) => ({ speakerId: "partner" as const, text: option.french }))) : []),
    ];
    return all.filter((line, index) => all.findIndex((other) => other.text === line.text) === index);
  }, [cached, lines, swapped, adaptation, turns, exercise.turns]);
  const gapOptions = cached && !swapped ? new Set(exercise.turns.flatMap((turn) => turn.options.map((option) => option.french)).filter((text) => !cached.extras?.some((extra) => extra.text === text))).size : 0;
  const gapCredits = gapLines.reduce((sum, line) => sum + line.text.length, 0);
  const { confirm, confirmDialog } = useConfirmDialog(), [recording, setRecording] = useState(false);
  async function recordMissing() {
    if (!cached) return;
    setVoiceError("");
    // Paid lines: the cost is confirmed first, and the server refuses without that amount.
    const spend = premiumSpend({ credits: gapCredits, subject: gapLines.length === 1 ? "cette réplique" : "ces répliques" });
    if ("request" in spend && !(await confirm(spend.request))) return;
    setRecording(true);
    try {
      for (let start = 0; start < gapLines.length; start += 10) {
        const part = gapLines.slice(start, start + 10);
        const data = await post<{ version: { audio?: ListeningAudio } }>("/api/scheduled-activities/audio/versions", { action: "record-lines", attemptId: attempt.id, audioId: cached.id, lines: part, confirmedCredits: part.reduce((sum, line) => sum + line.text.length, 0) });
        if (data.version.audio) setStudioAudio(data.version.audio);
      }
    } catch (cause) {
      setVoiceError(messageOf(cause, "Enregistrement impossible."));
    } finally {
      setRecording(false);
    }
  }

  // ---- marks and analysis
  const [marks, setMarks] = useState<Record<MarkKind, boolean>>(() => {
    const all = { phrases: true, grammar: true, vocabulary: true };
    try { return { ...all, ...JSON.parse(read("frenchprep:oral-marks") || "{}") }; } catch { return all; }
  });
  const mark = (kind: MarkKind) => { const next = { ...marks, [kind]: !marks[kind] }; setMarks(next); keep("frenchprep:oral-marks", JSON.stringify(next)); };
  const [notes, setNotes] = useState<SpeakingNotes | null>(null), [notesBusy, setNotesBusy] = useState(false), [notesError, setNotesError] = useState("");
  useEffect(() => {
    let live = true;
    fetch(`/api/scheduled-activities/speaking-notes?attemptId=${id}`, { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => { if (live && data.notes) setNotes(data.notes); })
      .catch(() => {});
    return () => { live = false; };
  }, [id]);
  async function analyse(refresh = false) {
    setNotesBusy(true);
    setNotesError("");
    try {
      setNotes((await post<{ notes: SpeakingNotes }>("/api/scheduled-activities/speaking-notes", { attemptId: attempt.id, provider, refresh })).notes);
    } catch (cause) {
      setNotesError(messageOf(cause, "Analyse impossible."));
    } finally {
      setNotesBusy(false);
    }
  }
  const phraseBank = view.exercise.phraseBank;
  const bank = useMemo(() => phraseBank.map((one) => one.french.replace(/[\s.…!?;:,]+$/u, "").trim()).filter((one) => one.length > 2), [phraseBank]);
  const counts = useMemo(() => {
    const plain = (text: string) => text.toLocaleLowerCase("fr").replace(/[’‘]/gu, "'").trim(), said = plain(exercise.turns.flatMap((turn) => [turn.partnerFrench || "", ...turn.options.map((option) => option.french)]).join("\n")), all = `${plain(exercise.situation)}\n${said}`;
    const places = (quotes: string[], text: string) => quotes.map(plain).filter(Boolean).reduce((sum, quote) => sum + text.split(quote).length - 1, 0);
    return { phrases: places(bank, said), grammar: places(notes?.grammar.map((one) => one.text) ?? [], all), vocabulary: places(notes?.vocabulary.map((one) => one.french) ?? [], all) };
  }, [exercise, bank, notes]);
  const lit = marks.phrases ? bank : [];
  const keepOf = (line: Line) => (line.me ? phrasesOf(turns[line.turn]) : swapped ? phrasesOf(exercise.turns[line.turn - 1]) : []).map((one) => one.french);

  // ---- where you are
  const looks = useLooks(), [door, setDoor] = useState<Door>("scene"), [over, setOver] = useState(false);
  const [places, setPlaces] = useState(() => [Math.max(0, exercise.turns.findIndex((turn, index) => !isReady(turn, fromSaved(progress.turns[index])))), 0]), [fars, setFars] = useState(places), at = places[side];
  const repeat = useRepeat(lines, voice, audio.speed, audio.setSpeed), scene = useScene(lines, turns.map((turn) => turn.followUp), voice, theirs);
  const presses = exercise.turns.map((turn) => turn.followUp), exam = useExam(own, presses, voice, partner, spec);
  const quiet = () => { repeat.pause(); scene.stop(); if (exam.phase === "prep" || exam.phase === "speak") exam.reset(); voice.stop(); };
  const open = (next: Step) => { quiet(); setVoiceError(""); setModelsFailed(false); setDoor("scene"); setStep(next); };
  const go = (index: number) => { voice.stop(); setOver(false); setDoor("scene"); setPlaces(places.map((one, which) => (which === side ? index : one))); setFars(fars.map((one, which) => (which === side ? Math.max(one, index) : one))); };
  const swap = () => { quiet(); repeat.reset(); setOver(false); setModelsFailed(false); setSwapped(!swapped); keep(roleKey, swapped ? null : "partner"); };

  function answer(patch: Partial<Answer>) {
    if (patch.said !== undefined) setSaid((all) => all.map((list, which) => (which === side ? Object.assign([...list], { [at]: patch.said }) : list)));
    const change = (current: SpeakingProgress): SpeakingProgress => ({ ...current, turns: current.turns.map((one, index): SpeakingAnswer => (index === at ? { ...one, ...toSaved(turns[at], one, patch) } : one)) });
    if (swapped) saveSwap(change(swapRef.current));
    else if (!completed) void save(change(progressRef.current)).catch(() => {});
  }
  function markDone(stage: SpeakingStage) {
    const current = swapped ? swapRef.current : progressRef.current, next = { ...current, stagesDone: [...current.stagesDone, stage] };
    if (current.stagesDone.includes(stage)) return;
    if (swapped) saveSwap(next);
    else if (!completed) void save(next).catch(() => {});
  }
  const learned = () => { voice.stop(); setOver(true); markDone("build"); };
  // A step ends by itself: the end is noted once, when it comes.
  const ended = useRef<() => void>(() => {});
  useEffect(() => { ended.current = () => {
    if (repeat.phase === "end") markDone("repeat");
    if (scene.phase !== "end") return;
    // A scene played to the end, and the pressure held in it, count toward badges.
    const kinds = turns.map((turn) => turn.followUp?.kind);
    countGameEvent("scenes");
    countGameEvent("pressure", kinds.filter((kind) => kind === "interrupt" || kind === "pushback").length);
    countGameEvent("rescues", kinds.filter((kind) => kind === "clarify").length);
    markDone("roleplay");
  }; });
  useEffect(() => { ended.current(); }, [repeat.phase, scene.phase]);
  async function finish() {
    setBusy(true);
    setError("");
    voice.stop();
    try {
      await save({ ...progressRef.current, stagesDone: [...new Set([...progressRef.current.stagesDone, "simulate" as const])] });
      onUpdate((await post<{ attempt: Attempt }>("/api/scheduled-activities", { action: "evaluate", attemptId: attempt.id, provider: "manual" })).attempt);
      open("report");
    } catch (cause) {
      setError(messageOf(cause, "Validation impossible."));
    } finally {
      setBusy(false);
    }
  }
  const check = (index: number) => { if (!completed) void save({ ...progressRef.current, selfChecks: progressRef.current.selfChecks.map((on, which) => (which === index ? !on : on)) }).catch(() => {}); };
  // Expressions not rebuilt from memory, offered for spaced review.
  const review = exercise.turns.flatMap((turn, index) => {
    const one = progress.turns[index], sentence = turn.options[chosenOption(turn, one) ?? 0]?.french ?? "";
    return ([[turn.keyPhrase, one], [turn.keyPhrase2, secondOf(one)]] as const).flatMap(([phrase, slot]) => {
      if (!phrase) return [];
      const words = [...phrase.tiles, ...phrase.distractors], rebuilt = slot.tilesChecked && normalizeSpeakingPhrase(slot.tiles.map((tile) => words[tile]).join(" ")) === normalizeSpeakingPhrase(phrase.french);
      return slot.revealed || !rebuilt ? [{ phrase, sentence }] : [];
    });
  });

  // ---- the screen
  const look = (section: Section) => <LookChoice section={section} value={looks.looks[section]} onPick={(next) => { quiet(); looks.set(section, next); }} />;
  const role = canSwap && step !== "exam" && step !== "report" ? <RoleMark by={mine} swapped={swapped} tip={swapped ? "Reprendre mon rôle" : `Jouer ${name}`} onClick={swap} /> : null;
  const help = (which: Door) => <Help door={which} exercise={view.exercise} {...{ marks, counts, notes, notesBusy, notesError, voice, mine }} onMark={mark} onAnalyse={(refresh) => void analyse(refresh)} look={look(step === "repeat" ? "repeat" : "learn")} />;
  const shell = { door, onDoor: setDoor, help, role }, shared = { ...shell, voice, marks: lit, exercise: view.exercise };
  const begun = progress.stagesDone.length > 0 || progress.turns.some((one) => one.tried.length > 0) || fars[side] > 0;
  const done = (stage: SpeakingStage) => saved.stagesDone.includes(stage);
  const next: Step = !done("build") ? "learn" : !done("repeat") ? "repeat" : !done("roleplay") ? "scene" : "exam";
  const stages: Stage[] = ([
    ["mission", "Mission", MissionIcon, begun || completed],
    ["learn", "Apprendre", LessonIcon, done("build")],
    ["repeat", "Répéter", LoopIcon, done("repeat")],
    ["scene", alone ? "Dire sans texte" : "Jouer la scène", DialogueIcon, done("roleplay")],
    ["exam", "Simuler", DurationIcon, progress.stagesDone.includes("simulate")],
    ...(completed ? [["report", "Bilan", CorrectIcon, true] as const] : []),
  ] as const).map(([stage, label, icon, isDone]) => ({ id: stage, label, icon, done: isDone, current: step === stage, locked: false, turns: [] }));
  const turn = { name, mine, voice, onAnswer: answer, onBack: () => go(at - 1), onNext: () => (at + 1 < count ? go(at + 1) : learned()), over, onAgain: () => go(0), onRepeat: () => open("repeat"), pending: !swapped && saving, locked: !swapped && completed };
  const talk = { turns, answers, at, far: Math.min(count - 1, fars[side]), onGo: go, theirs, closing: over ? view.closing : null };
  const line = lines[repeat.at];

  const body = () => {
    if (step === "mission") return (
      <Mission exercise={view.exercise} ownRole={exercise.role} level={level} partner={partner} you={you} canSwap={canSwap} swapped={swapped} onSwap={swap} adapted={!!adaptation} adapting={adapting} onAdapt={() => void adapt()}
        voices={{ studio, recorded, onRecorded: (on) => { voice.stop(); setRecorded(on); keep(voiceKey, on ? "eleven" : "app"); }, tab: voiceTab, onTab: setVoiceTab, voice, gap: { count: gapLines.length, options: gapOptions, credits: gapCredits, busy: recording, onRecord: () => void recordMissing() },
          people: [...(exercise.partner ? [{ name, by: partner, sample: exercise.turns.find((one) => one.partnerFrench)?.partnerFrench ?? exercise.situation }] : []), { name: "Vous", by: you, sample: exercise.phraseBank[0]?.french ?? exercise.situation }] }}
        look={<LookButton looks={looks.looks} onPick={looks.set} />} label={begun || completed ? "Continuer" : "Commencer"} onStart={() => open(begun || completed ? next : "learn")} />
    );
    if (needModels) return (
      <div className={s.wait2} role={modelsFailed ? "alert" : "status"}>
        <i>{modelsFailed ? <WarningIcon size={iconSize.xl} aria-hidden="true" /> : <LoadingIcon size={iconSize.xl} className="motion-turn" aria-hidden="true" />}</i>
        <b>{modelsFailed ? "Les répliques ne sont pas arrivées" : "Les répliques arrivent"}</b>
        {modelsFailed && <SurfaceButton className={s.act} onClick={() => setModelsFailed(false)}><RefreshIcon {...md} />Réessayer</SurfaceButton>}
      </div>
    );
    if (step === "report") return <Report {...shell} exercise={exercise} feedback={(attempt.feedback ?? {}) as Feedback} review={review} lines={own} mine={you} theirs={partner} voice={voice} marks={lit} onScene={() => open("scene")} />;
    if (step === "exam") return <Exam {...shell} e={exam} lines={own} presses={presses} mine={you} theirs={partner} voice={voice} marks={lit} exercise={exercise} checks={progress.selfChecks} onCheck={check} busy={busy} locked={completed} missing={missing} onLearn={() => { if (swapped) swap(); open("learn"); setOver(false); const first = exercise.turns.findIndex((one, index) => !isReady(one, fromSaved(progress.turns[index]))); setPlaces([Math.max(0, first), places[1]]); setFars([Math.max(first, fars[0]), fars[1]]); }} onFinish={() => void finish()} />;
    if (step === "scene") return <Scene {...shared} g={scene} lines={lines} keepOf={keepOf} names={names} mine={mine} theirs={theirs} onExam={() => open("exam")} />;
    if (step === "repeat") return looks.looks.repeat === "prompter"
      ? <RepeatPrompter {...shared} r={repeat} lines={lines} keepOf={keepOf} names={names} alone={alone} onScene={() => open("scene")} />
      : (
        <div className={`${s.desk} motion-fade-in`}>
          <Side {...shell} asked={{ who: line.me ? names.me : names.them, text: line.me && repeat.level > 0 ? "À vous de la retrouver" : line.text, by: line.by }}><Script r={repeat} lines={lines} keepOf={keepOf} names={names} voice={voice} marks={lit} /></Side>
          <Now r={repeat} lines={lines} keepOf={keepOf} names={names} onScene={() => open("scene")} />
        </div>
      );
    return looks.looks.learn === "prompter"
      ? <Learn {...shared} {...turn} {...talk} them={names.them} me={names.me} />
      : (
        <div className={`${s.desk} motion-fade-in`}>
          <Side {...shell} asked={turns[at].partnerFrench ? { who: names.them, text: turns[at].partnerFrench, by: theirs } : undefined}><Talk {...talk} over={over} voice={voice} name={names.them} me={names.me} mine={mine} marks={lit} /></Side>
          <Turn key={`${side}-${at}`} {...turn} turn={turns[at]} answer={answers[at]} index={at} count={count} />
        </div>
      );
  };
  const translations = useRef(new Map<string, string>());
  const alert = error || voiceError;
  return (
    <ConversationContext.Provider
      value={{
        provider,
        // Every sound of this activity goes through its own player.
        playback: { audio: null, play: async (key: string, text: string) => { await voice.say(key, text, mine); }, stop: voice.stop } as unknown as ReturnType<typeof useConversationAudio>,
        translations: translations.current,
        grammarPhrases: marks.grammar && notes ? notes.grammar.map(({ text, title, explanation }) => ({ text, title, explanation })) : undefined,
        vocabulary: marks.vocabulary && notes ? notes.vocabulary : undefined,
        onAddWord: async (word, french, english) => {
          await post("/api/vocabulary/search", { query: word, provider: provider === "manual" ? "gemini" : provider, level, requireFullDetails: true, contextSentence: french, contextSentenceEnglish: english, tags: ["Expression orale", spec.examLabel] });
        },
      }}
    >
      <div className={s.page}>
        <PageWash skill="speaking" />
        {alert && <p role="alert" className={s.alert}><WarningIcon {...md} /><span>{alert}</span>{error && !swapped && <SurfaceButton className={s.act} disabled={saving} onClick={() => void save(progressRef.current).catch(() => {})}><RefreshIcon {...md} />Réessayer</SurfaceButton>}</p>}
        <section className={s.shop} aria-label="Atelier d’expression orale">
          <div className={s.path}><WorkshopPath stages={stages} onStage={(stage) => open(stage as Step)} onTurn={() => undefined} /><small role="status">{saving ? "Enregistrement…" : ""}</small></div>
          {body()}
        </section>
        {confirmDialog}
      </div>
    </ConversationContext.Provider>
  );
}
