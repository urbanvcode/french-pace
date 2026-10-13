"use client";
import { Target, BookOpen, Plus, Lightbulb } from "lucide-react";
import TooltipButton from "@/components/ui/TooltipButton";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { instructionParagraphs } from "@/lib/schedule/student-copy";
import type { Activity } from "@/lib/schedule/planner";
import s from "./ScheduledActivities.module.css";

export default function ActivityBrief({
  activity,
  instructions,
  suggestedWords,
  helpVisible,
  hints,
  resource,
  onResource,
  onHelp,
}: {
  activity: Activity;
  instructions: string;
  suggestedWords?: number;
  helpVisible: boolean;
  hints?: string[];
  resource?: { title: string; exists: boolean } | null;
  onResource: () => void;
  onHelp: () => void;
}) {
  return (
    <div className={s.brief}>
      <header className={s.briefHeader}>
        <div>
          <span className={s.eyebrow}>LA PRATIQUE DU JOUR</span>
          <h3>La consigne</h3>
        </div>
        {suggestedWords && (
          <span className={s.wordHint}>≈ {suggestedWords} mots</span>
        )}
      </header>
      <div className={s.instructions}>
        {instructionParagraphs(instructions).map((paragraph, i) => (
          <p key={i}>
            <InteractiveText text={paragraph} />
          </p>
        ))}
      </div>
      <details className={s.missionDetails}>
        <summary>
          <Target size={15} /> Objectif du programme
        </summary>
        <p>{activity.guidance || activity.objective}</p>
        {activity.deliverable && (
          <p>
            <strong>Résultat attendu :</strong> {activity.deliverable}
          </p>
        )}
        <ol>
          {activity.steps?.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
      </details>
      {helpVisible ? (
        <>
          <div className={s.focusChips}>
            {activity.focusItems?.map((item) => (
              <span key={item}>{item}</span>
            ))}
          </div>
          {resource && (
            <div className={s.resourceRow}>
              <BookOpen size={18} />
              <div>
                <strong>
                  {activity.skill === "grammar"
                    ? "Leçon de référence"
                    : "Série de vocabulaire"}
                </strong>
                <small>{resource.title}</small>
              </div>
              <TooltipButton
                className={s.icon}
                tooltip={
                  resource.exists
                    ? activity.skill === "grammar"
                      ? "Ouvrir la leçon"
                      : "Ouvrir la série"
                    : activity.skill === "grammar"
                      ? "Créer la leçon"
                      : "Créer une série"
                }
                aria-label={
                  resource.exists
                    ? activity.skill === "grammar"
                      ? "Ouvrir la leçon"
                      : "Ouvrir la série"
                    : activity.skill === "grammar"
                      ? "Créer la leçon"
                      : "Créer une série"
                }
                onClick={onResource}
              >
                {resource.exists ? <BookOpen size={18} /> : <Plus size={18} />}
              </TooltipButton>
            </div>
          )}
          {!!hints?.length && (
            <details className={s.missionDetails}>
              <summary>
                <Lightbulb size={15} /> Pistes pour vous aider
              </summary>
              <ul>
                {hints.map((hint, i) => (
                  <li key={i}>{hint}</li>
                ))}
              </ul>
            </details>
          )}
        </>
      ) : (
        <div className={s.recallNotice}>
          <span>Rappel sans notes</span>
          <TooltipButton
            className={s.icon}
            tooltip="Afficher l’aide"
            aria-label="Afficher l’aide"
            onClick={onHelp}
          >
            <Lightbulb size={18} />
          </TooltipButton>
        </div>
      )}
    </div>
  );
}
