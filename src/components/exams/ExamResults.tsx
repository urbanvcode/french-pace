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
import {
  Award,
  Target,
  GraduationCap,
  MapPin,
  Info,
  ArrowUpRight,
  ClipboardCheck,
  Clock3,
} from "lucide-react";
import type { CSSProperties } from "react";
import s from "./ExamResults.module.css";
export default function ExamResults({
  estimate,
  marks,
  unanswered = 0,
  exam,
  skill,
  elapsedSeconds,
}: {
  estimate: LevelEstimate;
  marks: string;
  unanswered?: number;
  exam: ExamName;
  skill: Competency;
  elapsedSeconds?: number;
}) {
  const raw = /^(\d+)\/(\d+)$/.exec(marks);
  const percent =
    raw && Number(raw[2])
      ? Math.round((100 * Number(raw[1])) / Number(raw[2]))
      : null;
  const provisional = estimate.status === "provisional";
  // An attempt shows the level and NCLC it was scored with, never today's tables applied to it.
  const { restated } = displayEstimate(estimate, exam, skill);
  const { cefr, nclc } = estimate;
  return (
    <section className={s.results}>
      <header className={s.heading}>
        <span className={s.headingIcon}>
          <Award size={25} />
        </span>
        <div>
          <span className="eyebrow">VOTRE BILAN</span>
          <h2>Un repère pour votre progression</h2>
          {elapsedSeconds !== undefined && (
            <p className={s.duration}>
              <Clock3 size={15} /> Temps consacré ·{" "}
              {formatDuration(elapsedSeconds)}
            </p>
          )}
        </div>
        <span className={s.status}>
          {provisional ? "Estimation de pratique" : "Bilan partiel"}
        </span>
      </header>
      <div className={s.metrics}>
        <div className={s.score}>
          <div
            className={s.ring}
            style={
              { "--score-angle": `${(percent ?? 0) * 3.6}deg` } as CSSProperties
            }
          >
            <span>
              {percent !== null ? (
                <>
                  <strong>
                    {percent}
                    <small>%</small>
                  </strong>
                  <em>de réussite</em>
                </>
              ) : (
                <ClipboardCheck size={29} />
              )}
            </span>
          </div>
          <div>
            <span className="eyebrow">
              <Target size={14} /> RÉSULTAT
            </span>
            <strong>{marks}</strong>
            <small>
              {unanswered
                ? `${unanswered} réponse(s) ou tâche(s) manquante(s)`
                : "Toutes les réponses ont été remises"}
            </small>
          </div>
        </div>
        <div className={`${s.metric} ${s.cefr}`}>
          <span className={s.metricIcon}>
            <GraduationCap size={22} />
          </span>
          <span className="eyebrow">CECR ESTIMÉ</span>
          <strong>{provisional ? cefr : "À compléter"}</strong>
          <small>
            {estimate.status === "provisional"
              ? "Niveau de pratique estimé"
              : "Davantage de preuves sont nécessaires"}
          </small>
        </div>
        <div className={`${s.metric} ${s.nclc}`}>
          <span className={s.metricIcon}>
            <MapPin size={22} />
          </span>
          <span className="eyebrow">NCLC ESTIMÉ</span>
          <strong>{nclc === "10+" ? "≥10" : nclc}</strong>
          <small>Équivalent français du CLB · repère de pratique</small>
        </div>
      </div>
      {provisional && estimate.scoreRange && (
        <details>
          <summary className="small muted">Comprendre cette estimation</summary>
          <p className="small muted">
            Le niveau affiché est l’estimation centrale. La plage de sensibilité
            du modèle est de {estimate.scoreRange.join("–")} {estimate.scale} ;
            ce n’est ni un intervalle statistique calibré ni un score officiel.
          </p>
        </details>
      )}
      {provisional && restated && (
        <p className="small muted">
          Le niveau affiché est celui calculé lors de cette tentative. Depuis,
          la grille officielle a été corrigée : ce score correspond maintenant
          à {restated.cefr} (NCLC{" "}
          {restated.nclc === "10+" ? "≥10" : restated.nclc}).
        </p>
      )}
      <div className={s.explanation}>
        <Info size={18} />
        <p>
          <InteractiveText text={estimate.explanation} />
        </p>
      </div>
      <a
        className={s.source}
        href={equivalencySource}
        target="_blank"
        rel="noreferrer"
      >
        Équivalences officielles · IRCC <ArrowUpRight size={14} />
      </a>
    </section>
  );
}
