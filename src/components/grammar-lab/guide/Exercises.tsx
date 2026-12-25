// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import GrammarInteractiveText from "@/components/grammar/GrammarInteractiveText";
import type { PracticeSession } from "@/components/practice-quiz";
import type { ChoiceQuestionData } from "@/components/quiz-system/choice";
import FormatQuestionView from "@/components/quiz-system/FormatQuestionView";
import type { BuildQuestionData, FormatAnswer, FormatGrade, FormatQuestionData, GapTextAnswer, GapTextGrade, GapTextQuestionData, MatchAnswer, MatchGrade, MatchQuestionData, RepeatQuestionData } from "@/components/quiz-system/formats";
import { ErrorMessage, post } from "@/components/ui";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AddIcon, AiIcon, AskQuizIcon, CloseIcon, ConfirmIcon, CorrectIcon, DeleteIcon, FlagIcon, LoadingIcon, NextIcon, PlayIcon, PreviousIcon, RefreshIcon, iconSize } from "@/components/ui/icons";
import { activityIsAnswered } from "@/components/flashcards/activity-quiz";
import type { GuideLesson } from "@/lib/grammar-guide/to-studio";
import { contextTitle, openTutor } from "@/lib/tutor/open";
import { useAIProvider } from "@/lib/use-ai-provider";
import { Find } from "../tab/shared";
import { API, openTry, read, useTry, type OneTry, type Series, type SeriesPage, type Try } from "./exercise-session";
import g from "./Guide.module.css";
import { Hear } from "./Hear";
import s from "./Exercises.module.css";

const lg = { size: iconSize.lg, "aria-hidden": true } as const, md = { size: iconSize.md, "aria-hidden": true } as const;
const tight = (text: string) => text.replace(/ ([?:!;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0").replace(/'/g, "’");
const Words = ({ children }: { children: string }) => <GrammarInteractiveText text={tight(children)} wordTabStops={false} />;
/** The ways to work, each shown by what one does in it. None is typed. */
const KINDS: [string, string, ReactNode][] = [
  ["choice", "Choisir", <><rect x="4" y="4" width="56" height="9" rx="4.5" /><rect x="4" y="17" width="56" height="9" rx="4.5" data-main="" /><rect x="4" y="30" width="56" height="9" rx="4.5" /></>],
  ["sentence_builder", "Assembler", <><rect x="2" y="8" width="17" height="12" rx="4" data-main="" /><rect x="23" y="8" width="13" height="12" rx="4" /><rect x="40" y="8" width="22" height="12" rx="4" /><path d="M4 33h56" data-line="" /></>],
  ["matching", "Associer", <><circle cx="10" cy="10" r="6" data-main="" /><circle cx="10" cy="33" r="6" /><circle cx="54" cy="10" r="6" /><circle cx="54" cy="33" r="6" data-main="" /><path d="M16 12 48 31" data-line="main" /></>],
  ["listen_repeat", "Écouter et répéter", <><path d="M6 17v9M14 11v21M22 6v31M30 13v17" data-line="main" /><path d="M42 10h12a6 6 0 0 1 6 6v8a6 6 0 0 1-6 6h-3l-6 6v-6h-3a6 6 0 0 1-6-6v-8a6 6 0 0 1 6-6z" /></>],
  ["listen_build", "Écouter et assembler", <><path d="M6 13v9M14 7v21M22 3v29M30 10v15" data-line="main" /><rect x="38" y="6" width="22" height="11" rx="4" /><rect x="38" y="22" width="16" height="11" rx="4" data-main="" /></>],
  ["conversation_gaps", "Dialoguer", <><rect x="2" y="3" width="38" height="15" rx="7" /><rect x="24" y="24" width="38" height="15" rx="7" data-main="" /></>],
];
const PACES: [number, string][] = [[4, "court"], [6, "bien"], [8, "plus long"], [10, "à fond"]];
/** The series one is on, found again at the next visit. */
function keepPlace(key: string, setId: string) {
  try { localStorage.setItem(key, JSON.stringify({ setId, filter: "all" })); } catch { /* this visit only */ }
}
type Screen = { is: "cover" } | { is: "new" } | { is: "try"; session: PracticeSession };
const emptyPage: SeriesPage = { sets: [], total: 0, page: 0 };

/** A lesson's exercises, the third page of its book: the series on the left, one thing to do on the right. */
export default function Exercises({ lesson, english }: { lesson: GuideLesson; english: boolean }) {
  const { provider, ready } = useAIProvider(), { confirm, confirmDialog } = useConfirmDialog();
  const [list, setList] = useState<SeriesPage>(emptyPage), [page, setPage] = useState(0), [query, setQuery] = useState(""), [chosen, setChosen] = useState<Series | null>(null), [tries, setTries] = useState<Try[]>([]);
  const [screen, setScreen] = useState<Screen>({ is: "cover" }), [loading, setLoading] = useState(true), [opening, setOpening] = useState(false), [making, setMaking] = useState(false), [error, setError] = useState(""), [refused, setRefused] = useState(""), key = `frenchprep.studio.exercise-selection:${lesson.id}`;
  const now = useRef({ screen, chosen }); now.current = { screen, chosen };
  const fail = (cause: unknown) => setError(cause instanceof Error ? cause.message : "Les exercices n’ont pas pu être lus.");
  const refresh = useCallback(async () => { const next = await read<SeriesPage>({ lessonId: lesson.id, page, search: query }); setList(next); return next; }, [lesson.id, page, query]);
  const choose = useCallback((one: Series) => { setChosen(one); setTries([]); setScreen({ is: "cover" }); setError(""); keepPlace(key, one.id); }, [key]);
  const triesOf = useCallback(async (id: string) => { const { attempts } = await read<{ attempts: Try[] }>({ setId: id }); if (now.current.chosen?.id === id) setTries(attempts); }, []);
  // The lesson's own series is made the first time; then one finds the series one was on.
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const { setId } = await post<{ setId: string | null }>(API, { action: "initialize", lessonId: lesson.id }), first = await read<SeriesPage>({ lessonId: lesson.id });
        let saved: Series | undefined;
        try { const id = JSON.parse(localStorage.getItem(key) || "null")?.setId; saved = first.sets.find((one) => one.id === id) ?? (id ? await read<Series>({ setInfo: id }) : undefined); } catch { /* a series deleted since */ }
        if (!active) return;
        setList(first);
        const one = saved ?? first.sets.find((item) => item.id === setId) ?? first.sets[0];
        if (one) setChosen(one); else setScreen({ is: "new" });
      } catch (cause) { if (active) fail(cause); } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [lesson.id, key]);
  useEffect(() => { if (loading) return; const timer = setTimeout(() => void refresh().catch(fail), 200); return () => clearTimeout(timer); }, [refresh, loading]);
  useEffect(() => { if (chosen && screen.is === "cover") void triesOf(chosen.id).catch(fail); }, [chosen, screen.is, triesOf]);
  const start = async (options: Parameters<typeof openTry>[1] = {}) => {
    if (!chosen || opening) return;
    setOpening(true); setError("");
    try { setScreen({ is: "try", session: await openTry(chosen.id, options) }); } catch (cause) { fail(cause); } finally { setOpening(false); }
  };
  const back = () => { setScreen({ is: "cover" }); void refresh().catch(fail); };
  const remove = async (id: string, kind: "set" | "attempt") => {
    if (!(await confirm({ title: kind === "set" ? "Supprimer cette série ?" : "Supprimer cet essai ?", message: kind === "set" ? "Ses essais seront supprimés aussi. La leçon et les autres séries restent." : "La série et vos autres essais restent.", confirmLabel: kind === "set" ? "Supprimer la série" : "Supprimer l’essai", destructive: true }))) return;
    try {
      await post(API, { action: "delete", id, kind });
      const next = await refresh();
      if (kind === "attempt") setScreen({ is: "cover" });
      else if (next.sets[0]) choose(next.sets[0]);
      else { setChosen(null); setScreen({ is: "new" }); }
    } catch (cause) { fail(cause); }
  };
  const make = async (wanted: Wanted) => {
    setMaking(true); setRefused("");
    // The series already there stay in use while this one is written.
    if (chosen) setScreen({ is: "cover" });
    try {
      const { setId } = await post<{ setId: string }>(`${API}/generate`, { lessonId: lesson.id, provider, ...wanted });
      const made = await read<Series>({ setInfo: setId });
      setPage(0); setQuery(""); setList(await read<SeriesPage>({ lessonId: lesson.id }));
      if (now.current.screen.is !== "try") choose(made);
    } catch (cause) { setRefused(cause instanceof Error ? cause.message : "La série n’a pas pu être créée."); if (now.current.screen.is !== "try") setScreen({ is: "new" }); } finally { setMaking(false); }
  };
  const pages = Math.ceil(list.total / 10);
  return (
    <section className={`${g.book} ${s.exercises}`} aria-label="Exercices">
      <nav aria-label="Mes séries" className={s.list}>
        <SurfaceButton className={s.add} aria-current={screen.is === "new" ? "true" : undefined} disabled={making} onClick={() => setScreen({ is: "new" })}><i>{making ? <LoadingIcon {...lg} className="motion-turn" /> : <AddIcon {...lg} />}</i><span aria-live="polite">{making ? "Une série s’écrit…" : "Nouvelle série"}</span></SurfaceButton>
        <div>
          <p>Mes séries</p>
          {(list.total > 10 || query) && <Find label="Chercher dans mes séries" placeholder="Chercher" value={query} onChange={(value) => { setQuery(value); setPage(0); }} />}
          {list.sets.map((one) => <SurfaceButton key={one.id} title={one.title} aria-current={screen.is !== "new" && one.id === chosen?.id ? "true" : undefined} onClick={() => choose(one)}><Ring one={one} /><span>{one.title}</span></SurfaceButton>)}
          {!loading && !list.sets.length && <p>{query ? "Aucune série de ce nom." : "Vos séries prendront place ici."}</p>}
          {pages > 1 && <span className={g.pager}><TooltipButton tooltip="Séries précédentes" aria-label="Séries précédentes" disabled={!page} onClick={() => setPage(page - 1)}><PreviousIcon {...lg} /></TooltipButton>{page + 1}/{pages}<TooltipButton tooltip="Séries suivantes" aria-label="Séries suivantes" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}><NextIcon {...lg} /></TooltipButton></span>}
        </div>
      </nav>
      <article key={screen.is === "try" ? screen.session.id : `${screen.is}${chosen?.id}`} className={s.leaf} aria-busy={loading || opening}>
        {screen.is === "new" ? <Composer off={making || !ready} error={refused} onMake={(wanted) => void make(wanted)} />
          : screen.is === "try" ? <Attempt session={screen.session} english={english} lesson={lesson} onAgain={() => void start({ replay: true })} onClose={back} onDelete={() => void remove(screen.session.id, "attempt")} />
          : chosen ? <Cover one={chosen} tries={tries} error={error} busy={opening} onStart={(options) => void start(options)} onDelete={() => void remove(chosen.id, "set")} /> : <div><ErrorMessage message={error} report="Grammar: exercises" /></div>}
      </article>
      {confirmDialog}
    </section>
  );
}

/** How far one is, or how well it went, without a word. */
function Ring({ one: { latestAttempt: last } }: { one: Series }) {
  const done = last?.status === "completed", share = last ? (done ? last.score : last.answered) / last.total : 0;
  return <svg viewBox="0 0 24 24" role="img" className={s.ring} data-done={done || undefined} aria-label={!last ? "Pas commencée" : done ? `${last.score} sur ${last.total}` : `En cours, ${last.answered} sur ${last.total}`}><circle cx="12" cy="12" r="9" />{share > 0 && <circle cx="12" cy="12" r="9" pathLength="100" strokeDasharray={`${share * 100} 100`} />}</svg>;
}
function Cover({ one, tries, error, busy, onStart, onDelete }: { one: Series; tries: Try[]; error: string; busy: boolean; onStart: (options?: Parameters<typeof openTry>[1]) => void; onDelete: () => void }) {
  const active = tries.find((item) => item.status !== "completed"), done = tries.filter((item) => item.status === "completed"), last = done[0];
  const day = (iso: string) => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" }).format(new Date(iso));
  return (
    <div className={s.cover}>
      <header><h2>{tight(one.title)}</h2>{one.source === "generated" && <TooltipButton tooltip="Supprimer la série" aria-label="Supprimer la série" className={g.round} onClick={onDelete}><DeleteIcon {...lg} /></TooltipButton>}</header>
      <div>
        <strong className={s.score}>{last && !active ? <><b>{last.score}</b>/{last.total}</> : <b>{one.count}</b>}</strong>
        <p className={g.text}>{active ? `questions, ${active.answered} déjà faite${active.answered > 1 ? "s" : ""}` : last ? `votre dernier essai, le ${day(last.updatedAt)}` : "questions"}</p>
        {done.length > 0 && <ol className={s.tries} aria-label="Mes essais">{done.slice(0, 8).reverse().map((item) => <li key={item.id}><TooltipButton tooltip={day(item.updatedAt)} aria-label={`Essai du ${day(item.updatedAt)} : ${item.score} sur ${item.total}. Voir les résultats`} style={{ "--share": item.score / item.total } as CSSProperties} onClick={() => onStart({ sessionId: item.id, review: true })}><i /><b>{item.score}</b></TooltipButton></li>)}</ol>}
        <ErrorMessage message={error} report="Grammar: exercises" />
      </div>
      <footer>
        <SurfaceButton className={g.go} disabled={busy} onClick={() => onStart(active ? { sessionId: active.id } : { replay: !!last })}>{active ? "Reprendre" : last ? "Nouvel essai" : "Commencer"}<i>{busy ? <LoadingIcon {...lg} className="motion-turn" /> : <PlayIcon {...lg} />}</i></SurfaceButton>
        {active && <SurfaceButton className={g.quiet} disabled={busy} onClick={() => onStart({ replay: true })}><RefreshIcon {...md} />Nouvel essai</SurfaceButton>}
      </footer>
    </div>
  );
}

/* ---- One try: a question at a time, then what is worth seeing again. ---- */
type AttemptProps = { session: PracticeSession; english: boolean; lesson: GuideLesson; onAgain: () => void; onClose: () => void; onDelete: () => void };
function Attempt({ session, english, lesson, onAgain, onClose, onDelete }: AttemptProps) {
  const t = useTry(session);
  return t.ended ? <End t={t} english={english} onAgain={onAgain} onClose={onClose} onDelete={onDelete} /> : <Play t={t} english={english} lesson={lesson} />;
}
/** What is read first in a question, and the small line that says what to do with it. */
const said = ({ prompt }: { prompt: { text: string; instruction?: string; sourceText?: string } }) => {
  const gap = prompt.sourceText && /_{2,}/.test(prompt.sourceText);
  return gap ? { big: prompt.sourceText!, small: prompt.instruction || (prompt.text !== prompt.sourceText ? prompt.text : "") } : { big: prompt.text, small: prompt.instruction && prompt.instruction !== prompt.text ? prompt.instruction : "", quote: prompt.sourceText && !prompt.text.includes(prompt.sourceText) ? prompt.sourceText : "" };
};
function Play({ t, english, lesson }: { t: OneTry; english: boolean; lesson: GuideLesson }) {
  const { question, grade, answer } = t, own = question.kind !== "legacyTyped", repeat = question.kind === "repeat", read = question.kind === "legacyTyped", flagged = t.flags.includes(question.id);
  const ready = !grade && !read && question.kind !== "choice" && (repeat || activityIsAnswered(question, answer)), why = grade && ((english && grade.whyEnglish) || grade.why), onward = grade || read, main = () => (onward ? t.next() : ready ? void t.check(repeat ? true : undefined) : undefined);
  // 1, 2, 3 answer; Enter does what the main button does. A button that has the keyboard keeps its own.
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.ctrlKey || event.metaKey || event.altKey || target.closest("input, textarea, select, dialog, [contenteditable=true]")) return;
      const at = Number(event.key) - 1;
      if (question.kind === "choice" && !grade && at >= 0 && at < question.options.length) { event.preventDefault(); void t.check(at); }
      else if (event.key === "Enter" && !target.closest("button, a, [role=button]")) { event.preventDefault(); main(); }
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  });
  const ask = () => openTutor({ context: { kind: "quiz-question", title: contextTitle(lesson.title, said(question as ChoiceQuestionData).big), text: `${said(question as ChoiceQuestionData).small} ${said(question as ChoiceQuestionData).big}`.trim(), learnerAnswer: question.kind === "choice" ? question.options[answer as number] : undefined, rightAnswer: t.rightOf(question.id)?.correctedSentence || t.rightOf(question.id)?.expectedAnswer } });
  return (
    <div className={s.play}>
      <header>
        <div role="group" aria-label="Les questions" className={s.bars}>{t.questions.map((one, index) => { const verdict = t.grades[one.id]?.verdict, marked = t.flags.includes(one.id); return <TooltipButton key={one.id} tooltip={`Question ${index + 1}${marked ? ", à revoir" : ""}`} aria-label={`Question ${index + 1}${verdict ? (verdict === "correct" ? ", juste" : ", à corriger") : ""}${marked ? ", à revoir" : ""}`} aria-current={one.id === question.id ? "step" : undefined} data-state={verdict ? (verdict === "correct" ? "right" : "wrong") : undefined} data-flag={marked || undefined} onClick={() => t.open(one.id)}><i /></TooltipButton>; })}</div>
        <TooltipButton tooltip={flagged ? "Ne plus marquer" : "Marquer pour y revenir"} aria-label="Marquer pour y revenir" aria-pressed={flagged} className={g.round} onClick={t.flag}><FlagIcon {...lg} fill={flagged ? "currentColor" : "none"} /></TooltipButton>
      </header>
      <div className={s.question} key={question.id} data-own={own || undefined}>
        {question.kind === "choice" ? <Choice t={t} question={question} /> : question.kind === "match" ? <Match t={t} question={question} /> : question.kind === "build" ? <Build t={t} question={question} /> : question.kind === "gapText" ? <Talk t={t} question={question} english={english} /> : question.kind === "repeat" ? <Repeat question={question} english={english} />
          : <FormatQuestionView question={question as FormatQuestionData} number={t.place + 1} answer={answer as FormatAnswer | undefined} setAnswer={t.setAnswer} locked={!!grade || t.busy} revealed={!!grade} grade={grade as FormatGrade | null} />}
        <ErrorMessage message={t.error} report="Grammar: an answer" />
      </div>
      <footer>
        {own && why ? <p aria-live="polite" className={g.text} lang={english && grade?.whyEnglish ? "en" : "fr"}>{english && grade?.whyEnglish ? why : <Words>{why}</Words>}</p> : <span />}
        <span className={s.after}>
          {grade && grade.verdict !== "correct" && <><TooltipButton tooltip="Demander au tuteur" aria-label="Demander au tuteur" className={g.round} onClick={ask}><AskQuizIcon {...lg} /></TooltipButton><TooltipButton tooltip="Réessayer" aria-label="Réessayer" className={g.round} onClick={t.again}><RefreshIcon {...lg} /></TooltipButton></>}
          {onward ? <SurfaceButton className={g.go} onClick={main}>{t.last ? "Voir le bilan" : "Continuer"}<i><NextIcon {...lg} /></i></SurfaceButton> : question.kind !== "choice" && <SurfaceButton className={g.go} disabled={!ready || t.busy} onClick={main}>{repeat ? "Je l’ai dite" : "Vérifier"}<i>{t.busy ? <LoadingIcon {...lg} className="motion-turn" /> : <ConfirmIcon {...lg} />}</i></SurfaceButton>}
        </span>
      </footer>
    </div>
  );
}
function Stem({ question, filled, sound }: { question: { prompt: { text: string; instruction?: string; sourceText?: string } }; filled?: string; sound?: string }) {
  const { big, small, quote } = said(question);
  return (
    <div className={s.stem}>
      {small && <p className={g.text} data-soft=""><Words>{small}</Words></p>}
      <h2 lang="fr">{big.split(/_{2,}/).map((part, at) => <span key={at}>{at > 0 && <u data-filled={filled !== undefined || undefined}>{filled !== undefined ? tight(filled) : "\u2003\u2003"}</u>}{part && <Words>{part}</Words>}</span>)}{sound && <Hear text={sound} />}</h2>
      {quote && <p className={s.quote} lang="fr"><Words>{quote}</Words></p>}
    </div>
  );
}
function Choice({ t, question }: { t: OneTry; question: ChoiceQuestionData }) {
  const right = (t.grade as { correctIndex?: number } | null)?.correctIndex, open = !t.grade, { big } = said(question), filled = right !== undefined && /_{2,}/.test(big) ? question.options[right] : undefined;
  return (
    <>
      {/* Heard before the answer only when the question is one to hear: a gap read aloud would be a gap. */}
      <Stem question={question} filled={filled} sound={question.audioText ?? (open ? undefined : filled !== undefined ? big.replace(/_{2,}/, filled) : undefined)} />
      <div className={s.options} role="group" aria-label="Réponses" data-many={question.options.length > 3 || undefined}>{question.options.map((option, at) => <SurfaceButton key={at} lang="fr" aria-disabled={!open || t.busy || undefined} aria-pressed={t.answer === at} data-state={open ? undefined : at === right ? "right" : at === t.answer ? "wrong" : "off"} onClick={() => void t.check(at)}><kbd aria-hidden="true">{at + 1}</kbd><span>{tight(option)}</span>{!open && at === right ? <CorrectIcon {...lg} /> : !open && at === t.answer ? <CloseIcon {...lg} /> : null}</SurfaceButton>)}</div>
    </>
  );
}
function Build({ t, question }: { t: OneTry; question: BuildQuestionData }) {
  const placed = (t.answer as number[] | undefined) ?? [], open = !t.grade, right = t.grade?.verdict === "correct", answer = t.rightOf(question.id)?.expectedAnswer;
  return (
    <>
      {question.audioText && open ? <><p className={g.text} data-soft=""><Words>{question.prompt.text}</Words></p><div className={s.repeat}><Hear large text={question.audioText} /></div></> : <Stem question={question} sound={question.audioText} />}
      <div className={s.line} role="group" aria-label="Votre phrase" data-state={open ? undefined : right ? "right" : "wrong"} lang="fr">{placed.map((index) => <SurfaceButton key={index} disabled={!open} onClick={() => t.setAnswer(placed.filter((one) => one !== index))}>{tight(question.tokens[index])}</SurfaceButton>)}</div>
      {open ? <div className={s.pieces} role="group" aria-label="Morceaux" lang="fr">{question.tokens.map((token, index) => <SurfaceButton key={index} disabled={placed.includes(index)} onClick={() => t.setAnswer([...placed, index])}>{tight(token)}</SurfaceButton>)}</div> : !right && answer && <p className={s.answer} data-state="right" lang="fr"><CorrectIcon {...lg} /><span><Words>{answer}</Words></span><Hear text={answer} /></p>}
    </>
  );
}
/** A sentence to hear and to say aloud; nobody marks the voice. */
function Repeat({ question, english }: { question: RepeatQuestionData; english: boolean }) {
  return (
    <>
      <p className={g.text} data-soft=""><Words>{question.prompt.text}</Words></p>
      <div className={s.repeat}><Hear large text={question.audioText} /><h2 lang="fr"><Words>{question.audioText}</Words></h2></div>
      {english && question.prompt.textEnglish && <p className={g.text} data-soft="" lang="en">{question.prompt.textEnglish}</p>}
    </>
  );
}
/** A conversation with holes: the one being filled is lit in its line, its words wait below. */
function Talk({ t, question, english }: { t: OneTry; question: GapTextQuestionData; english: boolean }) {
  const picks = (t.answer as GapTextAnswer | undefined) ?? {}, open = !t.grade, right = (t.grade as GapTextGrade | null)?.correct, [at, setAt] = useState<string | null>(null);
  const now = question.gaps.find((gap) => gap.id === at) ?? question.gaps.find((gap) => picks[gap.id] === undefined) ?? question.gaps.at(-1)!;
  const pick = (index: number) => { t.setAnswer({ ...picks, [now.id]: index }); setAt(null); };
  const hole = (id: string) => {
    const gap = question.gaps.find((one) => one.id === id), chosen = gap?.options[picks[id]];
    if (!gap) return null;
    if (!open && right) { const good = gap.options[right[id]]; return right[id] === picks[id] ? <u data-state="right">{tight(good)}</u> : <><s>{chosen && tight(chosen)}</s> <u data-state="right">{tight(good)}</u></>; }
    return <SurfaceButton aria-label={`Trou ${question.gaps.indexOf(gap) + 1}${chosen ? ` : ${chosen}` : ""}`} aria-current={gap === now ? "true" : undefined} disabled={!open} onClick={() => setAt(id)}>{chosen ? tight(chosen) : "\u2003\u2003"}</SurfaceButton>;
  };
  return (
    <>
      <p className={g.text} data-soft=""><Words>{question.prompt.text}</Words></p>
      <ol className={s.talk} lang="fr">{question.turns.map((turn, index) => <li key={index} data-side={turn.speaker === "B" ? "right" : undefined}>{question.speakerNames && <small>{question.speakerNames[turn.speaker]}</small>}<span>{turn.french.split(/(\{\{[^}]+\}\})/).map((part, place) => <span key={place}>{part.startsWith("{{") ? hole(part.slice(2, -2)) : part.trim() ? <Words>{part}</Words> : part}</span>)}</span>{english && <em lang="en">{turn.english}</em>}</li>)}</ol>
      {open && <div className={s.pieces} role="group" aria-label={`Pour le trou ${question.gaps.indexOf(now) + 1}`} lang="fr">{now.options.map((option, index) => <SurfaceButton key={index} aria-pressed={picks[now.id] === index} onClick={() => pick(index)}>{tight(option)}</SurfaceButton>)}</div>}
    </>
  );
}
function Match({ t, question }: { t: OneTry; question: MatchQuestionData }) {
  const [held, setHeld] = useState<string | null>(null), pairs = (t.answer as MatchAnswer | undefined) ?? {}, open = !t.grade, key = (t.grade as MatchGrade | null)?.pairs;
  const join = (right: string) => { if (held === null) return; t.setAnswer({ ...Object.fromEntries(Object.entries(pairs).filter(([left, to]) => to !== right && left !== held)), [held]: right }); setHeld(null); };
  const ok = (left: string) => (open || !key ? undefined : key.some((pair) => pair.left === left && pair.right === pairs[left]) ? "right" : "wrong"), of = (right: string) => question.lefts.find((left) => pairs[left] === right);
  return (
    <>
      <Stem question={question} />
      <div className={s.match}>
        <ul lang={question.leftLanguage} aria-label="À associer">{question.lefts.map((left, at) => <li key={left}><SurfaceButton disabled={!open} aria-pressed={held === left} data-pair={pairs[left] ? at + 1 : undefined} data-state={ok(left)} onClick={() => setHeld(held === left ? null : left)}>{tight(left)}</SurfaceButton>{ok(left) === "wrong" && <small>{tight(key!.find((pair) => pair.left === left)?.right ?? "")}</small>}</li>)}</ul>
        <ul lang={question.rightLanguage} aria-label="Avec">{question.rights.map((right, at) => { const left = of(right); return <li key={at}><SurfaceButton disabled={!open || held === null} data-pair={left ? question.lefts.indexOf(left) + 1 : undefined} data-state={left ? ok(left) : undefined} onClick={() => join(right)}>{tight(right)}</SurfaceButton></li>; })}</ul>
      </div>
    </>
  );
}
function End({ t, english, onAgain, onClose, onDelete }: { t: OneTry; english: boolean; onAgain: () => void; onClose: () => void; onDelete: () => void }) {
  const [page, setPage] = useState(0), items = t.review(), counted = items.filter((item) => item.verdict !== "not_recorded"), missed = counted.filter((item) => item.verdict !== "correct"), pages = Math.ceil(missed.length / 3), first = items.filter((item) => t.rightOf(item.id)?.firstAttemptCorrect).length;
  /** The sentence as it should be said, not only the word that was missing. */
  const right = (item: (typeof items)[number]) => { const feedback = t.rightOf(item.id), gap = [item.sourceText, item.prompt].find((text) => text && /_{2,}/.test(text)), option = feedback?.correctedQuestion?.options?.[feedback.correctIndex]; return feedback?.correctedSentence || (gap && option ? gap.replace(/_{2,}/, option) : option || feedback?.expectedAnswer || item.prompt); };
  return (
    <div className={s.cover}>
      <header><h2>Le bilan</h2><TooltipButton tooltip="Supprimer cet essai" aria-label="Supprimer cet essai" className={g.round} onClick={onDelete}><DeleteIcon {...lg} /></TooltipButton></header>
      <div>
        <strong className={s.score}><b>{counted.length - missed.length}</b>/{counted.length}</strong>
        {missed.length ? <><p className={g.text}>À revoir</p><ul className={s.missed} lang="fr">{missed.slice(page * 3, page * 3 + 3).map((item) => { const feedback = t.rightOf(item.id), why = (english && feedback?.explanationEnglish) || feedback?.explanation; return <li key={item.id}><b><Words>{right(item)}</Words></b>{why && <span lang={english && feedback?.explanationEnglish ? "en" : "fr"}>{tight(why)}</span>}</li>; })}</ul>{pages > 1 && <span className={g.pager}><TooltipButton tooltip="Précédent" aria-label="Précédent" disabled={!page} onClick={() => setPage(page - 1)}><PreviousIcon {...lg} /></TooltipButton>{page + 1}/{pages}<TooltipButton tooltip="Suivant" aria-label="Suivant" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}><NextIcon {...lg} /></TooltipButton></span>}</>
          : <p className={g.text}>Tout est juste{first < counted.length ? `, dont ${first} du premier coup` : ""}.</p>}
      </div>
      <footer>
        {missed.length > 0 ? <SurfaceButton className={g.go} onClick={t.mistakes}>Refaire mes erreurs<i><RefreshIcon {...lg} /></i></SurfaceButton> : <SurfaceButton className={g.go} onClick={onAgain}>Nouvel essai<i><PlayIcon {...lg} /></i></SurfaceButton>}
        <SurfaceButton className={g.quiet} onClick={onClose}>Voir la série</SurfaceButton>
      </footer>
    </div>
  );
}

/* ---- A new series ---- */
type Wanted = { format: string; count: number; focus: string; requestId: string };
function Composer({ off, error, onMake }: { off: boolean; error: string; onMake: (wanted: Wanted) => void }) {
  const [kinds, setKinds] = useState<string[]>([]), [many, setMany] = useState(6), [focus, setFocus] = useState(""), count = Math.max(many, PACES.find(([n]) => n >= kinds.length)?.[0] ?? 10);
  // The same wish sent again after a failure is the same series.
  const request = useRef({ wish: "", id: "" });
  const send = () => { const wish = JSON.stringify([kinds, count, focus]); if (request.current.wish !== wish) request.current = { wish, id: crypto.randomUUID() }; onMake({ format: kinds.join(",") || "mixed", count, focus: focus.trim(), requestId: request.current.id }); };
  return (
    <form className={s.composer} aria-label="Nouvelle série" onSubmit={(event) => { event.preventDefault(); send(); }}>
      <header><h2>{kinds.length ? "Une série à votre goût" : "Un peu de tout"}</h2></header>
      <div>
        <div className={s.kinds} role="group" aria-label="Types d’exercices">{KINDS.map(([id, name, drawing], at) => <SurfaceButton key={id} type="button" style={{ "--n": at } as CSSProperties} aria-pressed={kinds.includes(id)} onClick={() => setKinds((all) => (all.includes(id) ? all.filter((one) => one !== id) : [...all, id]))}><svg viewBox="0 0 64 43" aria-hidden="true">{drawing}</svg>{name}</SurfaceButton>)}</div>
        <div className={s.many} role="radiogroup" aria-label="Nombre de questions">{PACES.map(([n, name]) => <SurfaceButton key={n} type="button" role="radio" aria-checked={count === n} disabled={n < kinds.length} onClick={() => setMany(n)}><b>{n}</b>{name}</SurfaceButton>)}</div>
        <label className={s.about}><input value={focus} maxLength={600} onChange={(event) => setFocus(event.target.value)} placeholder="Sur quoi ? Un rendez-vous chez le médecin…" aria-label="Une situation" /></label>
        <div className={s.ideas}>{["Au quotidien", "Au travail", "En voyage", "Préparer un examen"].map((idea) => <SurfaceButton key={idea} type="button" aria-pressed={focus === idea} onClick={() => setFocus(focus === idea ? "" : idea)}>{idea}</SurfaceButton>)}</div>
        <ErrorMessage message={error} report="Grammar: a new series" />
      </div>
      <footer><SurfaceButton type="submit" className={g.go} disabled={off}>Créer {count} questions<i><AiIcon {...lg} /></i></SurfaceButton></footer>
    </form>
  );
}
