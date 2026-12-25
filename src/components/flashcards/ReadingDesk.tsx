// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { Fragment, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import PracticeAudioButton from "@/components/PracticeAudioButton";
import type { ReviewItem } from "@/components/quiz-system/results";
import { ErrorMessage } from "@/components/ui";
import ControlButton from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AnnouncementIcon, DialogueIcon, LessonIcon, RefreshIcon, TranslateIcon, iconSize } from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { readingPassageTitle } from "@/lib/schedule/reading-passage-title";
import { conversationIn, unmarked } from "@/lib/schedule/student-copy";
import { speakerGender } from "./DialogueText";
import ListeningAvatar from "./ListeningAvatar";
import { useReadingEnglish } from "./reading-english";
import s from "./ReadingDesk.module.css";

type Passage = { title: string; text: string; genre?: string; englishTranslation?: string };
type Lit = { id: string; number: number; quote: string; right: boolean; on: boolean };
const plain = (text: string) => text.replace(/[’‘]/g, "'").replace(/\s/g, " ");
/** Where a quote stands in a text, whatever its apostrophes and spaces. */
const find = (text: string, quote: string) => plain(text).indexOf(plain(quote).trim());
const sentencesOf = (text: string) => text.match(/[^.!?…]+[.!?…]+(?:\s*»)?\s*|[^.!?…]+$/gu) ?? [text];
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.reducedMotion === "true";

/** A passage's words, with the sentences that prove an answer lit once it is corrected. */
function Words({ text, whole, lit, onOpen }: { text: string; whole: string; lit: Lit[]; onOpen: (id: string) => void }) {
  const marks = lit.map((one) => ({ ...one, from: find(text, one.quote), to: 0 })).filter((one) => one.from >= 0).map((one) => ({ ...one, to: one.from + one.quote.trim().length })).sort((a, b) => a.from - b.from || Number(b.on) - Number(a.on));
  const out: ReactNode[] = [];
  let done = 0;
  for (const mark of marks) {
    if (mark.from < done) continue;
    if (mark.from > done) out.push(<InteractiveText key={`t${done}`} text={text.slice(done, mark.from)} contextText={whole} />);
    const open = () => onOpen(mark.id);
    // A real button would break the line: this one flows with the text.
    out.push(<span key={`m${mark.from}`} role="button" tabIndex={0} className={s.proof} data-proof={mark.id} data-on={mark.on || undefined} data-wrong={!mark.right || undefined} aria-label={`Question ${mark.number} : ${mark.quote}`} onClick={open} onKeyDown={(event: KeyboardEvent) => { if (event.key !== "Enter" && event.key !== " ") return; event.preventDefault(); open(); }}>{text.slice(mark.from, mark.to)}<sup>{mark.number}</sup></span>);
    done = mark.to;
  }
  out.push(<InteractiveText key={`t${done}`} text={text.slice(done)} contextText={whole} />);
  return <>{out.map((piece, index) => <Fragment key={index}>{piece}</Fragment>)}</>;
}

/** The text as one line, a stroke for each sentence, as long as it is: where the answers were. */
function TextLine({ passages, lit, onOpen }: { passages: Passage[]; lit: Lit[]; onOpen: (id: string) => void }) {
  return (
    <div className={s.line} role="group" aria-label="Où étaient les réponses">
      {passages.map((passage, side) => (
        <div key={side} data-side={side || undefined}>
          {passage.text.split(/\n+/).filter((part) => part.trim()).flatMap((part, block) => sentencesOf(part).map((sentence, index) => {
            const here = lit.filter((one) => find(sentence, one.quote) >= 0 || find(one.quote, sentence.trim()) >= 0);
            const mark = here.find((one) => one.on) ?? here[0];
            const stroke = <i data-right={mark ? mark.right : undefined} data-on={mark?.on || undefined} />;
            return <span key={`${block}-${index}`} data-start={(!index && block > 0) || undefined} style={{ "--long": sentence.length } as CSSProperties}>{mark ? <SurfaceButton aria-label={`La réponse ${mark.number} est ici`} onClick={() => onOpen(mark.id)}>{stroke}<small>{[...new Set(here.map((one) => one.number))].join(" ")}</small></SurfaceButton> : stroke}</span>;
          }))}
        </div>
      ))}
    </div>
  );
}

/**
 * A reading activity (redrawn 23 Dec 2026): the text first, across the page, one in two columns as in a
 * magazine, two side by side, a dialogue as one conversation in its own box; the question under it. Once
 * corrected, every proof is lit: pressing one opens its question, and a question leads back to its proof.
 */
export default function ReadingDesk({ passages, review, open, onOpen, children }: { passages: Passage[]; /** The corrected questions, once there are any. */ review: ReviewItem[]; open: string | null; onOpen: (id: string | null) => void; children: ReactNode }) {
  const page = useRef<HTMLElement>(null), questions = useRef<HTMLDivElement>(null);
  const lit = review.flatMap((item) => (item.evidence ?? []).map((one): Lit => ({ id: item.id, number: item.number, quote: one.quote, right: item.verdict === "correct", on: item.id === open })));
  const words = passages.reduce((sum, { text }) => sum + text.split(/\s+/).filter(Boolean).length, 0);
  const talks = passages.map(({ text }) => conversationIn(text)), talk = passages.length === 1 && talks[0].turns.length >= 2;
  const genre = passages.length > 1 ? (passages.length === 2 ? "Deux textes" : `${passages.length} textes`) : (passages[0]?.genre ?? (talk ? "Dialogue" : "Texte"));
  const Genre = talk ? DialogueIcon : /annonce/i.test(genre) ? AnnouncementIcon : LessonIcon;
  // A conversation scrolls in its own box, to the words that prove the answer in view.
  useEffect(() => {
    const box = page.current?.querySelector<HTMLElement>("[data-talk]"), proof = box?.querySelector("[data-proof][data-on]");
    if (box && proof) box.scrollTo({ top: box.scrollTop + proof.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 3 });
  }, [open]);
  const [english, setEnglish] = useState<number[]>([]);
  const tools = (side: number) => <Tools passage={passages[side]} name={passages.length > 1 ? `le texte ${"ABCDEFG"[side]}` : "le texte"} english={english.includes(side)} onEnglish={() => setEnglish(english.includes(side) ? english.filter((one) => one !== side) : [...english, side])} />;
  const show = (id: string) => {
    onOpen(id);
    requestAnimationFrame(() => questions.current?.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" }));
  };
  return (
    <div className={s.desk} data-reading-desk>
      <section ref={page} className={s.page} aria-label={passages.length > 1 ? "Les textes" : "Le texte"} data-reading-page>
        <header>
          <p><i><Genre size={iconSize.lg} aria-hidden="true" /></i><span><b>{genre}</b><small>{words} mots · environ {Math.max(1, Math.round(words / 130))} min de lecture</small></span></p>
          {passages.length === 1 && tools(0)}
        </header>
        {lit.length > 0 && <TextLine passages={passages} lit={lit} onOpen={show} />}
        <div className={s.texts} data-two={passages.length > 1 || undefined}>
          {passages.map((passage, side) => <TextArticle key={side} passage={passage} side={side} many={passages.length} talk={talks[side]} lit={lit} onOpen={show} english={english.includes(side)} tools={tools(side)} />)}
        </div>
      </section>
      <div ref={questions}>{children}</div>
    </div>
  );
}
const Tools = ({ passage, name, english, onEnglish }: { passage: Passage; name: string; english: boolean; onEnglish: () => void }) => (
  <div className={s.tools}>
    <PracticeAudioButton text={unmarked(passage.text)} label="Écouter le texte" accessibleLabel={`Écouter ${name}`} buttonClassName={s.listen} />
    <TooltipButton tooltip={english ? "Cacher l’anglais" : "Lire avec l’anglais"} aria-label={`Lire ${name} avec l’anglais`} aria-pressed={english} className={s.listen} onClick={onEnglish}><TranslateIcon size={iconSize.md} aria-hidden="true" /></TooltipButton>
  </div>
);
const blocks = (text: string) => text.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
const English = ({ children }: { children?: string }) => (children ? <span lang="en" className={`${s.english} motion-fade-in`} data-english>{children}</span> : null);
/** One text, as itself or as the conversation it is, its English under each part of it when it is wanted. */
function TextArticle({ passage, side, many, talk: { lead, turns }, lit, onOpen, english, tools }: { passage: Passage; side: number; many: number; talk: ReturnType<typeof conversationIn>; lit: Lit[]; onOpen: (id: string) => void; english: boolean; tools: ReactNode }) {
  const speakers = [...new Set(turns.map((turn) => turn.speaker))], title = readingPassageTitle(passage.title, many), talking = turns.length >= 2;
  const { english: whole, waiting, error, retry } = useReadingEnglish(unmarked(passage.text), passage.englishTranslation, english);
  // Part by part when both have the same parts (the English may start with its title); else in one piece, under the text.
  const said = talking && whole ? conversationIn(whole) : null, parts = talking ? [] : blocks(unmarked(passage.text)), all = whole ? blocks(unmarked(whole)) : [];
  const titled = !talking && all.length === parts.length + 1, inEnglish = titled ? all.slice(1) : all, matched = talking ? said?.turns.length === turns.length : inEnglish.length === parts.length;
  return (
    <article data-side={side || undefined} data-conversation={talking || undefined}>
      <div className={s.title}><h2><InteractiveText text={title} contextText={passage.text} /><English>{titled ? all[0] : undefined}</English></h2>{many > 1 && tools}</div>
      {talking ? (
        <>
          {lead.map((line, index) => <p key={index}><Words text={line} whole={passage.text} lit={lit} onOpen={onOpen} />{matched && <English>{said?.lead[index]}</English>}</p>)}
          <ol className={s.talk} data-talk tabIndex={0} aria-label="Le dialogue">
            {turns.map((turn, index) => {
              const order = speakers.indexOf(turn.speaker);
              return <li key={index} data-right={order % 2 || undefined}>{turns[index - 1]?.speaker !== turn.speaker && <ListeningAvatar seed={`${passage.title}:${side}:${turn.speaker}`} gender={speakerGender(turn.speaker, order)} small />}<p><b>{turn.speaker}{turn.about && <small>{turn.about}</small>}</b><Words text={turn.text} whole={passage.text} lit={lit} onOpen={onOpen} />{matched && <English>{said?.turns[index].text}</English>}</p></li>;
            })}
          </ol>
        </>
      ) : parts.map((paragraph, index) => <p key={index}><Words text={paragraph} whole={passage.text} lit={lit} onOpen={onOpen} />{matched && <English>{inEnglish[index]}</English>}</p>)}
      {whole && !matched && <p className={s.whole}><English>{unmarked(whole)}</English></p>}
      {waiting && <p role="status" className={s.whole}>La traduction arrive…</p>}
      {error && <div className={s.whole}><ErrorMessage message={error} report="Reading: translation" /><ControlButton size="row" icon={<RefreshIcon size={iconSize.md} aria-hidden="true" />} onClick={retry}>Réessayer</ControlButton></div>}
    </article>
  );
}

/** The one text a question is about: where its proof is, or the only one there is. */
export const textOfItem = (item: Pick<ReviewItem, "evidence">, passages: Passage[]) =>
  (passages.length === 1 ? passages[0] : passages.find(({ text }) => (item.evidence ?? []).some(({ quote }) => find(text, quote) >= 0)))?.text;

/** The words of the text that prove an answer, with what stands around them, the proof drawn in; a press goes to them. */
export function ReadingProof({ evidence, passages }: { evidence: ReviewItem["evidence"]; passages: Passage[] }) {
  const quotes = (evidence ?? []).flatMap(({ quote }) => {
    for (const { text } of passages) {
      const at = find(text, quote);
      if (at < 0) continue;
      const from = text.lastIndexOf("\n", at) + 1, end = text.indexOf("\n", at + quote.trim().length);
      const block = text.slice(from, end < 0 ? undefined : end), start = at - from;
      const speaker = block.match(/^([^:\n]{2,24})\s*:\s+/u);
      const before = block.slice(speaker && speaker[0].length <= start ? speaker[0].length : 0, start), after = block.slice(start + quote.trim().length);
      return [{ quote: block.slice(start, start + quote.trim().length), speaker: speaker && speaker[0].length <= start ? speaker[1] : "", before: before.length > 70 ? `… ${before.slice(-60).replace(/^\S*\s/u, "")}` : before, after: after.length > 70 ? `${after.slice(0, 60).replace(/\s\S*$/u, "")}…` : after }];
    }
    return [];
  });
  if (!quotes.length) return null;
  const alone = quotes.length === 1;
  return (
    <SurfaceButton className={s.excerpt} aria-label={`Voir dans le texte : ${quotes[0].quote}`} onClick={() => document.querySelector("[data-reading-page] [data-proof][data-on]")?.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" })} data-reading-proof>
      {quotes.map((one, index) => <p key={index} lang="fr">{one.speaker && <b>{one.speaker}</b>}{alone && <span>{one.before}</span>}<mark>{one.quote}</mark>{alone && <span>{one.after}</span>}</p>)}
    </SurfaceButton>
  );
}
