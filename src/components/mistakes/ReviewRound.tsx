// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import AtelierStepView, { soundAnswer, type PlayInput } from "@/components/atelier/AtelierStepView";
import { Face, Fold } from "@/components/atelier/CardParts";
import PracticeAudioButton from "@/components/PracticeAudioButton";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import DeckCard from "@/components/ui/DeckCard";
import IconMark from "@/components/ui/IconMark";
import { CorrectIcon, FlagIcon, LessonIcon, PauseIcon, SourceIcon, WrongIcon, iconSize } from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import t from "@/components/ui/Type.module.css";
import { moveKey, stepDone, type AtelierProgress, type PublicStep } from "@/lib/atelier/engine";
import type { MistakeContext, MistakeSkill } from "@/lib/mistakes";
import { WINS_TO_BEAT } from "@/lib/revanche";
import { skillColors } from "@/lib/skill-appearance";
import s from "./Mistakes.module.css";

/** How many of the three different days are won. */
export function Wins({ count }: { count: number }) {
  return (
    <span className={s.wins} role="img" aria-label={`Réussie ${count} jour${count > 1 ? "s" : ""} sur ${WINS_TO_BEAT}`}>
      {Array.from({ length: WINS_TO_BEAT }, (_, index) => (
        <span key={index} data-won={index < count} />
      ))}
    </span>
  );
}

/** What the question is about: the text to read again, or the lines to hear again. */
function Context({ parts }: { parts: MistakeContext[] }) {
  if (!parts.length) return null;
  if (parts[0].kind === "audio") {
    const cast = [...new Set(parts.map((part) => part.title))];
    return (
      <div className={s.heard}>
        <span className={s.listen}>
          <PracticeAudioButton text={parts.map((part) => part.text).join(" ")} label="Réécouter le passage" />
          <span className={t.label}>Réécouter le passage</span>
        </span>
        <Fold icon={LessonIcon} label="Lire les répliques">
          <div className={s.lines}>
            {parts.map((part, index) => (
              <p key={index} className={s.line}>
                <Face name={part.title} cast={cast} />
                <span>
                  <French text={part.text} />
                </span>
              </p>
            ))}
          </div>
        </Fold>
      </div>
    );
  }
  return (
    <Fold icon={LessonIcon} label={parts.length > 1 ? "Relire les textes" : "Relire le texte"} open>
      <div className={s.texts}>
        {parts.map((part, index) => (
          <section key={index}>
            <span className={t.label}>
              <French text={part.title} />
            </span>
            {part.text.split(/\n+/u).map((line, at) => (
              <p key={at}>
                <French text={line} />
              </p>
            ))}
          </section>
        ))}
      </div>
    </Fold>
  );
}

export type ReviewItem = {
  id: string;
  skill: MistakeSkill;
  title: string;
  /** « 21 décembre », or what this question trains. */
  note?: string;
  link?: string | null;
  context?: MistakeContext[];
  /** The answer given last time, told once this one is in. */
  before?: string;
  wins?: number;
  step: PublicStep;
};

/** A few questions on the workshops' cards: the learner's own mistakes, or new sentences on one point. */
export default function ReviewRound({
  title,
  items,
  progress,
  finishing,
  onPlay,
  onFinish,
  onLeave,
  onUnfair,
  aside,
}: {
  title: string;
  items: ReviewItem[];
  progress: AtelierProgress;
  finishing: boolean;
  onPlay: (input: PlayInput) => Promise<AtelierProgress>;
  onFinish: () => void;
  onLeave: () => void;
  onUnfair?: (id: string) => Promise<void>;
  aside?: ReactNode;
}) {
  const [index, setIndex] = useState(() => {
    const open = items.findIndex((item) => !stepDone(item.step, progress));
    return open < 0 ? items.length - 1 : open;
  });
  const [moved, setMoved] = useState(false);
  const [put, setPut] = useState<string[]>([]);
  const item = items[index];
  const last = index === items.length - 1;
  const done = stepDone(item.step, progress);
  const Icon = skillIcons[item.skill];
  return (
    <section className={s.round} aria-label={title} data-review-round>
      <div className={s.roundTop}>
        <ControlButton variant="icon" size="row" tooltip="Faire une pause : vos réponses sont gardées" onClick={onLeave}>
          <PauseIcon size={iconSize.md} aria-hidden="true" />
        </ControlButton>
        <ol className={s.path} aria-label={`${title} : question ${index + 1} sur ${items.length}`}>
          {items.map((one, at) => {
            const answered = stepDone(one.step, progress);
            const right = answered && one.step.moves.every((_, move) => progress.answers[moveKey(one.step.id, move)]?.right);
            const Mark = answered && at !== index ? (right ? CorrectIcon : WrongIcon) : skillIcons[one.skill];
            return (
              <li key={one.id} data-state={at === index ? "current" : answered ? (right ? "right" : "wrong") : "waiting"} aria-current={at === index ? "step" : undefined} style={{ "--stop": skillColors[one.skill] } as CSSProperties}>
                <span className={s.stop}>
                  <Mark size={at === index ? iconSize.lg : iconSize.md} aria-hidden="true" />
                </span>
                <span className="sr-only">{`Question ${at + 1} : ${at === index ? "en cours" : answered ? (right ? "juste" : "à revoir") : "à venir"}`}</span>
              </li>
            );
          })}
        </ol>
      </div>
      <div style={{ "--screen-tint": skillColors[item.skill] } as CSSProperties} data-review-item={item.id}>
        <DeckCard
          key={item.id}
          deal={moved ? "forward" : undefined}
          head={
            <>
              <span className={s.from}>
                <IconMark tint="var(--screen-tint)" size="large">
                  <Icon size={iconSize.lg} />
                </IconMark>
                <span className={s.fromText}>
                  <span className={s.fromTitle}>
                    <French text={item.title} />
                  </span>
                  {item.note && <span className={t.meta}>{item.note}</span>}
                </span>
              </span>
              {item.link && (
                <ControlLink size="row" variant="icon" href={item.link} tooltip="Voir l’activité">
                  <SourceIcon size={iconSize.md} aria-hidden="true" />
                </ControlLink>
              )}
            </>
          }
        >
          <Context parts={item.context ?? []} />
          <AtelierStepView
            key={item.step.id}
            reveal
            plainWords={item.skill === "vocabulary"}
            step={item.step}
            progress={progress}
            continueLabel={last ? "Voir le résultat" : "Continuer"}
            onPlay={async (input) => soundAnswer(input, await onPlay(input))}
            onContinue={() => {
              if (finishing) return;
              if (last) return onFinish();
              setMoved(true);
              setIndex(index + 1);
            }}
          />
          {done && (item.before || onUnfair) && (
            <div className={s.after}>
              {item.before && (
                <span className={t.meta}>
                  La dernière fois : <span className={s.given}>{item.before}</span>
                </span>
              )}
              {onUnfair &&
                (put.includes(item.id) ? (
                  <span className={t.meta} role="status">
                    Mise de côté. Elle ne reviendra plus.
                  </span>
                ) : (
                  <ControlButton
                    variant="quiet"
                    size="comfortable"
                    icon={<FlagIcon size={iconSize.sm} aria-hidden="true" />}
                    onClick={() => void onUnfair(item.id).then(() => setPut((all) => [...all, item.id]))}
                  >
                    Question injuste
                  </ControlButton>
                ))}
            </div>
          )}
        </DeckCard>
      </div>
      {aside}
    </section>
  );
}
