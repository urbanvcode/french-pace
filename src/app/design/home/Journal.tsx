"use client";

import { useState, type CSSProperties } from "react";
import { StateGraphic } from "@/components/competence/skill-graphics";
import Badge from "@/components/ui/Badge";
import ControlButton from "@/components/ui/ControlButton";
import { AddIcon, WordIcon, iconSize } from "@/components/ui/icons";
import LottieMark from "@/components/ui/LottieMark";
import { home } from "./data";
import {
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
  ResumeLine,
  ReviewLine,
  Shortcuts,
  Totals,
  WordBadge,
} from "./parts";
import type { Plan } from "./use-plan";
import s from "./home.module.css";

const later = (index: number) => ({ "--motion-order": index }) as CSSProperties;

/** The word's letters rise one after the other, and light up in turn while it is spoken. */
function Letters({ text, speaking }: { text: string; speaking: boolean }) {
  return (
    <span className={`${s.letters} ${speaking ? s.lit : ""}`} aria-label={text}>
      {[...text].map((letter, index) => (
        <span key={index} className={s.letter} style={later(index)} aria-hidden="true">
          <span className={s.letterInk}>{letter === " " ? " " : letter}</span>
        </span>
      ))}
    </span>
  );
}

/** 2 · Le journal: one calm column. The word of the day opens it, then the day as a thread. */
export default function Journal({ plan }: { plan: Plan }) {
  const [speaking, setSpeaking] = useState(false);
  return (
    <div className={s.journal}>
      <Greeting>
        <ControlButton variant="primary" size="comfortable" icon={<AddIcon size={iconSize.lg} />}>
          Créer
        </ControlButton>
      </Greeting>
      <section aria-label="Le mot du jour" className={s.lead}>
        <Kicker>
          <WordIcon size={iconSize.sm} /> LE MOT DU JOUR
        </Kicker>
        <div className={s.leadWord}>
          <h2>
            <Letters text={home.word.french} speaking={speaking} />
          </h2>
          <ListenButton onSpeak={setSpeaking} />
        </div>
        <WordBadge />
        <p className={`${s.leadDefinition} motion-enter`} style={later(12)}>
          {home.word.definition}
        </p>
        <blockquote className={`${s.leadExample} motion-enter`} style={later(14)}>
          <p>{home.word.example}</p>
          <small>{home.word.exampleEnglish}</small>
        </blockquote>
        <div className={`${s.leadMore} motion-enter`} style={later(16)}>
          <ControlButton size="comfortable" icon={<WordIcon size={iconSize.md} />}>
            Ouvrir la fiche
          </ControlButton>
          <span className={s.leadOthers}>
            Et aussi : {home.word.others.map((word) => word.french).join(" · ")}
          </span>
        </div>
      </section>
      <Reveal aria-label="Programme du jour" className={s.section}>
        <div className={s.sectionHead}>
          <h2>Aujourd’hui</h2>
          <Badge>
            {plan.done}/{plan.total}
          </Badge>
        </div>
        {plan.allDone ? (
          <div className={`${s.accomplished} motion-enter`}>
            <span className={s.accomplishedArt}>
              <StateGraphic state="success" quiet />
            </span>
            <span className={s.accomplishedCopy}>
              <b>Journée accomplie.</b>
              <small>Tout le programme est terminé. À demain, ou pour une petite révision.</small>
            </span>
            <span className={s.burst}>
              <LottieMark name="results" className={s.burstArt} replay={plan.finished} />
            </span>
          </div>
        ) : (
          <ProgressLine plan={plan} />
        )}
        <PlanRows plan={plan} timeline />
        <div className={s.sectionFoot}>
          <PlanLink />
        </div>
      </Reveal>
      <Reveal aria-label="Séances à reprendre" className={s.section}>
        <ResumeLine />
        <ReviewLine deck />
      </Reveal>
      <Reveal aria-label="À la une" className={s.section}>
        <NewsHead />
        <News layout="lead" />
      </Reveal>
      <Reveal>
        <Fold title="Depuis le premier jour">
          <Totals grid="three" />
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
