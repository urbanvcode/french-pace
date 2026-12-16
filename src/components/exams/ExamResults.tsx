// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { formatDuration } from "@/lib/format-duration";
import {
  displayEstimate,
  equivalencySource,
  type ExamName,
  type Competency,
  type LevelEstimate,
} from "@/lib/exam-scoring";
import Badge from "@/components/ui/Badge";
import MomentMark from "@/components/ui/MomentMark";
import RingMeter from "@/components/ui/RingMeter";
import { RowMark } from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import t from "@/components/ui/Type.module.css";
import {
  CorrectIcon,
  DisclosureIcon,
  DurationIcon,
  ExamIcon,
  GoIcon,
  InfoIcon,
  LevelIcon,
  NotRecordedIcon,
  ReportIcon,
  TaskIcon,
  WrongIcon,
  iconSize,
} from "@/components/ui/icons";
import type { SkillId } from "@/lib/skill-appearance";
import s from "./ExamResults.module.css";

/** The competences an exam measures, as the app's competence colours. */
const skillOf: Record<Competency, SkillId> = {
  reading: "reading",
  listening: "listening",
  writing: "writing",
  speaking: "speaking",
};

const plural = (count: number, one: string, many: string) => `${count} ${count > 1 ? many : one}`;

/**
 * A finished exam's bilan (quiz results catch-up, 10 Nov): the score leads as a ring in the
 * competence's colour with what was right, wrong and left blank, then the estimated CECR and NCLC
 * beside it, quieter. One glass panel; the explanation keeps word hover. `moment` plays the shared
 * « results » mark once when the attempt has just been handed in (0 plays nothing).
 */
export default function ExamResults({
  estimate,
  marks,
  unanswered = 0,
  exam,
  skill,
  elapsedSeconds,
  moment = 0,
}: {
  estimate: LevelEstimate;
  marks: string;
  unanswered?: number;
  exam: ExamName;
  skill: Competency;
  elapsedSeconds?: number;
  moment?: number;
}) {
  const raw = /^(\d+)\/(\d+)$/.exec(marks);
  const right = raw ? Number(raw[1]) : null;
  const total = raw ? Number(raw[2]) : null;
  const percent = right !== null && total ? Math.round((100 * right) / total) : null;
  const wrong = right !== null && total !== null ? Math.max(0, total - right - unanswered) : null;
  const provisional = estimate.status === "provisional";
  // An attempt shows the level and NCLC it was scored with, never today's tables applied to it.
  const { restated } = displayEstimate(estimate, exam, skill);
  const { cefr, nclc } = estimate;
  const tone = skillOf[skill];
  return (
    <Surface as="section" material="panel" padding="roomy" className={`${s.results} motion-enter`} aria-labelledby="exam-results-title" data-exam-results data-skill={tone}>
      <MomentMark name="results" trigger={moment} size="lg" />
      <header className={s.heading}>
        <RowMark icon={ReportIcon} tone={tone} size="lg" />
        <div className={s.headingText}>
          <h2 id="exam-results-title" className={t.panelTitle}>
            Votre résultat
          </h2>
          {elapsedSeconds !== undefined && (
            <p className={`${t.meta} ${s.duration}`}>
              <DurationIcon size={iconSize.sm} aria-hidden="true" />
              Temps consacré : {formatDuration(elapsedSeconds)}
            </p>
          )}
        </div>
        <Badge className={s.status}>{provisional ? "Estimation de pratique" : "Bilan partiel"}</Badge>
      </header>

      <div className={s.metrics}>
        <div className={s.score} data-results-score>
          <RingMeter share={percent === null ? 0 : percent / 100} tone={tone} size="lg">
            {percent !== null ? (
              <span className={s.percent}>
                {percent}
                <small>%</small>
              </span>
            ) : (
              <TaskIcon size={iconSize.xl} />
            )}
          </RingMeter>
          <div className={s.scoreText}>
            <span className={t.label}>Résultat</span>
            <strong className={s.marks}>
              {right !== null ? (
                <>
                  {right} <span className={s.marksTotal}>sur {total}</span>
                </>
              ) : (
                marks
              )}
            </strong>
            {wrong !== null ? (
              <ul className={s.counts} aria-label="Le détail des réponses">
                <li>
                  <Badge tone="correct" icon={<CorrectIcon size={iconSize.sm} aria-hidden="true" />} data-results-count="right">
                    {plural(right ?? 0, "juste", "justes")}
                  </Badge>
                </li>
                {wrong > 0 && (
                  <li>
                    <Badge tone="incorrect" icon={<WrongIcon size={iconSize.sm} aria-hidden="true" />} data-results-count="wrong">
                      {plural(wrong, "fausse", "fausses")}
                    </Badge>
                  </li>
                )}
                {unanswered > 0 && (
                  <li>
                    <Badge icon={<NotRecordedIcon size={iconSize.sm} aria-hidden="true" />} data-results-count="blank">
                      {plural(unanswered, "sans réponse", "sans réponse")}
                    </Badge>
                  </li>
                )}
              </ul>
            ) : (
              <span className={t.meta}>
                {unanswered ? `${plural(unanswered, "réponse ou tâche manquante", "réponses ou tâches manquantes")}` : "Toutes les réponses ont été remises"}
              </span>
            )}
          </div>
        </div>

        <div className={s.metric} data-results-cefr>
          <span className={s.metricLabel}>
            <LevelIcon size={iconSize.sm} aria-hidden="true" className={s.metricIcon} />
            <span className={t.label}>CECR estimé</span>
          </span>
          <strong className={s.metricValue}>{provisional ? cefr : "À compléter"}</strong>
          <span className={t.meta}>
            {provisional ? "Niveau de pratique estimé" : "Davantage de preuves sont nécessaires"}
          </span>
        </div>

        <div className={s.metric} data-results-nclc>
          <span className={s.metricLabel}>
            <ExamIcon size={iconSize.sm} aria-hidden="true" className={s.metricIcon} />
            <span className={t.label}>NCLC estimé</span>
          </span>
          <strong className={s.metricValue}>{nclc === "10+" ? "≥10" : nclc}</strong>
          <span className={t.meta}>Équivalent français du CLB, repère de pratique</span>
        </div>
      </div>

      <div className={s.notes}>
        <p className={`${t.meta} ${s.explanation}`}>
          <InfoIcon size={iconSize.md} aria-hidden="true" className={s.noteIcon} />
          <span lang="fr">
            <InteractiveText text={estimate.explanation} />
          </span>
        </p>
        {provisional && restated && (
          <p className={t.meta}>
            Le niveau affiché est celui calculé lors de cette tentative. Depuis, la grille officielle a été corrigée : ce
            score correspond maintenant à {restated.cefr} (NCLC {restated.nclc === "10+" ? "≥10" : restated.nclc}).
          </p>
        )}
        {provisional && estimate.scoreRange && (
          <details className={s.more}>
            <summary className={s.moreSummary}>
              <DisclosureIcon size={iconSize.sm} aria-hidden="true" className={s.moreIcon} />
              Comprendre cette estimation
            </summary>
            <p className={t.meta}>
              Le niveau affiché est l’estimation centrale. La plage de sensibilité du modèle est de{" "}
              {estimate.scoreRange.join("–")} {estimate.scale} ; ce n’est ni un intervalle statistique calibré ni un score
              officiel.
            </p>
          </details>
        )}
        <a className={s.source} href={equivalencySource} target="_blank" rel="noreferrer">
          Équivalences officielles, IRCC
          <GoIcon size={iconSize.sm} aria-hidden="true" />
        </a>
      </div>
    </Surface>
  );
}
