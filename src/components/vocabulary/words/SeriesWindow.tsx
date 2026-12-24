// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ErrorMessage } from "@/components/ui";
import Popover, { MenuItem } from "@/components/ui/Popover";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AddIcon, CloseIcon, ConfirmIcon, DeleteIcon, DisclosureIcon, EditIcon, ListIcon, MoreActionsIcon, NextIcon, PreviousIcon, RefreshIcon, SearchIcon, SelectManyIcon, SeriesIcon, iconSize, vocabularyThemeIcons } from "@/components/ui/icons";
import type { SeriesView } from "@/lib/vocabulary-tile";
import { VOCABULARY_THEMES, vocabularyThemeMatches } from "@/lib/vocabulary-themes";
import { useWordLooks } from "@/lib/word-looks";
import { English, Main, Tool } from "./Bits";
import Views from "./Display";
import { plain, toWord, type NamedList, type Word } from "./model";
import { Nothing, Picked, Table } from "./Parts";
import type { UpdateScope } from "./useCardUpdates";
import { useWords } from "./useWords";
import { Book, Grid } from "./Views";
import Window from "./Window";
import s from "./Words.module.css";
import m from "./Series.module.css";

const NONE: Word[] = [];
type Shown = {
  title: string; about: ReactNode; /** Absent while they load. */ words?: Word[]; listId?: string; scope: UpdateScope; lists?: NamedList[]; back: string; onBack: () => void;
  before?: { id: string; title: string }; after?: { id: string; title: string }; onOpen?: (id: string) => void;
  actions?: (update: () => void) => ReactNode; naming?: ReactNode; foot?: ReactNode; onAdd?: { from: Word[]; put: (ids: string[]) => Promise<void> };
};
/** The picture of a series: the theme most of its words share, or its subject's. */
export const pictureOf = (title: string, words: Word[], list = false) => {
  const counts = new Map<string, number>();
  for (const word of words) for (const { id } of VOCABULARY_THEMES) if (id !== "language" && (word.themes.includes(id) || word.tags.some((tag) => vocabularyThemeMatches(id, tag)))) counts.set(id, (counts.get(id) ?? 0) + 1);
  const named = VOCABULARY_THEMES.find(({ id, label }) => id !== "language" && plain(title).includes(plain(label)));
  const best = named?.id ?? [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
  return (best && vocabularyThemeIcons[best]) || (list ? ListIcon : SeriesIcon);
};
export const day = (date: string) => new Date(date).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
export function Actions({ autoUpdate, title, onRename, onDelete, onUpdate, always }: { /** Redoing the cards was asked for before the series opened. */ autoUpdate?: boolean; title: string; onRename: () => void; onDelete: () => void; onUpdate?: () => void; always?: boolean }) {
  const asked = useRef(false);
  useEffect(() => { if (!autoUpdate || asked.current) return; asked.current = true; onUpdate?.(); });
  return (
    <Popover kind="menu" label={`Actions pour ${title}`} trigger={(props) => (always ? <SurfaceButton {...props} className={s.tool}><MoreActionsIcon size={iconSize.md} />Outils</SurfaceButton> : <TooltipButton {...props} tooltip="Renommer, refaire, supprimer" aria-label={`Actions pour ${title}`} className={s.mark}><MoreActionsIcon size={iconSize.lg} /></TooltipButton>)}>
      {(close) => (
        <>
          <MenuItem icon={<EditIcon size={iconSize.md} />} onClick={() => { close(); onRename(); }}>Renommer</MenuItem>
          {onUpdate && <MenuItem icon={<RefreshIcon size={iconSize.md} />} onClick={() => { close(); onUpdate(); }}>Refaire les fiches avec l’IA</MenuItem>}
          <MenuItem danger icon={<DeleteIcon size={iconSize.md} />} onClick={() => { close(); onDelete(); }}>Supprimer</MenuItem>
        </>
      )}
    </Popover>
  );
}
export function Name({ first, max, onDone }: { first: string; max: number; onDone: (title?: string) => void }) {
  const [title, setTitle] = useState(first);
  return (
    <form className={m.name} onClick={(event) => event.stopPropagation()} onSubmit={(event) => { event.preventDefault(); if (title.trim()) onDone(title.trim()); }}>
      <input autoFocus value={title} maxLength={max} aria-label="Nouveau nom" onChange={(event) => setTitle(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onDone(); } }} />
      <TooltipButton type="submit" tooltip="Enregistrer le nom" className={s.mark} disabled={!title.trim()}><ConfirmIcon size={iconSize.lg} /></TooltipButton>
      <TooltipButton tooltip="Annuler" className={s.mark} onClick={() => onDone()}><CloseIcon size={iconSize.lg} /></TooltipButton>
    </form>
  );
}
/** A series keeps the order it was made in. */
const OWN = { by: "own", down: false };
/** An open series or list: a large window over the library, with the same views as the dictionary. */
export function Opened({ title, about, words, listId, before, after, onOpen, onBack, back, actions, naming, scope, onAdd, lists, foot }: Shown) {
  const router = useRouter();
  const w = useWords(words ?? NONE, { sort: OWN, lists, listId, onTag: (tag) => { onBack(); router.push(`/vocabulary?mode=dictionary&q=${encodeURIComponent(tag)}`); } });
  const { view } = useWordLooks();
  const Icon = pictureOf(title, words ?? NONE, !!listId);
  const [adding, setAdding] = useState(false);
  const frame = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = frame.current; if (dialog && !dialog.open) { dialog.showModal(); dialog.focus(); } }, []);
  // The words are dealt as the series opens, not again when it is searched or seen another way.
  const [deal, setDeal] = useState(true);
  const there = !!words;
  useEffect(() => { if (!there) return; const timer = setTimeout(() => setDeal(false), 3000); return () => clearTimeout(timer); }, [there]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <dialog ref={frame} className={`${s.look} ${s.window} ${m.opened}`} data-series-window tabIndex={-1} aria-label={title} onCancel={(event) => { if (event.target !== event.currentTarget) return; event.preventDefault(); onBack(); }} onClick={(event) => event.target === event.currentTarget && onBack()}>
      <div className={`${s.windowFrame} ${m.openedFrame}`}>
      <header>
        <i className={m.picture}><Icon size={iconSize.xl} /></i>
        <div>
          {naming || <h2>{title}</h2>}
          <p>{about}</p>
        </div>
        <span>
          {(before || after) && <><TooltipButton className={s.mark} disabled={!before} tooltip={before ? `Avant : ${before.title}` : "C’est la première"} aria-label="Série précédente" onClick={() => before && onOpen?.(before.id)}><PreviousIcon size={iconSize.lg} /></TooltipButton>
          <TooltipButton className={s.mark} disabled={!after} tooltip={after ? `Après : ${after.title}` : "C’est la dernière"} aria-label="Série suivante" onClick={() => after && onOpen?.(after.id)}><NextIcon size={iconSize.lg} /></TooltipButton></>}
          <TooltipButton className={`${s.mark} ${m.close}`} tooltip={back} aria-label="Fermer" onClick={onBack}><CloseIcon size={iconSize.xl} /></TooltipButton>
        </span>
      </header>
      <div className={m.openedBody}>
      <div className={m.bar}>
        <label className={m.find}><SearchIcon size={iconSize.md} /><input type="search" value={w.query} placeholder="Chercher ici" aria-label="Chercher dans ces mots" onChange={(event) => w.setQuery(event.target.value)} /></label>
        <Views />
        {onAdd && <Tool icon={<AddIcon size={iconSize.md} />} onClick={() => setAdding(true)}>Ajouter des mots</Tool>}
        <Tool icon={<SelectManyIcon size={iconSize.md} />} aria-pressed={w.picking} onClick={() => w.setPicking(!w.picking)}>Choisir</Tool>
        {actions?.(() => w.setPanel({ kind: "update", scope })) ?? <Tool icon={<RefreshIcon size={iconSize.md} />} disabled={!words?.length} onClick={() => w.setPanel({ kind: "update", scope })}>Refaire les fiches</Tool>}
      </div>
      {w.picking && <Picked w={w} />}
      {!words ? <span className={s.lines} role="status" aria-label="Vos mots arrivent">{[62, 84, 48, 70].map((width, index) => <i key={index} style={{ width: `${width}%`, "--n": index } as CSSProperties} />)}</span>
        : !words.length ? <div className={m.empty}><h3>{listId ? "Cette liste attend ses premiers mots" : "Cette série n’a plus de mots"}</h3>{onAdd && <Main icon={<AddIcon size={iconSize.lg} />} onClick={() => setAdding(true)}>Ajouter des mots</Main>}</div>
        : !w.found.length ? <Nothing w={w} />
        : view === "cards" ? <Grid deal={deal} words={w.found} w={w} /> : view === "book" ? <Book w={w} /> : <section className={s.sheet}><Table w={w} /></section>}
      {foot}
      </div>
      <Window w={w} />
      {adding && onAdd && <Adding words={onAdd.from.filter((word) => !words?.some((own) => own.id === word.id))} name={title} onClose={() => setAdding(false)} onAdd={async (ids) => { await onAdd.put(ids); setAdding(false); }} />}
      </div>
    </dialog>,
    document.body,
  );
}
/** Words of the dictionary to put in a list. */
function Adding({ words, name, onClose, onAdd }: { words: Word[]; name: string; onClose: () => void; onAdd: (ids: string[]) => void | Promise<void> }) {
  const frame = useRef<HTMLDialogElement>(null);
  const w = useWords(words);
  useEffect(() => { frame.current?.showModal(); }, []);
  const kinds = w.groups.filter((group) => ["kind", "level", "favorite"].includes(group.id));
  return (
    <dialog ref={frame} className={`${s.look} ${s.window} ${m.making}`} aria-label="Ajouter des mots" onCancel={(event) => { if (event.target !== event.currentTarget) return; event.preventDefault(); onClose(); }}>
      <div className={s.windowFrame}>
        <TooltipButton tooltip="Fermer" aria-label="Fermer" className={`${s.mark} ${s.windowClose}`} onClick={onClose}><CloseIcon size={iconSize.lg} /></TooltipButton>
        <header className={m.makingHead}><h2>Quels mots ajouter ?</h2><p>Ils iront dans « {name} ».</p></header>
        <div className={m.adding}>
          <label className={m.find}><SearchIcon size={iconSize.md} /><input autoFocus type="search" value={w.query} placeholder="Un mot, en français ou en anglais" aria-label="Chercher dans vos mots" onChange={(event) => w.setQuery(event.target.value)} /></label>
          <div>{kinds.map((group) => <Popover key={group.id} kind="menu" align="start" label={group.label} trigger={(props) => <SurfaceButton {...props} className={s.tool}>{group.label}<DisclosureIcon size={iconSize.sm} />{!!w.filters[group.id]?.length && <b>{w.filters[group.id].length}</b>}</SurfaceButton>}>{() => group.options.filter((option) => option.count).map((option) => <MenuItem key={option.id} icon={w.filters[group.id]?.includes(option.id) ? <ConfirmIcon size={iconSize.md} /> : <SeriesIcon size={iconSize.md} />} onClick={() => w.toggle(group.id, option.id, group.one)}>{option.label}</MenuItem>)}</Popover>)}
            <Popover kind="menu" align="start" label="Trier" trigger={(props) => <SurfaceButton {...props} className={s.tool}>Trier<DisclosureIcon size={iconSize.sm} /></SurfaceButton>}>{(close) => ([["Plus récents", "date", true], ["Plus anciens", "date", false], ["A → Z", "french", false], ["Z → A", "french", true], ["Favoris d’abord", "favorite", true]] as const).map(([label, by, down]) => <MenuItem key={label} icon={w.sort.by === by && w.sort.down === down ? <ConfirmIcon size={iconSize.md} /> : <SeriesIcon size={iconSize.md} />} onClick={() => { w.setSort({ by, down }); close(); }}>{label}</MenuItem>)}</Popover>
            {w.active > 0 && <Tool icon={<CloseIcon size={iconSize.md} />} onClick={w.clear}>Tout effacer</Tool>}
          </div>
          <ul>{w.found.slice(0, 100).map((word) => <li key={word.id}><SurfaceButton role="checkbox" aria-checked={w.picked.has(word.id)} onClick={() => w.pick(word.id)}><i className={s.tick} data-on={w.picked.has(word.id) || undefined}><ConfirmIcon size={iconSize.md} /></i><b lang="fr">{word.french}</b><English>{word.english}</English><small>{word.kind} · {word.level}</small></SurfaceButton></li>)}</ul>
        </div>
        <footer className={s.foot}><small style={{ marginLeft: 0 }}>{w.found.length > 100 ? "Les 100 premiers mots : cherchez pour voir les autres" : ""}</small><Main icon={<AddIcon size={iconSize.lg} />} disabled={!w.picked.size} onClick={() => void onAdd([...w.picked])}>{w.picked.size ? `Ajouter ${w.picked.size} mot${w.picked.size > 1 ? "s" : ""}` : "Choisissez des mots"}</Main></footer>
      </div>
    </dialog>
  );
}

/**
 * A saved series, wherever it is opened from: the library, a link, or an activity, whose exercise
 * stays behind it. It reads its own words, then deals them one by one.
 */
export default function SeriesWindow({ id, title, until, onChanged, ...rest }: { id: string; /** Its name; without one, the series says its own. */ title?: string; /** What to call it while it loads. */ until?: string; onChanged?: () => void } & Omit<Shown, "title" | "about" | "words" | "scope">) {
  const [series, setSeries] = useState<{ view: SeriesView; words: Word[] }>();
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const answer = await fetch(`/api/vocabulary/daily?id=${encodeURIComponent(id)}`, { cache: "no-store" });
      const data = await answer.json();
      if (!answer.ok) throw new Error(data.error || "Cette série n’a pas pu être ouverte.");
      setError("");
      setSeries({ view: data, words: (data as SeriesView).words.map(toWord) });
    } catch (cause) { setError((cause as Error).message); }
  }, [id]);
  useEffect(() => void load(), [load]);
  // Cards that were redone are read again when their window tells so.
  useEffect(() => { const again = () => { void load(); onChanged?.(); }; window.addEventListener("frenchprep:cards-redone", again); return () => window.removeEventListener("frenchprep:cards-redone", again); }, [load, onChanged]);
  const count = series?.words.length ?? 0;
  return (
    <Opened
      {...rest}
      title={title || series?.view.heading || until || "Votre série"}
      about={error ? <ErrorMessage message={error} /> : series ? `${count} mot${count === 1 ? "" : "s"}${series.view.number > 1 ? ` · série n° ${series.view.number}` : ""} · créée le ${day(series.view.createdAt)}` : "Vos mots arrivent"}
      words={error ? NONE : series?.words}
      scope={{ seriesId: id }}
    />
  );
}
