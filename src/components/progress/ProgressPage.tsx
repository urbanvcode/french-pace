// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties } from "react";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import PageWash from "@/components/ui/PageWash";
import SkillMark from "@/components/ui/SkillMark";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { CloseIcon, NextIcon, PlannerIcon, PlayIcon, SteadyIcon, TrendDownIcon, TrendUpIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import { leftAside, weakest, type Road } from "@/lib/progress";
import type { ProgressSkill, ProgressSummary } from "@/lib/progress-summary";
import { skillColors, type SkillId } from "@/lib/skill-appearance";
import s from "./ProgressPage.module.css";

const skillHref: Record<SkillId, string> = { listening: "/listening", speaking: "/speaking", reading: "/reading", writing: "/writing", grammar: "/grammar", vocabulary: "/vocabulary" };
/** « votre grammaire », as a sentence needs it. */
const inSentence: Record<SkillId, string> = { listening: "l’écoute", speaking: "l’oral", reading: "la lecture", writing: "l’écriture", grammar: "la grammaire", vocabulary: "le vocabulaire" };
const day = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
const month = (key: string) => new Date(`${key}-15T12:00:00`).toLocaleDateString("fr-FR", { month: "long" });
const hours = (minutes: number) => (minutes >= 60 ? `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${String(minutes % 60).padStart(2, "0")}` : ""}` : `${minutes} min`);
const many = (count: number, one: string, more = `${one}s`) => `${count} ${count > 1 ? more : one}`;
const upper = (text: string) => text.charAt(0).toLocaleUpperCase("fr") + text.slice(1);

/** The road from today's level to the goal: how far along, and whether the date holds. */
function RoadCard({ road }: { road: Road | null }) {
  if (!road)
    return (
      <section className={`${s.card} ${s.none} motion-enter`} aria-label="Votre route">
        <div>
          <h2 className={s.lead}>
            <French text="Pas encore de programme" />
          </h2>
          <p>
            <French text="Avec un objectif et une date, vous verrez ici si vous êtes dans les temps." />
          </p>
        </div>
        <ControlLink href="/schedule" size="comfortable" variant="primary" icon={<PlannerIcon size={iconSize.md} aria-hidden="true" />}>
          Créer mon programme
        </ControlLink>
      </section>
    );
  const share = road.planned ? Math.min(1, road.validated / road.planned) : 0;
  // Where the dates say the learner should be.
  const wanted = road.planned ? Math.min(1, road.expected / road.planned) : 0;
  return (
    <section className={`${s.card} motion-enter`} aria-label="Votre route">
      <div className={s.roadTop}>
        <div>
          <h2 className={s.lead}>
            {road.from} <span className={s.to}>vers</span> {road.to}
          </h2>
          <p>
            <French text={road.title} />
          </p>
        </div>
        <span className={s.state} data-late={road.late > 0 || undefined}>
          {road.late ? `${hours(road.late)} de retard` : "Dans les temps"}
        </span>
      </div>
      <div className={s.road} role="img" aria-label={`${hours(road.validated)} faites sur ${hours(road.planned)}`} style={{ "--share": share, "--wanted": wanted } as CSSProperties}>
        <svg viewBox="0 0 1000 90" preserveAspectRatio="none" aria-hidden="true">
          <path className={s.track} d="M12 74 C240 74 280 24 520 34 S820 14 988 16" pathLength={1} vectorEffect="non-scaling-stroke" />
          <path className={s.done} d="M12 74 C240 74 280 24 520 34 S820 14 988 16" pathLength={1} vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <dl className={s.facts}>
        <div>
          <dt>Fait</dt>
          <dd>
            {hours(road.validated)} <small>sur {hours(road.planned)}</small>
          </dd>
        </div>
        <div>
          <dt>Objectif</dt>
          <dd>
            {day(road.endKey)} <small>{road.daysLeft ? `dans ${many(road.daysLeft, "jour")}` : "aujourd’hui"}</small>
          </dd>
        </div>
        {road.perDay && (
          <div>
            <dt>Pour y arriver</dt>
            <dd>
              {hours(road.perDay)} <small>par jour d’étude</small>
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}

function verdict(skill: ProgressSkill) {
  if (skill.id === "speaking") return skill.recent ? `${many(skill.recent, "séance")} ce mois-ci` : skill.lastKey ? `Dernière fois le ${day(skill.lastKey)}` : "Pas encore commencé";
  if (skill.value === null) return skill.lastKey ? "Trop peu de réponses pour juger" : "Pas encore commencé";
  if (skill.older) return "Peu pratiqué ce mois-ci";
  if (skill.trend === "up") return `${skill.change} points de mieux`;
  if (skill.trend === "down") return `${-skill.change} points de moins`;
  if (skill.trend === "steady") return "Stable";
  return "Premier mois";
}
const TREND = { up: TrendUpIcon, down: TrendDownIcon, steady: SteadyIcon };

/** The last months as a small curve: the shape, not the figures, which are named below it. */
function Curve({ skill }: { skill: ProgressSkill }) {
  const points = skill.months;
  if (points.length < 2) return null;
  const low = Math.min(...points.map((point) => point.value)), high = Math.max(...points.map((point) => point.value));
  const x = (index: number) => 16 + (index * 288) / (points.length - 1);
  const y = (value: number) => 60 - ((value - low) / Math.max(10, high - low)) * 48;
  return (
    <figure className={s.curve}>
      <svg viewBox="0 0 320 72" role="img" aria-label={points.map((point) => `${month(point.month)} : ${point.value} %`).join(", ")}>
        <polyline points={points.map((point, index) => `${x(index)},${y(point.value)}`).join(" ")} />
        {points.map((point, index) => (
          <circle key={point.month} cx={x(index)} cy={y(point.value)} r={5} />
        ))}
      </svg>
      <figcaption aria-hidden="true">
        {points.map((point) => (
          <span key={point.month}>
            {upper(month(point.month))}
            <b>{point.value} %</b>
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

/** One competence, open beside the list. */
function Detail({ skill, onClose }: { skill: ProgressSkill; onClose: () => void }) {
  return (
    <>
      <div className={s.detailTop}>
        <SkillMark skill={skill.id} size="md" />
        <h2>{skill.label}</h2>
        <ControlButton variant="icon" size="row" tooltip="Fermer" onClick={onClose}>
          <CloseIcon size={iconSize.md} aria-hidden="true" />
        </ControlButton>
      </div>
      <Curve skill={skill} />
      <p className={s.say}>
        <French
          text={
            skill.id === "speaking"
              ? "L’oral n’est jamais noté : seule votre pratique compte ici."
              : skill.value === null
                ? "Terminez encore une ou deux activités, et votre résultat apparaîtra."
                : skill.themes.length
                  ? "Ce qui revient dans vos erreurs :"
                  : skill.id === "writing"
                    ? "La moyenne de vos textes corrigés : grammaire, vocabulaire et cohérence."
                    : "Aucune erreur en attente."
          }
        />
      </p>
      {skill.themes.length > 0 && (
        <ul className={s.themes}>
          {skill.themes.map((theme) => (
            <li key={theme.id}>
              <SurfaceButton href={`/mes-erreurs?theme=${encodeURIComponent(theme.id)}`} className={s.theme}>
                <span>{theme.label}</span>
                <b>{theme.count}</b>
                <NextIcon size={iconSize.sm} aria-hidden="true" />
              </SurfaceButton>
            </li>
          ))}
        </ul>
      )}
      <ControlLink href={skillHref[skill.id]} size="comfortable" icon={<PlayIcon size={iconSize.md} aria-hidden="true" />}>
        Pratiquer {inSentence[skill.id]}
      </ControlLink>
    </>
  );
}

function Now({ skills, now }: { skills: ProgressSkill[]; now: Date }) {
  const focus = weakest(skills) as ProgressSkill | null;
  const aside = leftAside(skills, now, focus?.id);
  const theme = focus?.themes[0];
  return (
    <>
      <span className={t.label}>À travailler maintenant</span>
      {focus ? (
        <>
          <p className={s.advice}>
            <French text={`${upper(inSentence[focus.id])} vous freine${focus.trend === "down" ? ", et recule ce mois-ci" : ""}.`} />
          </p>
          {theme && (
            <p className={s.say}>
              <French text={`« ${theme.label} » revient dans ${many(theme.count, "erreur")}.`} />
            </p>
          )}
          <ControlLink href={theme ? `/mes-erreurs?theme=${encodeURIComponent(theme.id)}` : skillHref[focus.id]} size="comfortable" variant="primary" icon={<PlayIcon size={iconSize.md} aria-hidden="true" />}>
            {theme ? "Revoir ces erreurs" : `Pratiquer ${inSentence[focus.id]}`}
          </ControlLink>
        </>
      ) : (
        <p className={s.advice}>
          <French text={skills.some((item) => item.value !== null) ? "Rien ne vous freine en ce moment. Continuez comme ça." : "Terminez quelques activités : vos résultats et un conseil apparaîtront ici."} />
        </p>
      )}
      {aside && skills.some((item) => item.lastKey) && (
        <SurfaceButton href={skillHref[aside.id]} className={s.aside} style={{ "--screen-tint": skillColors[aside.id] } as CSSProperties}>
          <SkillMark skill={aside.id} size="sm" />
          <span>
            <b>Ensuite : {inSentence[aside.id]}</b>
            <small>{aside.lastKey ? `Pas pratiqué depuis le ${day(aside.lastKey)}` : "Pas encore commencé ces derniers mois"}</small>
          </span>
          <NextIcon size={iconSize.md} aria-hidden="true" />
        </SurfaceButton>
      )}
    </>
  );
}

/**
 * « Mes progrès » (rebuilt 22 Dec 2026, « the road to B2 »): am I on time, am I getting better, what
 * should I work on. A competence opens beside the list, so the page stays one screen.
 */
export default function ProgressPage({ data }: { data: ProgressSummary }) {
  const [open, setOpen] = useState<SkillId | null>(null);
  const chosen = data.skills.find((item) => item.id === open);
  return (
    <div className={s.page} data-page="progress">
      <PageWash style={{ opacity: 0.4 }} />
      <h1 className={t.pageTitle}>
        <French text="Mes progrès" />
      </h1>
      <RoadCard road={data.road} />
      <div className={s.two}>
        <section className={`${s.card} motion-enter`} aria-label="Vos compétences">
          <div className={s.skillsHead}>
            <h2 className={t.panelTitle}>
              <French text="Vos compétences" />
            </h2>
            <span className={t.meta}>Bonnes réponses, 30 derniers jours</span>
          </div>
          <ul className={s.skills}>
            {data.skills.map((skill) => {
              const Trend = skill.trend && TREND[skill.trend];
              return (
                <li key={skill.id} style={{ "--screen-tint": skillColors[skill.id] } as CSSProperties}>
                  <SurfaceButton className={s.skill} aria-pressed={open === skill.id} data-skill-row={skill.id} onClick={() => setOpen(open === skill.id ? null : skill.id)}>
                    <SkillMark skill={skill.id} size="md" />
                    <span className={s.name}>
                      <b>{skill.label}</b>
                      <small>{verdict(skill)}</small>
                    </span>
                    {Trend && (
                      <span className={s.trend} data-trend={skill.trend}>
                        <Trend size={iconSize.md} aria-hidden="true" />
                      </span>
                    )}
                    <span className={s.value}>{skill.value === null ? "–" : `${skill.value} %`}</span>
                  </SurfaceButton>
                </li>
              );
            })}
          </ul>
        </section>
        <section key={open ?? "now"} className={`${s.card} ${s.side} motion-fade-in`} aria-label={chosen ? chosen.label : "À travailler maintenant"} style={{ "--screen-tint": skillColors[chosen?.id ?? (weakest(data.skills)?.id ?? "vocabulary")] } as CSSProperties}>
          {chosen ? <Detail skill={chosen} onClose={() => setOpen(null)} /> : <Now skills={data.skills} now={new Date(data.now)} />}
        </section>
      </div>
    </div>
  );
}
