// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import {
  Users,
} from "lucide-react";
import {
  CorrectIcon,
  CopyIcon,
  InterruptIcon,
  PauseIcon,
  PlayIcon,
  RestartIcon,
  iconSize,
} from "@/components/ui/icons";
import ControlButton from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import ConversationText from "@/components/daily-french/ConversationText";
import QuotedText from "@/components/ui/QuotedText";
import type {
  PublicSpeakingExercise,
  SpeakingScriptLine,
} from "@/lib/schedule/speaking-content";
import type { speakingTaskSpec } from "@/lib/schedule/speaking-task";
import { Ring, pressureWords } from "./SceneStage";
import s from "./Speaking.module.css";

type Spec = ReturnType<typeof speakingTaskSpec>;
type Pressure = NonNullable<PublicSpeakingExercise["turns"][number]["followUp"]>;

/**
 * When the examiner presses during the timed run: each pressure about where its moment falls in
 * the speech, a little past its start, so the learner is in the middle of that idea.
 */
export function pressureSchedule(exercise: PublicSpeakingExercise, timeSec: number) {
  const count = exercise.turns.length;
  return exercise.turns.flatMap((turn, index) =>
    turn.followUp
      ? [{ at: Math.round(((index + 0.55) / count) * timeSec), pressure: turn.followUp as Pressure }]
      : [],
  );
}

/** The role card a friend or tutor reads to play the other person. */
export function partnerCard(
  exercise: PublicSpeakingExercise,
  spec: Spec,
  script: SpeakingScriptLine[],
) {
  const partner = exercise.partner;
  const lines = script.filter((line) => line.speakerId === "partner");
  return [
    `${spec.examLabel} · ${spec.label}`,
    exercise.title,
    "",
    `Situation : ${exercise.situation}`,
    partner
      ? `Votre rôle : ${partner.name}${partner.role ? `, ${partner.role}` : ""}.`
      : "Votre rôle : écouter, chronométrer, puis poser une question de relance.",
    "",
    ...(lines.length
      ? lines.map((line, index) => `${index + 1}. ${line.text}`)
      : exercise.turns.map((turn, index) => `${index + 1}. ${turn.intent}`)),
    "",
    `Durée : ${Math.round(spec.timeSec / 60 * 10) / 10} min. Laissez la personne parler sans l’interrompre ; notez une ou deux expressions à retravailler.`,
  ].join("\n");
}

export default function ExamStage({
  exercise,
  spec,
  script,
  checks,
  onCheck,
  onFinish,
  busy,
  locked,
  examiner,
  say,
  stopVoice,
}: {
  exercise: PublicSpeakingExercise;
  spec: Spec;
  script: SpeakingScriptLine[];
  checks: boolean[];
  onCheck: (index: number) => void;
  onFinish: () => void;
  busy: boolean;
  locked: boolean;
  /** Who presses: the partner's name, or « L’examinateur ». */
  examiner: string;
  /** Says a line in the other person's voice. Without it, the run stays silent. */
  say?: (text: string) => Promise<void>;
  stopVoice?: () => void;
}) {
  const [phase, setPhase] = useState<"prep" | "speak" | "done">(
    spec.prepSec ? "prep" : "speak",
  );
  const [left, setLeft] = useState(spec.prepSec || spec.timeSec);
  const [running, setRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const deadline = useRef(0);
  // Like the real exam, the examiner may cut in while the clock keeps running (the user's pick).
  const schedule = pressureSchedule(exercise, spec.timeSec);
  const [pressing, setPressing] = useState(schedule.length > 0 && !!say);
  const [fired, setFired] = useState<number[]>([]);
  const [current, setCurrent] = useState<number | null>(null);
  const elapsed = phase === "speak" ? spec.timeSec - left : 0;
  useEffect(() => {
    if (!running || phase !== "speak" || !pressing || !say) return;
    const due = schedule.findIndex((item, index) => !fired.includes(index) && elapsed >= item.at);
    if (due < 0) return;
    setFired([...fired, due]);
    setCurrent(due);
    void say(schedule[due].pressure.french).catch(() => {});
    // The schedule is rebuilt each render from the same exercise; the clock decides.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elapsed, running, phase, pressing]);
  useEffect(() => {
    if (!running) return;
    deadline.current = Date.now() + left * 1000;
    const interval = setInterval(() => {
      const seconds = Math.max(
        0,
        Math.ceil((deadline.current - Date.now()) / 1000),
      );
      setLeft(seconds);
      if (seconds > 0) return;
      if (phase === "prep") {
        setPhase("speak");
        setLeft(spec.timeSec);
        deadline.current = Date.now() + spec.timeSec * 1000;
      } else {
        setPhase("done");
        setRunning(false);
      }
    }, 250);
    return () => clearInterval(interval);
    // The deadline, not render frequency, measures elapsed time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, phase, spec.timeSec]);

  function reset() {
    stopVoice?.();
    setFired([]);
    setCurrent(null);
    setRunning(false);
    setPhase(spec.prepSec ? "prep" : "speak");
    setLeft(spec.prepSec || spec.timeSec);
  }
  const prompts = script.filter((line) => line.speakerId === "partner");
  const total = phase === "prep" ? spec.prepSec : spec.timeSec;

  return (
    <>
      <div className={s.body}>
        <div className={s.examGrid}>
          <div className={s.clock}>
            <span className={s.eyebrow}>
              {spec.examLabel} · {spec.label}
            </span>
            <Ring
              value={phase === "done" ? 0 : left}
              total={total}
              label={
                phase === "prep"
                  ? "Temps de préparation"
                  : "Temps de parole"
              }
            />
            <span className={s.phase} role="status">
              {phase === "prep"
                ? "Préparation : relisez vos idées, sans écrire de phrases."
                : phase === "speak"
                  ? running
                    ? "Parlez sans regarder le script."
                    : "Temps de parole, comme à l’examen."
                  : "Temps écoulé. Faites le point ci-dessous."}
            </span>
            <div className={s.row}>
              <ControlButton
                variant="primary"
                size="row"
                icon={running ? <PauseIcon size={iconSize.md} /> : <PlayIcon size={iconSize.md} />}
                disabled={phase === "done"}
                onClick={() => setRunning(!running)}
              >
                {running
                  ? "Pause"
                  : left < total
                    ? "Reprendre"
                    : phase === "prep"
                      ? "Démarrer la préparation"
                      : "Démarrer"}
              </ControlButton>
              <ControlButton
                variant="icon"
                size="row"
                tooltip="Remettre le minuteur à zéro"
                onClick={reset}
              >
                <RestartIcon size={15} />
              </ControlButton>
              {schedule.length > 0 && say && (
                <ControlButton
                  variant="icon"
                  size="row"
                  tooltip={
                    pressing
                      ? `${examiner} vous interrompt pendant le temps de parole : désactiver`
                      : `Laisser ${examiner} vous interrompre, comme à l’examen`
                  }
                  aria-pressed={pressing}
                  onClick={() => {
                    if (pressing) stopVoice?.();
                    setPressing(!pressing);
                    setCurrent(null);
                  }}
                >
                  <InterruptIcon size={15} />
                </ControlButton>
              )}
            </div>
            {current !== null && phase === "speak" && (
              <div className={s.pressure} role="status">
                <span className={s.eyebrow}>
                  <InterruptIcon size={12} aria-hidden="true" /> {examiner} ·{" "}
                  {pressureWords[schedule[current].pressure.kind ?? "question"].sender}
                </span>
                <ConversationText
                  text={schedule[current].pressure.french}
                  english={schedule[current].pressure.english}
                  speaker={examiner}
                  label="intervention de l’examinateur"
                />
                <small>
                  {pressureWords[schedule[current].pressure.kind ?? "question"].hint}
                  {schedule[current].pressure.recoveryFrench
                    ? ` Puis reprenez : « ${schedule[current].pressure.recoveryFrench} »`
                    : " Le temps continue de courir."}
                </small>
              </div>
            )}
            {pressing && schedule.length > 0 && phase === "speak" && current === null && (
              <small className={s.status}>
                {examiner} interviendra {schedule.length} fois pendant votre temps de parole, sans
                arrêter le minuteur.
              </small>
            )}
          </div>

          <div className={s.panel}>
            {prompts.length ? (
              <>
                <h3>Relances de {exercise.partner?.name || "votre partenaire"}</h3>
                <p>Écoutez-les une à une, répondez sans le texte.</p>
                <div className={s.prompts}>
                  {prompts.map((line, index) => (
                    <div className={s.prompt} key={index}>
                      <ConversationText
                        text={line.text}
                        english={line.english}
                        speaker={exercise.partner?.name}
                        label={`relance ${index + 1}`}
                      />
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <h3>Votre plan</h3>
                <p>Seulement les étapes : retrouvez les mots vous-même.</p>
                <ol className={s.plan}>
                  {exercise.turns.map((turn, index) => (
                    <li key={index}>
                      <QuotedText text={turn.intent} />
                    </li>
                  ))}
                </ol>
              </>
            )}
          </div>
        </div>

        <div className={s.panel}>
          <h3>
            <Users size={15} aria-hidden="true" /> Avec une personne
          </h3>
          <p>
            Le mieux reste de parler à quelqu’un. Donnez-lui cette fiche : elle
            joue {exercise.partner ? exercise.partner.name : "l’examinateur"},
            vous répondez sans regarder.
          </p>
          <div className={s.row}>
            <ControlButton
              onClick={() => {
                void navigator.clipboard
                  ?.writeText(partnerCard(exercise, spec, script))
                  .then(() => setCopied(true))
                  .catch(() => setCopied(false));
              }}
            >
              {copied ? <CorrectIcon size={15} /> : <CopyIcon size={15} />}
              {copied ? "Fiche copiée" : "Copier la fiche du partenaire"}
            </ControlButton>
          </div>
        </div>

        <div className={s.panel}>
          <h3>Mon bilan</h3>
          <p>Cochez ce que vous avez réussi. Ce bilan n’est pas noté.</p>
          <div className={s.checks}>
            {exercise.checklist.map((item, index) => (
              <SurfaceButton
                key={index}
                className={s.check}
                aria-pressed={checks[index]}
                disabled={locked}
                onClick={() => onCheck(index)}
              >
                <span
                  className={s.checkMark}
                  data-on={checks[index] || undefined}
                  aria-hidden="true"
                >
                  {checks[index] && <CorrectIcon size={12} />}
                </span>
                {/* One span, so the cited words stay in the sentence instead of becoming flex items. */}
                <span>
                  <QuotedText text={item} />
                </span>
              </SurfaceButton>
            ))}
          </div>
        </div>
      </div>
      <div className={s.foot}>
        <span>Vos choix et expressions sont vérifiés ; votre parole ne l’est pas.</span>
        <ControlButton
          variant="primary"
          disabled={busy || locked}
          onClick={onFinish}
        >
          <CorrectIcon size={15} /> {busy ? "Validation…" : "Terminer l’activité"}
        </ControlButton>
      </div>
    </>
  );
}
