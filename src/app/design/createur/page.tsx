// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
import PageWash from "@/components/ui/PageWash";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { BackIcon, ConfirmIcon, CorrectIcon, FlagIcon, NextIcon, PlannerIcon, ProfileIcon, DurationIcon, iconSize } from "@/components/ui/icons";
import { formatMinutes } from "@/lib/schedule/planner";
import { Goal, Habits, Horizon, Life, Skill, Stairs, Subjects, Week, WeekCircles, lg, md, say, usePlan, type Plan } from "./parts";
import s from "./page.module.css";

/* A sample, not the app: the plan creator, drawn from the latest screens. Dates and hours are really calculated; nothing is saved. */

const STEPS: { name: string; Icon: typeof FlagIcon; title: (p: Plan) => ReactNode; line: string; body: (p: Plan) => ReactNode }[] = [
  { name: "Votre but", Icon: FlagIcon, title: () => "Où allez-vous ?", line: "Touchez une carte, puis une marche.", body: (p) => <><Goal p={p} /><Card><Stairs p={p} /></Card></> },
  { name: "Vous", Icon: ProfileIcon, title: () => "Et vous, dans tout ça ?", line: "Vos journées parleront de ce que vous vivez.", body: (p) => <><Card><Life p={p} /></Card><Card title="Vos sujets" line="Une fois, vous aimez. Deux fois, on évite."><Subjects p={p} /></Card><Card title="Un coup de pouce" line="Une compétence qui revient plus souvent, si vous voulez."><Skill p={p} /></Card></> },
  { name: "Votre rythme", Icon: DurationIcon, title: (p) => (p.end ? <>{p.right} le <em key={p.end}>{say(p.end)}</em></> : <>{p.right}, <em>à votre rythme</em></>), line: "Changez le temps et la date bouge. Touchez un jour et le temps s’adapte.", body: (p) => <><Card><WeekCircles p={p} /></Card><Card><Horizon p={p} /></Card><Card><Habits p={p} /></Card></> },
  { name: "Première semaine", Icon: PlannerIcon, title: (p) => (p.written === "yes" ? "Voilà votre semaine." : "Votre première semaine"), line: "Rien n’est décidé tant que vous ne la gardez pas.", body: (p) => <Week p={p} /> },
];
function Card({ title, line, children }: { title?: string; line?: string; children: ReactNode }) {
  return <section className={s.card}>{title && <header><h3>{title}</h3><p>{line}</p></header>}{children}</section>;
}

/** Version 1: one scene at a time. */
function Scenes({ p, onDone }: { p: Plan; onDone: () => void }) {
  const [step, setStep] = useState(0), [far, setFar] = useState(0), heading = useRef<HTMLHeadingElement>(null), { title, line, body } = STEPS[step];
  const go = (next: number) => { setStep(next); setFar(Math.max(far, next)); window.scrollTo({ top: 0, behavior: "smooth" }); requestAnimationFrame(() => heading.current?.focus({ preventScroll: true })); };
  return (
    <>
      <ol className={s.path} aria-label="Étapes" style={{ "--at": step } as CSSProperties}>{STEPS.map(({ name, Icon }, at) => <li key={name} data-done={at < step || undefined}><SurfaceButton disabled={at > far + 1} aria-current={at === step ? "step" : undefined} onClick={() => go(at)}><i>{at < step ? <CorrectIcon {...lg} /> : <Icon {...lg} />}</i><span>{name}</span></SurfaceButton></li>)}</ol>
      <div className={s.scene} key={step}>
        <header className={s.title}><h1 ref={heading} tabIndex={-1}>{title(p)}</h1><p>{line}</p></header>
        {body(p)}
      </div>
      <Foot p={p} back={step ? () => go(step - 1) : undefined}>{step < 3 ? <ControlButton variant="primary" size="comfortable" icon={<NextIcon {...md} />} onClick={() => go(step + 1)}>{STEPS[step + 1].name}</ControlButton> : <Keep p={p} onDone={onDone} />}</Foot>
    </>
  );
}
/** Version 2: the whole programme on one page, the date above everything. */
function Whole({ p, onDone }: { p: Plan; onDone: () => void }) {
  return (
    <div className={s.scene}>
      <header className={s.title} data-large><h1>{STEPS[2].title(p)}</h1><p>{formatMinutes(Math.round(p.time * 60))} par jour, {p.days.length === 7 ? "tous les jours" : `${p.days.length} jour${p.days.length > 1 ? "s" : ""} par semaine`}. Changez ce que vous voulez, la date suit.</p></header>
      <Card><Horizon p={p} /></Card>
      <div className={s.pair}><Card><Stairs p={p} /></Card><Card><WeekCircles p={p} /></Card></div>
      <Goal p={p} />
      <Card><Life p={p} /><Subjects p={p} /></Card>
      <div className={s.pair}><Card title="Un coup de pouce" line="Une compétence qui revient plus souvent."><Skill p={p} /></Card><Card><Habits p={p} /></Card></div>
      <header className={s.title}><h2>Votre première semaine</h2></header>
      <Week p={p} />
      <Foot p={p}><Keep p={p} onDone={onDone} /></Foot>
    </div>
  );
}
const Keep = ({ p, onDone }: { p: Plan; onDone: () => void }) => <ControlButton variant="primary" size="comfortable" icon={<ConfirmIcon {...md} />} disabled={p.written !== "yes"} onClick={onDone}>Garder ce parcours</ControlButton>;
const Foot = ({ p, back, children }: { p: Plan; back?: () => void; children: ReactNode }) => (
  <footer className={s.foot}>
    {back && <ControlButton variant="icon" size="comfortable" tooltip="Retour" onClick={back}><BackIcon {...lg} /></ControlButton>}
    <p><b>{p.left}</b> vers <b>{p.right}</b><span>{p.end ? say(p.end, { day: "numeric", month: "long", year: "numeric" }) : "sans date de fin"}</span><span>{formatMinutes(Math.round(p.time * 60))} par jour</span></p>
    {children}
  </footer>
);

export default function CreatorSample() {
  const p = usePlan(), [look, setLook] = useState<1 | 2>(1), [done, setDone] = useState(false);
  const View = look === 1 ? Scenes : Whole;
  return (
    <main className={s.page}>
      <PageWash />
      <nav className={s.looks} aria-label="Versions de l’exemple">{([[1, "Pas à pas"], [2, "Tout sur une page"]] as const).map(([id, name]) => <SurfaceButton key={id} aria-current={look === id ? "true" : undefined} onClick={() => { setLook(id); setDone(false); }}>{name}</SurfaceButton>)}</nav>
      {done ? <section className={`${s.card} ${s.done}`} role="status"><i><ConfirmIcon size={iconSize.xl} aria-hidden="true" /></i><h1>C’est parti.</h1><p>Ceci est un exemple : votre vrai parcours n’a pas changé.</p><ControlButton size="row" icon={<BackIcon {...md} />} onClick={() => setDone(false)}>Revenir</ControlButton></section> : <View key={look} p={p} onDone={() => setDone(true)} />}
    </main>
  );
}
