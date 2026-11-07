"use client";

import { useState, type CSSProperties } from "react";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import { AddIcon, TranslateIcon, WordIcon, iconSize } from "@/components/ui/icons";
import Surface from "@/components/ui/Surface";
import { home } from "./data";
import {
  Greeting,
  Kicker,
  ListenButton,
  News,
  NewsHead,
  PlanLink,
  PlanRows,
  Recent,
  RecentHead,
  ResumeLine,
  ReviewLine,
  Ring,
  Shortcuts,
  Totals,
  WordBadge,
  WordMore,
} from "./parts";
import type { Plan } from "./use-plan";
import s from "./home.module.css";

const tile = (index: number) => ({ "--motion-order": index }) as CSSProperties;

/** 3 · La mosaïque: everything at a glance in tiles of different weights, arriving one by one. */
export default function Mosaique({ plan }: { plan: Plan }) {
  const [english, setEnglish] = useState(false);
  return (
    <div className={s.mosaique}>
      <Greeting line>
        <ControlButton variant="primary" size="comfortable" icon={<AddIcon size={iconSize.lg} />}>
          Créer
        </ControlButton>
      </Greeting>
      <div className={s.grid}>
        <Surface
          as="section"
          aria-label="Programme du jour"
          className={`${s.tile} ${s.tilePlan} motion-enter`}
          style={tile(0)}
        >
          <div className={s.sectionHead}>
            <div className={s.planTitle}>
              <Kicker>VOTRE SÉANCE · AUJOURD’HUI</Kicker>
              <h2>Votre programme du jour</h2>
              <small>{plan.allDone ? "Journée terminée" : `${plan.remaining} restantes`}</small>
            </div>
            <Ring done={plan.done} total={plan.total} />
          </div>
          <PlanRows plan={plan} />
          <div className={s.sectionFoot}>
            <PlanLink />
          </div>
        </Surface>
        <Surface
          as="section"
          aria-label="Le mot du jour"
          material="sunken"
          className={`${s.tile} ${s.tileWord} motion-enter`}
          style={tile(1)}
        >
          <Kicker>
            <WordIcon size={iconSize.sm} /> LE MOT DU JOUR
          </Kicker>
          <div className={s.tileWordTop}>
            <h2>{home.word.french}</h2>
            <ListenButton />
          </div>
          <WordBadge />
          <p className={s.leadDefinition}>{home.word.definition}</p>
          <p className={s.wordLine}>{home.word.example}</p>
          {english && (
            <p className={`${s.wordLine} ${s.translation} motion-unfold`}>
              {home.word.exampleEnglish} <Badge>{home.word.english}</Badge>
            </p>
          )}
          <WordMore relations />
          <div className={s.tileWordActions}>
            <ControlButton
              size="row"
              icon={<TranslateIcon size={iconSize.md} />}
              aria-pressed={english}
              onClick={() => setEnglish((value) => !value)}
            >
              {english ? "Masquer l’anglais" : "Voir l’anglais"}
            </ControlButton>
            <ControlLink href="#" size="row" icon={<WordIcon size={iconSize.md} />}>
              Ouvrir la fiche
            </ControlLink>
          </div>
        </Surface>
        <section
          aria-label="À revoir"
          className={`${s.tile} ${s.tileReview} motion-enter`}
          style={tile(2)}
        >
          <ReviewLine dark deck />
        </section>
        <Surface
          as="section"
          aria-label="Séances à reprendre"
          className={`${s.tile} ${s.tileResume} motion-enter`}
          style={tile(3)}
        >
          <ResumeLine />
        </Surface>
        <Surface
          as="section"
          aria-label="À la une"
          className={`${s.tile} ${s.tileNews} motion-enter`}
          style={tile(4)}
        >
          <NewsHead />
          <News layout="list" />
        </Surface>
        <Surface
          as="section"
          aria-label="Statistiques d’apprentissage"
          className={`${s.tile} ${s.tileTotals} motion-enter`}
          style={tile(5)}
        >
          <Kicker>DEPUIS LE PREMIER JOUR · {home.completed} SÉANCES</Kicker>
          <Totals grid="mini" />
        </Surface>
        <Surface
          as="section"
          aria-label="Aller à"
          className={`${s.tile} ${s.tileGo} motion-enter`}
          style={tile(6)}
        >
          <Kicker>ENVIE D’AUTRE CHOSE ?</Kicker>
          <Shortcuts tiles />
        </Surface>
        <Surface
          as="section"
          aria-label="Dernières séances"
          className={`${s.tile} ${s.tileRecent} motion-enter`}
          style={tile(7)}
        >
          <RecentHead />
          <Recent />
        </Surface>
      </div>
    </div>
  );
}
