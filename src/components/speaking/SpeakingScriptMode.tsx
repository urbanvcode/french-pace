"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock3,
  Drama,
  Ear,
  LoaderCircle,
  MessagesSquare,
  Mic,
  Sparkles,
  Timer,
} from "lucide-react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import {
  speakingTaskCatalog,
  type SpeakingExam,
} from "@/lib/schedule/speaking-task";
import s from "./SpeakingScriptMode.module.css";

const levels = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
const journey = [
  {
    icon: MessagesSquare,
    title: "Apprendre",
    text: "Choisissez comment dire chaque moment, comprenez la nuance et retenez l’expression clé.",
  },
  {
    icon: Ear,
    title: "Répéter",
    text: "Écoutez ligne par ligne, redites pendant la pause, puis masquez peu à peu le texte.",
  },
  {
    icon: Drama,
    title: "Jouer la scène",
    text: "Votre partenaire parle, vous répondez avec l’intention seule, puis vous comparez.",
  },
  {
    icon: Timer,
    title: "Simuler",
    text: "Le minuteur de l’épreuve, vos relances et une fiche pour pratiquer avec une personne.",
  },
];

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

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
  const [level, setLevel] = useState(
    levels.includes(initialLevel as (typeof levels)[number]) ? initialLevel : "B1",
  );
  const [minutes, setMinutes] = useState(20);
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef<string | null>(null);
  const selected =
    speakingTaskCatalog[exam].tasks.find((item) => item.id === task) ||
    speakingTaskCatalog[exam].tasks[0];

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
          minutes,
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
    <div className={s.page}>
      <Link href="/speaking" className={s.back}>
        <ArrowLeft size={14} /> Expression orale
      </Link>
      <header className={s.hero}>
        <div>
          <span className={s.eyebrow}>Expression orale</span>
          <h1>
            Préparer ce que je dis<span>.</span>
          </h1>
          <p>
            Apprenez quoi dire et ce que cela veut dire, puis entraînez-vous à
            voix haute. Rien n’est enregistré : l’application vous prépare,
            la vraie conversation se fait avec une personne.
          </p>
        </div>
        <div className={s.heroArt} aria-hidden="true">
          <span className={s.bubbleA}>Pourriez-vous préciser… ?</span>
          <span className={s.heroIcon}>
            <Mic size={30} />
          </span>
          <span className={s.bubbleB}>À vous de parler.</span>
        </div>
      </header>

      <section className={s.composer} aria-labelledby="speaking-task-title">
        <div className={s.composerHead}>
          <div>
            <span className={s.eyebrow}>Votre tâche</span>
            <h2 id="speaking-task-title">Que voulez-vous préparer ?</h2>
          </div>
          <ControlGroup aria-label="Parcours">
            {(Object.keys(speakingTaskCatalog) as SpeakingExam[]).map(
              (value) => (
                <ControlButton
                  key={value}
                  aria-pressed={exam === value}
                  onClick={() => {
                    setExam(value);
                    setTask(speakingTaskCatalog[value].tasks[0].id);
                    requestId.current = null;
                  }}
                >
                  {speakingTaskCatalog[value].label}
                </ControlButton>
              ),
            )}
          </ControlGroup>
        </div>

        <div className={s.tasks} role="group" aria-label="Tâche orale">
          {speakingTaskCatalog[exam].tasks.map((item) => {
            const Icon = item.mode === "interaction" ? MessagesSquare : Mic;
            const active = item.id === selected.id;
            return (
              <button
                type="button"
                key={item.id}
                className={`${s.task} ${active ? s.taskActive : ""}`}
                aria-pressed={active}
                onClick={() => {
                  setTask(item.id);
                  requestId.current = null;
                }}
              >
                <span className={s.taskTop}>
                  <span className={s.taskIcon}>
                    <Icon size={20} />
                  </span>
                  {active && (
                    <Check size={16} className={s.taskCheck} aria-hidden="true" />
                  )}
                </span>
                <strong>{item.label}</strong>
                <span className={s.taskHint}>{item.hint}</span>
                <span className={s.taskMeta}>
                  <span>
                    {item.mode === "interaction" ? "En dialogue" : "Seul"}
                  </span>
                  <span>
                    <Clock3 size={11} aria-hidden="true" />{" "}
                    {Math.round((item.timeSec / 60) * 10) / 10} min
                  </span>
                  {item.prepSec > 0 && (
                    <span>{item.prepSec / 60} min de préparation</span>
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <div className={s.settings}>
          <label className={s.topic}>
            <span>Un thème (facultatif)</span>
            <input
              value={topic}
              maxLength={250}
              placeholder="Ex. inscrire mon enfant à un club de sport"
              onChange={(event) => {
                setTopic(event.target.value);
                requestId.current = null;
              }}
            />
          </label>
          <div className={s.setting}>
            <span>Niveau</span>
            <ControlGroup aria-label="Niveau">
              {levels.map((value) => (
                <ControlButton
                  key={value}
                  aria-pressed={level === value}
                  onClick={() => {
                    setLevel(value);
                    requestId.current = null;
                  }}
                >
                  {value}
                </ControlButton>
              ))}
            </ControlGroup>
          </div>
          <div className={s.setting}>
            <span>Durée</span>
            <ControlGroup aria-label="Durée">
              {[15, 20, 30].map((value) => (
                <ControlButton
                  key={value}
                  aria-pressed={minutes === value}
                  onClick={() => {
                    setMinutes(value);
                    requestId.current = null;
                  }}
                >
                  {value} min
                </ControlButton>
              ))}
            </ControlGroup>
          </div>
        </div>

        <div className={s.composerFoot}>
          <p>
            <strong>
              {speakingTaskCatalog[exam].label} · {selected.label}
            </strong>
            <span>
              {level} · {minutes} min · retrouvée ensuite dans Activités
            </span>
          </p>
          <ControlButton
            variant="primary"
            disabled={busy}
            onClick={() => void create()}
          >
            {busy ? (
              <LoaderCircle size={15} className="spin" />
            ) : (
              <Sparkles size={15} />
            )}
            {busy ? "Préparation de votre atelier…" : "Préparer mon atelier"}
            {!busy && <ArrowRight size={15} />}
          </ControlButton>
        </div>
        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
      </section>

      <section className={s.journey} aria-labelledby="speaking-journey-title">
        <span className={s.eyebrow}>Comment ça marche</span>
        <h2 id="speaking-journey-title">Quatre étapes, de la page à la voix</h2>
        <ol>
          {journey.map(({ icon: Icon, title, text }, index) => (
            <li key={title}>
              <span className={s.journeyIcon}>
                <Icon size={18} />
              </span>
              <span className={s.journeyStep}>Étape {index + 1}</span>
              <strong>{title}</strong>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
