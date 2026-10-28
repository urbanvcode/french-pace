"use client";
import { Target, BookOpen, Plus, Lightbulb, ChevronDown, Eye, EyeOff } from "lucide-react";
import TooltipButton from "@/components/ui/TooltipButton";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { instructionsWithDocument } from "@/lib/schedule/student-copy";
import type { Activity } from "@/lib/schedule/planner";
import DialogueText from "./DialogueText";
import s from "./ScheduledActivities.module.css";
import { useState, type ReactNode } from "react";

export default function ActivityBrief({
  activity,
  instructions,
  suggestedWords,
  helpVisible,
  hints,
  resource,
  onResource,
  onHelp,
  vocabularySeries,
  grammarReference,
  story,
}: {
  activity: Activity;
  instructions: string;
  suggestedWords?: number;
  helpVisible: boolean;
  hints?: string[];
  resource?: { title: string; exists: boolean; choose?: boolean } | null;
  onResource: () => void;
  onHelp: () => void;
  vocabularySeries?: ReactNode;
  grammarReference?: ReactNode;
  story?: { title?: string; text: string };
}) {
  const brief = instructionsWithDocument(instructions);
  const [documentHidden, setDocumentHidden] = useState(false);
  const [storyHidden, setStoryHidden] = useState(false);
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
        {brief.task.map((paragraph, i) => (
          <p key={i}>
            <InteractiveText text={paragraph} />
          </p>
        ))}
      </div>
      {brief.turns.length > 0 && (
        <section className={s.document} aria-label="Document du jour">
          <header>
            <span className={s.eyebrow}>DOCUMENT DU JOUR</span>
            <button
              type="button"
              className={s.documentToggle}
              aria-expanded={!documentHidden}
              onClick={() => setDocumentHidden((hidden) => !hidden)}
            >
              {documentHidden ? <Eye size={15} /> : <EyeOff size={15} />}
              {documentHidden ? "Afficher le document" : "Masquer le document"}
            </button>
          </header>
          {documentHidden ? (
            <p className={s.documentHidden}>
              Document masqué : répondez de mémoire.
            </p>
          ) : (
            <DialogueText turns={brief.turns} seed={activity.id} />
          )}
        </section>
      )}
      {story && (
        <section className={s.document} aria-label="Le récit">
          <header>
            <div>
              <span className={s.eyebrow}>LE RÉCIT</span>
              {story.title && <h4 className={s.storyTitle}>{story.title}</h4>}
            </div>
            <button
              type="button"
              className={s.documentToggle}
              aria-expanded={!storyHidden}
              onClick={() => setStoryHidden((hidden) => !hidden)}
            >
              {storyHidden ? <Eye size={15} /> : <EyeOff size={15} />}
              {storyHidden ? "Afficher le récit" : "Masquer le récit"}
            </button>
          </header>
          {storyHidden ? (
            <p className={s.documentHidden}>Récit masqué : répondez de mémoire.</p>
          ) : (
            <div className={s.storyText}>
              {story.text
                .split(/\n+/u)
                .filter((paragraph) => paragraph.trim())
                .map((paragraph, i) => (
                  <p key={i}>
                    <InteractiveText text={paragraph} />
                  </p>
                ))}
            </div>
          )}
        </section>
      )}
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
              <span key={item}>
                <InteractiveText text={item} contextText={instructions} />
              </span>
            ))}
          </div>
          {vocabularySeries || grammarReference || (resource && (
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
                  resource.choose ? "Choisir un support" : resource.exists
                    ? activity.skill === "grammar"
                      ? "Ouvrir la leçon"
                      : "Ouvrir la série"
                    : activity.skill === "grammar"
                      ? "Créer la leçon"
                      : "Créer une série"
                }
                aria-label={
                  resource.choose ? "Choisir un support" : resource.exists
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
          ))}
          {!!hints?.length && (
            <details className={`${s.missionDetails} ${s.helpDetails}`}>
              <summary>
                <Lightbulb size={15} /> Pistes pour vous aider
                <ChevronDown size={16} className={s.helpChevron} />
              </summary>
              <ul>
                {hints.map((hint, i) => (
                  <li key={i}><span className={s.hintNumber}>{String(i + 1).padStart(2, "0")}</span><span><InteractiveText text={hint} /></span></li>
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
