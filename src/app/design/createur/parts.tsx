// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { createElement, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
import SkillDrawing from "@/components/ui/SkillDrawing";
import SoundBars from "@/components/ui/SoundBars";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { skillIcons } from "@/components/ui/skill-icons";
import { AddIcon, CloseIcon, CorrectIcon, FlagIcon, NextIcon, RemoveIcon, OpenEndedIcon, RefreshIcon, iconSize, vocabularyThemeIcons } from "@/components/ui/icons";
import { skillColors, skills, type SkillId } from "@/lib/skill-appearance";
import { addDays, dateOrdinal, formatMinutes, localDate, plannerPreview, weekday, type PlanMode } from "@/lib/schedule/planner";
import { LIFE, OTHERS, SUBJECTS, WEEK, type Day } from "./data";
import s from "./page.module.css";

export const md = { size: iconSize.md, "aria-hidden": true } as const, lg = { size: iconSize.lg, "aria-hidden": true } as const;
const LEVELS = ["A1", "A2", "B1", "B2", "C1"];
const NOW = ["Je connais quelques mots.", "Je me débrouille dans les situations simples.", "Je tiens une conversation.", "Je suis à l’aise, même au travail.", ""], THEN = ["", "Me débrouiller tous les jours.", "Tenir une vraie conversation.", "Être à l’aise, même au travail.", "Saisir et dire les nuances."];
const DAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const TIMES = [0.5, 1, 1.5, 2, 2.5, 3, 3.5], WEEKS = 26;
const SKILLS: SkillId[] = ["listening", "speaking", "reading", "writing", "grammar", "vocabulary"];
/** What the learner has already done, and their real pace lately. */
export const DONE = 84 * 60 + 10;
const REAL = 63;
export const say = (date: string, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" }) => new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
const n = (order: number) => ({ "--n": order }) as CSSProperties;

/** The programme they have now, for « Recalculer ». */
const BEFORE = { end: "2027-02-09", hours: 3.5, days: 7 };

export function usePlan(again: boolean) {
  const today = localDate();
  const [goal, setGoal] = useState("tcf"), [from, setFrom] = useState(2), [to, setTo] = useState(3), [skill, setSkill] = useState<SkillId | null>(null);
  const [subjects, setSubjects] = useState<Record<string, "yes" | "no">>({}), [life, setLife] = useState("");
  const [days, setDays] = useState([1, 2, 3, 4, 5, 6, 7]), [mode, setMode] = useState<PlanMode>("pace"), [hours, setHours] = useState(3.5), [deadline, setDeadline] = useState(addDays(today, 60));
  const [credit, setCredit] = useState(true), [catchUp, setCatchUp] = useState(true), [slide, setSlide] = useState(true);
  const [week, setWeek] = useState<Day[]>(WEEK), [written, setWritten] = useState<"no" | "writing" | "yes">("no");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const plan = useMemo(() => {
    try { return plannerPreview({ currentLevel: LEVELS[from], targetLevel: LEVELS[to], planMode: mode, hoursPerDay: hours, startDate: today, endDate: mode === "goal" ? deadline : undefined, selectedWeekdays: days, creditedMinutes: again && credit ? DONE : 0, catchUp }); } catch { return null; }
  }, [from, to, mode, hours, deadline, days, credit, catchUp, today, again]);
  const time = mode === "goal" ? (plan?.requiredHoursPerDay ?? hours) : hours;
  return {
    again, today, goal, setGoal, from, to, skill, setSkill: (id: SkillId) => setSkill(skill === id ? null : id), subjects, life, setLife, days, mode, credit, setCredit, catchUp, setCatchUp, slide, setSlide, week, written, plan, time,
    left: LEVELS[from], right: LEVELS[to],
    // Two answers, two pickers: today's level never guesses at the goal; it only pushes it when it catches up with it.
    now: (at: number) => { setFrom(at); if (to <= at) setTo(at + 1); }, aim: (at: number) => { setTo(at); if (from >= at) setFrom(at - 1); },
    subject: (id: string) => setSubjects((now) => { const next = { ...now }; if (!next[id]) next[id] = "yes"; else if (next[id] === "yes") next[id] = "no"; else delete next[id]; return next; }),
    day: (one: number) => setDays(days.includes(one) ? (days.length > 1 ? days.filter((day) => day !== one) : days) : [...days, one].sort()),
    // One end date, always: it follows the time, or the time follows it.
    end: mode === "open" ? null : mode === "goal" ? deadline : plan?.actualEndDate ?? null,
    longer: (by: number) => { const nearest = TIMES.reduce((best, one) => (Math.abs(one - time) < Math.abs(best - time) ? one : best)), next = TIMES[Math.max(0, Math.min(TIMES.length - 1, TIMES.indexOf(nearest) + by))]; setHours(next); if (mode === "goal") setMode("pace"); },
    finish: (date: string) => { setDeadline(date); setMode("goal"); }, forever: () => { if (mode === "open") setMode("pace"); else { setHours(Math.max(0.5, Math.min(3.5, Math.round(time * 2) / 2))); setMode("open"); } },
    first: Array.from({ length: 21 }, (_, at) => addDays(today, at)).filter((date) => days.includes(weekday(date))).slice(0, 7),
    write: () => { setWritten("writing"); timer.current = setTimeout(() => setWritten("yes"), 3200); }, stop: () => { clearTimeout(timer.current); setWritten("no"); },
    change: (at: number) => setWeek((now) => now.map((day, one) => (one === at ? OTHERS.find((other) => !now.includes(other)) ?? WEEK[at] : day))),
  };
}
export type Plan = ReturnType<typeof usePlan>;

const GOALS: { id: string; name: string; line: string; tone: string; picture: ReactNode }[] = [
  { id: "daily", name: "Au quotidien", line: "Sans examen", tone: "var(--skill-speaking)", picture: <><path data-soft d="M36 26h110a18 18 0 0 1 18 18v30a18 18 0 0 1-18 18H70l-20 18V92H36a18 18 0 0 1-18-18V44a18 18 0 0 1 18-18z" /><path d="M150 62h74a16 16 0 0 1 16 16v26a16 16 0 0 1-16 16h-8v16l-18-16h-48a16 16 0 0 1-16-16V78a16 16 0 0 1 16-16z" /></> },
  { id: "tcf", name: "TCF Canada", line: "Quatre épreuves", tone: "var(--flag-1)", picture: <>{[0, 1, 2, 3].map((at) => <rect key={at} data-soft={at % 2 ? true : undefined} x={18 + at * 57} y={at % 2 ? 40 : 24} width={48} height={88} rx={14} />)}</> },
  { id: "tef", name: "TEF Canada", line: "Cinq épreuves", tone: "var(--flag-3)", picture: <><circle data-soft cx={84} cy={76} r={50} /><circle cx={168} cy={76} r={50} /></> },
  { id: "delf", name: "DELF", line: "Un diplôme à vie", tone: "var(--skill-writing)", picture: <><rect data-soft x={46} y={22} width={166} height={100} rx={18} /><circle cx={129} cy={72} r={30} /><path d="M112 92l-8 40 25-14 25 14-8-40z" /></> },
];
export const Goal = ({ p }: { p: Plan }) => (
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
export const Levels = ({ p }: { p: Plan }) => (
  <div className={s.levels}>
    <Level name="Aujourd’hui" tone="var(--tint-flag-a)" value={p.from} from={0} to={3} said={NOW} onPick={p.now} />
    <Level name="Mon but" tone="var(--tint-flag-b)" value={p.to} from={1} to={4} said={THEN} onPick={p.aim} />
  </div>
);
/** One press likes a subject, a second leaves it out, a third forgets it. */
export const Subjects = ({ p }: { p: Plan }) => (
  <div className={s.subjects} role="group" aria-label="Vos sujets">
    {SUBJECTS.map(([id, name], at) => { const Icon = vocabularyThemeIcons[id], state = p.subjects[id]; return (
      <SurfaceButton key={id} style={n(at)} data-state={state} aria-label={`${name}, ${state === "yes" ? "j’aime" : state === "no" ? "à éviter" : "pas de préférence"}`} onClick={() => p.subject(id)}><i>{state === "no" ? <CloseIcon {...lg} /> : <Icon {...lg} />}</i><b>{name}</b></SurfaceButton>
    ); })}
  </div>
);
/** Their life, in their words and in large type. */
export const Life = ({ p }: { p: Plan }) => (
  <div className={s.life}>
    <label><span>En ce moment,</span><textarea rows={2} value={p.life} maxLength={400} placeholder="racontez-nous : votre travail, vos projets, ce que vous vivez…" aria-label="Votre vie en ce moment" onChange={(event) => p.setLife(event.target.value)} /></label>
    <p>{LIFE.map((one) => <SurfaceButton key={one} data-used={p.life.includes(one) || undefined} onClick={() => p.setLife(p.life.includes(one) ? p.life.replace(one, "").replace(/^[,\s]+|[,\s]+$/gu, "").replace(/,\s*,/gu, ",") : [p.life.trim(), one].filter(Boolean).join(", "))}>{one}</SurfaceButton>)}</p>
  </div>
);
export const Skill = ({ p }: { p: Plan }) => (
  <div className={s.skills} role="group" aria-label="Une compétence à renforcer">
    {SKILLS.map((id) => { const Icon = skillIcons[id]; return <SurfaceButton key={id} aria-pressed={p.skill === id} style={{ "--tone": skillColors[id] } as CSSProperties} onClick={() => p.setSkill(id)}><i><Icon {...lg} /></i>{skills[id].shortLabel}</SurfaceButton>; })}
  </div>
);
/** The week as circles: full is a study day, its size is its time, half is the day to catch up. */
export function WeekCircles({ p }: { p: Plan }) {
  const total = Math.round(p.time * 60 * (p.days.length - (p.catchUp && p.days.length > 1 ? 0.5 : 0))), much = p.time * 60 > REAL * 1.6;
  return (
    <div className={s.rhythm}>
      <div className={s.time}>
        <ControlButton variant="icon" size="comfortable" tooltip="Moins de temps" disabled={p.time <= 0.5} onClick={() => p.longer(-1)}><RemoveIcon {...lg} /></ControlButton>
        <p><b key={Math.round(p.time * 60)}>{formatMinutes(Math.round(p.time * 60))}</b><span>par jour</span></p>
        <ControlButton variant="icon" size="comfortable" tooltip="Plus de temps" disabled={p.time >= 3.5} onClick={() => p.longer(1)}><AddIcon {...lg} /></ControlButton>
      </div>
      <div className={s.circles} role="group" aria-label="Vos jours" style={{ "--size": 0.52 + (p.time / 3.5) * 0.48 } as CSSProperties}>
        {DAYS.map((name, at) => { const on = p.days.includes(at + 1), half = on && p.catchUp && p.days.length > 1 && p.days.at(-1) === at + 1; return <SurfaceButton key={name} aria-pressed={on} data-half={half || undefined} aria-label={`${name}${half ? ", séance plus courte" : ""}`} onClick={() => p.day(at + 1)}><i /><span><span>{name}</span><abbr>{name.slice(0, 3)}</abbr></span></SurfaceButton>; })}
      </div>
      <p className={s.word}>{much && p.again ? <>Dernièrement, vous étiez à <b>{formatMinutes(REAL)}</b> par jour.</> : <>Soit <b>{formatMinutes(total)}</b> par semaine.</>}</p>
    </div>
  );
}
/** Every day until the goal. Press one to finish that day. */
export function Horizon({ p }: { p: Plan }) {
  const start = addDays(p.today, 1 - weekday(p.today)), last = addDays(start, WEEKS * 7 - 1);
  const months = Array.from({ length: WEEKS }, (_, week) => addDays(start, week * 7)).map((date, week, all) => (week === 0 || date.slice(0, 7) !== all[week - 1].slice(0, 7) ? say(date, { month: "short" }) : ""));
  return (
    <div className={s.horizon}>
      <h3>Je finis {p.end ? <>le <em key={p.end}>{say(p.end)}</em></> : <em>quand je veux</em>}</h3>
      <div className={s.months} aria-hidden="true">{months.map((name, at) => <span key={at}>{name}</span>)}</div>
      <div className={s.dots} role="group" aria-label="Le jour où vous finissez">
        {Array.from({ length: WEEKS * 7 }, (_, at) => addDays(start, at)).map((date, at) => { const on = p.days.includes(weekday(date)), inside = date >= p.today && (!p.end || date <= p.end); return <SurfaceButton key={date} tabIndex={date === p.end ? 0 : -1} disabled={date <= addDays(p.today, 6)} data-on={(inside && on) || undefined} data-rest={(inside && !on) || undefined} data-end={date === p.end || undefined} style={{ "--share": Math.floor(at / 7) / WEEKS } as CSSProperties} title={say(date, { weekday: "long", day: "numeric", month: "long" })} aria-label={say(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} onClick={() => p.finish(date)}>{date === p.end && <FlagIcon size={iconSize.sm} aria-hidden="true" />}</SurfaceButton>; })}
      </div>
      <SurfaceButton className={s.forever} aria-pressed={!p.end} onClick={p.forever}><i><OpenEndedIcon {...md} /></i>{p.end ? (p.end > last ? `Plus loin : ${say(p.end, { month: "long", year: "numeric" })}` : "Sans date de fin") : "Sans date de fin"}</SurfaceButton>
    </div>
  );
}
/** Three habits, ticked with the round tick of the activities. */
export const Habits = ({ p }: { p: Plan }) => (
  <div className={s.habits} role="group" aria-label="Vos habitudes">
    {([...(p.again ? [[p.credit, p.setCredit, `Compter mes ${formatMinutes(DONE)}`, "On prévoit ce qui reste."] as const] : []), [p.catchUp, p.setCatchUp, "Garder un jour léger", "Pour rattraper la semaine."], [p.slide, p.setSlide, "Ne rien empiler", "Le retard part à la fin."]] as const).map(([on, set, name, line]) => <SurfaceButton key={name} aria-pressed={on} onClick={() => set(!on)}><i className={s.tick}><CorrectIcon {...md} /></i><span><b>{name}</b><small>{line}</small></span></SurfaceButton>)}
  </div>
);
/** What is chosen so far, always in sight: small beside the steps, and the whole programme at a glance once it has the screen. */
export function Recap({ p, wide, onOpen }: { p: Plan; wide: boolean; onOpen: (step: number) => void }) {
  const goal = GOALS.find(({ id }) => id === p.goal)!, liked = SUBJECTS.filter(([id]) => p.subjects[id] === "yes"), left = SUBJECTS.filter(([id]) => p.subjects[id] === "no");
  const weeks = p.end ? Math.max(1, Math.ceil((dateOrdinal(p.end) - dateOrdinal(p.today)) / 7)) : 0, bars = Math.min(weeks || 8, 30), life = p.life.trim(), minutes = Math.round(p.time * 60);
  const pairs: [SkillId, SkillId][] = [["listening", "speaking"], ["reading", "writing"]], was = (old: string, now: string) => p.again && old !== now && <s>{old}</s>;
  const said = (date: string) => say(date, { day: "numeric", month: "long" }), daily = (count: number) => (count === 7 ? "tous les jours" : `${count} jour${count > 1 ? "s" : ""} par semaine`);
  return (
    <div className={s.recap} data-wide={wide || undefined}>
      <SurfaceButton className={s.promise} onClick={() => onOpen(0)} aria-label="Changer le but et les niveaux">
        <small>{goal.name}</small>
        <strong><span key={p.left}>{p.left}</span><NextIcon size={iconSize.lg} aria-hidden="true" /><em key={p.right}>{p.right}</em></strong>
        <b>{p.end ? <>{was(said(BEFORE.end), said(p.end))}<span key={p.end}>{wide ? `le ${say(p.end, { weekday: "long", day: "numeric", month: "long" })}` : `le ${said(p.end)}`}</span></> : <span>sans date de fin</span>}</b>
        <span className={s.weeks} aria-hidden="true">{Array.from({ length: bars }, (_, at) => <i key={at} style={{ "--share": at / Math.max(1, bars - 1) } as CSSProperties} />)}</span>
        <small>{p.end ? `${weeks} semaine${weeks > 1 ? "s" : ""}, ${p.plan?.totalHours ?? 0} h de français${p.again && p.credit ? ` après vos ${formatMinutes(DONE)}` : ""}` : "De nouvelles semaines arrivent tant que vous pratiquez"}</small>
      </SurfaceButton>
      <SurfaceButton className={s.typical} onClick={() => onOpen(2)} aria-label="Changer le rythme">
        <span className={s.often}><b>{was(formatMinutes(BEFORE.hours * 60), formatMinutes(minutes))}<span key={minutes}>{formatMinutes(minutes)}</span></b><small>{was(daily(BEFORE.days), daily(p.days.length))}{daily(p.days.length)}</small></span>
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
/** Seven cards; the open one tells its day. */
export function Week({ p }: { p: Plan }) {
  const [at, setAt] = useState(0), day = p.week[at];
  if (p.written !== "yes") return (
    <div className={s.blank}>
      <div aria-hidden="true">{p.first.map((date, one) => <i key={date} style={n(one)}><b>{say(date, { day: "numeric" })}</b><span /><span /></i>)}</div>
      <p role="status"><SoundBars /> Environ deux minutes. Vous pouvez faire autre chose, on vous prévient.</p>
    </div>
  );
  return (
    <div className={s.week}>
      <ol>{p.first.map((date, one) => <li key={date} style={{ "--tone": skillColors[p.week[one].output], ...n(one) } as CSSProperties}><SurfaceButton aria-current={one === at ? "true" : undefined} onClick={() => setAt(one)}><span>{say(date, { weekday: "short" })} <b>{say(date, { day: "numeric" })}</b></span><SkillDrawing skill={p.week[one].output} /><em>{p.week[one].topic}</em></SurfaceButton></li>)}</ol>
      <article key={day.topic} style={{ "--tone": skillColors[day.output] } as CSSProperties}>
        <div><small>{say(p.first[at], { weekday: "long", day: "numeric", month: "long" })}</small><h3>{day.topic}</h3><p>{day.scene}</p><ControlButton size="row" icon={<RefreshIcon {...md} />} onClick={() => p.change(at)}>Une autre histoire</ControlButton></div>
        <ul>{[day.hear, `Vos mots : ${day.words.join(", ")}`, day.make].map((line, one) => <li key={line}><b>{[day.input === "reading" ? "Lire" : "Écouter", "Apprendre", day.output === "writing" ? "Écrire" : "Parler"][one]}</b> {line}</li>)}</ul>
      </article>
    </div>
  );
}
