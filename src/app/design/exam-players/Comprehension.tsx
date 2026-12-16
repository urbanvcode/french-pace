// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useMemo, useState, type CSSProperties } from "react";
import {
  ChoiceQuestion,
  QuizResults,
  QuizShell,
  choiceKeyAnswer,
  type ChoiceAnswer,
  type ChoiceGrade,
  type ChoiceQuestionData,
  type QuizAdapter,
  type QuizViewChange,
  type ReviewItem,
} from "@/components/quiz-system";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import ChoiceCards from "@/components/ui/ChoiceCards";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import RingMeter from "@/components/ui/RingMeter";
import SkillMark from "@/components/ui/SkillMark";
import SoundBars from "@/components/ui/SoundBars";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import TimerCapsule from "@/components/ui/TimerCapsule";
import t from "@/components/ui/Type.module.css";
import {
  BackIcon,
  ComprehensionIcon,
  DurationIcon,
  EvidenceIcon,
  ExamIcon,
  FlagIcon,
  GuideIcon,
  HistoryIcon,
  PauseIcon,
  PlayIcon,
  QuestionsIcon,
  ReadingSheetIcon,
  RestartIcon,
  SourceAudioIcon,
  TaskIcon,
  UnansweredIcon,
  VoiceIcon,
  WrongIcon,
  iconSize,
} from "@/components/ui/icons";
import type { SkillId } from "@/lib/skill-appearance";
import { reviewOf } from "../quiz/results-samples";
import { choiceItem } from "../quiz/results-samples";
import { listeningQuestion, readingQuestions, readingUnits, type SampleQuestion } from "./content";
import s from "./exam-players.module.css";

export type Variant = "a" | "b";
export type CompState = "start" | "player" | "after";
export type ListenPhase = "ready" | "preview" | "audio" | "response";

type Result = { review: ReviewItem[] };

/** Sample only: stands in for the session engine. Keys stay in here until the end, as on the server. */
function sampleAdapter(finished: boolean): Omit<QuizAdapter<ChoiceQuestionData, ChoiceAnswer, ChoiceGrade, Result>, "grade"> {
  const publicQuestions: ChoiceQuestionData[] = readingQuestions.map((q) => ({ id: q.id, prompt: { text: q.prompt }, options: q.options }));
  const finish = (answers: Record<string, number>) => {
    const grades = Object.fromEntries(
      readingQuestions.map((q) => [
        q.id,
        { verdict: answers[q.id] === q.correctIndex ? ("correct" as const) : ("incorrect" as const), correctIndex: q.correctIndex, why: q.why },
      ]),
    );
    const review = reviewOf(
      readingQuestions.map((q) => ({
        item: choiceItem(q.id, q.prompt, q.options, q.correctIndex, q.why, readingUnits.find((u) => u.id === q.unit)?.task),
        raw: answers[q.id] === undefined ? {} : { index: answers[q.id] },
        graded: grades[q.id].verdict,
        leftBlank: answers[q.id] === undefined,
      })),
    );
    return { grades, result: { review } };
  };
  const done = { r1: 1, r2: 0, r3: 2 };
  return {
    async load() {
      return finished
        ? { questions: publicQuestions, saved: { answers: done }, finished: finish(done) }
        : { questions: publicQuestions, saved: { answers: { r1: 1 } } };
    },
    async save() {},
    async finish(snapshot) {
      return finish(snapshot.answers);
    },
  };
}

const Words = ({ text, target }: { text: string; target?: string }) => <InteractiveText text={text} targetWord={target} />;

/** A document with real paragraph breaks, and the evidence lit after the session. */
function Doc({ unitId, evidence, sheet = false }: { unitId: string; evidence?: string; sheet?: boolean }) {
  const unit = readingUnits.find((u) => u.id === unitId)!;
  return (
    <>
      {unit.docs.map((doc) => (
        <article key={doc.id} className={sheet ? s.docSheet : s.doc} lang="fr">
          <span className={s.docLabel}>
            <ReadingSheetIcon size={iconSize.sm} aria-hidden="true" /> {doc.label}
          </span>
          <h3 className={t.panelTitle}>
            <Words text={doc.title} />
          </h3>
          {doc.heading && <span className={t.meta}>{doc.heading}</span>}
          <div className={s.docBody}>
            {doc.body.split(/\n{2,}/).map((para, i) => (
              <p key={i}>
                <Words text={para} target={evidence} />
              </p>
            ))}
          </div>
        </article>
      ))}
    </>
  );
}

function timer(mode: "practice" | "simulation") {
  return mode === "practice" ? (
    <TimerCapsule
      figures="6:08"
      detail="sur 18:00"
      timerLabel="Temps passé"
      action={
        <ControlButton variant="icon" tooltip="Mettre en pause">
          <PauseIcon size={iconSize.md} />
        </ControlButton>
      }
    />
  ) : (
    <TimerCapsule figures="11:52" detail="restantes" timerLabel="Temps restant" />
  );
}

function PageHead({ skill, title }: { skill: SkillId; title: string }) {
  return (
    <>
      <nav className={s.back} aria-label="Navigation de l’épreuve">
        <ControlLink href="#" icon={<BackIcon size={iconSize.md} />}>
          {skill === "reading" ? "Lecture" : "Écoute"}
        </ControlLink>
        <ControlLink href="#" icon={<HistoryIcon size={iconSize.md} />}>
          Sessions et tentatives
        </ControlLink>
      </nav>
      <header className={s.pageHead}>
        <span className={s.kicker}>
          <SkillMark skill={skill} size="md" />
          <span className={t.label}>{skill === "reading" ? "Compréhension écrite" : "Compréhension orale"} · format examen</span>
        </span>
        <h1 className={t.pageTitle}>{title}</h1>
      </header>
    </>
  );
}

/* ---------- Start ---------- */

export function CompStart({ variant, skill }: { variant: Variant; skill: SkillId }) {
  const [mode, setMode] = useState<"practice" | "simulation">("practice");
  const count = skill === "reading" ? 12 : 39;
  const minutes = skill === "reading" ? 18 : 35;
  const modes = (
    <ChoiceCards
      label="Votre session"
      value={mode}
      onChange={setMode}
      options={[
        { value: "practice", label: "Pratique accompagnée", icon: <GuideIcon size={iconSize.md} />, detail: "À votre rythme · pause possible · correction question par question" },
        { value: "simulation", label: "Simulation chronométrée", icon: <DurationIcon size={iconSize.md} />, detail: `${minutes} minutes · temps continu · correction à la fin` },
      ]}
    />
  );
  const begin = (
    <ControlButton tinted size="comfortable" icon={<PlayIcon size={iconSize.md} />}>
      Commencer
    </ControlButton>
  );
  const sound =
    skill === "listening" ? (
      <ControlButton size="comfortable" icon={<VoiceIcon size={iconSize.md} />}>
        Vérifier le son
      </ControlButton>
    ) : null;
  if (variant === "a")
    return (
      <div className={s.screen} data-skill={skill}>
        <PageHead skill={skill} title={skill === "reading" ? "TCF Canada · Série de lecture · 12 questions" : "TCF Canada · Compréhension orale · Examen complet"} />
        <Surface as="section" material="panel" padding="none" tint={skill} className={`${s.panel} ${s.start} motion-enter`}>
          <span className={`${t.label} ${s.withIcon}`}>
            <ExamIcon size={iconSize.sm} aria-hidden="true" /> TCF Canada · Format examen
          </span>
          <h2 className={t.panelTitle}>Préparer votre session</h2>
          <span className={t.body}>
            {count} questions · {skill === "reading" ? "12 documents" : "39 audios"} · {minutes} minutes au plus
          </span>
          {modes}
          <span className={t.meta}>
            Le survol des mots et leur menu restent disponibles. {skill === "listening" ? "Chaque audio ne s’écoute qu’une fois. " : ""}Les niveaux CECR et NCLC sont des estimations.
          </span>
          <div className={s.actions}>
            {sound}
            {begin}
          </div>
        </Surface>
        <Surface as="section" material="panel" padding="none" className={`${s.panel} ${s.placeholder}`}>
          <span className={`${t.panelTitle} ${s.withIcon}`}>
            <HistoryIcon size={iconSize.lg} aria-hidden="true" /> Mes tentatives
          </span>
          <span className={t.meta}>Liste réelle, refaite par l’autre session (13.9). Elle reste à cette place.</span>
        </Surface>
      </div>
    );
  return (
    <div className={s.screen} data-skill={skill}>
      <PageHead skill={skill} title={skill === "reading" ? "Série de lecture · 12 questions" : "Compréhension orale · Examen complet"} />
      <Surface as="section" material="panel" padding="none" tint={skill} className={`${s.panel} ${s.briefing} motion-enter`}>
        <div className={s.briefFacts}>
          <h2 className={t.panelTitle}>Préparer votre session</h2>
          <ul className={s.factList}>
            <li>
              <QuestionsIcon size={iconSize.md} aria-hidden="true" />
              <span>
                <b>{count} questions</b>, du plus simple au plus difficile
              </span>
            </li>
            <li>
              <DurationIcon size={iconSize.md} aria-hidden="true" />
              <span>
                <b>{minutes} minutes</b> en simulation
              </span>
            </li>
            <li>
              {skill === "reading" ? <ReadingSheetIcon size={iconSize.md} aria-hidden="true" /> : <SourceAudioIcon size={iconSize.md} aria-hidden="true" />}
              <span>{skill === "reading" ? "Un document par tâche, le texte à côté de sa question" : "Chaque audio une seule fois, après la lecture des choix"}</span>
            </li>
            <li>
              <FlagIcon size={iconSize.md} aria-hidden="true" />
              <span>Marquez une question pour y revenir avant la fin</span>
            </li>
          </ul>
        </div>
        <div className={s.briefChoice}>
          {modes}
          <div className={s.actions}>
            {sound}
            {begin}
          </div>
        </div>
      </Surface>
      <Surface as="section" material="panel" padding="none" className={`${s.panel} ${s.placeholder}`}>
        <span className={`${t.panelTitle} ${s.withIcon}`}>
          <HistoryIcon size={iconSize.lg} aria-hidden="true" /> Mes tentatives
        </span>
        <span className={t.meta}>Liste réelle, refaite par l’autre session (13.9).</span>
      </Surface>
    </div>
  );
}

/* ---------- Reading player and after ---------- */

export function ReadingPlayer({ variant, finished, mode }: { variant: Variant; finished: boolean; mode: "practice" | "simulation" }) {
  const adapter = useMemo(() => sampleAdapter(finished), [finished]);
  const [view, setView] = useState<QuizViewChange>({ phase: "loading", index: 0 });
  const onView = useCallback((next: QuizViewChange) => setView(next), []);
  const question: SampleQuestion = readingQuestions[view.index] ?? readingQuestions[0];
  const reviewing = view.phase === "reviewing";
  const evidence = reviewing ? question.evidence : undefined;
  const showDoc = view.phase !== "finished";

  const shell = (
    <QuizShell<ChoiceQuestionData, ChoiceAnswer, ChoiceGrade, Result>
      key={`${finished}-${variant}`}
      mode="exam"
      adapter={adapter}
      label="Exemple d’épreuve de lecture"
      skill="reading"
      keyAnswer={choiceKeyAnswer}
      onViewChange={onView}
      tools={timer(mode)}
      renderQuestion={(context) => {
        const own = readingQuestions.find((q) => q.id === context.question.id)!;
        return (
        <>
          {variant === "b" && (
            <div className={s.sheetDoc}>
              <span className={t.label}>{readingUnits.find((u) => u.id === own.unit)?.task}</span>
              <Doc unitId={own.unit} evidence={context.revealed || reviewing ? own.evidence : undefined} sheet />
            </div>
          )}
          <ChoiceQuestion {...context} assist={false} />
          {context.revealed && (
            <div className={s.evidence}>
              <span className={`${t.label} ${s.withIcon}`}>
                <EvidenceIcon size={iconSize.sm} aria-hidden="true" /> Preuve dans le document
              </span>
              <blockquote className={s.quote}>
                <Words text={own.evidence} />
              </blockquote>
            </div>
          )}
        </>
        );
      }}
      renderResults={(context) => (
        <QuizResults
          items={context.result.review}
          controls={context}
          skill="reading"
          actions={
            <ControlButton size="row" tinted icon={<RestartIcon size={iconSize.md} />}>
              Refaire cette épreuve
            </ControlButton>
          }
        />
      )}
    />
  );

  if (variant === "a")
    return (
      <div className={s.screen} data-skill="reading">
        <PageHead skill="reading" title="TCF Canada · Série de lecture · 12 questions" />
        <div className={showDoc ? s.split : s.single}>
          {showDoc && (
            <Surface as="section" material="panel" padding="none" className={`${s.panel} ${s.source}`} aria-label="Documents de la question">
              <Doc unitId={question.unit} evidence={evidence} />
            </Surface>
          )}
          {showDoc ? (
            <Surface as="section" material="panel" padding="none" tint="reading" className={`${s.panel} ${s.shellPanel}`}>
              {shell}
            </Surface>
          ) : (
            shell
          )}
        </div>
        {showDoc && (
          <Surface as="nav" material="panel" padding="none" className={`${s.panel} ${s.mapPanel}`} aria-label="Parcourir les questions">
            <div className={s.mapHead}>
              <span className={`${t.panelTitle} ${s.withIcon}`}>
                <QuestionsIcon size={iconSize.lg} aria-hidden="true" /> Parcourir les questions
              </span>
              <Tabs
                label="Filtrer les questions"
                value="all"
                onChange={() => {}}
                size="row"
                items={[
                  { id: "all", label: "Toutes", icon: <QuestionsIcon size={iconSize.sm} /> },
                  { id: "blank", label: "Sans réponse", icon: <UnansweredIcon size={iconSize.sm} /> },
                  { id: "flagged", label: "Marquées", icon: <FlagIcon size={iconSize.sm} /> },
                  ...(reviewing ? [{ id: "errors", label: "Erreurs", icon: <WrongIcon size={iconSize.sm} /> }] : []),
                ]}
              />
            </div>
            <div className={s.map}>
              {readingQuestions.map((q, i) => (
                <SurfaceButton key={q.id} className={s.mapButton} aria-current={i === view.index ? "step" : undefined} aria-label={`Question ${i + 1}`}>
                  {i + 1}
                </SurfaceButton>
              ))}
            </div>
          </Surface>
        )}
      </div>
    );
  return (
    <div className={`${s.screen} ${s.sheetScreen}`} data-skill="reading">
      <PageHead skill="reading" title="Série de lecture · 12 questions" />
      {showDoc ? (
        <Surface as="section" material="panel" padding="none" tint="reading" className={`${s.panel} ${s.sheet}`}>
          {shell}
        </Surface>
      ) : (
        shell
      )}
    </div>
  );
}

/* ---------- Listening ---------- */

const phaseWords: Record<ListenPhase, { title: string; note: string }> = {
  ready: { title: "Prêt à écouter", note: "Lancez l’écoute quand vous êtes prêt." },
  preview: { title: "Lisez les choix", note: "Vous avez quelques secondes avant l’audio." },
  audio: { title: "Écoutez une seule fois", note: "On ne revient pas en arrière, comme à l’examen." },
  response: { title: "Choisissez votre réponse", note: "L’audio est fini. Répondez avant la fin du temps." },
};

export function ListeningPlayer({ variant, phase, mode }: { variant: Variant; phase: ListenPhase; mode: "practice" | "simulation" }) {
  const [answer, setAnswer] = useState<number | undefined>(undefined);
  const locked = phase === "ready" || phase === "audio";
  const question: ChoiceQuestionData = { id: listeningQuestion.id, prompt: { text: listeningQuestion.prompt }, options: listeningQuestion.options };
  const choice = (
    <ChoiceQuestion question={question} answer={answer} setAnswer={setAnswer} locked={locked} revealed={false} grade={null} assist={false} />
  );
  const words = phaseWords[phase];
  const share = phase === "preview" ? 0.6 : phase === "audio" ? 0.35 : phase === "response" ? 0.8 : 0;
  const head = (
    <header className={s.listenHead}>
      <SkillMark skill="listening" />
      <span className={s.countText}>
        <span className={t.label}>Compréhension orale</span>
        <span className={t.meta}>Question 7 sur 39</span>
      </span>
      <ControlGroup aria-label="Outils de l’épreuve">
        {timer(mode)}
        <ControlButton variant="icon" tooltip="Marquer pour y revenir">
          <FlagIcon size={iconSize.md} />
        </ControlButton>
        <ControlButton variant="icon" tooltip="Toutes les questions">
          <QuestionsIcon size={iconSize.md} />
        </ControlButton>
      </ControlGroup>
    </header>
  );
  const launch =
    phase === "ready" ? (
      <ControlButton tinted size="comfortable" icon={<PlayIcon size={iconSize.md} />}>
        Lancer l’écoute
      </ControlButton>
    ) : null;
  if (variant === "a")
    return (
      <div className={s.screen} data-skill="listening">
        <PageHead skill="listening" title="TCF Canada · Compréhension orale · Examen complet" />
        <Surface as="section" material="panel" padding="none" tint="listening" className={`${s.panel} ${s.toolbarPanel}`}>
          {head}
        </Surface>
        <div className={s.split}>
          <Surface as="section" material="panel" padding="none" className={`${s.panel} ${s.stageA}`}>
            <span className={s.stageIcon}>{phase === "audio" ? <SoundBars /> : <SourceAudioIcon size={iconSize.xl} aria-hidden="true" />}</span>
            <h2 className={t.panelTitle}>{words.title}</h2>
            <span className={t.meta}>{words.note}</span>
            {launch}
          </Surface>
          <Surface as="section" material="panel" padding="none" tint="listening" className={`${s.panel} ${s.shellPanel}`}>
            {choice}
          </Surface>
        </div>
      </div>
    );
  const steps: { id: ListenPhase; label: string }[] = [
    { id: "preview", label: "Lire les choix" },
    { id: "audio", label: "Écouter" },
    { id: "response", label: "Répondre" },
  ];
  const at = steps.findIndex((step) => step.id === phase);
  return (
    <div className={`${s.screen} ${s.sheetScreen}`} data-skill="listening">
      <PageHead skill="listening" title="Compréhension orale · Examen complet" />
      <Surface as="section" material="panel" padding="none" tint="listening" className={`${s.panel} ${s.sheet}`}>
        {head}
        <div className={s.stageB} data-phase={phase}>
          <RingMeter share={share} tone="listening" size="lg">
            {phase === "audio" ? <SoundBars /> : <SourceAudioIcon size={iconSize.lg} aria-hidden="true" />}
          </RingMeter>
          <div className={s.stageCopy}>
            <h2 className={t.panelTitle}>{words.title}</h2>
            <span className={t.meta}>{words.note}</span>
            <ol className={s.track} aria-label="Étapes de la question">
              {steps.map((step, i) => (
                <li key={step.id} data-state={i < at ? "done" : i === at ? "now" : "next"} aria-current={i === at ? "step" : undefined}>
                  {step.label}
                </li>
              ))}
            </ol>
          </div>
          {launch}
        </div>
        {choice}
      </Surface>
    </div>
  );
}

export function ListeningAfter({ variant }: { variant: Variant }) {
  const [open, setOpen] = useState(true);
  const body = (
    <div className={s.transcript}>
      {listeningQuestion.transcript.map((line) => (
        <div key={line.start} className={s.line}>
          <ControlButton variant="icon" size="inline" tooltip={`Écouter à 0:0${line.start}`}>
            <PlayIcon size={iconSize.sm} />
          </ControlButton>
          <span className={t.body}>
            <Words text={line.text} target={listeningQuestion.evidence} />
          </span>
        </div>
      ))}
    </div>
  );
  return (
    <div className={variant === "b" ? `${s.screen} ${s.sheetScreen}` : s.screen} data-skill="listening">
      <PageHead skill="listening" title="Compréhension orale · Examen complet" />
      <Surface as="section" material="panel" padding="none" tint="listening" className={`${s.panel} ${s.start}`}>
        <span className={`${t.label} ${s.withIcon}`}>
          <ComprehensionIcon size={iconSize.sm} aria-hidden="true" /> Question 7 · relecture
        </span>
        <h2 className={t.panelTitle}>{listeningQuestion.prompt}</h2>
        <span className={t.meta}>Après la session : la transcription s’ouvre, la preuve est surlignée, chaque ligne se réécoute.</span>
        <ControlButton size="row" icon={<TaskIcon size={iconSize.md} />} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Masquer la transcription" : "Afficher la transcription"}
        </ControlButton>
        {open && body}
      </Surface>
    </div>
  );
}

export const comprehensionStyle = { "--control-tint": "var(--skill-reading)" } as CSSProperties;
