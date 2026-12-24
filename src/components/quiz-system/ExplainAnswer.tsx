// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { AskExplainIcon, AskSimplerIcon, CollapseIcon, CorrectIcon, DisclosureIcon, EvidenceIcon, FarIcon, FlagIcon, FormFaultIcon, InferenceIcon, LoadingIcon, NowhereIcon, OppositeIcon, ElsewhereIcon, TranslateIcon, WrongIcon, iconSize } from "@/components/ui/icons";
import type { AnswerExplanation, ExplainInput, ExplainMode, Fault } from "@/lib/quiz/explain-answer";
import { askedId, explain, keptExplanations, leaveOpen, pendingExplanation } from "@/lib/quiz/explanation-shelf";
import { answerSign } from "@/lib/quiz/truth";
import { French } from "./ChoiceQuestion";
import s from "./ExplainAnswer.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const, lg = { size: iconSize.lg, "aria-hidden": true } as const;
const MODES = [
  { id: "detail" as const, label: "Détaillé", icon: AskExplainIcon },
  { id: "simple" as const, label: "Plus simple", icon: AskSimplerIcon },
  { id: "english" as const, label: "English", icon: TranslateIcon },
];
/** Each kind of wrong answer has its own sign: it is seen before its note is read. */
const FAULT_LOOKS: Record<Fault, { icon: typeof CorrectIcon; fr: string; en: string }> = {
  absent: { icon: NowhereIcon, fr: "Rien ne le dit", en: "Nothing says so" },
  elsewhere: { icon: ElsewhereIcon, fr: "Vrai, mais ailleurs", en: "True of something else" },
  opposite: { icon: OppositeIcon, fr: "C’est le contraire", en: "The opposite is true" },
  too_far: { icon: FarIcon, fr: "Va trop loin", en: "Goes too far" },
  form: { icon: FormFaultIcon, fr: "Mauvaise forme", en: "Wrong form" },
};
const WORDS = {
  fr: { clue: "Le texte dit", said: "L’indice", meaning: "Autrement dit", so: "Donc", others: "Et les autres réponses ?", yours: "Votre réponse", tip: "Le réflexe" },
  en: { clue: "The text says", said: "The clue", meaning: "In other words", so: "So", others: "What about the other answers?", yours: "Your answer", tip: "Next time" },
};

function Told({ told, asked, english }: { told: AnswerExplanation; asked: Omit<ExplainInput, "mode">; english: boolean }) {
  const words = english ? WORDS.en : WORDS.fr, lang = english ? "en" : "fr", say = (text: string) => (english ? text : <French text={text} />);
  const others = told.options.flatMap((option, index) => (index === asked.correct ? [] : [{ ...option, index }])).sort((a, b) => Number(b.index === asked.chosen) - Number(a.index === asked.chosen));
  return (
    <div className={s.told}>
      <ol className={s.way}>
        <li className="motion-enter"><i><EvidenceIcon {...lg} /></i><b lang={lang}>{asked.text ? words.clue : words.said}</b><p lang="fr"><mark><French text={told.clue.replace(/^[«"“\s]+|[»"”\s]+$/gu, "")} /></mark></p></li>
        <li className="motion-enter"><i><InferenceIcon {...lg} /></i><b lang={lang}>{words.meaning}</b><p lang={lang}>{say(told.meaning)}</p></li>
        <li className="motion-enter" data-last><i><FlagIcon {...lg} /></i><b lang={lang}>{words.so}</b><p lang={lang}>{say(told.so)}</p><strong lang="fr"><i>{answerSign(asked.options, asked.correct)}</i><span><French text={asked.options[asked.correct]} /></span></strong></li>
      </ol>
      <h4 lang={lang}>{words.others}</h4>
      <ul className={s.others}>
        {others.map(({ index, fault, note }) => {
          const { icon: Icon, [english ? "en" : "fr"]: label } = FAULT_LOOKS[fault], mine = index === asked.chosen;
          return (
            <li key={index} className="motion-enter" data-mine={mine || undefined}>
              <p className={s.sign}><i><Icon {...lg} /></i><b lang={lang}>{label}</b><span aria-hidden="true">{answerSign(asked.options, index)}</span></p>
              <p className={s.said} lang="fr">{mine && <small lang={lang}>{words.yours}</small>}<del><French text={asked.options[index]} /></del></p>
              <p lang={lang}>{say(note)}</p>
            </li>
          );
        })}
      </ul>
      {told.tip && <p className={s.tip} lang={lang}><i><AskExplainIcon {...lg} /></i><span><b>{words.tip}</b>{say(told.tip)}</span></p>}
    </div>
  );
}

/**
 * The short reason, on a card of its own under the question and its answers, and the fuller one that unfolds
 * inside it when asked for (redrawn 24 Dec 2026: « graphically nicer, not just text », no floating buttons).
 * Nothing is asked before the button is pressed, only the question's own text goes with it, and what was
 * explained once is there again, open as it was left.
 */
export default function ExplainAnswer({ right, said, mine, english, onClue, ...asked }: Omit<ExplainInput, "mode"> & { /** The short reason: why the right answer is, then why the learner's isn't. */ right: string; /** The correction's own words on a right answer. */ said?: string; mine?: string; /** `right` is in English. */ english?: boolean; /** The words that settle it, once an explanation has found them: an older reading has no proof of its own. */ onClue?: (clue: string) => void }) {
  const id = askedId(asked);
  const [kept, setKept] = useState(() => keptExplanations(id)), [mode, setMode] = useState<ExplainMode | null>(kept.open), [loading, setLoading] = useState<ExplainMode | null>(() => pendingExplanation(id)?.mode ?? null), [error, setError] = useState("");
  const receive = (next: ExplainMode, answer: Promise<AnswerExplanation>, here: () => boolean) =>
    answer.then(
      (explanation) => { if (here()) { setKept((now) => ({ ...now, told: { ...now.told, [next]: explanation } })); setMode(next); setLoading(null); } },
      (cause: unknown) => { if (here()) { setError(cause instanceof Error ? cause.message : "L’explication n’a pas pu être préparée. Réessayez."); setLoading(null); } },
    );
  // Back on a question whose explanation was still being written.
  useEffect(() => {
    let here = true;
    const pending = pendingExplanation(id);
    if (pending) void receive(pending.mode, pending.answer, () => here);
    return () => { here = false; };
    // Once per question: its card is made anew with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  // Every way of telling it quotes the same text: any of them can light the words there.
  const clue = asked.text ? (kept.told.detail ?? kept.told.simple ?? kept.told.english)?.clue : undefined;
  const found = useRef(onClue);
  useEffect(() => { found.current = onClue; });
  useEffect(() => { if (clue) found.current?.(clue); }, [clue]);
  const show = (next: ExplainMode | null) => { setMode(next); leaveOpen(id, next); };
  const ask = (next: ExplainMode) => {
    setError("");
    if (kept.told[next]) return show(next);
    setLoading(next);
    void receive(next, explain(asked, next), () => true);
  };
  const told = mode && kept.told[mode], open = !!told || !!loading, any = MODES.find((one) => kept.told[one.id])?.id;
  return (
    <section className={s.card} data-explain-answer data-open={open || undefined} aria-label="Pourquoi cette réponse">
      {open ? (
        // The drawing says the short reason again, and better: it takes its place.
        <h4 className={s.title}>{mode === "english" ? "Why this answer" : "Pourquoi cette réponse"}</h4>
      ) : (right || mine) && (
        <div className={s.short}>
          {right && <div><i><CorrectIcon {...lg} /></i><p lang={english ? "en" : "fr"} data-review-why><b lang="fr">{answerSign(asked.options, asked.correct)}, parce que…</b>{english ? right : <French text={right} />}{said && <span lang="fr" data-review-comment><French text={said} /></span>}</p></div>}
          {mine && asked.chosen !== null && <div data-mine><i><WrongIcon {...lg} /></i><p lang="fr" data-review-comment><b>{answerSign(asked.options, asked.chosen)}, votre réponse</b><French text={mine} /></p></div>}
        </div>
      )}
      {error && <p role="alert" className={s.error}>{error}</p>}
      {loading ? <p role="status" className={s.wait}><LoadingIcon {...md} className="motion-turn" />Le chemin vers la réponse se dessine…</p> : told && <Told key={mode} told={told} asked={asked} english={mode === "english"} />}
      {open && (
        // The same strip as « Expliquer en détail », in equal parts: three ways to tell it, and folding it.
        <div role="group" aria-label="Façon d’expliquer" className={s.modes}>
          {MODES.map(({ id: one, label, icon: Icon }) => (
            <SurfaceButton key={one} aria-pressed={(loading ?? mode) === one} disabled={!!loading} onClick={() => ask(one)}>
              <i>{loading === one ? <LoadingIcon {...md} className="motion-turn" /> : <Icon {...md} />}</i>
              <b>{label}</b>
            </SurfaceButton>
          ))}
          <SurfaceButton disabled={!!loading} onClick={() => show(null)} aria-label="Replier l’explication"><i><CollapseIcon {...md} /></i><b>Replier</b></SurfaceButton>
        </div>
      )}
      {!open && (
        // The whole strip is the button: nothing loose beside it.
        <SurfaceButton className={s.open} onClick={() => ask(any ?? "detail")}>
          <i><AskExplainIcon {...lg} /></i>
          <span><b>{any ? "Revoir l’explication" : "Expliquer en détail"}</b><small>{any ? "Elle est gardée ici." : "Le chemin vers la réponse, pas à pas."}</small></span>
          <DisclosureIcon {...lg} />
        </SurfaceButton>
      )}
    </section>
  );
}
