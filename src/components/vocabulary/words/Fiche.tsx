// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ErrorMessage, post } from "@/components/ui";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import Popover, { MenuItem } from "@/components/ui/Popover";
import SoundBars from "@/components/ui/SoundBars";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AiIcon, BackIcon, CloseIcon, DeleteIcon, DisclosureIcon, EasyIcon, ExpandIcon, ExpressionIcon, FavoriteIcon, HardIcon, DifficultyIcon, LinkIcon, RuleIcon, TrainTaskIcon, WordIcon, InSentenceIcon, ListenIcon, LoadingIcon, MinimizeIcon, MoreActionsIcon, RefreshIcon, RevisionIcon, SaveWordIcon, TranslateIcon, TrapIcon, WordFamilyIcon, iconSize } from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { getAudioSettings, playFrenchAudio, saveAudioSettings, subscribeAudioSettings } from "@/lib/audioSettings";
import { wordDetailsSchema, type WordDetails } from "@/lib/vocabulary";
import { vocabularyHeadword } from "@/lib/vocabulary-headword";
import { wordHighlightForms } from "@/lib/vocabulary-tile";
import { countGameEvent } from "@/lib/game-events";
import { sessionAIKey, withSessionAI } from "@/lib/session-ai-cache";
import { useAIProvider } from "@/lib/use-ai-provider";
import { tellWordChange, refreshWords } from "@/lib/word-changes";
import { useWordLooks } from "@/lib/word-looks";
import type { CollectionWord } from "@/lib/word-card-data";
import { useWordCardResize } from "../useWordCardResize";
import WordEnrichment from "../WordEnrichment";
import WordFormAnalysis, { type WordForm } from "../WordFormAnalysis";
import { English, Letters, Main, Pronunciation, Tags, Tool } from "./Bits";
import CardLooks from "./CardLooks";
import Lists from "./Lists";
import { DIFFICULTY, STATUS, frequency, key, toWord, type Word } from "./model";
import Grammar from "./FicheGrammar";
import { Examples, Lit, Practice, Relations } from "./FichePages";
import s from "./Words.module.css";
import p from "./Fiche.module.css";

const TABS = ["Sens", "Exemples", "Relations", "Grammaire", "Pratiquer"];
const TAB_ICONS = [WordIcon, ExpressionIcon, LinkIcon, RuleIcon, TrainTaskIcon];
const SPEEDS = [1, 0.85, 0.75, 1.15];
const FACES = { easy: EasyIcon, medium: DifficultyIcon, hard: HardIcon } as const;

/** Long texts take a smaller type, so a page holds them whole. */
const size = (value: string) => (value.length > 200 ? "s" : value.length > 105 ? "m" : "l");
/** « Très fréquent », and what that means when it is pressed. */
function Usage({ word }: { word: Word }) {
  const { label, bars, rank } = frequency(word);
  return (
    <Popover label="Fréquence d’usage" align="start" trigger={(props) => <SurfaceButton {...props} className={`${s.frequency} ${p.usage}`} aria-label={`Fréquence : ${label}. Que veut dire ce repère ?`}><span aria-hidden="true">{[1, 2, 3, 4].map((bar) => <i key={bar} data-on={bar <= bars || undefined} />)}</span>{label}</SurfaceButton>}>
      <div className={p.explain}>
        <b>{rank ? `${rank.toLocaleString("fr-FR")}ᵉ mot le plus fréquent` : "Pas de rang connu"}</b>
        <p>{rank ? "Sur les 5 000 mots de la liste. Plus le rang est petit, plus le mot revient souvent." : "Cela ne veut pas dire que le mot est rare."}</p>
        <p>Peu fréquent, courant, fréquent, très fréquent : l’échelle ne mesure pas la difficulté.</p>
      </div>
    </Popover>
  );
}
/** A text with its English one press away; one that was never translated is asked for then, once. */
function Translated({ text, english, children, label }: { text: string; english: string; children: ReactNode; label: string }) {
  const { provider } = useAIProvider();
  const [on, setOn] = useState(false);
  const [found, setFound] = useState("");
  const flip = async () => {
    setOn(!on);
    if (on || english || found) return;
    try {
      const result = await withSessionAI<{ translation: string }>(sessionAIKey("word-card-translation", provider, text), () => post<{ translation: string }>("/api/vocabulary/translate", { text, provider }));
      setFound(result.translation || "Traduction indisponible.");
    } catch { setFound("Traduction indisponible."); }
  };
  return (
    <div className={p.translated}>
      <div>{children}{on && <English>{english || found || "Traduction en cours…"}</English>}</div>
      <TooltipButton tooltip={on ? "Cacher l’anglais" : "Voir en anglais"} aria-label={label} aria-pressed={on} className={s.mark} onClick={() => void flip()}><TranslateIcon size={iconSize.lg} /></TooltipButton>
    </div>
  );
}
type Saved = CollectionWord;
function parse(value: unknown): WordDetails | null {
  try { const parsed = wordDetailsSchema.safeParse(typeof value === "string" ? JSON.parse(value) : value); return parsed.success ? parsed.data : null; } catch { return null; }
}
const fromSaved = (saved: Record<string, unknown>, details: WordDetails | null): Saved => ({ ...(saved as unknown as Saved), learned: Boolean(saved.learnedAt), repetitions: Number(saved.repetitions) || 0, details });
const isPreview = (word: Saved) => word.saved === false || word.id.startsWith("family-preview:");
const same = (a: string, b: string) => a.toLocaleLowerCase("fr") === b.toLocaleLowerCase("fr");

/**
 * The word card (24 Dec 2026), over whatever is on the screen: one word, its family and its five
 * pages, in the layout the learner chose. Every word pressed in it takes its place; the way back is
 * at the top.
 */
export default function Fiche({ word: first, formAnalysis, onClose, onTagClick }: { word: Saved; formAnalysis?: WordForm | null; onClose: () => void; onTagClick?: (tag: string) => void }) {
  const router = useRouter();
  const { provider, ready } = useAIProvider();
  const { card: look } = useWordLooks();
  const { confirm, confirmDialog } = useConfirmDialog();
  const frame = useRef<HTMLDialogElement>(null);
  // One opening counts once, also where React runs an effect twice.
  const counted = useRef(false);
  const resize = useWordCardResize(true);
  const [root, setRoot] = useState(first);
  const [active, setActive] = useState(first);
  const [trail, setTrail] = useState<Saved[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "failed">(first.detailsPending ? "loading" : "ready");
  const [moving, setMoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [redo, setRedo] = useState(false);
  const [tab, setTab] = useState(TABS[0]);
  const [wide, setWide] = useState(false);
  const [speaking, setSpeaking] = useState("");
  const [speed, setSpeed] = useState(1);
  const [family, setFamily] = useState(false);
  const word = useMemo(() => toWord(active), [active]);
  const details = active.detailsPending ? null : active.details;
  const preview = isPreview(active);
  // It sits on the page itself, so neither its place in a text nor a moving tile can hold it.
  useEffect(() => { const dialog = frame.current; if (dialog && !dialog.open) { dialog.showModal(); dialog.focus(); } if (!counted.current) { counted.current = true; countGameEvent("cards"); } }, []);
  useEffect(() => { try { setSpeed(getAudioSettings().speed); } catch { /* normal speed */ } return subscribeAudioSettings((settings) => setSpeed(settings.speed)); }, []);

  // A tile only brings light details: the card reads the rest when it opens.
  const load = async (id: string) => {
    setState("loading");
    try {
      const response = await fetch(`/api/vocabulary/${encodeURIComponent(id)}`, { cache: "no-store" });
      const saved = await response.json();
      if (!response.ok || saved.id !== id) throw new Error();
      const full = (current: Saved): Saved => (current.id === id ? { ...current, details: parse(saved.detailsJson), detailsPending: false, highlightForms: undefined } : current);
      setRoot(full); setActive(full); setState("ready");
    } catch { setState("failed"); }
  };
  useEffect(() => { if (first.detailsPending) void load(first.id); }, [first.id, first.detailsPending]);

  const show = (next: Saved) => { setActive(next); setTab(TABS[0]); setRedo(false); setState(next.detailsPending ? "loading" : "ready"); if (next.detailsPending) void load(next.id); };
  const change = async (what: Partial<Pick<Saved, "status" | "difficulty" | "favorite">>) => {
    if (active.id.startsWith("family-preview:")) return;
    const id = active.id, before = active;
    const put = (current: Saved): Saved => (current.id === id ? { ...current, ...what } : current);
    setActive(put); setRoot(put);
    tellWordChange({ id, what: { status: what.status ?? undefined, difficulty: what.difficulty ?? undefined, favorite: what.favorite ?? undefined } });
    try {
      const response = await fetch("/api/vocabulary/status", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, ...what }) });
      if (!response.ok) throw new Error();
      refreshWords(router);
    } catch {
      setActive((current) => (current.id === id ? { ...current, status: before.status, difficulty: before.difficulty, favorite: before.favorite } : current));
      setError("La mise à jour a échoué. Réessayez.");
    }
  };
  const say = async (value: string) => {
    if (!value) return;
    setSpeaking(value);
    try { await playFrenchAudio(value, { source: { title: "Fiche de mot" }, customSettings: { speed }, onSpeedChange: setSpeed, onEnded: () => setSpeaking(""), onStop: () => setSpeaking(""), onError: () => setSpeaking("") }); } catch { setSpeaking(""); }
  };
  const remove = async () => {
    if (!(await confirm({ title: `Supprimer « ${active.french} » ?`, message: "Cette fiche sera retirée de votre vocabulaire.", confirmLabel: "Supprimer la fiche", destructive: true }))) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/vocabulary/${encodeURIComponent(active.id)}`, { method: "DELETE" });
      if (!response.ok) throw new Error((await response.json()).error || "Impossible de supprimer ce mot.");
      tellWordChange({ id: active.id, what: null });
      onClose(); refreshWords(router);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible de supprimer ce mot."); } finally { setBusy(false); }
  };
  const keep = async () => {
    setBusy(true); setError("");
    try {
      const result = await post("/api/vocabulary/family/save", { details: active.details, parentId: root.id.startsWith("family-preview:") ? undefined : root.id });
      setActive(fromSaved(result.word, parse(result.word.detailsJson) || active.details));
      setRoot((current) => ({
        ...current,
        ...(current.id.startsWith("family-preview:") && current.french === active.french ? { id: result.word.id } : {}),
        details: current.details ? { ...current.details, familyPreviews: current.details.familyPreviews.map((item) => (item.french === active.french ? { ...item, entryId: result.word.id } : item)) } : null,
      }));
      refreshWords(router);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible d’enregistrer."); } finally { setBusy(false); }
  };
  /** A word pressed in a text or a page: the saved cards first, so no AI is spent on a word already there. */
  const go = async (query: string, kind?: string, inFamily = false): Promise<boolean> => {
    if (!query || moving) return false;
    if (same(query, active.french) && (!kind || kind === active.partOfSpeech)) return true;
    const move = (next: Saved) => { if (!inFamily) setTrail((old) => [...old, active]); show(next); return true; };
    if (inFamily && same(query, root.french) && (!kind || kind === root.partOfSpeech)) return move(root);
    const known = root.details?.familyPreviews?.find((item) => same(item.french, query) && (!kind || item.partOfSpeech === kind));
    setMoving(true); setError("");
    try {
      if (known) {
        if (known.entryId) {
          const response = await fetch(`/api/vocabulary/${encodeURIComponent(known.entryId)}`);
          if (response.ok) { const saved = await response.json(); if (saved.id) return move(fromSaved(saved, parse(saved.detailsJson))); }
        }
        const own = { ...known.details, familyPreviews: [] } as WordDetails;
        return move({ id: `family-preview:${known.french}`, french: own.french, english: own.english, definitionFrench: own.definitionFrench, grammarFrench: own.grammarFrench, partOfSpeech: own.partOfSpeech, cefrLevel: own.cefrLevel, notes: own.notes, contextSentence: own.examples[0]?.french || null, learned: false, repetitions: 0, details: own });
      }
      let result;
      if (inFamily) {
        const response = await fetch(`/api/vocabulary/search?query=${encodeURIComponent(query)}&partOfSpeech=${encodeURIComponent(kind || "")}`);
        result = response.ok ? await response.json() : null;
        if (!result?.word?.saved) throw new Error("Ce mot n’a pas encore de fiche. « Compléter la famille » la prépare.");
      } else result = await post("/api/vocabulary/search", { query, partOfSpeech: kind, level: active.cefrLevel || "B1", provider: provider === "manual" ? "gemini" : provider });
      return result.word ? move(fromSaved(result.word, parse(result.word.detailsJson))) : false;
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible de charger la fiche."); return false; } finally { setMoving(false); }
  };
  const back = () => { show(trail.at(-1)!); setTrail(trail.slice(0, -1)); };
  const renewed = (value: unknown) => {
    const next = value as WordDetails;
    const fields = { english: next.english, definitionFrench: next.definitionFrench, grammarFrench: next.grammarFrench, details: next };
    if (active.id === root.id) setRoot((current) => ({ ...current, ...fields }));
    setActive((current) => ({ ...current, ...fields, partOfSpeech: next.partOfSpeech, notes: next.notes, contextSentence: next.examples?.[0]?.french || current.contextSentence }));
    setRedo(false); setTab(TABS[0]);
  };
  const completeFamily = async () => {
    if (family) return;
    setFamily(true); setError("");
    try {
      let result = await post("/api/vocabulary/enrich", { id: root.id, provider, onlyIfIncomplete: true });
      while (result.draftId && !result.ready && !result.prompt) result = await post("/api/vocabulary/enrich", { id: root.id, provider, onlyIfIncomplete: true, draftId: result.draftId });
      if (result.prompt) throw new Error("Utilisez « Refaire la fiche » : votre compte IA demande un copier-coller.");
      if (result.details) { setRoot((current) => ({ ...current, details: result.details })); setActive((current) => (current.id === root.id ? { ...current, details: result.details } : current)); refreshWords(router); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible de compléter la famille."); } finally { setFamily(false); }
  };
  const pickTag = (tag: string) => { onClose(); if (onTagClick) onTagClick(tag); else router.push(`/vocabulary?mode=dictionary&q=${encodeURIComponent(tag)}`); };
  const forms = useMemo(() => (details ? wordHighlightForms(details, word.kind) : active.highlightForms ?? []), [details, word.kind, active.highlightForms]);
  const bare = word.french.replace(/^(?:une? |les? |la |des |l['’])/i, "");
  const text = (value: string) => <InteractiveText text={value} targetWord={bare} targetWordForms={forms} onWordClick={(next: string) => void go(next)} />;
  const members = useMemo(() => {
    const d = root.detailsPending ? null : root.details;
    const all = d?.familyCards?.length ? d.familyCards : d?.familyPreviews ?? [];
    const own = { french: root.french, partOfSpeech: root.partOfSpeech ?? "" };
    const list = all.map((item) => ({ french: item.french, partOfSpeech: item.partOfSpeech as string }));
    return list.some((item) => key(item.french) === key(own.french) && item.partOfSpeech === own.partOfSpeech) ? list : list.length ? [own, ...list] : [];
  }, [root]);
  const head = vocabularyHeadword(word.french, word.kind, details?.gender);
  const facts = [details?.gender && details.gender !== "sans objet" ? ["Genre", details.gender] : null, details?.plural ? ["Pluriel", details.plural] : null, ["Registre", details?.register || "courant"]].filter((item): item is string[] => !!item);
  const Face = FACES[word.difficulty as keyof typeof FACES] ?? DifficultyIcon;
  // A drag that ends outside the card is not a press outside it.
  const pressed = useRef(false);
  /** 1 to 5 change page; the arrows go through the family, where nothing else uses them. */
  const keys = (event: React.KeyboardEvent) => {
    if (event.target instanceof Element && event.target.closest("input, textarea, [popover]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const page = TABS[Number(event.key) - 1];
    if (page) { setTab(page); return; }
    const by = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!by || members.length < 2) return;
    const next = members[members.findIndex((member) => key(member.french) === key(word.french) && member.partOfSpeech === word.kind) + by];
    if (next) void go(next.french, next.partOfSpeech, true);
  };
  const title = <h2 lang="fr" aria-label={head} style={{ "--letters": Math.max(6, ...head.split(/[\s-]/).map((part) => part.length)), "--all": Math.max(8, head.length) } as CSSProperties}><Letters key={word.id} text={head} lit={speaking === word.french} /></h2>;
  const about = <span className={p.about}>{word.kind}{word.level ? ` · ${word.level}` : ""}{word.register ? ` · ${word.register}` : ""}<Usage word={word} /></span>;
  const sound = (
    <div className={p.sound}>
      <TooltipButton tooltip="Écouter" aria-label={`Écouter : ${word.french}`} className={p.listen} onClick={() => void say(word.french)}>{speaking === word.french ? <SoundBars /> : <ListenIcon size={iconSize.xl} />}</TooltipButton>
      <Pronunciation word={word} />
      <TooltipButton tooltip="Changer la vitesse" aria-label={`Vitesse : ${speed} fois`} className={p.speed} onClick={() => { const next = SPEEDS[(SPEEDS.findIndex((item) => Math.abs(item - speed) < 0.05) + 1) % SPEEDS.length]; setSpeed(next); saveAudioSettings({ speed: next }); }}>{String(speed).replace(".", ",")}×</TooltipButton>
    </div>
  );
  const english = <p className={p.english}><English>{word.english}</English></p>;
  const complete = <TooltipButton tooltip="Compléter la famille avec l’IA" className={s.mark} disabled={family || !ready || isPreview(root)} onClick={() => void completeFamily()}>{family ? <LoadingIcon size={iconSize.md} className="motion-turn" /> : <AiIcon size={iconSize.md} />}</TooltipButton>;
  const relatives = members.length > 1 ? members.map((member) => <SurfaceButton key={member.french + member.partOfSpeech} aria-current={key(member.french) === key(word.french) && member.partOfSpeech === word.kind ? "true" : undefined} onClick={() => void go(member.french, member.partOfSpeech, true)}><b lang="fr">{member.french}</b><small>{member.partOfSpeech}</small></SurfaceButton>) : <p>{root.details?.familyNote || "Pas d’autre mot de la même famille pour le moment."}</p>;
  const way = trail.length > 0 && <SurfaceButton className={p.back} onClick={back}><BackIcon size={iconSize.md} />{trail.at(-1)!.french}</SurfaceButton>;
  const tabs = <div role="tablist" aria-label="Contenu de la fiche" className={p.tabs}>{TABS.map((item) => <SurfaceButton key={item} role="tab" aria-selected={tab === item} title={`Touche ${TABS.indexOf(item) + 1}`} onClick={() => setTab(item)}>{item}</SurfaceButton>)}</div>;
  const count = (value: number, one: string, more = `${one}s`) => (value ? `${value} ${value > 1 ? more : one}` : "à voir");
  const inside: Record<string, string> = {
    Sens: "la définition",
    Exemples: count(details?.examples.length ?? 0, "phrase"),
    Relations: count((details?.synonyms.length ?? 0) + (details?.antonyms.length ?? 0) + (details?.collocations.length ?? 0) + (details?.wordFamilyRelations.length ?? 0), "lien"),
    Grammaire: details?.conjugationReference.length ? count(details.conjugationReference.length, "temps", "temps") : word.kind,
    Pratiquer: "une question",
  };
  const tabList = (kind: string) => <div role="tablist" aria-label="Contenu de la fiche" aria-orientation={kind === p.contents ? "vertical" : undefined} className={kind}>{TABS.map((item, index) => { const Icon = TAB_ICONS[index]; return <SurfaceButton key={item} role="tab" aria-selected={tab === item} title={`Touche ${index + 1}`} onClick={() => setTab(item)}><i><Icon size={iconSize.lg} /></i><span><b>{item}</b><small>{inside[item]}</small></span></SurfaceButton>; })}</div>;
  const tools = (
    <span className={p.tools}>
      {!preview && <Lists key={active.id} wordId={active.id} word={word.french} />}
      {!preview && <TooltipButton tooltip={word.favorite ? "Retirer des favoris" : "Ajouter aux favoris"} aria-pressed={word.favorite} className={s.mark} onClick={() => void change({ favorite: !word.favorite })}><FavoriteIcon size={iconSize.lg} fill={word.favorite ? "currentColor" : "none"} /></TooltipButton>}
      {look === 1 && <CardLooks />}
      <TooltipButton tooltip={wide ? "Réduire" : "Agrandir"} aria-pressed={wide} className={s.mark} onClick={() => { resize.reset(); setWide(!wide); }}>{wide ? <MinimizeIcon size={iconSize.lg} /> : <ExpandIcon size={iconSize.lg} />}</TooltipButton>
      <TooltipButton tooltip="Fermer" aria-label="Fermer la fiche" className={`${s.mark} ${p.close}`} onClick={onClose}><CloseIcon size={iconSize.xl} /></TooltipButton>
    </span>
  );
  // While the card opens, or for a page not drawn yet, one thing takes the place of the content.
  const instead = state === "loading" ? <span className={s.lines} role="status" aria-label="Ouverture de la fiche">{[88, 62, 40, 74].map((width, index) => <i key={index} style={{ width: `${width}%`, "--n": index } as CSSProperties} />)}</span>
    : state === "failed" ? <div className={p.later}><p>La fiche n’a pas pu s’ouvrir.</p><Tool icon={<RefreshIcon size={iconSize.md} />} onClick={() => void load(active.id)}>Réessayer</Tool></div>
      : redo ? <div className={p.redo}><h3>{details ? "On refait la fiche" : "On prépare la fiche"}</h3><WordEnrichment id={active.id} regenerate={!!details} autoStart onComplete={renewed} /><Tool icon={<BackIcon size={iconSize.md} />} onClick={() => setRedo(false)}>Revenir à la fiche</Tool></div> : null;
  const forTab = details && { unsaved: preview, layout: look, word, details, forms, text, speaking, say: (value: string) => void say(value), open: (form: string, kind?: string) => go(form, kind) };
  const page = instead || tab === TABS[0] ? null : !forTab ? <p className={p.later}>Cette fiche est à compléter : « Outils », puis « Refaire la fiche ».</p>
    : tab === "Exemples" ? <Examples key={word.id} {...forTab} /> : tab === "Relations" ? <Relations key={word.id} {...forTab} /> : tab === "Grammaire" ? <Grammar key={word.id} {...forTab} /> : <Practice key={word.id} {...forTab} />;
  const definition = <p className={p.definition} data-size={size(details?.definitionFrench || word.meaning)} lang="fr">{text(details?.definitionFrench || word.meaning || "Ouvrez « Outils » pour compléter cette fiche.")}</p>;
  const about2 = <dl className={p.facts}>{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd lang="fr">{value}</dd></div>)}</dl>;
  const example = word.example && (
    <blockquote className={p.example}>
      {look === 1 && <InSentenceIcon size={iconSize.lg} aria-hidden="true" />}
      {look === 3 ? <div className={p.both}><p lang="fr" data-size={size(word.example)}><Lit word={word.french} forms={forms}>{text(word.example)}</Lit></p><English>{word.exampleEnglish}</English></div> : <Translated key={word.example} text={word.example} english={word.exampleEnglish} label="Voir la phrase en anglais"><p lang="fr" data-size={size(word.example)}><Lit word={word.french} forms={forms}>{text(word.example)}</Lit></p></Translated>}
      <TooltipButton tooltip="Écouter la phrase" className={s.mark} onClick={() => void say(word.example)}>{speaking === word.example ? <SoundBars /> : <ListenIcon size={iconSize.lg} />}</TooltipButton>
    </blockquote>
  );
  const use = details?.grammarFrench && <p lang="fr" data-size={size(details.grammarFrench)}>{text(details.grammarFrench)}</p>;
  const trap = details?.commonMistake && <Translated key={details.commonMistake} text={details.commonMistake} english={details.commonMistakeEnglish ?? ""} label="Voir le piège en anglais"><p lang="fr" data-size={size(details.commonMistake)}>{text(details.commonMistake)}</p></Translated>;
  const foot = (
    <footer className={p.foot}>
      {preview ? (
        <><strong>Pas encore dans vos mots</strong>{look !== 1 && <CardLooks />}<Main icon={<SaveWordIcon size={iconSize.lg} />} disabled={busy} onClick={() => void keep()}>Enregistrer ce mot</Main></>
      ) : (
        <>
          <div className={p.status} role="radiogroup" aria-label="Où en êtes-vous avec ce mot ?">{STATUS.map((item) => <SurfaceButton key={item.id} role="radio" aria-checked={word.status === item.id} onClick={() => void change({ status: item.id })}><i />{item.label}</SurfaceButton>)}</div>
          <Popover kind="menu" label="Difficulté pour vous" trigger={(props) => <SurfaceButton {...props} className={s.tool}><Face size={iconSize.md} />{DIFFICULTY.find((item) => item.id === word.difficulty)?.label}<DisclosureIcon size={iconSize.sm} /></SurfaceButton>}>
            {(close) => DIFFICULTY.map((item) => { const Icon = FACES[item.id as keyof typeof FACES]; return <MenuItem key={item.id} icon={<Icon size={iconSize.md} />} onClick={() => { void change({ difficulty: item.id }); close(); }}>{item.label}</MenuItem>; })}
          </Popover>
          {look !== 1 && <CardLooks />}
          <Popover kind="menu" label="Outils" trigger={(props) => <SurfaceButton {...props} className={s.tool}><MoreActionsIcon size={iconSize.md} />Outils</SurfaceButton>}>
            {(close) => (
              <>
                <MenuItem icon={<RefreshIcon size={iconSize.md} />} disabled={!ready} onClick={() => { close(); setRedo(true); }}>{details ? "Refaire la fiche avec l’IA" : "Compléter la fiche avec l’IA"}</MenuItem>
                <MenuItem danger icon={<DeleteIcon size={iconSize.md} />} disabled={busy} onClick={() => { close(); void remove(); }}>Supprimer la fiche</MenuItem>
              </>
            )}
          </Popover>
          <SurfaceButton href="/flashcards" className={s.main}>Réviser<i><RevisionIcon size={iconSize.lg} /></i></SurfaceButton>
        </>
      )}
    </footer>
  );
  const tags = <Tags word={word} max={look === 1 ? 4 : 5} onPick={pickTag} />;
  const familyHead = <h3><WordFamilyIcon size={iconSize.md} aria-hidden="true" />Famille{complete}</h3>;
  const trapHead = <h3><TrapIcon size={iconSize.lg} aria-hidden="true" />Le piège</h3>;
  const analysis = formAnalysis && active.id === first.id && tab === TABS[0] && !instead && <div className={p.clicked}><WordFormAnalysis analysis={formAnalysis} /></div>;
  /* 1: the word on the left, never moving; what is said of it on the right. */
  const beside = (
    <div className={`${s.windowFrame} ${p.frame}`}>
      <aside className={p.side}>{way}<div className={p.word}>{about}{title}{sound}{english}</div>{tabList(p.contents)}</aside>
      <div className={p.main}>
        <header><h3>{tab}</h3>{tools}</header>
        <div className={p.body} role="tabpanel" aria-label={tab} key={word.id + tab}>{instead ?? page ?? <>{analysis}{definition}{about2}{example}{use && <section className={p.note}><h3>Comment l’employer</h3>{use}</section>}{trap && <section className={p.note}>{trapHead}{trap}</section>}<div className={p.kinRow}>{familyHead}{relatives}</div>{word.tags.length > 0 && tags}</>}</div>
        {foot}
      </div>
    </div>
  );
  /* 2: separate white cards on grey; they share the height there is, so the page never scrolls. */
  const board = (
    <div className={`${s.windowFrame} ${p.board}`}>
      <header>{tabList(p.tabCards)}{tools}</header>
      <div className={p.scroll} role="tabpanel" aria-label={tab} key={word.id + tab}>
        <div className={p.tiles}>
          <section className={p.tileWord}>{way}<div>{about}{title}</div><div className={p.saying}>{sound}{english}</div>{!page && word.tags.length > 0 && tags}</section>
          {instead ? <section className={p.tileWide}>{instead}</section> : page ? <div className={p.tileOpen}>{page}</div> : (
            <>
              <section className={`${p.tileFamily} ${p.family}`} data-many={members.length > 5 || undefined}>{familyHead}<div>{relatives}</div></section>
              <section><h3>Le sens</h3>{analysis}{definition}{about2}</section>
              {word.example && <section className={p.tileSentence}><h3>Dans une phrase</h3>{example}</section>}
              {use && <section className={p.tileHalf}><h3>Comment l’employer</h3>{use}</section>}
              {trap && <section className={p.tileHalf}>{trapHead}{trap}</section>}
            </>
          )}
        </div>
      </div>
      {foot}
    </div>
  );
  /* 3: the word on top and its family as the tabs of one folder: the open word is part of the sheet under it. */
  const folder = members.length > 1 ? members : [{ french: word.french, partOfSpeech: word.kind }];
  const classic = (
    <div className={`${s.windowFrame} ${p.classic}`}>
      <div className={p.top}>
        <div className={p.line}>{way || about}{tools}</div>
        <div className={p.name}>{title}{sound}</div>
        <div className={p.meansIn}>{english}{way && about}</div>
        <div className={p.folder} role="group" aria-label="Famille de mots">
          {folder.map((member) => <SurfaceButton key={member.french + member.partOfSpeech} aria-current={key(member.french) === key(word.french) && member.partOfSpeech === word.kind ? "true" : undefined} onClick={() => void go(member.french, member.partOfSpeech, true)}><b lang="fr">{member.french}</b><small>{member.partOfSpeech}</small></SurfaceButton>)}
          <span>{complete}</span>
        </div>
      </div>
      {tabs}
      <div className={p.scroll} role="tabpanel" aria-label={tab} key={word.id + tab}>
        {instead || page ? <div className={p.leaf}>{instead ?? page}</div> : (
          <div className={p.sheet}>
            <div className={p.reads}>
              {analysis}
              {definition}
              {example}
              {word.tags.length > 0 && tags}
            </div>
            <aside>
              <section>
                <dl>{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd lang="fr">{value}</dd></div>)}</dl>
                {use}
              </section>
              {trap && <section>{trapHead}{trap}</section>}
            </aside>
          </div>
        )}
      </div>
      {foot}
    </div>
  );
  if (typeof document === "undefined") return null;
  return createPortal(
    <dialog
      ref={(node) => { frame.current = node; resize.ref.current = node; }}
      style={resize.style}
      className={`${s.look} ${s.window} ${p.card}`}
      data-word-card
      tabIndex={-1}
      data-look={look}
      data-page={tab !== TABS[0] || undefined}
      data-wide={wide || undefined}
      aria-label={`Fiche : ${word.french}`}
      aria-busy={moving || undefined}
      onKeyDown={keys}
      onCancel={(event) => { if (event.target !== event.currentTarget) return; event.preventDefault(); onClose(); }}
      onMouseDown={(event) => { pressed.current = event.target === event.currentTarget; }}
      onClick={(event) => { event.stopPropagation(); if (pressed.current && event.target === event.currentTarget) onClose(); }}
    >
      {look === 2 ? board : look === 3 ? classic : beside}
      {resize.handles}
      {error && <div className={p.problem}><ErrorMessage message={error} report="Word card" /><TooltipButton tooltip="Fermer le message" className={s.mark} onClick={() => setError("")}><CloseIcon size={iconSize.md} /></TooltipButton></div>}
      {confirmDialog}
    </dialog>,
    document.body,
  );
}
