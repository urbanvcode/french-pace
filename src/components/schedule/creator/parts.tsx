// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { createElement, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
import SkillDrawing from "@/components/ui/SkillDrawing";
import SoundBars from "@/components/ui/SoundBars";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { skillIcons } from "@/components/ui/skill-icons";
import { AddIcon, BackIcon, CloseIcon, ConfirmIcon, CorrectIcon, FlagIcon, LoadingIcon, NextIcon, RemoveIcon, OpenEndedIcon, RefreshIcon, WarningIcon, iconSize, vocabularyThemeIcons } from "@/components/ui/icons";
import { skillColors, skills, type SkillId } from "@/lib/skill-appearance";
import { addDays, dateOrdinal, formatMinutes, weekday } from "@/lib/schedule/planner";
import { LEVELS, TIMES, type Creating, type Goal } from "./use-creator";
import s from "./Creator.module.css";

export const md = { size: iconSize.md, "aria-hidden": true } as const, lg = { size: iconSize.lg, "aria-hidden": true } as const;
const NOW = ["Je connais quelques mots.", "Je me débrouille dans les situations simples.", "Je tiens une conversation.", "Je suis à l’aise, même au travail.", ""], THEN = ["", "Me débrouiller tous les jours.", "Tenir une vraie conversation.", "Être à l’aise, même au travail.", "Saisir et dire les nuances."];
const DAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"], WEEKS = 26;
const SKILLS: SkillId[] = ["listening", "speaking", "reading", "writing", "grammar", "vocabulary"];
/** A subject by the app's own theme, so each has its icon. Its name is what the days are written from. */
const SUBJECTS: [string, string][] = [["work", "Travail"], ["housing", "Logement"], ["relations", "Famille et amis"], ["health", "Santé"], ["food", "Cuisine"], ["travel", "Voyages"], ["culture", "Culture"], ["finance", "Argent"], ["sports", "Sport"], ["nature", "Nature"], ["technology", "Numérique"], ["society", "Société"]];
const LIFE = ["je travaille", "je cherche un emploi", "je prépare mon départ au Canada", "j’ai des enfants"];
export const say = (date: string, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" }) => new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
const n = (order: number) => ({ "--n": order }) as CSSProperties;
const minutesOf = (p: Creating) => Math.round(p.time * 60);

const GOALS: { id: Goal; name: string; line: string; tone: string; picture: ReactNode }[] = [
  { id: "daily", name: "Au quotidien", line: "Sans examen", tone: "var(--skill-speaking)", picture: <><path data-soft d="M36 26h110a18 18 0 0 1 18 18v30a18 18 0 0 1-18 18H70l-20 18V92H36a18 18 0 0 1-18-18V44a18 18 0 0 1 18-18z" /><path d="M150 62h74a16 16 0 0 1 16 16v26a16 16 0 0 1-16 16h-8v16l-18-16h-48a16 16 0 0 1-16-16V78a16 16 0 0 1 16-16z" /></> },
  { id: "tcf", name: "TCF Canada", line: "Quatre épreuves", tone: "var(--flag-1)", picture: <>{[0, 1, 2, 3].map((at) => <rect key={at} data-soft={at % 2 ? true : undefined} x={18 + at * 57} y={at % 2 ? 40 : 24} width={48} height={88} rx={14} />)}</> },
  { id: "tef", name: "TEF Canada", line: "Cinq épreuves", tone: "var(--flag-3)", picture: <><circle data-soft cx={84} cy={76} r={50} /><circle cx={168} cy={76} r={50} /></> },
  { id: "delf", name: "DELF", line: "Un diplôme à vie", tone: "var(--skill-writing)", picture: <><rect data-soft x={46} y={22} width={166} height={100} rx={18} /><circle cx={129} cy={72} r={30} /><path d="M112 92l-8 40 25-14 25 14-8-40z" /></> },
];
export const Goals = ({ p }: { p: Creating }) => (
  <div className={s.goals} role="group" aria-label="Votre but">
    {GOALS.map(({ id, name, line, tone, picture }, at) => (
      <SurfaceButton key={id} aria-pressed={p.goal === id} style={{ "--tone": tone, ...n(at) } as CSSProperties} onClick={() => p.setGoal(id)}>
        <i className={s.tick}><CorrectIcon {...md} /></i>
        <svg viewBox="0 0 258 144" aria-hidden="true">{picture}</svg>
        <b>{name}</b><small>{line}</small>
      </SurfaceButton>
    ))}
  </div>
);
/** One level, one picker: its stairs are only its own. */
function Level({ name, tone, value, from, to, said, onPick }: { name: string; tone: string; value: number; from: number; to: number; said: string[]; onPick: (at: number) => void }) {
  return (
    <section className={s.level} style={{ "--tone": tone } as CSSProperties}>
      <div><h3>{name}</h3><b key={value}>{LEVELS[value]}</b><p>{said[value]}</p></div>
      <div className={s.steps} role="radiogroup" aria-label={name}>
        {LEVELS.map((level, at) => at >= from && at <= to ? <SurfaceButton key={level} role="radio" aria-checked={at === value} aria-label={`${level}. ${said[at]}`} data-under={at < value || undefined} style={n(at - from)} onClick={() => onPick(at)}><i /><span>{level}</span></SurfaceButton> : null)}
      </div>
    </section>
  );
}
export const Levels = ({ p }: { p: Creating }) => (
  <div className={s.levels}>
    <Level name="Aujourd’hui" tone="var(--tint-flag-a)" value={p.from} from={0} to={3} said={NOW} onPick={p.now} />
    <Level name="Mon but" tone="var(--tint-flag-b)" value={p.to} from={1} to={4} said={THEN} onPick={p.aim} />
  </div>
);
/** One press likes a subject, a second leaves it out, a third forgets it. */
export const Subjects = ({ p }: { p: Creating }) => (
  <div className={s.subjects} role="group" aria-label="Vos sujets">
    {SUBJECTS.map(([id, name], at) => { const Icon = vocabularyThemeIcons[id], state = p.subjects[name]; return (
      <SurfaceButton key={id} style={n(at)} data-state={state} aria-label={`${name}, ${state === "yes" ? "j’aime" : state === "no" ? "à éviter" : "pas de préférence"}`} onClick={() => p.subject(name)}><i>{state === "no" ? <CloseIcon {...lg} /> : <Icon {...lg} />}</i><b>{name}</b></SurfaceButton>
    ); })}
  </div>
);
/** Their life, in their words and in large type. */
export const Life = ({ p }: { p: Creating }) => (
  <div className={s.life}>
    <label><span>En ce moment,</span><textarea rows={2} value={p.life} maxLength={600} placeholder="racontez-nous : votre travail, vos projets, ce que vous vivez…" aria-label="Votre vie en ce moment" onChange={(event) => p.setLife(event.target.value)} /></label>
    <p>{LIFE.map((one) => <SurfaceButton key={one} data-used={p.life.includes(one) || undefined} onClick={() => p.setLife(p.life.includes(one) ? p.life.replace(one, "").replace(/^[,\s]+|[,\s]+$/gu, "").replace(/,\s*,/gu, ",") : [p.life.trim(), one].filter(Boolean).join(", "))}>{one}</SurfaceButton>)}</p>
  </div>
);
export const Skill = ({ p }: { p: Creating }) => (
  <div className={s.skills} role="group" aria-label="Une compétence à renforcer">
    {SKILLS.map((id) => { const Icon = skillIcons[id]; return <SurfaceButton key={id} aria-pressed={p.skill === id} style={{ "--tone": skillColors[id] } as CSSProperties} onClick={() => p.setSkill(id)}><i><Icon {...lg} /></i>{skills[id].shortLabel}</SurfaceButton>; })}
  </div>
);
/** The week as circles: full is a study day, its size is its time, half is the day to catch up. */
export function WeekCircles({ p }: { p: Creating }) {
  const total = Math.round(p.time * 60 * (p.days.length - (p.catchUp && p.days.length > 1 ? 0.5 : 0))), real = p.rhythm?.perStudyDay ?? 0, much = !!p.rhythm && p.time * 60 > Math.max(30, real * 1.5), gentle = TIMES.find((hours) => hours * 60 >= Math.max(30, real)) ?? 1, missed = p.origin?.missedWeeks ?? 0;
  return (
    <div className={s.rhythm}>
      <div className={s.time}>
        <ControlButton variant="icon" size="comfortable" tooltip="Moins de temps" disabled={p.time <= 0.5} onClick={() => p.longer(-1)}><RemoveIcon {...lg} /></ControlButton>
        <p><b key={Math.round(p.time * 60)}>{formatMinutes(Math.round(p.time * 60))}</b><span>par jour</span></p>
        <ControlButton variant="icon" size="comfortable" tooltip="Plus de temps" disabled={p.time >= 3.5} onClick={() => p.longer(1)}><AddIcon {...lg} /></ControlButton>
      </div>
      <div className={s.circles} role="group" aria-label="Vos jours" style={{ "--size": 0.52 + Math.min(1, p.time / 3.5) * 0.48 } as CSSProperties}>
        {DAYS.map((name, at) => { const on = p.days.includes(at + 1), half = on && p.catchUp && p.days.length > 1 && p.days.at(-1) === at + 1; return <SurfaceButton key={name} aria-pressed={on} data-half={half || undefined} aria-label={`${name}${half ? ", séance plus courte" : ""}`} onClick={() => p.day(at + 1)}><i /><span><span>{name}</span><abbr>{name.slice(0, 3)}</abbr></span></SurfaceButton>; })}
      </div>
      <div className={s.word} data-part="rhythm">
        {much ? <p>{real ? <>Ces quatre dernières semaines : <b>{formatMinutes(real)}</b> par jour{missed > 0 && <>, et {missed} semaine{missed > 1 ? "s" : ""} sans pratique</>}.</> : <>Rien de validé ces quatre dernières semaines.</>}</p> : <p>Soit <b>{formatMinutes(total)}</b> par semaine{p.rhythm && real > 0 ? ", proche de ce que vous faites déjà" : ""}.</p>}
        {much && gentle < p.time && <SurfaceButton onClick={() => p.pace(gentle)}>Commencer à {formatMinutes(gentle * 60)}</SurfaceButton>}
      </div>
    </div>
  );
}
/** Every day until the goal. Press one to finish that day; the arrows show later months. */
export function Horizon({ p }: { p: Creating }) {
  const monday = addDays(p.today, 1 - weekday(p.today)), [page, setPage] = useState(() => (p.end ? Math.max(0, Math.floor((dateOrdinal(p.end) - dateOrdinal(monday)) / 7 / WEEKS)) : 0));
  const start = addDays(monday, page * WEEKS * 7), last = addDays(start, WEEKS * 7 - 1), beyond = !!p.end && (p.end > last || p.end < start);
  const months = Array.from({ length: WEEKS }, (_, week) => addDays(start, week * 7)).map((date, week, all) => (week === 0 || date.slice(0, 7) !== all[week - 1].slice(0, 7) ? say(date, { month: "short", ...(week === 0 && page ? { year: "2-digit" } : {}) }) : ""));
  const far = p.end ? Math.max(1, dateOrdinal(p.end) - dateOrdinal(monday)) : WEEKS * 7;
  return (
    <div className={s.horizon}>
      <header>
        <h3>Je finis {p.end ? <>le <em key={p.end}>{say(p.end, { day: "numeric", month: "long", ...(p.end.slice(0, 4) !== p.today.slice(0, 4) && dateOrdinal(p.end) - dateOrdinal(p.today) > 200 ? { year: "numeric" } : {}) })}</em></> : <em>quand je veux</em>}</h3>
        <span>
          {(page > 0 || beyond) && <ControlButton variant="icon" size="row" tooltip="Mois précédents" disabled={!page} onClick={() => setPage(page - 1)}><BackIcon {...md} /></ControlButton>}
          <ControlButton variant="icon" size="row" tooltip="Mois suivants" disabled={page >= 5} onClick={() => setPage(page + 1)}><NextIcon {...md} /></ControlButton>
          <SurfaceButton className={s.forever} aria-pressed={!p.end} onClick={p.forever}><i><OpenEndedIcon {...md} /></i>Sans date de fin</SurfaceButton>
        </span>
      </header>
      <div className={s.months} aria-hidden="true">{months.map((name, at) => <span key={at}>{name}</span>)}</div>
      <div className={s.dots} role="group" aria-label="Le jour où vous finissez">
        {Array.from({ length: WEEKS * 7 }, (_, at) => addDays(start, at)).map((date) => { const on = p.days.includes(weekday(date)), inside = date >= p.today && (!p.end || date <= p.end); return <SurfaceButton key={date} tabIndex={date === p.end ? 0 : -1} disabled={date <= addDays(p.today, 6)} data-date={date} data-on={(inside && on) || undefined} data-rest={(inside && !on) || undefined} data-end={date === p.end || undefined} style={inside ? ({ "--share": Math.min(1, (dateOrdinal(date) - dateOrdinal(monday)) / far) } as CSSProperties) : undefined} title={say(date, { weekday: "long", day: "numeric", month: "long" })} aria-label={say(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} aria-pressed={date === p.end} onClick={() => p.finish(date)}>{date === p.end && <FlagIcon size={iconSize.sm} aria-hidden="true" />}</SurfaceButton>; })}
      </div>
    </div>
  );
}
/** A date the pace can't reach, or a week nothing fits in: said plainly, with the way out. */
export function Limits({ p }: { p: Creating }) {
  if (p.problem) return <p className={s.limit} role="alert" data-part="problem"><WarningIcon {...md} /><span>{p.problem}</span></p>;
  if (!p.plan?.warning) return null;
  return <div className={s.limit} role="status" data-part="problem"><WarningIcon {...md} /><span><b>C’est trop court pour tout faire.</b> {p.plan.warning}</span><ControlButton size="row" icon={<ConfirmIcon {...md} />} onClick={() => p.pace(3.5)}>Adopter une date réaliste</ControlButton></div>;
}
/** Three habits, ticked with the round tick of the activities. */
export const Habits = ({ p }: { p: Creating }) => (
  <div className={s.habits} role="group" aria-label="Vos habitudes">
    {([...(p.counts ? [[p.credit, p.setCredit, `Compter mes ${formatMinutes(p.carried)}`, "On prévoit ce qui reste."] as const] : []), [p.catchUp, p.setCatchUp, "Garder un jour léger", "Pour rattraper la semaine."], [p.slide, p.setSlide, "Ne rien empiler", "Le retard part à la fin."]] as const).map(([on, set, name, line]) => <SurfaceButton key={name} role="switch" aria-checked={on} aria-label={`${name}. ${line}`} onClick={() => set(!on)}><i className={s.tick}><CorrectIcon {...md} /></i><span><b>{name}</b><small>{line}</small></span></SurfaceButton>)}
  </div>
);
/** What is chosen so far, always in sight: small beside the steps, and the whole programme at a glance once it has the screen. */
export function Recap({ p, wide, onOpen }: { p: Creating; wide: boolean; onOpen: (step: number) => void }) {
  const goal = GOALS.find(({ id }) => id === p.goal)!, liked = SUBJECTS.filter(([, name]) => p.subjects[name] === "yes"), left = SUBJECTS.filter(([, name]) => p.subjects[name] === "no");
  const weeks = p.end ? Math.max(1, Math.ceil((dateOrdinal(p.end) - dateOrdinal(p.today)) / 7)) : 0, bars = Math.min(weeks || 8, 30), life = p.life.trim(), minutes = minutesOf(p);
  const pairs: [SkillId, SkillId][] = [["listening", "speaking"], ["reading", "writing"]], was = (old: string | undefined, now: string) => p.again && !!old && old !== now && <s>{old}</s>, before = p.origin;
  const said = (date: string) => say(date, { day: "numeric", month: "long" }), daily = (count: number) => (count === 7 ? "tous les jours" : `${count} jour${count > 1 ? "s" : ""} par semaine`);
  return (
    <div className={s.recap} data-wide={wide || undefined} data-part={p.again ? "plan-compare" : "plan-recap"}>
      <SurfaceButton className={s.promise} onClick={() => onOpen(0)} aria-label="Changer le but et les niveaux">
        <small>{goal.name}</small>
        <strong><span key={p.left}>{p.left}</span><NextIcon size={iconSize.lg} aria-hidden="true" /><em key={p.right}>{p.right}</em></strong>
        <b>{p.end ? <>{was(before && (before.planMode === "open" ? "sans date" : said(before.endDate)), said(p.end))}<span key={p.end}>{wide ? `le ${say(p.end, { weekday: "long", day: "numeric", month: "long" })}` : `le ${said(p.end)}`}</span></> : <span>sans date de fin</span>}</b>
        <span className={s.weeks} aria-hidden="true">{Array.from({ length: bars }, (_, at) => <i key={at} style={{ "--share": at / Math.max(1, bars - 1) } as CSSProperties} />)}</span>
        <small>{p.end ? `${weeks} semaine${weeks > 1 ? "s" : ""}, ${p.plan?.totalHours ?? 0} h de français${p.credited ? ` après vos ${formatMinutes(p.carried)}` : ""}` : "De nouvelles semaines arrivent tant que vous pratiquez"}</small>
      </SurfaceButton>
      <SurfaceButton className={s.typical} onClick={() => onOpen(2)} aria-label="Changer le rythme">
        <span className={s.often}><b>{was(before && formatMinutes(Math.round(before.hoursPerDay * 60)), formatMinutes(minutes))}<span key={minutes}>{formatMinutes(minutes)}</span></b><small>{was(before && daily(before.selectedWeekdays.length), daily(p.days.length))}{daily(p.days.length)}</small></span>
        <ol aria-label="Une semaine type">{DAYS.map((name, at) => { const place = p.days.indexOf(at + 1), light = p.catchUp && p.days.length > 1 && place === p.days.length - 1; return (
          <li key={name} data-off={place < 0 || undefined} data-light={light || undefined}><i className={s.dot} /><small>{name.slice(0, wide ? 3 : 1)}</small>{wide && (place < 0 ? <u>repos</u> : <span>{pairs[place % 2].map((id) => <i key={id} style={{ "--tone": skillColors[id] } as CSSProperties}>{createElement(skillIcons[id], md)}</i>)}</span>)}</li>
        ); })}</ol>
      </SurfaceButton>
      <SurfaceButton className={s.about} onClick={() => onOpen(1)} aria-label="Changer ce que vous avez dit de vous">
        <small>{life || liked.length || p.skill ? "On parlera de vous" : "Vous"}</small>
        <b>{life ? `« ${life[0].toLocaleUpperCase("fr")}${life.slice(1, 120)}${life.length > 120 ? "…" : ""} »` : liked.length ? "Des histoires sur ce que vous aimez" : "Des histoires de tous les jours"}</b>
        {(liked.length > 0 || p.skill) && <span className={s.likes}>{liked.slice(0, 6).map(([id, name]) => { const Icon = vocabularyThemeIcons[id]; return <i key={id} title={name}><Icon {...md} /></i>; })}{p.skill && <i title={skills[p.skill].shortLabel} style={{ "--tone": skillColors[p.skill] } as CSSProperties}>{createElement(skillIcons[p.skill], md)}</i>}</span>}
        {left.length > 0 && <small>Sans {left.map(([, name]) => name.toLocaleLowerCase("fr")).join(", ")}</small>}
      </SurfaceButton>
    </div>
  );
}
/** How long it has been going, so a slow answer never looks stuck. */
function Clock({ since }: { since?: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const seconds = since ? Math.max(0, Math.round((now - since) / 1000)) : 0;
  return <b data-part="clock">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</b>;
}
export function Writing({ p }: { p: Creating }) {
  const first = Array.from({ length: 21 }, (_, at) => addDays(p.today, at)).filter((date) => p.days.includes(weekday(date))).slice(0, 7);
  return (
    <div className={s.blank}>
      <div aria-hidden="true">{first.map((date, at) => <i key={date} style={n(at)}><b>{say(date, { day: "numeric" })}</b><span /><span /></i>)}</div>
      <p role="status"><SoundBars /> Vos deux premières semaines s’écrivent, trois à cinq minutes. <Clock since={p.since} /></p>
    </div>
  );
}
/** Seven cards; the open one tells its day, and another story can take its place. */
export function Week({ p }: { p: Creating }) {
  const [at, setAt] = useState(0), day = p.week[Math.min(at, p.week.length - 1)];
  if (!day) return null;
  const skill = (one: (typeof p.week)[number]): SkillId => one.output?.skill ?? one.input?.skill ?? "vocabulary", lines = [day.input && [day.input.skill === "reading" ? "Lire" : "Écouter", day.input.title], day.words.length > 0 && ["Apprendre", day.words.join(", ")], day.output && [day.output.skill === "writing" ? "Écrire" : "Parler", day.output.title]].filter(Boolean) as [string, string][];
  return (
    <div className={s.week} data-part="first-week">
      <ol aria-label="Votre première semaine">{p.week.map((one, index) => <li key={one.date} style={{ "--tone": skillColors[skill(one)], ...n(index) } as CSSProperties}><SurfaceButton aria-current={index === at ? "true" : undefined} onClick={() => setAt(index)}><span>{say(one.date, { weekday: "short" })} <b>{say(one.date, { day: "numeric" })}</b></span><SkillDrawing skill={skill(one)} /><em>{one.topic}</em></SurfaceButton></li>)}</ol>
      <article key={`${day.date}${day.topic}`} style={{ "--tone": skillColors[skill(day)] } as CSSProperties}>
        <div><small>{say(day.date, { weekday: "long", day: "numeric", month: "long" })}</small><h3>{day.topic}</h3><p>{day.situation}</p><ControlButton size="row" icon={p.busy === day.date ? <LoadingIcon size={iconSize.md} className="motion-turn" aria-hidden="true" /> : <RefreshIcon {...md} />} disabled={!!p.busy} onClick={() => void p.change(day.date)}>{p.busy === day.date ? "Une autre histoire s’écrit…" : "Une autre histoire"}</ControlButton></div>
        <ul>{lines.map(([verb, line]) => <li key={verb}><b>{verb}</b> {line}</li>)}</ul>
      </article>
    </div>
  );
}
