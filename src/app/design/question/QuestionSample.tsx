// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import AnswerRow from "@/components/ui/AnswerRow";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import {
  CloseIcon,
  ContinueIcon,
  CorrectIcon,
  HintIcon,
  ListenIcon,
  OptionsIcon,
  WrongIcon,
} from "@/components/ui/icons";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import { skills } from "@/lib/skill-appearance";
import s from "../_samples/samples.module.css";

const questions = [
  {
    text: "Que peut-on dire du rôle des bibliothécaires depuis cette expérience ?",
    options: [
      "Ils ont quitté la bibliothèque pour travailler dans les écoles.",
      "Ils s’occupent davantage d’animation que de prêt.",
      "Ils ouvrent la bibliothèque le soir à la place de la mairie.",
      "Ils vérifient les cartes des habitants à l’entrée.",
    ],
    right: 1,
    why: "Le texte dit que les bibliothécaires consacrent leurs journées aux ateliers et aux visites : ils n’ont pas quitté leur poste, leur travail a changé.",
  },
  {
    text: "Que font les habitants quand ils ne trouvent pas un livre ?",
    options: [
      "Ils appellent la mairie.",
      "Ils reviennent aux heures d’ouverture.",
      "Ils laissent un mot.",
      "Ils demandent à un bibliothécaire.",
    ],
    right: 2,
    why: "La première phrase le dit directement : ils empruntent seuls et laissent un mot.",
  },
];

export type QuestionStart = "idle" | "wrong" | "right";

export default function QuestionSample({ start }: { start: QuestionStart }) {
  const [index, setIndex] = useState(0);
  const question = questions[index];
  const [picked, setPicked] = useState<number | null>(
    start === "wrong" ? 0 : start === "right" ? question.right : null,
  );
  const [checked, setChecked] = useState(start !== "idle");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (checked) return;
      const choice = Number(event.key) - 1;
      if (choice >= 0 && choice < question.options.length) setPicked(choice);
      if (event.key === "Enter" && picked !== null) setChecked(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [checked, picked, question]);

  const isRight = picked === question.right;
  const next = () => {
    setIndex((index + 1) % questions.length);
    setPicked(null);
    setChecked(false);
  };

  return (
    <div className={`${s.narrow} motion-enter`}>
      <header className={s.questionTop}>
        <SkillMark skill="reading" />
        <div className={s.questionTopText}>
          <div className={s.questionMeta}>
            <span className={s.questionSkill}>{skills.reading.label}</span>
            <span>Question {index + 4} sur 12</span>
          </div>
          <span className={s.meter} aria-hidden="true">
            <span
              className={s.meterFill}
              style={{ transform: `scaleX(${(index + 4) / 12})` }}
            />
          </span>
        </div>
        <ControlGroup aria-label="Outils">
          <ControlButton variant="icon" tooltip="Indice">
            <HintIcon size={16} />
          </ControlButton>
          <ControlButton variant="icon" tooltip="Options">
            <OptionsIcon size={16} />
          </ControlButton>
          <ControlButton variant="icon" tooltip="Quitter">
            <CloseIcon size={16} />
          </ControlButton>
        </ControlGroup>
      </header>

      <div className={s.questionGrid}>
        <article className={s.passage}>
          <h2 className={s.passageTitle}>La bibliothèque sans horaires</h2>
          <p className={s.passageText}>
            La mairie teste depuis septembre une bibliothèque sans horaires : les
            habitants y entrent avec leur carte, empruntent seuls et laissent un
            mot s’ils ne trouvent pas un livre. Six mois plus tard, la
            fréquentation a doublé, surtout le soir. Les bibliothécaires, eux,
            n’ont pas disparu : ils consacrent désormais leurs journées aux
            ateliers de lecture et aux visites dans les écoles.
          </p>
          <div className={s.passageTools}>
            <ControlButton size="comfortable" icon={<ListenIcon size={16} />}>
              Écouter le texte
            </ControlButton>
          </div>
        </article>

        <section
          key={index}
          className={`${s.questionBody} ${index ? "motion-step-forward" : ""}`}
          data-question={index}
        >
          <h1 className={s.questionText}>{question.text}</h1>
          <div className={s.options} role="radiogroup" aria-label="Réponses">
            {question.options.map((option, choice) => {
              const isPicked = picked === choice;
              const isAnswer = choice === question.right;
              return (
                <AnswerRow
                  key={option}
                  number={choice + 1}
                  disabled={checked}
                  onClick={() => setPicked(choice)}
                  state={
                    !checked
                      ? isPicked
                        ? "picked"
                        : "idle"
                      : isAnswer
                        ? "right"
                        : isPicked
                          ? "wrong"
                          : "idle"
                  }
                  settle={checked && isAnswer && isPicked}
                  note={
                    !checked
                      ? undefined
                      : isAnswer
                        ? isPicked
                          ? "Juste"
                          : "Bonne réponse"
                        : isPicked
                          ? "Votre réponse"
                          : undefined
                  }
                >
                  {option}
                </AnswerRow>
              );
            })}
          </div>

          {checked && (
            <Surface
              material="sunken"
              padding="compact"
              className={`${s.explain} motion-enter`}
            >
              <span className={s.explainTitle}>Pourquoi</span>
              <span>{question.why}</span>
            </Surface>
          )}

          <div className={s.actions}>
            {!checked && (
              <span className={s.quiet}>Touches 1 à 4, puis Entrée</span>
            )}
            {checked && (
              <Badge
                tone={isRight ? "correct" : "incorrect"}
                icon={isRight ? <CorrectIcon /> : <WrongIcon />}
                className="motion-fade-in"
              >
                {isRight ? "1 point sur 1" : "0 point sur 1"}
              </Badge>
            )}
            <span className={s.spring} />
            {!checked ? (
              <ControlButton
                variant="primary"
                size="comfortable"
                icon={<CorrectIcon size={16} />}
                disabled={picked === null}
                onClick={() => setChecked(true)}
              >
                Vérifier
              </ControlButton>
            ) : (
              <ControlButton
                variant="primary"
                size="comfortable"
                icon={<ContinueIcon size={16} />}
                onClick={next}
              >
                Question suivante
              </ControlButton>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
