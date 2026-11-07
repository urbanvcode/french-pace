"use client";

import type { CSSProperties } from "react";
import { SkillGraphic, StateGraphic } from "@/components/competence/skill-graphics";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import { AddIcon, PlayIcon, RestartIcon, RevisionIcon, WordIcon, iconSize } from "@/components/ui/icons";
import LottieMark from "@/components/ui/LottieMark";
import { skillIcons } from "@/components/ui/skill-icons";
import Surface from "@/components/ui/Surface";
import { skills } from "@/lib/skill-appearance";
import { home } from "./data";
import {
  CountUp,
  Fold,
  Greeting,
  Kicker,
  ListenButton,
  News,
  NewsHead,
  PlanLink,
  PlanRows,
  ProgressLine,
  Recent,
  RecentHead,
  Reveal,
  ReviewLine,
  Segments,
  Shortcuts,
  Totals,
  WordMore,
} from "./parts";
import type { Plan } from "./use-plan";
import s from "./home.module.css";

/** 1 · Le cap: one thing leads, the next step of the day, and everything else waits below it. */
export default function Cap({ plan }: { plan: Plan }) {
  const next = plan.next;
  const skill = next?.skill ?? "vocabulary";
  const Icon = skillIcons[skill];
  const rest = plan.items.filter((item) => item !== next);
  return (
    <div className={s.cap}>
      <Greeting line>
        <ControlButton variant="primary" size="comfortable" icon={<AddIcon size={iconSize.lg} />}>
          Créer
        </ControlButton>
      </Greeting>
      <section
        className={`${s.capHero} ${plan.allDone ? s.capDone : ""}`}
        style={{ "--skill": `var(--skill-${skill})` } as CSSProperties}
        aria-label={next ? "Prochaine étape" : "Programme terminé"}
      >
        <div key={next?.id ?? "done"} className={`${s.capText} motion-step-forward`}>
          {next ? (
            <>
              <span className={s.capLabel}>
                <Icon size={iconSize.lg} />
                Prochaine étape · {skills[next.skill].label}
              </span>
              <h2 className={s.capTitle}>{next.title}</h2>
              <span className={s.capMeta}>{next.meta}</span>
              <div className={s.capActions}>
                <ControlButton
                  variant="primary"
                  size="comfortable"
                  icon={<PlayIcon size={iconSize.md} />}
                  className={`${s.onHero} motion-breathe`}
                  // In the sample, starting finishes the step, so what follows can be seen.
                  onClick={() => plan.toggle(next.id)}
                >
                  Commencer
                </ControlButton>
                <ControlButton size="comfortable" icon={<RestartIcon size={iconSize.md} />} className={s.onHeroQuiet}>
                  Reprendre : {home.resume.title}
                </ControlButton>
              </div>
            </>
          ) : (
            <>
              <span className={s.capLabel}>
                <Icon size={iconSize.lg} />
                Programme du jour · terminé
              </span>
              <h2 className={s.capTitle}>Belle journée de français.</h2>
              <span className={s.capMeta}>
                Les {home.due} mots à revoir vous attendent, si vous avez encore envie.
              </span>
              <div className={s.capActions}>
                <ControlButton
                  variant="primary"
                  size="comfortable"
                  icon={<RevisionIcon size={iconSize.md} />}
                  className={s.onHero}
                >
                  Réviser mes mots
                </ControlButton>
              </div>
            </>
          )}
        </div>
        <div className={s.capSide}>
          <div key={`art-${next?.id ?? "done"}`} className={`${s.capArt} motion-fade-in`}>
            {next ? <SkillGraphic skill={skill} /> : <StateGraphic state="success" />}
          </div>
          {plan.allDone && (
            <span className={s.burst}>
              <LottieMark name="results" className={s.burstArt} replay={plan.finished} />
            </span>
          )}
          <div className={s.capSteps}>
            <strong>
              <CountUp value={plan.done} />
              <small>/{plan.total}</small>
            </strong>
            <span>terminées · {plan.allDone ? "bravo" : `${plan.remaining} restantes`}</span>
            <Segments plan={plan} />
          </div>
        </div>
      </section>
      <div className={s.capBody}>
        <Reveal index={0}>
          <Surface as="div" aria-label="Le reste du programme" className={s.block}>
            <Kicker>{plan.allDone ? "TOUT LE PROGRAMME" : "LE RESTE DU PROGRAMME"}</Kicker>
            <PlanRows plan={{ ...plan, items: rest }} />
            <div className={s.blockFoot}>
              <ProgressLine plan={plan} />
              <PlanLink />
            </div>
          </Surface>
        </Reveal>
        <div className={s.capAside}>
          <Reveal index={1}>
            <Surface as="div" aria-label="À revoir" className={s.block}>
              <ReviewLine />
            </Surface>
          </Reveal>
          <Reveal index={2}>
            <Surface as="div" aria-label="Le mot du jour" className={`${s.block} ${s.wordStripBlock}`}>
              <Kicker>LE MOT DU JOUR</Kicker>
              <div className={s.wordStrip}>
                <span className={s.wordStripText}>
                  <b>{home.word.french}</b>
                  <small>
                    {home.word.partOfSpeech} · {home.word.level} · {home.word.english}
                  </small>
                </span>
                <ListenButton />
              </div>
              <p className={s.wordLine}>{home.word.definition}</p>
              <WordMore />
              <ControlLink href="#" size="row" icon={<WordIcon size={iconSize.md} />}>
                Ouvrir la fiche
              </ControlLink>
            </Surface>
          </Reveal>
        </div>
      </div>
      <Reveal aria-label="À la une" className={s.section}>
        <NewsHead />
        <News layout="cards" />
      </Reveal>
      <Reveal>
        <Fold title="Depuis le premier jour">
          <Totals grid="six" />
        </Fold>
      </Reveal>
      <Reveal aria-label="Dernières séances" className={s.section}>
        <RecentHead />
        <Recent />
      </Reveal>
      <Reveal>
        <Shortcuts />
      </Reveal>
    </div>
  );
}
