// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { French } from "@/components/quiz-system/ChoiceQuestion";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { CorrectIcon, WrongIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import type { AtelierProgress, PublicMove, PublicStep } from "@/lib/atelier/engine";
import a from "./Atelier.module.css";
import s from "./RepairCard.module.css";

type Answer = AtelierProgress["answers"][string] | undefined;
const plain = (text: string) => text.trim().toLocaleLowerCase("fr").replace(/’/gu, "'");

/** Repairing a message has its own card: words to find in the sentence, then what replaces them. */
export const isRepair = (step: PublicStep) => step.moves.length === 2 && step.moves[0].kind === "spot" && step.moves[1].kind === "type";

/**
 * « Réparer mon texte », corrected in the message itself (the user, 21 Dec 2026): the sentence reads
 * as a sentence, the learner touches the words that are wrong, the choices open under it, and the
 * correction takes their place. One explanation, at the end. What is repaired stays above.
 */
export default function RepairCard({ step, before, found, fixed, picked, disabled, moving, onPick }: {
  step: PublicStep;
  before: PublicStep[];
  /** The answer to « where is the mistake », then to « what replaces it ». */
  found: Answer;
  fixed: Answer;
  /** The pick being sent. */
  picked: [string | undefined, string | undefined];
  disabled: boolean;
  moving: boolean;
  onPick: (move: 0 | 1, value: string) => void;
}) {
  const [spot, fix] = step.moves;
  const parts = spot.parts ?? [];
  const at = found ? (spot.correct as number) : -1;
  const wrongWords = parts[at]?.trim() ?? "";
  // Already known to be wrong, the mistake itself is not a choice.
  const others = (fix.choices ?? []).filter((choice) => plain(choice) !== plain(wrongWords));
  const choices = others.length > 1 ? others : (fix.choices ?? []);
  const repaired = before.filter((item) => item.result);
  return (
    <>
      {!found && (
        <h3 className={a.ask}>
          <French text="Touchez les mots qui ne vont pas." />
        </h3>
      )}
      <div className={s.letter}>
        {repaired.length > 0 && (
          <p className={s.repaired}>
            <French text={repaired.map((item) => item.result).join(" ")} />
          </p>
        )}
        <p className={s.sentence} role={found ? undefined : "group"} aria-label={found ? undefined : "Touchez les mots qui ne vont pas"}>
          {parts.map((part, index) => {
            const words = part.trim();
            const [lead, tail] = [part.slice(0, part.indexOf(words)), part.slice(part.indexOf(words) + words.length)];
            if (!found)
              return (
                <span key={index}>
                  {lead}
                  <SurfaceButton className={s.words} aria-pressed={picked[0] === String(index)} disabled={disabled} onClick={() => onPick(0, String(index))}>
                    {words}
                  </SurfaceButton>
                  {tail}
                </span>
              );
            if (index !== at) return <French key={index} text={part} context={step.text} />;
            return (
              <span key={index}>
                {lead}
                {fixed ? (
                  <>
                    <del className={s.was}>{words}</del>{" "}
                    <ins className={`${s.now} ${moving ? "motion-settle" : ""}`}>
                      <French text={fix.answer ?? ""} context={step.result} />
                    </ins>
                  </>
                ) : (
                  <mark className={s.toFix}>{words}</mark>
                )}
                {tail}
              </span>
            );
          })}
        </p>
      </div>

      {found && !fixed && (
        <section className={`${s.fix} ${moving ? "motion-enter" : ""}`} aria-label="Remplacer par">
          <Verdict right={found.right}>
            {found.right ? <>Trouvé : <strong>{wrongWords}</strong> ne va pas ici.</> : <>L’erreur est ailleurs : <strong>{wrongWords}</strong> ne va pas ici.</>}
          </Verdict>
          <h3 className={a.ask}>
            <French text="Remplacer par…" />
          </h3>
          <Choices choices={choices} picked={picked[1]} disabled={disabled} onPick={(value) => onPick(1, value)} />
        </section>
      )}
      {found && fixed && <Outcome spot={spot} fix={fix} found={found} fixed={fixed} moving={moving} />}
    </>
  );
}

function Choices({ choices, picked, disabled, onPick }: { choices: string[]; picked?: string; disabled: boolean; onPick: (value: string) => void }) {
  return (
    <div className={a.bank} role="radiogroup" aria-label="Les formes possibles">
      {choices.map((choice) => (
        <SurfaceButton key={choice} className={a.bankWord} role="radio" aria-checked={picked === choice} data-state={picked === choice ? "picked" : "idle"} disabled={disabled} onClick={() => onPick(choice)}>
          {choice}
        </SurfaceButton>
      ))}
    </div>
  );
}

function Verdict({ right, children }: { right: boolean; children: React.ReactNode }) {
  return (
    <p className={s.verdict} data-right={right}>
      {right ? <CorrectIcon size={iconSize.md} aria-hidden="true" /> : <WrongIcon size={iconSize.md} aria-hidden="true" />}
      <span>{children}</span>
    </p>
  );
}

/** Both answers together: what was right, what wasn't, then one reason. */
function Outcome({ spot, fix, found, fixed, moving }: { spot: PublicMove; fix: PublicMove; found: NonNullable<Answer>; fixed: NonNullable<Answer>; moving: boolean }) {
  // The reason for the first thing missed; for the form when nothing was.
  const why = (!fixed.right || found.right ? fix.why : spot.why) || fix.why || spot.why;
  return (
    <div className={`${s.outcome} ${moving ? "motion-fade-in" : ""}`} role="status">
      <Verdict right={found.right && fixed.right}>
        {found.right && fixed.right ? "Juste" : fixed.right ? <>Bonne correction, mais l’erreur était dans <strong>{spot.parts?.[spot.correct as number]?.trim()}</strong>, pas dans <strong>{spot.parts?.[Number(found.answer)]?.trim()}</strong>.</> : <>Vous aviez choisi <strong>{fixed.answer}</strong>. Il fallait <strong>{fix.answer}</strong>.</>}
      </Verdict>
      {why && (
        <p className={t.body}>
          <French text={why} />
        </p>
      )}
    </div>
  );
}
