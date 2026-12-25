// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useRef, useState, type ReactNode } from "react";
import { ErrorMessage } from "@/components/ui";
import ControlButton from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { AiIcon, BackIcon, ConfirmIcon, CorrectIcon, DurationIcon, FlagIcon, LoadingIcon, NextIcon, PlannerIcon, ProfileIcon, StopIcon, iconSize } from "@/components/ui/icons";
import type { realRhythm } from "@/lib/schedule/planner";
import type { UnfinishedProgramme } from "@/lib/server/unfinished-programme";
import { Goals, Habits, Horizon, Levels, Life, Limits, Recap, Skill, Subjects, Week, WeekCircles, Writing, md } from "./creator/parts";
import { useCreator, type Creating, type SetupSource } from "./creator/use-creator";
import s from "./creator/Creator.module.css";

export type { SetupSource };

const STEPS: { name: string; Icon: typeof FlagIcon; title: string; body: (p: Creating) => ReactNode }[] = [
  { name: "But", Icon: FlagIcon, title: "Où allez-vous ?", body: (p) => <><Goals p={p} /><Levels p={p} /></> },
  { name: "Vous", Icon: ProfileIcon, title: "Et vous ?", body: (p) => <><Life p={p} /><section className={s.block}><h3>Mes sujets <small>1 fois : j’aime · 2 fois : j’évite</small></h3><Subjects p={p} /></section><section className={s.block}><h3>Un coup de pouce en… <small>si vous voulez</small></h3><Skill p={p} /></section></> },
  { name: "Rythme", Icon: DurationIcon, title: "Quand ?", body: (p) => <><WeekCircles p={p} /><Horizon p={p} /><Limits p={p} /><Habits p={p} /></> },
];
const LAST = STEPS.length;

/**
 * Makes a programme: three questions beside what has been chosen, then the choices alone, as large as the
 * screen. The first week is read before anything is kept. With a source it recalculates that programme from
 * today, its answers already in, or goes on at the next level; the old one is archived, never changed.
 */
export default function ScheduleSetup({ onComplete, source, rhythm, resume }: { onComplete: () => void; source?: SetupSource; /** The learner's real rhythm over the last four weeks. */ rhythm?: ReturnType<typeof realRhythm>; /** A preparation to pick up again, with its answers. */ resume?: UnfinishedProgramme }) {
  const p = useCreator({ source, resume, rhythm, onComplete });
  // Recalculating opens on the pace, which is what usually has to change; a preparation picked up again, on its recap.
  const [step, setStep] = useState(resume ? LAST : p.again ? LAST - 1 : 0), [far, setFar] = useState(resume || p.again ? LAST : 0), heading = useRef<HTMLHeadingElement>(null);
  const ending = step === LAST, asked = STEPS[Math.min(step, LAST - 1)], writing = p.state === "writing", locked = writing || !!p.busy;
  const focus = () => requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
  const go = (next: number) => { p.back(); setStep(next); setFar(Math.max(far, next)); focus(); };
  const path = (
    <ol className={s.path} aria-label="Étapes du parcours">
      {[...STEPS, { name: p.again ? "Nouveau parcours" : "Votre parcours", Icon: PlannerIcon }].map(({ name, Icon }, at) => <li key={name} data-done={at < step || undefined}><SurfaceButton disabled={locked || at > far + 1 || (at === LAST && !!p.problem)} aria-label={name} aria-current={at === step ? "step" : undefined} onClick={() => go(at)}><i>{at < step ? <CorrectIcon {...md} /> : <Icon {...md} />}</i>{at === step && <span>{name}</span>}</SurfaceButton></li>)}
    </ol>
  );
  const title = { no: p.again ? "Voilà ce qui change." : "Voilà ce qu’on prépare.", writing: "Votre parcours s’écrit…", yes: "Voilà votre première semaine." }[p.state];
  const told = p.state === "yes" ? "Une histoire ne vous plaît pas ? Demandez-en une autre." : writing ? (p.origin ? "Votre programme actuel ne change pas pour l’instant." : "Vous pouvez faire autre chose en attendant.") : p.stopped ? "Préparation arrêtée. Rien n’a changé dans votre programme." : p.again ? "L’ancien programme reste dans « Vos programmes »." : "Touchez une partie pour la changer.";
  return (
    <div className={s.page} data-part="setup">
      <section className={s.stage} data-ending={ending || undefined} aria-label={p.again ? "Recalculer mon parcours" : p.following ? "Passer au niveau suivant" : "Créer mon parcours"}>
        <div className={s.asking} inert={ending}>
          <div>
            <header><h1 ref={ending ? undefined : heading} tabIndex={-1} key={step}>{asked.title}</h1>{!ending && path}</header>
            <div className={s.scene} key={Math.min(step, LAST - 1)}>{asked.body(p)}</div>
            <footer>{step > 0 && <ControlButton variant="icon" size="row" tooltip="Retour" onClick={() => go(step - 1)}><BackIcon {...md} /></ControlButton>}<span /><ControlButton variant="primary" size="row" icon={<NextIcon {...md} />} disabled={step === LAST - 1 && !p.plan} onClick={() => go(step + 1)}>{step === LAST - 1 ? "Voir mon parcours" : "Continuer"}</ControlButton></footer>
          </div>
        </div>
        <aside className={s.chosen} aria-label="Vos choix">
          {ending && <header><h1 ref={heading} tabIndex={-1} key={p.state}>{title}</h1>{path}</header>}
          {ending && p.state !== "no" ? <div className={s.scene} key={p.state}>{writing ? <Writing p={p} /> : <Week p={p} />}</div> : <Recap p={p} wide={ending} onOpen={go} />}
          {ending && (
            <footer>
              {!writing && <ControlButton variant="icon" size="row" tooltip="Retour" disabled={locked} onClick={() => (p.state === "yes" ? (p.back(), focus()) : go(LAST - 1))}><BackIcon {...md} /></ControlButton>}
              {p.error ? <div className={s.failure}><ErrorMessage message={p.error} report="Planner: plan" /></div> : <span role="status" data-part={p.stopped ? "generation-stopped" : undefined}>{told}</span>}
              {writing ? <ControlButton size="row" icon={<StopIcon {...md} />} data-part="generation-stop" onClick={p.stop}>Arrêter</ControlButton>
                : p.state === "yes" ? <ControlButton variant="primary" size="row" icon={p.busy === "keep" ? <LoadingIcon size={iconSize.md} className="motion-turn" aria-hidden="true" /> : <ConfirmIcon {...md} />} disabled={locked} onClick={() => void p.keep()}>Garder ce parcours</ControlButton>
                : <ControlButton variant="primary" size="row" icon={<AiIcon {...md} />} disabled={!p.ready || !p.plan} onClick={() => void p.write()}>{p.resumable ? "Reprendre la préparation" : p.again ? "Recalculer mon parcours" : "Créer mon parcours"}</ControlButton>}
            </footer>
          )}
        </aside>
      </section>
    </div>
  );
}
