// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  GenerationProgress,
  HistoryList,
  PartialState,
  SetupChoices,
  SetupField,
  SkillLanding,
  SkillSetup,
  type HistoryEntry,
  type ProgressJob,
  type ShellPart,
} from "@/components/competence";
import ControlButton from "@/components/ui/ControlButton";
import {
  AiIcon,
  ContinueIcon,
  DurationIcon,
  EditIcon,
  HintIcon,
  OpenIcon,
  PlayIcon,
} from "@/components/ui/icons";
import Slider from "@/components/ui/Slider";
import Toggle from "@/components/ui/Toggle";
import type { SkillId } from "@/lib/skill-appearance";
import { landingContent } from "../landing/content";
import { parts, type ShellPartName } from "./parts";
import s from "./shell.module.css";


const wrap = (name: string, caption: string, children: ReactNode) => (
  <div key={name} className={s.state} data-sample={name}>
    <span className={s.caption}>{caption}</span>
    {children}
  </div>
);

/* ---- Landing ---- */
function Landing({ skill }: { skill: SkillId }) {
  const content = landingContent[skill];
  const [opened, setOpened] = useState("");
  const entries: HistoryEntry[] = [
    {
      id: "a",
      title: content.stories[0].title,
      when: "Aujourd’hui",
      meta: "Niveau B2",
    },
    {
      id: "b",
      title: content.stories[1].title,
      when: "Hier",
      meta: "Niveau B2",
      status: "partial",
    },
    { id: "c", title: content.today.title, when: "3 novembre", meta: "Niveau B2" },
  ];
  return (
    <SkillLanding
      skill={skill}
      title={content.today.title}
      description={content.today.excerpt}
      meta={content.today.meta}
      primary={{
        label: content.begin,
        icon: <PlayIcon size={16} />,
        onClick: () => setOpened("primary"),
      }}
      secondary={{
        label: "Un autre sujet",
        icon: <AiIcon size={16} />,
        onClick: () => setOpened("other"),
      }}
      stats={[
        { id: "done", label: "Activités terminées", value: "12" },
        { id: "week", label: "Cette semaine", value: "3 séances" },
        { id: "last", label: "Dernière séance", value: "Hier" },
      ]}
      modes={[
        {
          id: "short",
          title: content.stories[0].title,
          description: content.stories[0].kicker,
          tag: content.stories[0].time,
          icon: <DurationIcon />,
          onSelect: () => setOpened("short"),
        },
        {
          id: "long",
          title: content.stories[1].title,
          description: content.stories[1].kicker,
          tag: content.stories[1].time,
          icon: <OpenIcon />,
          onSelect: () => setOpened("long"),
        },
        {
          id: "exam",
          title: content.stories[2].title,
          description: content.stories[2].kicker,
          tag: content.stories[2].time,
          icon: <HintIcon />,
          action: "Voir l’épreuve",
          onSelect: () => setOpened("exam"),
        },
      ]}
    >
      <HistoryList
        skill={skill}
        heading="Vos dernières activités"
        entries={entries}
        onOpen={setOpened}
        empty={{ title: "", note: "" }}
      />
      <output data-opened hidden>
        {opened}
      </output>
    </SkillLanding>
  );
}

/* ---- Setup ---- */
const levels = ["A2", "B1", "B2", "C1"].map((value) => ({ value, label: value }));
const kinds = [
  {
    value: "short",
    label: "Texte court",
    detail: "Un message, une annonce",
    icon: <EditIcon />,
  },
  {
    value: "article",
    label: "Article",
    detail: "Un sujet développé",
    icon: <OpenIcon />,
  },
  {
    value: "exam",
    label: "Épreuve type",
    detail: "Comme à l’examen",
    icon: <HintIcon />,
  },
];
const lengths = [
  { value: "short", label: "Court", icon: <DurationIcon /> },
  { value: "medium", label: "Moyen", icon: <DurationIcon /> },
  { value: "long", label: "Long", icon: <DurationIcon /> },
];

function Setup({ busy = false, skill = "reading" as SkillId }) {
  const [level, setLevel] = useState("B2");
  const [kind, setKind] = useState("article");
  const [length, setLength] = useState("medium");
  const [questions, setQuestions] = useState(10);
  const [translation, setTranslation] = useState(true);
  const [sent, setSent] = useState(false);
  return (
    <SkillSetup
      skill={skill}
      title="Une nouvelle lecture"
      description="Choisissez ce qui compte, le reste est préparé pour vous."
      onSubmit={() => setSent(true)}
      busy={busy || sent}
      onCancel={() => undefined}
      summary={`${questions} questions · niveau ${level}`}
    >
      <SetupField label="Type de texte" hint="Un seul choix">
        <SetupChoices
          layout="cards"
          label="Type de texte"
          value={kind}
          options={kinds}
          onChange={setKind}
        />
      </SetupField>
      <SetupField label="Niveau">
        <SetupChoices label="Niveau" value={level} options={levels} onChange={setLevel} />
      </SetupField>
      <SetupField label="Longueur du texte">
        <SetupChoices label="Longueur du texte" value={length} options={lengths} onChange={setLength} />
      </SetupField>
      <Slider
        label="Nombre de questions"
        value={questions}
        min={5}
        max={20}
        step={1}
        valueLabel={`${questions} questions`}
        onChange={setQuestions}
      />
      <Toggle
        label="Traduction des mots difficiles"
        hint="Affichée au toucher d’un mot"
        checked={translation}
        onChange={(event) => setTranslation(event.target.checked)}
      />
    </SkillSetup>
  );
}

/* ---- Progress ---- */
// What the 4.4 job API returns for a four-stage recipe. The labels here are the raw ones; the
// component shows the learner names for these keys.
const stage = (
  statuses: ("pending" | "running" | "done" | "failed")[],
): ProgressJob["stages"] =>
  [
    ["plan", "Plan"],
    ["document", "Document"],
    ["questions", "Questions"],
    ["assemble", "Assemblage"],
  ].map(([key, label], index) => ({ key, label, status: statuses[index] }));

const failedMessage =
  "La génération n’a pas abouti. Réessayez : le travail déjà validé est conservé.";

const jobs: Record<string, { caption: string; job: ProgressJob }> = {
  queued: {
    caption: "En attente",
    job: {
      title: "Une lecture sur la bibliothèque",
      status: "queued",
      stages: stage(["pending", "pending", "pending", "pending"]),
    },
  },
  running: {
    caption: "En cours",
    job: {
      title: "Une lecture sur la bibliothèque",
      status: "processing",
      stages: stage(["done", "running", "pending", "pending"]),
    },
  },
  paused: {
    caption: "En pause",
    job: {
      title: "Une lecture sur la bibliothèque",
      status: "paused",
      stages: stage(["done", "done", "pending", "pending"]),
    },
  },
  completed: {
    caption: "Terminée",
    job: {
      title: "Une lecture sur la bibliothèque",
      status: "completed",
      stages: stage(["done", "done", "done", "done"]),
    },
  },
  failed: {
    caption: "Arrêtée en route",
    job: {
      title: "Une lecture sur la bibliothèque",
      status: "failed",
      stages: stage(["done", "done", "failed", "pending"]),
      error: { code: "failed", message: failedMessage },
    },
  },
  nothing: {
    caption: "Rien n’a abouti",
    job: {
      title: "Une lecture sur la bibliothèque",
      status: "failed",
      stages: stage(["failed", "pending", "pending", "pending"]),
      error: { code: "failed", message: failedMessage },
    },
  },
  stopped: {
    caption: "Arrêtée par vous",
    job: {
      title: "Une lecture sur la bibliothèque",
      status: "stopped",
      stages: stage(["done", "running", "pending", "pending"]),
    },
  },
};

const readyPreview = (
  <div className={s.readyBlock}>
    <span className={s.readyTitle}>La bibliothèque sans horaires</span>
    <p className={s.readyText}>
      Le texte est prêt à lire. Les questions seront préparées à la prochaine tentative.
    </p>
  </div>
);

/** A job that can be retried and then runs on its own, to show the motion between states. */
function LiveJob() {
  const [step, setStep] = useState(-1);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  useEffect(() => () => clearInterval(timer.current), []);
  const run = () => {
    setStep(0);
    clearInterval(timer.current);
    timer.current = setInterval(
      () =>
        setStep((value) => {
          if (value >= 4) clearInterval(timer.current);
          return Math.min(value + 1, 4);
        }),
      900,
    );
  };
  const job: ProgressJob =
    step < 0
      ? jobs.failed.job
      : {
          title: "Une lecture sur la bibliothèque",
          status: step >= 4 ? "completed" : "processing",
          stages: stage(
            ["plan", "document", "questions", "assemble"].map((_, index) =>
              index < step ? "done" : index === step ? "running" : "pending",
            ),
          ),
        };
  return (
    <GenerationProgress
      job={job}
      onRetry={run}
      onStop={() => setStep(-1)}
      onPause={() => undefined}
      actions={
        <ControlButton
          variant="primary"
          size="comfortable"
          icon={<ContinueIcon size={16} />}
          onClick={() => setStep(-1)}
        >
          Ouvrir la lecture
        </ControlButton>
      }
    >
      {readyPreview}
    </GenerationProgress>
  );
}

function Progress() {
  const noop = () => undefined;
  return (
    <>
      <div className={s.pair}>
        {(["queued", "running", "paused", "completed"] as const).map((name) =>
          wrap(
            `progress-${name}`,
            jobs[name].caption,
            <GenerationProgress
              job={jobs[name].job}
              onStop={noop}
              onPause={noop}
              onResume={noop}
              actions={
                <ControlButton
                  variant="primary"
                  size="comfortable"
                  icon={<ContinueIcon size={16} />}
                >
                  Ouvrir la lecture
                </ControlButton>
              }
            />,
          ),
        )}
      </div>
      <div className={s.pair}>
        {wrap(
          "progress-failed",
          jobs.failed.caption,
          <GenerationProgress job={jobs.failed.job} onRetry={noop}>
            {readyPreview}
          </GenerationProgress>,
        )}
        {wrap(
          "progress-nothing",
          jobs.nothing.caption,
          <GenerationProgress job={jobs.nothing.job} onRetry={noop} />,
        )}
        {wrap(
          "progress-stopped",
          jobs.stopped.caption,
          <GenerationProgress job={jobs.stopped.job} onRetry={noop} />,
        )}
        {wrap("progress-live", "Réessayer, puis suivre", <LiveJob />)}
      </div>
    </>
  );
}

/* ---- Partial ---- */
const lessonParts: ShellPart[] = [
  { id: "intro", label: "Introduction", status: "ready" },
  { id: "rule", label: "La règle en exemples", status: "ready" },
  { id: "practice", label: "Exercices", status: "missing" },
  { id: "summary", label: "Résumé", status: "missing" },
];

function Partial() {
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const retry = () => {
    setBusy(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setBusy(false), 1800);
  };
  return (
    <div className={s.pair}>
      {wrap(
        "partial-lesson",
        "Leçon écrite en plusieurs parties",
        <PartialState
          parts={lessonParts}
          note="Deux parties sont écrites. Les deux autres n’ont pas pu l’être."
          onRetry={retry}
          onRetryPart={retry}
          retrying={busy}
          retryLabel="Écrire les parties manquantes"
          actions={
            <ControlButton
              size="comfortable"
              icon={<ContinueIcon size={16} />}
            >
              Lire ce qui est prêt
            </ControlButton>
          }
        />,
      )}
      {wrap(
        "partial-busy",
        "Nouvelle tentative en cours",
        <PartialState
          parts={lessonParts}
          onRetry={retry}
          retrying
        >
          {readyPreview}
        </PartialState>,
      )}
      {wrap(
        "partial-none",
        "Rien de prêt",
        <PartialState
          parts={lessonParts.map((part) => ({ ...part, status: "missing" }))}
          onRetry={retry}
        />,
      )}
    </div>
  );
}

/* ---- History ---- */
const history: (HistoryEntry & { group: string })[] = [
  { id: "1", title: "La bibliothèque sans horaires", when: "Aujourd’hui", meta: "Niveau B2 · 12 questions", group: "ready" },
  { id: "2", title: "Le télétravail à la campagne", when: "Aujourd’hui", meta: "Niveau B2", status: "running", group: "running" },
  { id: "3", title: "Règlement de la résidence", when: "Hier", meta: "Niveau B1 · 8 questions", status: "partial", group: "partial" },
  { id: "4", title: "Quatre textes, comme au TCF", when: "3 novembre", meta: "Épreuve type", status: "failed", group: "partial" },
  { id: "5", title: "Un article sur les marchés du dimanche", when: "1 novembre", meta: "Niveau B2 · 10 questions", group: "ready" },
];

function History() {
  const [filter, setFilter] = useState("all");
  const [removed, setRemoved] = useState<string[]>([]);
  const [opened, setOpened] = useState("");
  const shown = history.filter(
    (entry) =>
      !removed.includes(entry.id) &&
      (filter === "all" || entry.group === filter),
  );
  const count = (group: string) =>
    history.filter(
      (entry) =>
        !removed.includes(entry.id) && (group === "all" || entry.group === group),
    ).length;
  return (
    <div className={s.group}>
      {wrap(
        "history-full",
        "Avec des activités",
        <HistoryList
          skill="reading"
          heading="Historique"
          entries={shown}
          onOpen={setOpened}
          onRemove={(id) => setRemoved((list) => [...list, id])}
          filters={[
            { id: "all", label: "Tout", count: count("all") },
            { id: "ready", label: "Terminées", count: count("ready") },
            { id: "running", label: "En cours", count: count("running") },
            { id: "partial", label: "À reprendre", count: count("partial") },
          ]}
          filter={filter}
          onFilter={setFilter}
          empty={{
            title: "Rien dans cette liste",
            note: "Changez de filtre pour retrouver vos activités.",
          }}
        />,
      )}
      <output data-opened hidden>
        {opened}
      </output>
      {wrap(
        "history-empty",
        "Aucune activité",
        <HistoryList
          skill="listening"
          heading="Historique"
          entries={[]}
          onOpen={() => undefined}
          empty={{
            title: "Rien à écouter pour l’instant",
            note: "Les extraits que vous écouterez resteront ici, avec vos réponses.",
            action: (
              <ControlButton
                variant="primary"
                size="comfortable"
                icon={<AiIcon size={16} />}
              >
                Préparer un extrait
              </ControlButton>
            ),
          }}
        />,
      )}
    </div>
  );
}

export default function ShellSample({
  part,
  skill,
}: {
  part: ShellPartName | null;
  skill: SkillId;
}) {
  const show = (name: ShellPartName) => part === null || part === name;
  return (
    <div className={s.board} data-shell-sample={part ?? "all"}>
      {show("landing") && (
        <section className={s.group}>
          {part === null && <h2 className={s.heading}>{parts.landing}</h2>}
          <div data-sample="landing" data-skill={skill}>
            <Landing skill={skill} />
          </div>
        </section>
      )}
      {show("setup") && (
        <section className={s.group}>
          {part === null && <h2 className={s.heading}>{parts.setup}</h2>}
          <div className={s.pair}>
            {wrap("setup", "Choix faits", <Setup />)}
            {wrap("setup-busy", "Demande envoyée", <Setup busy skill="grammar" />)}
          </div>
        </section>
      )}
      {show("progress") && (
        <section className={s.group}>
          {part === null && <h2 className={s.heading}>{parts.progress}</h2>}
          <Progress />
        </section>
      )}
      {show("partial") && (
        <section className={s.group}>
          {part === null && <h2 className={s.heading}>{parts.partial}</h2>}
          <Partial />
        </section>
      )}
      {show("history") && (
        <section className={s.group}>
          {part === null && <h2 className={s.heading}>{parts.history}</h2>}
          <History />
        </section>
      )}
    </div>
  );
}
