"use client";
import { useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  LoaderCircle,
  SpellCheck,
  Languages,
  BookOpenText,
  ListChecks,
  PenLine,
  Clock3,
  CalendarDays,
  Check,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import { PlannerDialog } from "@/components/schedule/PlannerPrimitives";
import TooltipButton from "@/components/ui/TooltipButton";
import { ErrorMessage } from "@/components/ui";
import { localDate, formatDate } from "@/lib/schedule/planner";
import { skillColorFor } from "@/lib/skill-appearance";
import s from "./OnDemandActivity.module.css";

export default function OnDemandActivity({
  buttonClass,
}: {
  buttonClass: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [skill, setSkill] = useState("grammar");
  const [format, setFormat] = useState("interactive");
  const [readingCount, setReadingCount] = useState(2);
  const [level, setLevel] = useState("B1");
  const [minutes, setMinutes] = useState(15);
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const requestId = useRef<string | null>(null);
  const today = localDate();
  return (
    <>
      <TooltipButton
        className={buttonClass}
        tooltip="Créer une activité pour aujourd’hui"
        aria-label="Créer une activité pour aujourd’hui"
        onClick={() => setOpen(true)}
      >
        <Plus size={20} />
      </TooltipButton>
      {open && (
        <PlannerDialog
          title="Une activité pour aujourd’hui"
          titleIcon={<Plus size={20} />}
          onClose={() => {
            if (!busy) {
              setOpen(false);
              setError("");
            }
          }}
        >
          <form
            className={s.form}
            onChange={() => {
              requestId.current = null;
            }}
            onSubmit={async (event) => {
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
                      format: skill === "reading" ? "reading" : format,
                      readingPassageCount: readingCount,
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
                setOpen(false);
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
            }}
          >
            <div className={s.intro}>
              <span className={s.date}>
                <CalendarDays size={14} />
                {formatDate(today)}
              </span>
              <p>Une envie, une notion, une nouvelle pratique.</p>
            </div>
            <ErrorMessage message={error} />
            <fieldset
              disabled={busy}
              className={s.fields}
              onClickCapture={(event) => {
                if ((event.target as Element).closest("button"))
                  requestId.current = null;
              }}
            >
              <div role="group" aria-label="Compétence" className={s.group}>
                <span className={s.sectionLabel}>
                  01 <b>Choisissez votre compétence</b>
                </span>
                <div className={s.skills}>
                  {[
                    {
                      id: "grammar",
                      label: "Grammaire",
                      hint: "Les règles en action",
                      icon: SpellCheck,
                    },
                    {
                      id: "vocabulary",
                      label: "Vocabulaire",
                      hint: "Des mots à réutiliser",
                      icon: Languages,
                    },
                    {
                      id: "reading",
                      label: "Lecture",
                      hint: "Lire et comprendre",
                      icon: BookOpenText,
                    },
                  ].map(({ id, label, hint, icon: Icon }) => (
                    <button
                      type="button"
                      key={id}
                      className={`${s.skill} ${skill === id ? s.selected : ""}`}
                      style={{ "--choice": skillColorFor(id) } as CSSProperties}
                      aria-pressed={skill === id}
                      onClick={() => setSkill(id)}
                    >
                      <span className={s.skillIcon}>
                        <Icon size={24} />
                      </span>
                      <strong>{label}</strong>
                      <small>{hint}</small>
                      {skill === id && <Check size={14} className={s.check} />}
                    </button>
                  ))}
                </div>
              </div>
              <div
                role="group"
                aria-label="Type d’activité"
                className={s.group}
              >
                <span className={s.sectionLabel}>
                  02 <b>Votre façon de pratiquer</b>
                </span>
                <div className={s.formats}>
                  {(skill === "reading"
                    ? [
                        {
                          id: "reading-single",
                          label: "Un texte et quiz",
                          hint: "Comprenez un document",
                          icon: BookOpenText,
                          count: 1,
                        },
                        {
                          id: "reading-pair",
                          count: 2,
                          label: "Deux textes et quiz",
                          hint: "Comparez, repérez, déduisez",
                          icon: BookOpenText,
                        },
                      ]
                    : [
                        {
                          id: "interactive",
                          label: "Quiz ciblé",
                          hint: "Des questions pour s’entraîner",
                          icon: ListChecks,
                          count: 0,
                        },
                        {
                          id: "writing",
                          label: "Production écrite",
                          hint: "Vos idées, vos propres phrases",
                          icon: PenLine,
                          count: 0,
                        },
                      ]
                  ).map(({ id, label, hint, icon: Icon, count }) => (
                    <button
                      key={id}
                      type="button"
                      className={`${s.format} ${(skill === "reading" ? readingCount === count : format === id) ? s.formatSelected : ""}`}
                      aria-pressed={
                        skill === "reading"
                          ? readingCount === count
                          : format === id
                      }
                      onClick={() => {
                        if (skill === "reading") setReadingCount(count);
                        else setFormat(id);
                      }}
                    >
                      <Icon size={21} />
                      <span>
                        <strong>{label}</strong>
                        <small>{hint}</small>
                      </span>
                      {(skill === "reading"
                        ? readingCount === count
                        : format === id) && <Check size={15} />}
                    </button>
                  ))}
                </div>
              </div>
              <label className={s.topic}>
                <span className={s.sectionLabel}>
                  03 <b>Sujet ou notion · facultatif</b>
                </span>
                <input
                  aria-label="Sujet ou notion"
                  value={topic}
                  onChange={(event) => setTopic(event.target.value)}
                  maxLength={250}
                  placeholder={
                    skill === "grammar"
                      ? "Ex. opposition et concession"
                      : "Ex. mobilité et environnement"
                  }
                />
                <small className={s.topicHint}>
                  Laissez vide pour découvrir un sujet choisi au hasard.
                </small>
              </label>
              <div role="group" aria-label="Niveau" className={s.group}>
                <span className={s.sectionLabel}>
                  <Sparkles size={14} />
                  <b>Votre niveau</b>
                </span>
                <div className={s.levels}>
                  {["A1", "A2", "B1", "B2", "C1", "C2"].map((value) => (
                    <button
                      type="button"
                      key={value}
                      aria-pressed={level === value}
                      className={level === value ? s.chipSelected : ""}
                      onClick={() => setLevel(value)}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>
              <div role="group" aria-label="Durée" className={s.group}>
                <span className={s.sectionLabel}>
                  <Clock3 size={14} />
                  <b>Le temps dont vous disposez</b>
                </span>
                <div className={s.durations}>
                  {[5, 10, 15, 20, 30, 45, 60].map((value) => (
                    <button
                      type="button"
                      key={value}
                      aria-pressed={minutes === value}
                      className={minutes === value ? s.chipSelected : ""}
                      onClick={() => setMinutes(value)}
                    >
                      {value}
                      <small>min</small>
                    </button>
                  ))}
                </div>
              </div>
            </fieldset>
            <button type="submit" className={s.submit} disabled={busy}>
              {busy ? (
                <LoaderCircle size={18} className="spin" />
              ) : (
                <ArrowRight size={18} />
              )}
              {busy ? "Création de l’activité…" : "Créer et commencer"}
            </button>
          </form>
        </PlannerDialog>
      )}
    </>
  );
}
