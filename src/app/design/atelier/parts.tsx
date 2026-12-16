// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { ReactNode } from "react";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import ControlButton from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { ConfirmIcon, ListenIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import s from "./page.module.css";

/* The sample's shared pieces: one card style for every activity. A sample only, nothing is saved. */

/** The sentence, with the words it is about softly tinted. Every word keeps its hover. */
export function Marked({ sentence, hit, className = "" }: { sentence: string; hit: string; className?: string }) {
  const at = hit ? sentence.toLocaleLowerCase("fr").indexOf(hit.toLocaleLowerCase("fr")) : -1;
  if (at < 0) return <French text={sentence} />;
  return (
    <span className={className}>
      {at > 0 && <French text={sentence.slice(0, at)} context={sentence} />}
      <mark className={s.mark}>
        <French text={sentence.slice(at, at + hit.length)} context={sentence} />
      </mark>
      <French text={sentence.slice(at + hit.length)} context={sentence} />
    </span>
  );
}

export function Listen({ word }: { word: string }) {
  return (
    <ControlButton variant="icon" tooltip={`Écouter « ${word} » (échantillon : sans son)`} aria-label={`Écouter ${word}`}>
      <ListenIcon size={iconSize.md} aria-hidden="true" />
    </ControlButton>
  );
}

export function Validate({ ready, hint, label = "Valider", icon }: { ready: boolean; hint: string; label?: string; icon?: ReactNode }) {
  return (
    <div className={s.validate}>
      <ControlButton variant="primary" size="comfortable" icon={icon ?? <ConfirmIcon size={iconSize.md} aria-hidden="true" />} disabled={!ready}>
        {label}
      </ControlButton>
      {!ready && <span className={t.meta}>{hint}</span>}
    </div>
  );
}

export function Dots({ done, total }: { done: number; total: number }) {
  return (
    <span className={s.dots} role="img" aria-label={`Question ${done + 1} sur ${total}`}>
      {Array.from({ length: total }, (_, index) => (
        <span key={index} className={s.dot} data-state={index < done ? "done" : index === done ? "now" : "later"} />
      ))}
    </span>
  );
}

/** The card on its deck: what every question sits on. */
export function Deck({ label, progress, children, after }: { label: ReactNode; progress?: ReactNode; children: ReactNode; after?: ReactNode }) {
  return (
    <div className={s.deck}>
      <div className={s.stack}>
        <article className={`${s.card} motion-enter`}>
          <div className={s.spotTop}>
            <span className={t.label}>{label}</span>
            {progress}
          </div>
          {children}
        </article>
      </div>
      {after}
    </div>
  );
}

/** A gap in the text: empty, waiting, or holding the word put in it. */
export function Gap({ word, active = true, onClear }: { word?: string; active?: boolean; onClear?: () => void }) {
  return word ? (
    <SurfaceButton className={s.gapFilled} onClick={onClear} aria-label={`Retirer ${word}`}>
      {word}
    </SurfaceButton>
  ) : (
    <span className={s.gap} data-active={active || undefined} role="img" aria-label="Le mot qui manque" />
  );
}

/** Words to pick from, as chips. One already used is greyed. */
export function Bank({ words, used, onPick, label = "Les mots" }: { words: string[]; used: string[]; onPick: (word: string) => void; label?: string }) {
  return (
    <div className={s.bank} role="group" aria-label={label}>
      {words.map((word) => (
        <SurfaceButton key={word} className={s.chip} disabled={used.includes(word)} onClick={() => onPick(word)}>
          {word}
        </SurfaceButton>
      ))}
    </div>
  );
}

/** Choices as plain rows: no box, a letter and the text; the picked one is tinted. */
export function Rows({ options, picked, onPick, label }: { options: string[]; picked: number | null; onPick: (index: number) => void; label: string }) {
  return (
    <div className={s.rows} role="radiogroup" aria-label={label}>
      {options.map((option, index) => (
        <SurfaceButton key={option} className={s.row} role="radio" aria-checked={picked === index} onClick={(event) => event.currentTarget.contains(event.target as Node) && onPick(index)}>
          <span className={s.letter}>{"ABCDEF"[index]}</span>
          <French text={option} inRow />
        </SurfaceButton>
      ))}
    </div>
  );
}
