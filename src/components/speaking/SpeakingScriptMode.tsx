// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import {
  AiIcon,
  BackIcon,
  DialogueIcon,
  DurationIcon,
  LevelIcon,
  ListenIcon,
  LoadingIcon,
  SelectedIcon,
  StageIcon,
  TaskIcon,
  ConversationIcon,
  iconSize,
} from "@/components/ui/icons";
import PageWash from "@/components/ui/PageWash";
import SectionHeading, { RowMark } from "@/components/ui/SectionHeading";
import SkillMark from "@/components/ui/SkillMark";
import { skillIcons } from "@/components/ui/skill-icons";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import TextField from "@/components/ui/TextField";
import t from "@/components/ui/Type.module.css";
import {
  speakingTaskCatalog,
  type SpeakingExam,
} from "@/lib/schedule/speaking-task";
import s from "./SpeakingScriptMode.module.css";
import { ReportFailureButton } from "@/components/ui/ProblemReport";

const levels = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
const durations = ["15", "20", "30"] as const;
const order = (n: number) => ({ "--motion-order": n }) as CSSProperties;

/** The four stages the activity player walks through, named as its stepper names them. */
const journey: Array<{ icon: LucideIcon; title: string; text: string }> = [
  {
    icon: DialogueIcon,
    title: "Apprendre",
    text: "Choisissez comment dire chaque moment, comprenez la nuance et retenez l’expression clé.",
  },
  {
    icon: ListenIcon,
    title: "Répéter",
    text: "Écoutez ligne par ligne, redites pendant la pause, puis masquez peu à peu le texte.",
  },
  {
    icon: ConversationIcon,
    title: "Jouer la scène",
    text: "Votre partenaire parle, vous répondez avec l’intention seule, puis vous comparez.",
  },
  {
    icon: DurationIcon,
    title: "Simuler",
    text: "Le minuteur de l’épreuve, vos relances et une fiche pour pratiquer avec une personne.",
  },
];

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

const minutesOf = (seconds: number) => `${Math.round((seconds / 60) * 10) / 10} min`;

/**
 * « Préparer ce que je dis » (12.6, kept layout, restyled): the head, the composer (route, task,
 * theme, level and length, then « Préparer mon atelier »), and the four stages it leads to.
 * Nothing is recorded; the activity it creates opens in Activités.
 */
export default function SpeakingScriptMode({
  exam: initialExam,
  level: initialLevel = "B1",
}: {
  exam: SpeakingExam;
  level?: string;
}) {
  const router = useRouter();
  const [exam, setExam] = useState<SpeakingExam>(initialExam);
  const [task, setTask] = useState(speakingTaskCatalog[initialExam].tasks[0].id);
  const [level, setLevel] = useState<string>(
    levels.includes(initialLevel as (typeof levels)[number]) ? initialLevel : "B1",
  );
  const [minutes, setMinutes] = useState<(typeof durations)[number]>("20");
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef<string | null>(null);
  const selected =
    speakingTaskCatalog[exam].tasks.find((item) => item.id === task) ||
    speakingTaskCatalog[exam].tasks[0];
  /** Any change makes a new request, so a second click after a change creates a new activity. */
  const change = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    requestId.current = null;
  };

  async function create() {
    if (busy) return;
    setBusy(true);
    setError("");
    requestId.current ||= crypto.randomUUID();
    try {
      const response = await fetch("/api/scheduled-activities/on-demand", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          requestId: requestId.current,
          dateKey: today(),
          skill: "speaking",
          format: "speaking",
          speakingExam: exam,
          speakingTask: selected.id,
          level,
          minutes: Number(minutes),
          topic: topic.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "La création a échoué. Réessayez.");
      router.push(
        `/flashcards?${new URLSearchParams({ tab: "activities", schedule: data.scheduleId, activity: data.activityId })}`,
      );
    } catch (cause) {
      requestId.current = null;
      setError(cause instanceof Error ? cause.message : "La création a échoué.");
      setBusy(false);
    }
  }

  return (
    <div className={s.page} data-page="speaking-script" data-skill="speaking">
      <PageWash skill="speaking" />
      <span className={s.bar}>
        <ControlLink href="/speaking" variant="quiet" size="row" icon={<BackIcon size={iconSize.md} />}>
          Expression orale
        </ControlLink>
      </span>

      <Surface
        as="header"
        material="panel"
        padding="none"
        tint="speaking"
        className={`${s.hero} motion-enter`}
        style={order(0)}
      >
        <div className={s.heroText}>
          <span className={s.titleRow}>
            <SkillMark skill="speaking" size="lg" />
            <span className={t.label}>Expression orale</span>
          </span>
          <h1 className={t.pageTitle}>Préparer ce que je dis.</h1>
          <p className={`${t.body} ${s.lede}`}>
            Apprenez quoi dire et ce que cela veut dire, puis entraînez-vous à voix haute. Rien n’est enregistré :
            l’application vous prépare, la vraie conversation se fait avec une personne.
          </p>
        </div>
        {/* Two lines of a scene, the partner's and yours, around the competence's mark. */}
        <div className={s.scene} aria-hidden="true">
          <span className={`${s.bubble} ${s.partner} motion-enter`} style={order(2)}>
            Pourriez-vous préciser… ?
          </span>
          <RowMark icon={skillIcons.speaking} tone="speaking" size="lg" />
          <span className={`${s.bubble} ${s.yours} motion-enter`} style={order(4)}>
            À vous de parler.
          </span>
        </div>
      </Surface>

      <Surface
        as="section"
        material="panel"
        padding="none"
        className={`${s.composer} motion-enter`}
        style={order(1)}
        aria-labelledby="speaking-task-title"
      >
        <div className={s.composerHead}>
          <SectionHeading icon={TaskIcon} tone="speaking">
            <span id="speaking-task-title">Que voulez-vous préparer ?</span>
          </SectionHeading>
          <Tabs
            label="Parcours"
            size="row"
            value={exam}
            onChange={(value) => {
              setExam(value);
              setTask(speakingTaskCatalog[value].tasks[0].id);
              requestId.current = null;
            }}
            items={(Object.keys(speakingTaskCatalog) as SpeakingExam[]).map((value) => ({
              id: value,
              label: speakingTaskCatalog[value].label,
            }))}
          />
        </div>

        <div className={s.tasks} role="group" aria-label="Tâche orale">
          {speakingTaskCatalog[exam].tasks.map((item, index) => {
            const Icon = item.mode === "interaction" ? DialogueIcon : skillIcons.speaking;
            const active = item.id === selected.id;
            return (
              <SurfaceButton
                key={`${exam}-${item.id}`}
                className={`${s.task} motion-enter`}
                style={order(index)}
                data-selected={active || undefined}
                aria-pressed={active}
                onClick={() => change(setTask)(item.id)}
              >
                <span className={s.taskTop}>
                  <span className={s.taskMark} aria-hidden="true">
                    <Icon size={iconSize.md} />
                  </span>
                  {active ? (
                    <SelectedIcon size={iconSize.lg} aria-hidden="true" className={s.chosen} />
                  ) : (
                    <span className={s.indicator} aria-hidden="true" />
                  )}
                </span>
                <span className={s.taskName}>{item.label}</span>
                <span className={t.meta}>{item.hint}</span>
                <span className={s.taskMeta}>
                  <span>{item.mode === "interaction" ? "En dialogue" : "Seul"}</span>
                  <span className={s.time}>
                    <DurationIcon size={iconSize.xs} aria-hidden="true" /> {minutesOf(item.timeSec)}
                  </span>
                  {item.prepSec > 0 && <span>{item.prepSec / 60} min de préparation</span>}
                </span>
              </SurfaceButton>
            );
          })}
        </div>

        <div className={s.settings}>
          <TextField
            className={s.topic}
            label="Un thème (facultatif)"
            value={topic}
            maxLength={250}
            placeholder="Ex. inscrire mon enfant à un club de sport"
            onChange={(event) => change(setTopic)(event.target.value)}
          />
          <div className={s.setting}>
            <span className={`${t.label} ${s.settingName}`}>
              <LevelIcon size={iconSize.sm} aria-hidden="true" /> Niveau
            </span>
            <Tabs
              label="Niveau"
              size="row"
              value={level}
              onChange={change(setLevel)}
              items={levels.map((value) => ({ id: value, label: value }))}
            />
          </div>
          <div className={s.setting}>
            <span className={`${t.label} ${s.settingName}`}>
              <DurationIcon size={iconSize.sm} aria-hidden="true" /> Durée
            </span>
            <Tabs
              label="Durée"
              size="row"
              value={minutes}
              onChange={change(setMinutes)}
              items={durations.map((value) => ({ id: value, label: `${value} min` }))}
            />
          </div>
        </div>

        <div className={s.foot}>
          <span className={s.summary}>
            <span className={`${t.body} ${s.summaryName}`}>
              {speakingTaskCatalog[exam].label} · {selected.label}
            </span>
            <span className={t.meta}>
              {level} · {minutes} min · retrouvée ensuite dans Activités
            </span>
          </span>
          <ControlButton
            variant="primary"
            size="comfortable"
            className={s.create}
            disabled={busy}
            icon={busy ? <LoadingIcon size={iconSize.md} className="spin" /> : <AiIcon size={iconSize.md} />}
            onClick={() => void create()}
          >
            {busy ? "Préparation de votre atelier…" : "Préparer mon atelier"}
          </ControlButton>
        </div>
        {error && (
          <p className={`${t.meta} error error-with-report`} role="alert">
            <span>{error}</span>
            <ReportFailureButton where="Speaking: script" error={error} />
          </p>
        )}
      </Surface>

      <section className={s.journey} aria-labelledby="speaking-journey-title">
        <SectionHeading icon={StageIcon} tone="speaking" className={s.onWash}>
          <span id="speaking-journey-title">Quatre étapes, de la page à la voix</span>
        </SectionHeading>
        <ol className={s.steps}>
          {journey.map(({ icon, title, text }, index) => (
            <Surface
              as="li"
              key={title}
              material="panel"
              padding="none"
              className={`${s.step} motion-enter`}
              style={order(index + 2)}
            >
              <span className={s.stepTop}>
                <RowMark icon={icon} tone="speaking" />
                <span className={s.stepNumber} aria-hidden="true">
                  {index + 1}
                </span>
              </span>
              <span className={`${t.body} ${s.stepName}`}>
                <span className="visually-hidden-text">Étape {index + 1} : </span>
                {title}
              </span>
              <span className={t.meta}>{text}</span>
            </Surface>
          ))}
        </ol>
      </section>
    </div>
  );
}
