// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { playSound } from "@/lib/sound-effects";
import { useMemo, useState, type CSSProperties } from "react";
import AnswerRow from "@/components/ui/AnswerRow";
import ControlButton from "@/components/ui/ControlButton";
import LottieMark from "@/components/ui/LottieMark";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { CorrectIcon, StartOverIcon, iconSize } from "@/components/ui/icons";
import { comparable, type TutorPart } from "@/lib/tutor/parts";
import { shuffled } from "@/lib/tutor/shuffle";
import s from "./parts.module.css";

const order = (index: number) => ({ "--motion-order": index }) as CSSProperties;

function Done({ text }: { text: string }) {
  return (
    <p className={`${s.practiceDone} motion-fade-in`} role="status" data-practice-done>
      <LottieMark name="correct" className={s.correctMark} fallback={<CorrectIcon size={iconSize.md} />} />
      <span>{text}</span>
    </p>
  );
}

/** Tap the words in order; tap a placed word to send it back. Checked once every word is placed. */
export function OrderPart({ part }: { part: Extract<TutorPart, { kind: "order" }> }) {
  const mix = useMemo(() => shuffled(part.words, (word) => word), [part.words]);
  const [placed, setPlaced] = useState<number[]>([]);
  const full = placed.length === part.words.length;
  const right = full && placed.every((index, at) => comparable(part.words[index]) === comparable(part.words[at]));
  const wrong = full && !right;
  return (
    <div className={s.practice} data-order>
      <p className={s.quizAsk}>{part.prompt}</p>
      <div
        className={s.orderLine}
        data-state={right ? "right" : wrong ? "wrong" : undefined}
        aria-label="Votre phrase"
        role="group"
      >
        {placed.length === 0 && <span className={s.orderHint}>Touchez les mots dans l’ordre.</span>}
        {placed.map((index, at) => (
          <SurfaceButton
            key={`${index}-${at}`}
            className={`${s.tile} ${s.tilePlaced} motion-enter`}
            aria-disabled={right || undefined}
            onClick={() => !right && setPlaced((now) => now.filter((_, other) => other !== at))}
          >
            {part.words[index]}
          </SurfaceButton>
        ))}
      </div>
      {!right && (
        <div className={s.tileBank} role="group" aria-label="Mots à placer">
          {mix.map((index, at) => {
            const used = placed.includes(index);
            return (
              <SurfaceButton
                key={index}
                className={`${s.tile} motion-enter`}
                style={order(at)}
                aria-disabled={used || undefined}
                data-used={used || undefined}
                onClick={() => !used && setPlaced((now) => [...now, index])}
              >
                {part.words[index]}
              </SurfaceButton>
            );
          })}
        </div>
      )}
      {right && <Done text={part.why ?? "Bien joué : la phrase est juste."} />}
      {wrong && (
        <div className={`${s.practiceRow} motion-sway`} role="status">
          <span className={s.quiet}>Pas tout à fait. La bonne phrase : {part.words.join(" ")}</span>
          <ControlButton size="comfortable" icon={<StartOverIcon size={iconSize.md} />} onClick={() => setPlaced([])}>
            Réessayer
          </ControlButton>
        </div>
      )}
    </div>
  );
}

/** Pick a word on the left, then its partner on the right. A right pair stays, a wrong one shakes. */
export function MatchPart({ part }: { part: Extract<TutorPart, { kind: "match" }> }) {
  const rights = useMemo(() => shuffled(part.pairs, (pair) => pair[1]), [part.pairs]);
  const [chosen, setChosen] = useState<number | null>(null);
  const [matched, setMatched] = useState<number[]>([]);
  const [miss, setMiss] = useState<{ index: number; turn: number } | null>(null);
  const done = matched.length === part.pairs.length;
  return (
    <div className={s.practice} data-match>
      <p className={s.quizAsk}>{part.prompt}</p>
      <div className={s.matchGrid}>
        <div className={s.matchColumn} role="group" aria-label="À associer">
          {part.pairs.map(([left], index) => {
            const isMatched = matched.includes(index);
            return (
              <SurfaceButton
                key={left}
                className={`${s.tile} ${s.matchTile} motion-enter`}
                style={order(index)}
                aria-pressed={chosen === index}
                data-state={isMatched ? "right" : undefined}
                aria-disabled={isMatched || undefined}
                onClick={() => !isMatched && setChosen(chosen === index ? null : index)}
              >
                {isMatched && <CorrectIcon size={iconSize.sm} className="motion-mark" />}
                {left}
              </SurfaceButton>
            );
          })}
        </div>
        <div className={s.matchColumn} role="group" aria-label="Partenaires">
          {rights.map((index, at) => {
            const isMatched = matched.includes(index);
            return (
              <SurfaceButton
                // A new miss on the same tile remounts it, so the shake plays again.
                key={`${part.pairs[index][1]}-${miss?.index === index ? miss.turn : 0}`}
                className={`${s.tile} ${s.matchTile} motion-enter ${miss?.index === index ? "motion-sway" : ""}`}
                style={order(at)}
                data-state={isMatched ? "right" : undefined}
                aria-disabled={isMatched || chosen === null || undefined}
                onClick={() => {
                  if (isMatched || chosen === null) return;
                  if (chosen === index) {
                    playSound("right");
                    setMatched((now) => [...now, index]);
                    setChosen(null);
                    setMiss(null);
                  } else {
                    playSound("wrong");
                    setMiss({ index, turn: (miss?.turn ?? 0) + 1 });
                  }
                }}
              >
                {part.pairs[index][1]}
              </SurfaceButton>
            );
          })}
        </div>
      </div>
      {done && <Done text="Toutes les paires sont justes." />}
    </div>
  );
}

const bare = (token: string) => comparable(token.replace(/^[«"(“]+|[.,;:!?»")”]+$/gu, ""));

/** Error hunt: tap the wrong word, then pick its fix. A wrong tap shakes; the fix is checked as a quiz. */
export function SpotPart({ part }: { part: Extract<TutorPart, { kind: "spot" }> }) {
  const tokens = part.sentence.split(/\s+/u);
  const wrongWords = new Set(part.wrong.split(/\s+/u).map(bare));
  const [found, setFound] = useState(false);
  const [miss, setMiss] = useState<{ index: number; turn: number } | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const right = picked === part.answer;
  return (
    <div className={s.practice} data-spot>
      <p className={s.quizAsk}>{found ? "Choisissez la bonne forme." : "Touchez le mot qui contient une erreur."}</p>
      <div className={s.tileBank} role="group" aria-label="La phrase">
        {tokens.map((token, index) => {
          const isWrong = wrongWords.has(bare(token));
          return (
            <SurfaceButton
              key={`${index}-${miss?.index === index ? miss.turn : 0}`}
              className={`${s.tile} ${s.spotTile} ${miss?.index === index ? "motion-sway" : ""}`}
              data-state={found && isWrong ? (right ? "right" : "marked") : undefined}
              aria-disabled={found || undefined}
              onClick={() => {
                if (found) return;
                playSound(isWrong ? "right" : "wrong");
                if (isWrong) setFound(true);
                else setMiss({ index, turn: (miss?.turn ?? 0) + 1 });
              }}
            >
              {found && isWrong && picked !== null && right
                ? `${token.match(/^[«"(“]+/u)?.[0] ?? ""}${part.options[part.answer]}${token.match(/[.,;:!?»")”]+$/u)?.[0] ?? ""}`
                : token}
            </SurfaceButton>
          );
        })}
      </div>
      {found && (
        <div role="radiogroup" aria-label="Corrections" className={s.quizRows}>
          {part.options.map((option, index) => (
            <AnswerRow
              key={option}
              number={index + 1}
              state={picked === null ? "idle" : index === part.answer ? "right" : index === picked ? "wrong" : "idle"}
              settle={picked !== null && index === picked && right}
              checked={index === picked}
              aria-disabled={picked !== null || undefined}
              onClick={() => {
                if (picked !== null) return;
                playSound(index === part.answer ? "right" : "wrong");
                setPicked(index);
              }}
            >
              {option}
            </AnswerRow>
          ))}
        </div>
      )}
      {picked !== null && (right ? <Done text={part.why} /> : <p className={`${s.quizWhy} motion-fade-in`}>{part.why}</p>)}
    </div>
  );
}
