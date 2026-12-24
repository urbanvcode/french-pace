// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { useSavedText } from "@/lib/use-saved-text";
import { useAIProvider } from "@/lib/use-ai-provider";
import { getErrorTypeMeta, type SentenceEvalState } from "@/lib/word-card-data";
import { ErrorMessage, post } from "@/components/ui";
import PracticeFormatIcon from "@/components/PracticeFormatIcon";
import ExerciseQuiz from "../ExerciseQuiz";
import { FAMILIES, LEVELS, useExercises } from "./useExercises";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import SoundBars from "@/components/ui/SoundBars";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { ActivityIcon, AiIcon, AntonymIcon, AskQuizIcon, BackIcon, ConcealIcon, CopyIcon, CorrectIcon, EditIcon, GoIcon, HintIcon, HistoryIcon, LinkIcon, ListenIcon, LoadingIcon, NextIcon, PreviousIcon, RestartIcon, RevealIcon, SynonymIcon, TranslateIcon, WordFamilyIcon, WrongIcon, iconSize } from "@/components/ui/icons";
import type { WordDetails } from "@/lib/vocabulary";
import { English, Main, Tool } from "./Bits";
import { key, type Word } from "./model";
import s from "./Words.module.css";
import t from "./FichePages.module.css";

export type TabProps = { /** Not in the learner's words yet: nothing can be asked for it by its id. */ unsaved?: boolean; /** Côte à côte, En cartes or Classique: each has its own way of showing a page. */ layout: number; word: Word; details: WordDetails; forms: string[]; text: (value: string) => ReactNode; speaking: string; say: (text: string) => void; /** Opens a word in the card; false when it has none yet. */ open: (form: string, kind?: string) => Promise<boolean> };
const Hear = ({ value, speaking, say, label }: { value: string; label?: string } & Pick<TabProps, "speaking" | "say">) => <TooltipButton tooltip={label ?? "Écouter"} aria-label={`Écouter : ${value.slice(0, 80)}`} className={s.mark} onClick={() => say(value)}>{speaking === value ? <SoundBars /> : <ListenIcon size={iconSize.lg} />}</TooltipButton>;

/** The word of the card wherever it stands in a text: coloured, or hidden to be found. */
export function Lit({ word, forms, hidden = false, children }: { word: string; forms: string[]; hidden?: boolean; children: ReactNode }) {
  const holder = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = holder.current;
    if (!node) return;
    const known = new Set([key(word), ...forms.map(key)]);
    const mark = () => node.querySelectorAll<HTMLElement>("mark").forEach((item) => { if (!item.dataset.lit && (item.classList.contains("word-highlight") || known.has(key(item.textContent ?? "")))) item.dataset.lit = "1"; });
    mark();
    const watch = new MutationObserver(mark);
    watch.observe(node, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, [word, forms]);
  return <span ref={holder} className={t.lit} data-hidden={hidden || undefined}>{children}</span>;
}

/* ---- Exemples ---- */
export function Examples({ unsaved, layout, word, details, forms, text, speaking, say }: TabProps) {
  const [set, setSet] = useState<"card" | "new">("card");
  const [english, setEnglish] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [shown, setShown] = useState<Set<number>>(new Set());
  const [state, setState] = useState<"none" | "busy" | "ready">("none");
  const { provider, ready } = useAIProvider();
  const [more, setMore] = useState<{ french: string; english: string; note?: string }[]>([]);
  const [error, setError] = useState("");
  const write = async () => {
    setState("busy"); setError(""); setAt(0); setShown(new Set());
    try {
      const result = await post("/api/vocabulary/sentences", { id: word.id, provider });
      setMore((result.sentences ?? []).map((item: { french: string; english: string; noteFrench?: string }) => ({ french: item.french, english: item.english, note: item.noteFrench })));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Les phrases n’ont pas pu être écrites."); } finally { setState("ready"); }
  };
  const rows: { french: string; english: string; note?: string }[] = set === "card" ? details.examples : more;
  const [at, setAt] = useState(0);
  const now = rows[Math.min(at, rows.length - 1)];
  const coveredNow = hidden && !shown.has(at);
  return (
    <div className={t.page}>
      <header className={t.bar}>
        <div role="radiogroup" aria-label="Phrases" className={t.pick}>
          <SurfaceButton role="radio" aria-checked={set === "card"} onClick={() => { setSet("card"); setAt(0); setShown(new Set()); }}>De la fiche<small>{details.examples.length}</small></SurfaceButton>
          <SurfaceButton role="radio" aria-checked={set === "new"} onClick={() => { setSet("new"); setAt(0); setShown(new Set()); if (state === "none" && ready) void write(); }} disabled={unsaved || !ready}>Nouvelles phrases{more.length > 0 && <small>{more.length}</small>}</SurfaceButton>
        </div>
        <Tool icon={hidden ? <RevealIcon size={iconSize.md} /> : <ConcealIcon size={iconSize.md} />} aria-pressed={hidden} onClick={() => { setHidden(!hidden); setShown(new Set()); }}>{hidden ? "Montrer le mot" : "Cacher le mot"}</Tool>
        {layout !== 2 && <Tool icon={<TranslateIcon size={iconSize.md} />} aria-pressed={english} onClick={() => setEnglish(!english)}>Anglais</Tool>}
      </header>
      {set === "new" && state !== "ready" ? (
        <div className={t.wait} role="status"><p>L’IA écrit cinq phrases avec « {word.french} »</p><span className={s.lines}>{[84, 70, 90, 62, 78].map((width, index) => <i key={index} style={{ width: `${width}%`, "--n": index } as CSSProperties} />)}</span></div>
      ) : !rows.length ? <div className={t.wait}>{set === "new" ? <ErrorMessage message={error || "Aucune phrase n’est arrivée."} report="Word card: examples" /> : <p>Cette fiche n’a pas encore de phrases.</p>}</div> : (
        layout === 1 ? (
          <div className={t.single} key={set + at}>
            <div>
              <p lang="fr" data-size={now.french.length > 90 ? "s" : now.french.length > 48 ? "m" : undefined}><Lit word={word.french} forms={forms} hidden={coveredNow}>{text(now.french)}</Lit></p>
              {(english || coveredNow) && <English>{now.english}</English>}
              {now.note && !coveredNow && <small><HintIcon size={iconSize.sm} aria-hidden="true" />{now.note}</small>}
            </div>
            <footer>
              <Hear value={now.french} speaking={speaking} say={say} />
              {coveredNow && <SurfaceButton className={s.tool} onClick={() => setShown(new Set(shown).add(at))}><RevealIcon size={iconSize.md} />Voir le mot</SurfaceButton>}
              <span><TooltipButton tooltip="Phrase précédente" className={s.mark} disabled={!at} onClick={() => setAt(at - 1)}><PreviousIcon size={iconSize.xl} /></TooltipButton><b>{at + 1} sur {rows.length}</b><TooltipButton tooltip="Phrase suivante" className={s.mark} disabled={at >= rows.length - 1} onClick={() => setAt(at + 1)}><NextIcon size={iconSize.xl} /></TooltipButton></span>
            </footer>
          </div>
        ) : layout === 2 ? (
          <ul className={t.notes} data-count={rows.length}>
            {rows.map((row, index) => {
              const covered = hidden && !shown.has(index);
              return (
                <li key={row.french} style={{ "--n": index } as CSSProperties}>
                  <p lang="fr" data-size={row.french.length > 80 ? "s" : undefined}><Lit word={word.french} forms={forms} hidden={covered}>{text(row.french)}</Lit></p>
                  <English>{row.english}</English>
                  <footer><Hear value={row.french} speaking={speaking} say={say} />{covered ? <SurfaceButton className={s.tool} onClick={() => setShown(new Set(shown).add(index))}><RevealIcon size={iconSize.md} />Voir</SurfaceButton> : row.note && <small>{row.note}</small>}</footer>
                </li>
              );
            })}
          </ul>
        ) : (
        <ol className={t.sentences} data-many={rows.length > 3 || undefined}>
          {rows.map((row, index) => {
            const covered = hidden && !shown.has(index);
            return (
              <li key={row.french}>
                <Hear value={row.french} speaking={speaking} say={say} />
                <div>
                  <p lang="fr"><Lit word={word.french} forms={forms} hidden={covered}>{text(row.french)}</Lit></p>
                  {(english || covered) && <English>{row.english}</English>}
                  {row.note && !covered && <small><HintIcon size={iconSize.sm} aria-hidden="true" />{row.note}</small>}
                </div>
                {covered && <SurfaceButton className={s.tool} onClick={() => setShown(new Set(shown).add(index))}><RevealIcon size={iconSize.md} />Voir</SurfaceButton>}
              </li>
            );
          })}
        </ol>
        )
      )}
      {set === "new" && state === "ready" && <footer className={t.under}><Tool icon={<AiIcon size={iconSize.md} />} onClick={() => void write()}>{more.length ? "Cinq autres phrases" : "Réessayer"}</Tool></footer>}
    </div>
  );
}

/* ---- Relations ---- */
type Link = { form: string; kind?: string; english?: string; note?: string; tag?: string };
const LINKS: Record<string, string> = { nominalisation: "le nom", adjectif_derive: "l’adjectif", adverbe_derive: "l’adverbe", forme_feminine: "au féminin", forme_masculine: "au masculin" };
export function Relations({ layout, word, details, speaking, say, open }: TabProps) {
  const family: Link[] = details.wordFamilyRelations.length ? details.wordFamilyRelations.map((item) => ({ form: item.form, kind: item.partOfSpeech ?? undefined, note: item.note, tag: item.relationType === "related" ? item.partOfSpeech ?? undefined : LINKS[item.relationType] })) : details.wordFamily.map((form) => ({ form }));
  const english = (form: string) => details.familyPreviews.find((item) => key(item.french) === key(form))?.details.english;
  const groups: { id: string; label: string; Icon: typeof SynonymIcon; empty: string; items: Link[] }[] = [
    { id: "near", label: "Presque pareil", Icon: SynonymIcon, empty: details.synonymsNote || "Pas de synonyme sûr.", items: details.synonyms.map((item) => ({ form: item.form, kind: item.partOfSpeech, english: item.english, note: item.distinction })) },
    { id: "far", label: "Le contraire", Icon: AntonymIcon, empty: details.antonymsNote || "Pas de contraire direct.", items: details.antonyms.map((item) => ({ form: item.form, kind: item.partOfSpeech, english: item.english, note: item.distinction })) },
    { id: "with", label: "Se dit souvent", Icon: LinkIcon, empty: "Aucune combinaison pour le moment.", items: details.collocations.map((form) => ({ form })) },
    { id: "family", label: "Même famille", Icon: WordFamilyIcon, empty: details.familyNote || "Pas d’autre mot de la famille.", items: family.map((item) => ({ ...item, english: english(item.form) })) },
  ];
  const first = groups.find((group) => group.items.length);
  const [chosen, setChosen] = useState(first ? `${first.id}:${first.items[0].form}` : "");
  const [missing, setMissing] = useState("");
  const group = groups.find((item) => chosen.startsWith(`${item.id}:`));
  const item = group?.items.find((entry) => `${group.id}:${entry.form}` === chosen);
  const choose = (id: string, form: string) => { setChosen(`${id}:${form}`); setMissing(""); };
  const go = async (entry: Link) => { if (!(await open(entry.form, entry.kind))) setMissing(entry.form); };
  if (layout === 1)
    return (
      <div className={t.page}>
        <div className={t.lines}>
          {groups.map(({ id, label, empty, items }) => {
            const on = items.length > 0 && group?.id === id;
            return (
              <section key={id} data-open={on || undefined}>
                <h3>{label}</h3>
                <div>
                  {items.length ? <p lang="fr">{items.map((entry) => <SurfaceButton key={entry.form} aria-pressed={chosen === `${id}:${entry.form}`} onClick={() => choose(id, entry.form)}>{entry.form}</SurfaceButton>)}</p> : <small>{empty}</small>}
                  {on && item && (
                    <div key={item.form} aria-live="polite">
                      <span>{item.english && <English>{item.english}</English>}<small>{missing === item.form ? "Cette fiche n’a pas pu s’ouvrir. Réessayez." : item.note || (id === "with" ? `Ces mots vont ensemble avec « ${word.french} ».` : item.tag)}</small></span>
                      <Hear value={item.form} speaking={speaking} say={say} />
                      <SurfaceButton className={s.tool} onClick={() => void go(item)}>Ouvrir<GoIcon size={iconSize.md} /></SurfaceButton>
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    );
  if (layout === 2)
    return (
      <div className={t.page}>
        <div className={t.quarters}>
          {groups.map(({ id, label, Icon, empty, items }, index) => (
            <section key={id} data-many={items.length > 2 || undefined} style={{ "--n": index } as CSSProperties}>
              <h3><Icon size={iconSize.md} aria-hidden="true" />{label}</h3>
              {items.length ? <ul>{items.map((entry) => <li key={entry.form}><SurfaceButton onClick={() => void go(entry)}><b lang="fr">{entry.form}</b>{entry.english ? <English>{entry.english}</English> : entry.tag && <small>{entry.tag}</small>}{(missing === entry.form || entry.note) && <span>{missing === entry.form ? "Cette fiche n’a pas pu s’ouvrir. Réessayez." : entry.note}</span>}</SurfaceButton><Hear value={entry.form} speaking={speaking} say={say} /></li>)}</ul> : <p>{empty}</p>}
            </section>
          ))}
        </div>
      </div>
    );
  return (
    <div className={t.page}>
      <div className={t.columns}>
        {groups.map(({ id, label, Icon, empty, items }) => (
          <section key={id}>
            <h3><Icon size={iconSize.md} aria-hidden="true" />{label}</h3>
            {items.length ? items.map((entry) => <SurfaceButton key={entry.form} aria-pressed={chosen === `${id}:${entry.form}`} onClick={() => { setChosen(`${id}:${entry.form}`); setMissing(""); }}><b lang="fr">{entry.form}</b>{entry.tag && <small>{entry.tag}</small>}</SurfaceButton>) : <p>{empty}</p>}
          </section>
        ))}
      </div>
      {item && group && (
        <article className={t.compare} key={chosen} aria-live="polite">
          <div>
            <h4 lang="fr">{item.form}</h4>
            {(item.english || item.kind) && <p className={t.gloss}>{item.kind && <small>{item.kind}</small>}{item.english && <English>{item.english}</English>}</p>}
            {item.note ? <p className={t.nuance} lang="fr">{item.note}</p> : group.id === "with" ? <p className={t.nuance}>Apprenez-la d’un bloc : ces mots vont ensemble avec « {word.french} ».</p> : null}
            {missing === item.form && <p role="status">Cette fiche n’a pas pu s’ouvrir. Réessayez.</p>}
          </div>
          <span><Hear value={item.form} speaking={speaking} say={say} /><SurfaceButton className={s.tool} onClick={async () => { if (!(await open(item.form, item.kind))) setMissing(item.form); }}>Ouvrir sa fiche<GoIcon size={iconSize.md} /></SurfaceButton></span>
        </article>
      )}
    </div>
  );
}

/* ---- Pratiquer ---- */
type Question = { question: string; options: string[]; correctIndex: number; explanation: string };
function Quiz({ layout, word, details, text }: TabProps) {
  const { provider, ready } = useAIProvider();
  const [quiz, setQuiz] = useState<Question | null>(details.exercise ?? null);
  const [answer, setAnswer] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const ask = async () => {
    setBusy(true); setNote("");
    try {
      const result = await post("/api/vocabulary/quiz", { word: word.french, level: word.level || "B1", provider: provider === "manual" ? "gemini" : provider, previousQuestion: quiz?.question });
      if (result.quiz) { setQuiz(result.quiz); setAnswer(null); }
    } catch (cause) { setNote(cause instanceof Error ? cause.message : "La question n’a pas pu être créée."); } finally { setBusy(false); }
  };
  const another = <Tool icon={busy ? <LoadingIcon size={iconSize.md} className="motion-turn" /> : <AiIcon size={iconSize.md} />} disabled={busy || !ready} onClick={() => void ask()}>{busy ? "On prépare la question" : quiz ? "Une autre question" : "Créer une question"}</Tool>;
  if (!quiz) return <div className={t.wait}><p>{note || `Pas encore de question pour « ${word.french} ».`}</p>{another}</div>;
  const right = answer === quiz.correctIndex;
  return (
    <div className={t.quiz} data-layout={layout}>
      <h4 lang="fr">{formatQuotedNodes(quiz.question)}</h4>
      <div role="radiogroup" aria-label="Réponses">
        {quiz.options.map((option, index) => {
          const state = answer === null ? undefined : index === quiz.correctIndex ? "right" : index === answer ? "wrong" : "rest";
          return <SurfaceButton key={option} role="radio" aria-checked={answer === index} data-state={state} disabled={answer !== null} onClick={() => setAnswer(index)}><i aria-hidden="true">{state === "right" ? <CorrectIcon size={iconSize.lg} /> : state === "wrong" ? <WrongIcon size={iconSize.lg} /> : "ABCD"[index]}</i><span lang="fr">{option}</span></SurfaceButton>;
        })}
      </div>
      <div className={t.why} role="status">
        {answer !== null ? <><p lang="fr"><b>{right ? "Exact." : "Pas encore."}</b> {text(quiz.explanation)}</p><Tool icon={<RestartIcon size={iconSize.md} />} onClick={() => setAnswer(null)}>Réessayer</Tool></> : <p>{note}</p>}
        {another}
      </div>
    </div>
  );
}
/** The sentence as it was written, each mistake struck and mended where it stands. */
function mended(sentence: string, errors: SentenceEvalState["errors"], open: number, choose: (index: number) => void) {
  const found = errors.map((error, index) => ({ error, index, at: error.original ? sentence.toLocaleLowerCase("fr").indexOf(error.original.toLocaleLowerCase("fr")) : -1 })).filter((item) => item.at >= 0).sort((a, b) => a.at - b.at);
  const parts: ReactNode[] = [];
  let done = 0;
  for (const { error, index, at } of found) {
    if (at < done) continue;
    parts.push(sentence.slice(done, at), <SurfaceButton key={index} aria-pressed={open === index} onClick={() => choose(index)}><del>{sentence.slice(at, at + error.original.length)}</del> <ins>{error.corrected}</ins></SurfaceButton>);
    done = at + error.original.length;
  }
  return [...parts, sentence.slice(done)];
}
function Writing({ word, details }: TabProps) {
  const { provider, ready } = useAIProvider();
  const [value, setValue, forget] = useSavedText(`sentence:${word.french}`);
  const [sent, setSent] = useState("");
  const [result, setResult] = useState<SentenceEvalState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(0);
  const [copied, setCopied] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const mark = async () => {
    const sentence = value.trim();
    setBusy(true); setError("");
    try {
      setResult(await post("/api/vocabulary/evaluate-sentence", { word: word.french, sentence, level: word.level || "B1", provider: provider === "manual" ? "gemini" : provider }));
      setSent(sentence); setOpen(0); forget();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "La phrase n’a pas pu être corrigée."); } finally { setBusy(false); }
  };
  const copy = async (what: string) => { try { await navigator.clipboard.writeText(what); setCopied(what); } catch { /* the text stays there to be selected */ } };
  const Copy = ({ value: what }: { value: string }) => <TooltipButton tooltip={copied === what ? "Copié" : "Copier"} className={s.mark} onClick={() => void copy(what)}>{copied === what ? <CorrectIcon size={iconSize.md} /> : <CopyIcon size={iconSize.md} />}</TooltipButton>;
  if (result) {
    const errors = result.errors ?? [], slip = errors[open];
    const natural = result.nativeAlternative || (result as { improvedSentence?: string }).improvedSentence;
    const tip = result.grammarRuleTip || (result as { tip?: string }).tip;
    const usage = result.wordUsageStatus === "incorrect" ? "à revoir dans ce contexte" : result.wordUsageStatus === "acceptable" ? "acceptable" : "bien employé";
    return (
      <div className={t.marked}>
        <div className={t.verdict}><h4>{result.verdict}</h4><p>« {word.french} » : {usage} · {result.score} sur 5{result.cefrEstimated ? ` · niveau ${result.cefrEstimated}` : ""}</p>{result.breakdown && <dl>{([["Grammaire", result.breakdown.grammarScore], ["Vocabulaire", result.breakdown.vocabularyScore], ["Naturel", result.breakdown.naturalnessScore]] as const).map(([label, score]) => <div key={label}><dt>{label}</dt><dd aria-label={`${score} sur 5`}>{Array.from({ length: 5 }, (_, index) => <i key={index} data-on={index < score || undefined} />)}</dd></div>)}</dl>}</div>
        <p className={t.fixed} lang="fr">{mended(sent, errors, open, setOpen)}</p>
        <p className={t.summary}>{[result.summaryFeedback || (result as { feedback?: string }).feedback, result.wordUsageFeedback].filter(Boolean).join(" ")}</p>
        <div className={t.pair}>
          {slip ? <section><h3>{getErrorTypeMeta(slip.type).label}{errors.length > 1 && <span><TooltipButton tooltip="Erreur précédente" className={s.mark} disabled={!open} onClick={() => setOpen(open - 1)}><PreviousIcon size={iconSize.md} /></TooltipButton><small>{open + 1} sur {errors.length}</small><TooltipButton tooltip="Erreur suivante" className={s.mark} disabled={open === errors.length - 1} onClick={() => setOpen(open + 1)}><NextIcon size={iconSize.md} /></TooltipButton></span>}</h3><p>{slip.explanation}</p>{slip.rule && <p><HintIcon size={iconSize.md} aria-hidden="true" />{slip.rule}</p>}{slip.example && <p lang="fr">{slip.example}</p>}</section>
            : <section><h3><span><CorrectIcon size={iconSize.md} aria-hidden="true" />Aucune faute</span></h3>{tip && <p>{tip}</p>}</section>}
          {result.correctedSentence && errors.length > 0 && <section><h3>Votre phrase corrigée<Copy value={result.correctedSentence} /></h3><p lang="fr">{result.correctedSentence}</p>{tip && <p><HintIcon size={iconSize.md} aria-hidden="true" />{tip}</p>}</section>}
          {natural && <section><h3>Plus naturel<Copy value={natural} /></h3><p lang="fr">{natural}</p>{result.nativeAlternativeWhy && <p>{result.nativeAlternativeWhy}</p>}</section>}
        </div>
        <footer className={t.under}><Tool icon={<EditIcon size={iconSize.md} />} onClick={() => { setValue(sent); setResult(null); }}>Modifier ma phrase</Tool>{result.correctedSentence && errors.length > 0 && <Tool icon={<EditIcon size={iconSize.md} />} onClick={() => { setValue(result.correctedSentence); setResult(null); }}>Repartir de la correction</Tool>}<Tool icon={<RestartIcon size={iconSize.md} />} onClick={() => { setValue(""); setResult(null); }}>Une autre phrase</Tool></footer>
      </div>
    );
  }
  return (
    <div className={t.write}>
      <label><span>Une phrase à vous avec <q lang="fr">{word.french}</q></span><textarea ref={box} lang="fr" value={value} maxLength={400} disabled={busy} placeholder="Racontez quelque chose de vrai, même très court" onChange={(event) => setValue(event.target.value)} /></label>
      {details.collocations.length > 0 && <div className={t.starters}><small>Pour commencer</small>{details.collocations.slice(0, 4).map((item) => <SurfaceButton key={item} lang="fr" onClick={() => { setValue(`${value}${value && !value.endsWith(" ") ? " " : ""}${item} `); box.current?.focus(); }}>{item}</SurfaceButton>)}</div>}
      <ErrorMessage message={error} report="Word card: sentence" />
      <footer className={t.under}><small>{value.length} sur 400</small><Main icon={busy ? <LoadingIcon size={iconSize.lg} className="motion-turn" /> : <AiIcon size={iconSize.lg} />} disabled={busy || !ready || value.trim().length < 4} onClick={() => void mark()}>{busy ? "On lit votre phrase" : "Corriger ma phrase"}</Main></footer>
    </div>
  );
}
function Formats({ word }: TabProps) {
  const x = useExercises({ target: word.french });
  if (x.item)
    return (
      <div className={t.exercise}>
        <Tool icon={<BackIcon size={iconSize.md} />} onClick={x.leave}>Les exercices</Tool>
        <ExerciseQuiz key={x.shown} exercise={x.item} provider={x.provider} englishAtStart={x.english} busy={x.busy} onCorrected={x.corrected} onSimilar={() => void x.create(true)} onNew={() => void x.create()} />
        <ErrorMessage message={x.error} report="Vocabulary: exercises" />
      </div>
    );
  return (
    <div className={t.formats}>
      <h4>Comment travailler <q lang="fr">{word.french}</q> ?</h4>
      <div className={t.kinds}>{FAMILIES.flatMap(([, items]) => items).map(([id, label]) => <SurfaceButton key={id} aria-pressed={x.formats.includes(id)} onClick={() => x.flip(id)}><PracticeFormatIcon format={id} />{label}</SurfaceButton>)}</div>
      <div className={t.levels} role="radiogroup" aria-label="Niveau"><small>Niveau</small>{LEVELS.map((item) => <SurfaceButton key={item} role="radio" aria-checked={x.level === item} onClick={() => x.setLevel(item as typeof x.level)}>{item}</SurfaceButton>)}<input aria-label="Point à travailler" maxLength={600} value={x.focus} placeholder="Un point à travailler, si vous voulez" onChange={(event) => x.setFocus(event.target.value)} /></div>
      <ErrorMessage message={x.error} report="Vocabulary: exercises" />
      <footer className={t.under}>{x.last && <Tool icon={<HistoryIcon size={iconSize.md} />} disabled={x.busy} onClick={x.resume}>Reprendre le dernier</Tool>}<small>{x.busy ? "On prépare votre exercice" : x.formats.length > 1 ? `${x.formats.length} exercices, à tour de rôle` : ""}</small><Main icon={x.busy ? <LoadingIcon size={iconSize.lg} className="motion-turn" /> : <AiIcon size={iconSize.lg} />} disabled={x.busy || !x.ready} onClick={() => void x.create()}>Créer l’exercice</Main></footer>
    </div>
  );
}
const WAYS = [["quiz", "Une question", AskQuizIcon, "Quatre réponses, une seule est juste"], ["write", "Écrire une phrase", EditIcon, "Corrigée mot à mot"], ["formats", "Autres exercices", ActivityIcon, "Onze façons de travailler ce mot"]] as const;
type Way = (typeof WAYS)[number][0];
/** Côte à côte: one large thing, the others named under it. En cartes: three cards, the open one large. Classique: a sheet with its choices on top. */
export function Practice(props: TabProps) {
  const { layout } = props;
  const [way, setWay] = useState<Way>("quiz");
  const page = way === "quiz" ? <Quiz {...props} /> : way === "write" ? <Writing {...props} /> : <Formats {...props} />;
  if (layout === 2)
    return (
      <div className={t.page}>
        <div className={t.desk}>
          <section key={way}>{page}</section>
          <aside>{WAYS.filter(([id]) => id !== way).map(([id, label, Icon, about]) => <SurfaceButton key={id} onClick={() => setWay(id)}><i><Icon size={iconSize.xl} /></i><b>{label}</b><span>{about}</span></SurfaceButton>)}</aside>
        </div>
      </div>
    );
  const ways = <div role="radiogroup" aria-label="Façons de pratiquer" className={layout === 1 ? t.words : t.pick}>{WAYS.map(([id, label, Icon]) => <SurfaceButton key={id} role="radio" aria-checked={way === id} onClick={() => setWay(id)}>{layout !== 1 && <Icon size={iconSize.md} />}{label}</SurfaceButton>)}</div>;
  return <div className={t.page}>{layout === 1 ? <>{page}<footer className={t.under}>{ways}</footer></> : <><header className={t.bar}>{ways}</header>{page}</>}</div>;
}
