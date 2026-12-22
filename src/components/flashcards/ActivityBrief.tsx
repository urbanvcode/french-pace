// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { presentedActivityPlan } from "@/lib/schedule/speaking-task";
import {
  Target,
  BookOpen,
  ChevronDown,
} from "lucide-react";
import { AddIcon, HintIcon, MinimizeIcon, RevealIcon, iconSize } from "@/components/ui/icons";
import ControlButton from "@/components/ui/ControlButton";
import t from "@/components/ui/Type.module.css";

import TooltipButton from "@/components/ui/TooltipButton";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { instructionsWithDocument } from "@/lib/schedule/student-copy";
import type { Activity } from "@/lib/schedule/planner";
import DialogueText from "./DialogueText";
import s from "./ScheduledActivities.module.css";
import b from "./ActivityBrief.module.css";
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
}) {
  const plan = presentedActivityPlan(activity);
  const brief = instructionsWithDocument(instructions);
  const [documentHidden, setDocumentHidden] = useState(false);
  return (
    <div className={b.brief}>
      <div className={b.task}>
      <header className={b.head}>
        <h3>La consigne</h3>
        {suggestedWords && (
          <span className={s.wordHint}>≈ {suggestedWords} mots</span>
        )}
      </header>
      <div className={b.words}>
        {brief.task.map((paragraph, i) => (
          <p key={i}>
            <InteractiveText text={paragraph} />
          </p>
        ))}
      </div>
      {brief.turns.length > 0 && (
        <section className={s.document} aria-label="Document du jour">
          <header>
            <span className={t.label}>Document du jour</span>
            <ControlButton
              variant="quiet"
              size="row"
              icon={documentHidden ? <RevealIcon size={iconSize.md} /> : <MinimizeIcon size={iconSize.md} />}
              aria-expanded={!documentHidden}
              onClick={() => setDocumentHidden((hidden) => !hidden)}
            >
              {documentHidden ? "Afficher le document" : "Masquer le document"}
            </ControlButton>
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
      </div>
      <div className={b.help}>
      {helpVisible ? (
        <>
          {!!activity.focusItems?.length && (
            <section>
              <h3>À réutiliser</h3>
              <div className={s.focusChips}>
                {activity.focusItems.map((item) => (
                  <span key={item}>
                    <InteractiveText text={item} contextText={instructions} />
                  </span>
                ))}
              </div>
            </section>
          )}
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
                {resource.exists ? <BookOpen size={18} /> : <AddIcon size={18} />}
              </TooltipButton>
            </div>
          ))}
          {!!hints?.length && (
            <details className={`${s.missionDetails} ${s.helpDetails}`}>
              <summary>
                <HintIcon size={15} /> Pistes pour vous aider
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
          <ControlButton variant="icon" tooltip="Afficher l’aide" aria-label="Afficher l’aide" onClick={onHelp}>
            <HintIcon size={iconSize.md} />
          </ControlButton>
        </div>
      )}
      <details className={s.missionDetails}>
        <summary>
          <Target size={15} /> Objectif du programme
        </summary>
        <p>{activity.guidance || activity.objective}</p>
        {plan.deliverable && (
          <p>
            <strong>Résultat attendu :</strong> {plan.deliverable}
          </p>
        )}
        <ol>
          {plan.steps.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
      </details>
      </div>
    </div>
  );
}
