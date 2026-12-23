// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { ReactNode } from "react";
import ListeningAvatar from "@/components/flashcards/ListeningAvatar";
import { speakerGender } from "@/components/flashcards/DialogueText";
import { CorrectIcon, WrongIcon, iconSize } from "@/components/ui/icons";
import { French } from "./ChoiceQuestion";
import { speakable } from "./choice";
import { SoundButton, type Sound } from "./quiz-sound";
import type { ReviewItem } from "./results";
import { answerSign } from "@/lib/quiz/truth";
import s from "./StageBody.module.css";

const sm = { size: iconSize.sm, "aria-hidden": true } as const;
const md = { size: iconSize.md, "aria-hidden": true } as const;
export const LETTERS = "ABCDEFGHIJ";
type Body<K extends ReviewItem["body"]["kind"]> = Extract<ReviewItem["body"], { kind: K }>;
type Parts = { sound: Sound; /** What takes the place of an answer that isn't there. */ empty: string };
const Heard = ({ sound, id, text, name }: { sound: Sound; id: string; text: string; name: string }) => (speakable(text) ? <SoundButton sound={sound} id={id} text={text} name={name} /> : null);

/** The answer's letter, with its verdict on the corner. */
const Letter = ({ children, good }: { children: ReactNode; good?: boolean }) => (
  <i className={s.letter} data-good={good || undefined} data-wrong={good === false || undefined}>
    {children}
    {good !== undefined && <em>{good ? <CorrectIcon size={iconSize.md} role="img" aria-label="Bonne réponse" /> : <WrongIcon size={iconSize.sm} role="img" aria-label="Votre réponse, fausse" />}</em>}
  </i>
);

/** Every answer in its own place: the right one comes forward as a large card, yours is crossed out where it was, the others stay quiet. */
export function Seats({ body, english, sound, empty }: Parts & { body: Body<"choice">; /** The answers in English, while it is asked for. */ english?: string[] }) {
  const sign = (index: number) => answerSign(body.options.map((option) => option.text), index);
  const none = !body.options.some((option) => option.yours) && !body.otherAnswer;
  return (
    <ol className={s.seats} aria-label="Les réponses">
      {body.options.map((option, index) => {
        const { text, yours, correct, reason } = option;
        const also = <>{english?.[index] && <small lang="en" className="motion-fade-in">{english[index]}</small>}{reason && (yours || correct) && <small lang="fr"><French text={reason} /></small>}</>;
        return (
          <li key={index} className={correct ? `${s.right} motion-settle` : s.seat} data-own={yours || undefined} data-review-cell={correct ? "Bonne réponse" : yours ? "Votre réponse" : undefined}>
            <Letter good={correct ? true : yours ? false : undefined}>{sign(index)}</Letter>
            <span>
              {correct ? <strong lang="fr" data-long={text.length > 60 || undefined}><French text={text} /></strong> : yours ? <del lang="fr"><French text={text} /></del> : <span lang="fr"><French text={text} /></span>}
              {correct && yours && <small>Votre réponse</small>}
              {also}
            </span>
            <Heard sound={sound} id={`seat-${index}`} text={text} name={`la réponse ${sign(index)}`} />
          </li>
        );
      })}
      {(none || body.otherAnswer) && <li className={s.seat} data-own="" data-review-cell="Votre réponse"><Letter good={body.otherAnswer ? false : undefined}>?</Letter><span>{body.otherAnswer ? <><del lang="fr">{body.otherAnswer}</del><small>Cette réponse ne figure pas parmi les options.</small></> : empty}</span></li>}
      {body.keyMissing && <li className={s.seat}><span>La bonne réponse n’a pas été enregistrée.</span></li>}
    </ol>
  );
}

/** A statement the text says nothing about: the proof is a page with nothing on it. */
export const Unsaid = () => <div className={s.unsaid} data-review-unsaid><i /><i /><i /><p>Le texte n’en dit rien.</p></div>;

/** The text or the conversation, whole at last: what you wrote right is lit, what changes stands beside what you wrote. */
export function Mended({ body, sound }: Parts & { body: Body<"gaps"> }) {
  const talk = body.passage.some((turn) => turn.speaker);
  const speakers = [...new Set(body.passage.map((turn) => turn.speaker))];
  const said = (turn: (typeof body.passage)[number]) => turn.parts.map((part) => ("text" in part ? part.text : (body.gaps.find((gap) => gap.id === part.gapId)?.correct ?? "…"))).join("");
  return (
    <ol className={s.mended} data-talk={talk || undefined}>
      {body.passage.map((turn, index) => {
        const order = speakers.indexOf(turn.speaker);
        return (
          <li key={index} data-right={(talk && order % 2) || undefined}>
            {turn.speaker && <span><ListeningAvatar seed={turn.speaker} gender={speakerGender(turn.speaker, order)} small /></span>}
            <p lang="fr">
              {turn.speaker && <b>{turn.speaker}</b>}
              {turn.parts.map((part, at) => {
                if ("text" in part) return <French key={at} text={part.text} />;
                const gap = body.gaps.find((entry) => entry.id === part.gapId);
                const right = gap?.options.some((option) => option.yours && option.correct) || (!!gap?.yours && gap.yours === gap.correct);
                return <span key={at} className={s.word} data-wrong={!right || undefined} data-review-gap={part.gapId}>{!right && <del>{gap?.yours ?? "—"}</del>}<strong>{gap?.correct ?? "…"}</strong></span>;
              })}
            </p>
            <Heard sound={sound} id={`turn-${index}`} text={said(turn)} name={turn.speaker ? `la réplique ${index + 1}` : "le texte"} />
          </li>
        );
      })}
    </ol>
  );
}

const PAIR_TONES = ["var(--tint-flag-a)", "var(--skill-writing)", "var(--skill-reading)", "var(--skill-grammar)", "var(--tint-flag-b)", "var(--skill-speaking)"];
/** Two things that go together, joined in one colour. */
export function Couples({ body, sound, empty }: Parts & { body: Body<"pairs" | "classify"> }) {
  return (
    <ul className={s.couples}>
      {body.rows.map((row, index) => {
        const right = row.right === true;
        return (
          <li key={row.id} data-wrong={!right || undefined} style={{ "--pair": PAIR_TONES[index % PAIR_TONES.length] } as React.CSSProperties}>
            <b lang="fr"><French text={row.label} /></b>
            <span lang="fr">{!right && <del>{row.yours ?? empty}</del>}{row.correct && <French text={row.correct} />}</span>
            <Heard sound={sound} id={`pair-${index}`} text={row.label} name={row.label} />
            {right ? <CorrectIcon {...md} aria-hidden={undefined} role="img" aria-label="Juste" /> : <WrongIcon {...md} aria-hidden={undefined} role="img" aria-label="À revoir" />}
          </li>
        );
      })}
    </ul>
  );
}
/** A sentence, whole and large; yours crossed out above it when it wasn't the same. */
export function Sentence({ body, right, sound, empty }: Parts & { body: Body<"sentence">; right: boolean }) {
  const sentence = body.expected ?? body.yours ?? "";
  const others = body.others.filter((other) => other !== body.yours && other !== sentence);
  return (
    <div className={s.seats}>
      {!right && <div className={s.seat} data-own="" data-review-cell="Votre réponse"><Letter good={false}>{" "}</Letter><span>{body.yours ? <del lang="fr">{body.yours}</del> : empty}</span></div>}
      {sentence && <div className={`${s.right} motion-settle`} data-review-cell="Bonne réponse"><Letter good>{" "}</Letter><span><strong lang="fr" data-long={sentence.length > 60 || undefined}><French text={right && body.yours ? body.yours : sentence} /></strong>{others.length > 0 && <small lang="fr">{others.length > 1 ? "Aussi acceptées" : "Aussi acceptée"} : {others.join(" · ")}</small>}</span><Heard sound={sound} id="sentence" text={sentence} name="la phrase" /></div>}
    </div>
  );
}

/** An explanation given gap by gap or answer by answer, as one short note for each; any other stays one text. */
export function Why({ text, letters, right }: { text: string; /** How many answers it may speak about, one numbered line each. */ letters?: number; right?: number }) {
  const gaps = [...text.matchAll(/(?:^|\s)(?:La )?[Ll]acune (\d+)\s*(?:—|:)\s*(?:([^:.]{1,40}?) : )?(?:Correct : )?(.+?)(?=\s*(?:La )?[Ll]acune \d+\s*(?:—|:)|$)/gs)];
  if (gaps.length > 1) return <dl className={s.notes} data-review-why>{gaps.map((one) => <div key={one[1]}><dt lang="fr">{one[2]?.trim() || `Trou ${one[1]}`}</dt><dd lang="fr"><French text={upper(one[3].trim())} /></dd></div>)}</dl>;
  const lines = text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const numbered = lines.map((line) => line.match(/^(\d+)[.)]\s+(.+)$/s));
  if (letters && lines.length === letters && numbered.every(Boolean))
    return <dl className={s.notes} data-review-why>{numbered.map((one, index) => <div key={index} data-good={index === right || undefined}><dt>{LETTERS[index]}{index === right && <CorrectIcon {...sm} />}</dt><dd lang="fr"><French text={one![2]} /></dd></div>)}</dl>;
  return <div className={s.why} lang="fr" data-review-why>{lines.map((line, index) => <p key={index}><French text={line} context={text} /></p>)}</div>;
}
const upper = (text: string) => text.charAt(0).toLocaleUpperCase("fr") + text.slice(1);
