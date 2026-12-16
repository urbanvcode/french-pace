// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { Minus } from "lucide-react";
import Badge from "@/components/ui/Badge";
import ControlButton from "@/components/ui/ControlButton";
import { AiIcon, CorrectIcon, RestartIcon, WrongIcon } from "@/components/ui/icons";
import SkillMark from "@/components/ui/SkillMark";
import Surface, { Card } from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import { skills } from "@/lib/skill-appearance";
import s from "../_samples/samples.module.css";

type Outcome = "correct" | "partial" | "incorrect";
const outcomeBadge = {
  correct: { tone: "correct", icon: <CorrectIcon />, label: "Juste" },
  partial: { tone: "partial", icon: <Minus />, label: "En partie" },
  incorrect: { tone: "incorrect", icon: <WrongIcon />, label: "Faux" },
} as const;

const answers: { q: string; yours: string; right: string; outcome: Outcome }[] = [
  {
    q: "Que peut-on dire du rôle des bibliothécaires depuis cette expérience ?",
    yours: "Ils ont quitté la bibliothèque pour travailler dans les écoles.",
    right: "Ils s’occupent davantage d’animation que de prêt.",
    outcome: "incorrect",
  },
  {
    q: "À quel moment la fréquentation a-t-elle le plus augmenté ?",
    yours: "Le week-end et le soir.",
    right: "Surtout le soir.",
    outcome: "partial",
  },
  {
    q: "Que font les habitants quand un livre manque ?",
    yours: "Ils laissent un mot.",
    right: "Ils laissent un mot.",
    outcome: "correct",
  },
];

const sections = [
  ["Comprendre le texte", 5, 6],
  ["Déduire le sens", 2, 4],
  ["Mots en contexte", 1, 2],
] as const;

const order = (index: number) =>
  ({ "--motion-order": index } as CSSProperties);

/** The score climbs once when results appear, easing out. Reduced motion shows it at once. */
function useCountUp(target: number, duration = 700) {
  const [value, setValue] = useState(target);
  useEffect(() => {
    const still =
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.dataset.reducedMotion === "true";
    if (still) return;
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      setValue(Math.round(target * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return value;
}

export default function ResultsSample() {
  const [filter, setFilter] = useState<"revoir" | "tout">("revoir");
  const score = useCountUp(8);
  const shown =
    filter === "tout"
      ? answers
      : answers.filter((answer) => answer.outcome !== "correct");
  return (
    <div className={s.narrow}>
      <header className={`${s.questionTop} motion-fade-in`}>
        <SkillMark skill="reading" />
        <span className={s.questionTopText}>
          <span className={s.questionSkill}>{skills.reading.label}</span>
          <span className={s.quiet}>La bibliothèque sans horaires</span>
        </span>
      </header>

      <section className={s.resultHero}>
        <div className={`${s.score} motion-enter`} aria-label="8 sur 12">
          <span className={s.scoreValue} aria-hidden="true">
            {score}
          </span>
          <span className={s.scoreTotal} aria-hidden="true">
            sur 12
          </span>
        </div>
        <div className={s.resultSummary}>
          <div className={s.tally}>
            <Badge
              tone="correct"
              icon={<CorrectIcon />}
              className="motion-enter"
              style={order(3)}
            >
              8 justes
            </Badge>
            <Badge
              tone="partial"
              icon={<Minus />}
              className="motion-enter"
              style={order(4)}
            >
              2 en partie
            </Badge>
            <Badge
              tone="incorrect"
              icon={<WrongIcon />}
              className="motion-enter"
              style={order(5)}
            >
              2 fausses
            </Badge>
          </div>
          <div className={`${s.actions} motion-enter`} style={order(7)}>
            <ControlButton
              variant="primary"
              size="comfortable"
              icon={<RestartIcon size={16} />}
            >
              Refaire les erreurs
            </ControlButton>
            <ControlButton size="comfortable" icon={<AiIcon size={16} />}>
              Analyser mes réponses
            </ControlButton>
          </div>
        </div>
      </section>

      <div className={s.resultColumns}>
        <Card title="Par partie" className="motion-enter" style={order(8)}>
          <ul className={s.breakdown}>
            {sections.map(([name, got, total], index) => (
              <li key={name}>
                <span className={s.breakdownHead}>
                  <span>{name}</span>
                  <span className={s.breakdownScore}>
                    {got} sur {total}
                  </span>
                </span>
                <span className={s.meter} aria-hidden="true">
                  <span
                    className={`${s.meterFill} motion-grow`}
                    style={{
                      width: `${(got / total) * 100}%`,
                      ...order(10 + index * 2),
                    }}
                  />
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <Surface className="motion-enter" style={order(9)}>
          <div className={s.reviewHead}>
            <h2 className={s.sectionTitle}>Vos réponses</h2>
            <Tabs
              label="Filtrer les réponses"
              value={filter}
              onChange={setFilter}
              items={[
                { id: "revoir", label: "À revoir" },
                { id: "tout", label: "Tout" },
              ]}
            />
          </div>
          <ul key={filter} className={`${s.review} motion-fade-in`}>
            {shown.map((answer) => {
              const badge = outcomeBadge[answer.outcome];
              return (
                <li key={answer.q}>
                  <span className={s.reviewQuestion}>
                    {answer.q}
                    <Badge tone={badge.tone} icon={badge.icon}>
                      {badge.label}
                    </Badge>
                  </span>
                  <span className={s.answers}>
                    <span>
                      <span className={s.answerTitle}>Votre réponse</span>
                      {answer.yours}
                    </span>
                    <span>
                      <span className={s.answerTitle}>Bonne réponse</span>
                      {answer.right}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </Surface>
      </div>
    </div>
  );
}
