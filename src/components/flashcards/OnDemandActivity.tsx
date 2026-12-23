// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Chip from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import StepStage from "@/components/ui/StepStage";
import TextField from "@/components/ui/TextField";
import { AddIcon, ContinueIcon, ExamIcon, LoadingIcon, iconSize } from "@/components/ui/icons";
import { ErrorMessage } from "@/components/ui";
import { localDate } from "@/lib/schedule/planner";
import { type SkillId } from "@/lib/skill-appearance";
import {
  listeningTypes,
  listeningTypeLabels,
  listeningPresentationLabels,
  listeningObjectivesByPresentation,
  listeningObjectiveMismatch,
  type ListeningPresentation,
} from "@/lib/schedule/listening-content";
import { writingTaskCatalog, type WritingExam } from "@/lib/schedule/writing-task";
import { speakingTaskCatalog, speakingTaskSpec, type SpeakingExam } from "@/lib/schedule/speaking-task";
import { Ask, Flow, Foot, SkillPictures, Tiles, WhatTabs, createWindow, flowStyles as s } from "@/components/create/CreateFlow";
import { openCreator } from "@/components/create/events";

const SKILLS: SkillId[] = ["listening", "reading", "writing", "speaking", "vocabulary", "grammar"];
const STEPS = ["Que voulez-vous travailler ?", "Quel exercice ?", "Un sujet en tête ?"];
const skillNames: Record<string, string> = { grammar: "Grammaire", vocabulary: "Vocabulaire", reading: "Lecture", listening: "Écoute", writing: "Écriture", speaking: "Parole" };
const documents: { id: ListeningPresentation; hint: string }[] = [
  { id: "dialogue", hint: "Un échange entre plusieurs personnes" },
  { id: "news", hint: "Un fait réel, récent ou archivé, raconté simplement" },
  { id: "explainer", hint: "On explique un sujet réel, comment et pourquoi" },
  { id: "argument", hint: "Un avis, ses raisons et une réponse aux objections" },
];
const readings = [
  { id: "2", name: "Deux textes et quiz", hint: "Comparez, repérez, déduisez" },
  { id: "1", name: "Un texte et quiz", hint: "Comprenez un document" },
];
const formats = [
  { id: "interactive", name: "Quiz ciblé", hint: "Des questions pour s’entraîner" },
  { id: "writing", name: "Production écrite", hint: "Vos idées, vos propres phrases" },
];

/**
 * Creating an activity for today: what to work on, which exercise, then a subject, a level and a time that
 * all have a first answer. A single choice moves on by itself; the path goes back.
 */
export default function OnDemandActivity({ open, initialSkill, onClose }: { open: boolean; /** Known already, it opens on the exercise. */ initialSkill?: SkillId; onClose: () => void }) {
  const router = useRouter();
  const [step, setStep] = useState(initialSkill ? 1 : 0);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const [skill, setSkill] = useState<SkillId>(initialSkill ?? "listening");
  const [format, setFormat] = useState("interactive");
  const [readingCount, setReadingCount] = useState(2);
  const [speakingExam, setSpeakingExam] = useState<SpeakingExam>("tcf");
  const [speakingTask, setSpeakingTask] = useState(speakingTaskSpec({ exam: "tcf", task: "" }).id);
  const [writingExam, setWritingExam] = useState<WritingExam>("tcf");
  const [writingTask, setWritingTask] = useState("task1");
  const [listeningObjectives, setListeningObjectives] = useState<string[]>(["details"]);
  const [listeningPresentation, setListeningPresentation] = useState<ListeningPresentation>("dialogue");
  const [level, setLevel] = useState("B1");
  const [minutes, setMinutes] = useState(15);
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const requestId = useRef<string | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const today = localDate();

  const go = (next: number) => {
    setDirection(next < step ? "back" : "forward");
    moved.current = true;
    setStep(next);
  };
  // Another answer is another request: the retry of a failed one keeps its number.
  useEffect(() => {
    requestId.current = null;
  }, [skill, format, readingCount, speakingExam, speakingTask, writingExam, writingTask, listeningObjectives, listeningPresentation, level, minutes, topic]);
  // A new question starts with the focus on its title, for the keyboard and screen readers.
  useEffect(() => {
    if (moved.current) title.current?.focus({ preventScroll: true });
  }, [step]);

  const spoken = speakingTaskSpec({ exam: speakingExam, task: speakingTask });
  const exercise = {
    listening: listeningPresentationLabels[listeningPresentation],
    reading: readingCount === 1 ? "Un texte et quiz" : "Deux textes et quiz",
    writing: `${writingTaskCatalog[writingExam].label} · ${writingTaskCatalog[writingExam].tasks.find((task) => task.id === writingTask)?.label || ""}`,
    speaking: `${spoken.examLabel} · ${spoken.label}`,
    vocabulary: format === "writing" ? "Production écrite" : "Quiz ciblé",
    grammar: format === "writing" ? "Production écrite" : "Quiz ciblé",
  }[skill];
  const objectives = skill === "listening" ? listeningObjectives.map((id) => listeningTypeLabels[id as keyof typeof listeningTypeLabels]).join(" · ") : "";

  async function create(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    requestId.current ||= crypto.randomUUID();
    try {
      const response = await fetch(
        "/api/scheduled-activities/on-demand",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            requestId: requestId.current,
            dateKey: today,
            skill,
            format:
              skill === "speaking" ? "speaking" : skill === "listening"
                ? "listening"
                : skill === "reading"
                  ? "reading"
                  : skill === "writing"
                    ? "writing"
                    : format,
            listeningType:
              listeningObjectives.find((id) => id !== "dictation") ||
              "dictation",
            ...(skill === "listening" ? { listeningObjectives } : {}),
            listeningQuestionMode: "mixed",
            listeningPresentation,
            readingPassageCount: readingCount,
            ...(skill === "speaking" ? { speakingExam, speakingTask } : {}),
            ...(skill === "writing"
              ? { writingExam, writingTask }
              : {}),
            level,
            minutes,
            topic: topic.trim(),
          }),
        },
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(
          data.error || "La création a échoué. Réessayez.",
        );
      router.push(
        `/flashcards?${new URLSearchParams({ tab: "activities", schedule: data.scheduleId, activity: data.activityId })}`,
      );
      onClose();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "La création a échoué.",
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const examChips = <T extends string>(catalog: Record<T, { label: string }>, value: T, onPick: (exam: T) => void) => (
    <div className={s.chips} role="group" aria-label="Examen">
      {(Object.keys(catalog) as T[]).map((exam) => (
        <Chip key={exam} selected={value === exam} icon={<ExamIcon size={iconSize.sm} aria-hidden="true" />} onClick={() => onPick(exam)}>
          {catalog[exam].label}
        </Chip>
      ))}
    </div>
  );
  const fits = listeningObjectivesByPresentation[listeningPresentation] as readonly string[];

  return (
    <Dialog
      open={open}
      size="full"
      title="Une activité pour aujourd’hui"
      dismissible={!busy}
      closeButton
      scrollBody
      onClose={() => {
        if (!busy) onClose();
      }}
      look="window" className={createWindow}
    >
      <Flow skill={skill} steps={STEPS} step={step} onStep={go} busy={busy}>
        <fieldset disabled={busy} className={s.fields}>
          <StepStage stepKey={String(step)} direction={direction}>
            {step === 0 ? (
              <Ask id="skill" title={STEPS[0]} titleRef={title}>
                <WhatTabs
                  value="activity"
                  onChange={() => {
                    onClose();
                    openCreator("lesson");
                  }}
                />
                <SkillPictures
                  ids={SKILLS}
                  value={skill}
                  onPick={(id) => {
                    setSkill(id);
                    go(1);
                  }}
                />
              </Ask>
            ) : step === 1 ? (
              <Ask id="exercise" title={STEPS[1]} titleRef={title}>
                {skill === "listening" && (
                  <>
                    <Tiles
                      label="Document à écouter"
                      items={documents.map(({ id, hint }) => ({ id, name: listeningPresentationLabels[id], hint }))}
                      chosen={(id) => id === listeningPresentation}
                      onPick={(id) => {
                        const next = id as ListeningPresentation;
                        setListeningPresentation(next);
                        // Keep only objectives this document can carry.
                        setListeningObjectives((previous) => {
                          const kept = previous.filter((item) => (listeningObjectivesByPresentation[next] as readonly string[]).includes(item));
                          return kept.length ? kept : ["details"];
                        });
                      }}
                    />
                    <div className={s.group} role="group" aria-label="Type d’activité">
                      <h4>Pour apprendre à</h4>
                      <div className={s.chips}>
                        {listeningTypes.map((id) => (
                          <Chip
                            key={id}
                            selected={listeningObjectives.includes(id)}
                            disabled={!fits.includes(id)}
                            title={fits.includes(id) ? undefined : listeningObjectiveMismatch[id as keyof typeof listeningObjectiveMismatch] || "Ne convient pas à ce document."}
                            onClick={() => setListeningObjectives((previous) => (previous.includes(id) ? (previous.length > 1 ? previous.filter((item) => item !== id) : previous) : [...previous, id]))}
                          >
                            {listeningTypeLabels[id]}
                          </Chip>
                        ))}
                      </div>
                      {listeningPresentation !== "dialogue" && (
                        <span className={s.note}>Une voix principale, parfois relancée par une question ou une objection. Faits tirés d’une source réelle (Wikipédia ou l’actualité) ; une archive conserve sa date d’origine.</span>
                      )}
                    </div>
                  </>
                )}
                {skill === "speaking" && (
                  <>
                    {examChips(speakingTaskCatalog, speakingExam, (exam) => {
                      setSpeakingExam(exam);
                      setSpeakingTask(speakingTaskCatalog[exam].tasks[0].id);
                    })}
                    <Tiles
                      label="Type d’oral"
                      items={speakingTaskCatalog[speakingExam].tasks.map((task) => ({ id: task.id, name: task.label, hint: `${task.hint} · ${task.mode === "interaction" ? "en dialogue" : "seul"}, ${Math.round((task.timeSec / 60) * 10) / 10} min` }))}
                      chosen={(id) => id === speakingTask}
                      onPick={(id) => {
                        setSpeakingTask(id as typeof speakingTask);
                        go(2);
                      }}
                    />
                  </>
                )}
                {skill === "writing" && (
                  <>
                    {examChips(writingTaskCatalog, writingExam, (exam) => {
                      setWritingExam(exam);
                      setWritingTask(writingTaskCatalog[exam].tasks[0].id);
                    })}
                    <Tiles
                      label="Type d’écrit"
                      items={writingTaskCatalog[writingExam].tasks.map((task) => ({ id: task.id, name: task.label, hint: `${task.hint}${task.documents ? ` · ${task.documents} document${task.documents > 1 ? "s" : ""} à lire` : ""}` }))}
                      chosen={(id) => id === writingTask}
                      onPick={(id) => {
                        setWritingTask(id);
                        go(2);
                      }}
                    />
                  </>
                )}
                {skill === "reading" && (
                  <Tiles
                    label="Type d’activité"
                    items={readings}
                    chosen={(id) => Number(id) === readingCount}
                    onPick={(id) => {
                      setReadingCount(Number(id));
                      go(2);
                    }}
                  />
                )}
                {(skill === "grammar" || skill === "vocabulary") && (
                  <Tiles
                    label="Type d’activité"
                    items={formats}
                    chosen={(id) => id === format}
                    onPick={(id) => {
                      setFormat(id);
                      go(2);
                    }}
                  />
                )}
                <Foot onBack={() => go(0)}>
                  <ControlButton variant="primary" size="row" icon={<ContinueIcon size={iconSize.md} aria-hidden="true" />} onClick={() => go(2)}>
                    Continuer
                  </ControlButton>
                </Foot>
              </Ask>
            ) : (
              <Ask id="subject" title={skill === "grammar" ? "Une notion en tête ?" : STEPS[2]} titleRef={title}>
                <span className={s.chosen} role="region" aria-label="Vos choix">
                  <b>{skillNames[skill]}</b>, {exercise}
                  {objectives && ` · ${objectives}`}
                </span>
                <form className={s.group} onSubmit={create}>
                  <TextField
                    label={skill === "grammar" ? "Votre notion, si vous en avez une" : "Votre sujet, si vous en avez un"}
                    aria-label="Sujet ou notion"
                    value={topic}
                    maxLength={250}
                    onChange={(event) => setTopic(event.target.value)}
                    placeholder={skill === "grammar" ? "Ex. opposition et concession" : skill === "listening" && listeningPresentation !== "dialogue" ? "Ex. l’intelligence artificielle, le télétravail" : "Ex. logement, télétravail, vie de quartier"}
                  />
                  <span className={s.note}>
                    {skill === "listening" && listeningPresentation !== "dialogue"
                      ? "Laissez vide pour un sujet réel choisi pour vous. Un sujet en anglais est aussi recherché en français."
                      : "Laissez vide pour une surprise."}
                  </span>
                  <div className={s.line} role="group" aria-label="Niveau">
                    <h4>Niveau</h4>
                    <div className={s.chips}>
                      {["A1", "A2", "B1", "B2", "C1", "C2"].map((value) => (
                        <Chip key={value} selected={level === value} onClick={() => setLevel(value)}>
                          {value}
                        </Chip>
                      ))}
                    </div>
                  </div>
                  <div className={s.line} role="group" aria-label="Durée">
                    <h4>Minutes</h4>
                    <div className={s.chips}>
                      {[5, 10, 15, 20, 30, 45, 60].map((value) => (
                        <Chip key={value} aria-label={`${value} min`} selected={minutes === value} onClick={() => setMinutes(value)}>
                          {value}
                        </Chip>
                      ))}
                    </div>
                  </div>
                  <ErrorMessage message={error} report="Activities: create an activity" />
                  <Foot onBack={() => go(1)} busy={busy}>
                    <ControlButton
                      type="submit"
                      variant="primary"
                      size="row"
                      disabled={busy}
                      icon={busy ? <LoadingIcon size={iconSize.md} className="spin" /> : <AddIcon size={iconSize.md} aria-hidden="true" />}
                    >
                      {busy ? "Création de l’activité…" : "Créer et commencer"}
                    </ControlButton>
                  </Foot>
                </form>
              </Ask>
            )}
          </StepStage>
        </fieldset>
      </Flow>
    </Dialog>
  );
}
