// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useRef, useState, type ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
import PageWash from "@/components/ui/PageWash";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { AiIcon, BackIcon, ConfirmIcon, CorrectIcon, DurationIcon, FlagIcon, NextIcon, PlannerIcon, ProfileIcon, StopIcon, iconSize } from "@/components/ui/icons";
import { Goal, Habits, Horizon, Levels, Life, Recap, Skill, Subjects, Week, WeekCircles, md, usePlan, type Plan } from "./parts";
import s from "./page.module.css";

/* A sample, not the app: the plan creator. The questions at the left, the choices at the right; at the end the
 * questions leave and the choices take the whole screen. Dates and hours are really calculated; nothing is saved. */

const STEPS: { name: string; Icon: typeof FlagIcon; title: string; body: (p: Plan) => ReactNode }[] = [
  { name: "But", Icon: FlagIcon, title: "Où allez-vous ?", body: (p) => <><Goal p={p} /><Levels p={p} /></> },
  { name: "Vous", Icon: ProfileIcon, title: "Et vous ?", body: (p) => <><Life p={p} /><section className={s.block}><h3>Mes sujets <small>1 fois : j’aime · 2 fois : j’évite</small></h3><Subjects p={p} /></section><section className={s.block}><h3>Un coup de pouce en… <small>si vous voulez</small></h3><Skill p={p} /></section></> },
  { name: "Rythme", Icon: DurationIcon, title: "Quand ?", body: (p) => <><WeekCircles p={p} /><Horizon p={p} /><Habits p={p} /></> },
];
const LAST = STEPS.length;

function Creator({ again, onDone }: { again: boolean; onDone: () => void }) {
  // Recalculating starts where it usually hurts: the pace. Everything else is already answered.
  const p = usePlan(again), [step, setStep] = useState(again ? 2 : 0), [far, setFar] = useState(again ? LAST : 0), heading = useRef<HTMLHeadingElement>(null), ending = step === LAST, asked = STEPS[Math.min(step, LAST - 1)];
  const go = (next: number) => { p.stop(); setStep(next); setFar(Math.max(far, next)); requestAnimationFrame(() => heading.current?.focus({ preventScroll: true })); };
  const path = (
    <ol className={s.path} aria-label="Étapes">
      {[...STEPS, { name: again ? "Nouveau parcours" : "Votre parcours", Icon: PlannerIcon }].map(({ name, Icon }, at) => <li key={name} data-done={at < step || undefined}><SurfaceButton disabled={at > far + 1} aria-label={name} aria-current={at === step ? "step" : undefined} onClick={() => go(at)}><i>{at < step ? <CorrectIcon {...md} /> : <Icon {...md} />}</i>{at === step && <span>{name}</span>}</SurfaceButton></li>)}
    </ol>
  );
  const title = { no: again ? "Voilà ce qui change." : "Voilà ce qu’on prépare.", writing: "Votre première semaine s’écrit…", yes: "Voilà votre première semaine." }[p.written];
  return (
    <section className={s.stage} data-ending={ending || undefined} aria-label={again ? "Recalculer mon parcours" : "Créer mon parcours"}>
      <div className={s.asking} inert={ending}>
        <div>
          <header><h1 ref={ending ? undefined : heading} tabIndex={-1} key={step}>{asked.title}</h1>{path}</header>
          <div className={s.scene} key={Math.min(step, LAST - 1)}>{asked.body(p)}</div>
          <footer>{step > 0 && <ControlButton variant="icon" size="row" tooltip="Retour" onClick={() => go(step - 1)}><BackIcon {...md} /></ControlButton>}<span /><ControlButton variant="primary" size="row" icon={<NextIcon {...md} />} onClick={() => go(step + 1)}>{step === LAST - 1 ? "Voir mon parcours" : "Continuer"}</ControlButton></footer>
        </div>
      </div>
      <aside className={s.chosen} aria-label="Vos choix">
        {ending && <header><h1 ref={heading} tabIndex={-1} key={p.written}>{title}</h1>{path}</header>}
        {ending && p.written !== "no" ? <div className={s.scene} key={p.written}><Week p={p} /></div> : <Recap p={p} wide={ending} onOpen={go} />}
        {ending && (
          <footer>
            <ControlButton variant="icon" size="row" tooltip="Retour" onClick={() => (p.written === "no" ? go(LAST - 1) : p.stop())}><BackIcon {...md} /></ControlButton>
            <span>{p.written === "yes" ? "Une histoire ne vous plaît pas ? Demandez-en une autre." : p.written === "no" ? "Touchez une partie pour la changer." : "Votre parcours actuel n’a pas changé."}</span>
            {p.written === "no" ? <ControlButton variant="primary" size="row" icon={<AiIcon {...md} />} onClick={p.write}>{again ? "Recalculer mon parcours" : "Créer mon parcours"}</ControlButton> : p.written === "writing" ? <ControlButton size="row" icon={<StopIcon {...md} />} onClick={p.stop}>Arrêter</ControlButton> : <ControlButton variant="primary" size="row" icon={<ConfirmIcon {...md} />} onClick={onDone}>Garder ce parcours</ControlButton>}
          </footer>
        )}
      </aside>
    </section>
  );
}

export default function CreatorSample() {
  const [again, setAgain] = useState(false), [done, setDone] = useState(false);
  return (
    <main className={s.page}>
      <PageWash />
      <nav className={s.kinds} aria-label="Exemple">{([[false, "Nouveau parcours"], [true, "Recalculer mon parcours"]] as const).map(([id, name]) => <SurfaceButton key={name} aria-current={again === id ? "true" : undefined} onClick={() => { setAgain(id); setDone(false); }}>{name}</SurfaceButton>)}</nav>
      {done ? <section className={s.done} role="status"><i><ConfirmIcon size={iconSize.xl} aria-hidden="true" /></i><h1>C’est parti.</h1><p>Ceci est un exemple : votre vrai parcours n’a pas changé.</p><ControlButton size="row" icon={<BackIcon {...md} />} onClick={() => setDone(false)}>Revenir</ControlButton></section> : <Creator key={String(again)} again={again} onDone={() => setDone(true)} />}
    </main>
  );
}
