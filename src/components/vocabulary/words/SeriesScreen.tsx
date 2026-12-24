// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { refreshWords } from "@/lib/word-changes";
import { useRouter, useSearchParams } from "next/navigation";
import { ErrorMessage, post } from "@/components/ui";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { AddIcon, SearchIcon, iconSize } from "@/components/ui/icons";
import { PronunciationModeProvider } from "../PronunciationToggle";
import { Tool } from "./Bits";
import { Display } from "./Display";
import { plain, type Pile, type Word } from "./model";
import { Creator, Making } from "./SeriesMaker";
import SeriesWindow, { Actions, Name, Opened, day, pictureOf } from "./SeriesWindow";
import { useFresh } from "./useFresh";
import { useSeriesMaker, type SeriesRequest } from "./useSeriesMaker";
import s from "./Words.module.css";
import m from "./Series.module.css";

const VIEW = "frenchprep:series-view";
/** Séries: one sentence to ask for new words, then the series made so far and the learner's own lists. */
export default function SeriesScreen({ words: firstWords, series: firstSeries, lists: firstLists, asked, returnTo }: { words: Word[]; series: Pile[]; lists: Pile[]; /** What the programme asks for, from the address. */ asked?: Partial<SeriesRequest>; returnTo?: string | null }) {
  const fresh = useFresh({ words: firstWords, series: firstSeries, lists: firstLists });
  const words = fresh.words, given = fresh.series ?? firstSeries, givenLists = fresh.lists ?? firstLists;
  const router = useRouter();
  const params = useSearchParams();
  const { confirm, confirmDialog } = useConfirmDialog();
  const [series, setSeries] = useState(given);
  const [lists, setLists] = useState(givenLists);
  const [from, setFrom] = useState({ given, givenLists });
  if (from.given !== given || from.givenLists !== givenLists) { setFrom({ given, givenLists }); setSeries(given); setLists(givenLists); }
  const [side, setSide] = useState<"series" | "lists">(params.get("mylist") ? "lists" : "series");
  const [view, setViewNow] = useState<"cards" | "list">("cards");
  const [query, setQuery] = useState("");
  const [naming, setNaming] = useState("");
  const [creating, setCreating] = useState(false);
  const [showJob, setShowJob] = useState(false);
  const [redo, setRedo] = useState("");
  const [error, setError] = useState("");
  const [limit, setLimit] = useState(24);
  const end = useRef<HTMLSpanElement>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- readable only once the page is there
  useEffect(() => { try { if (localStorage.getItem(VIEW) === "list") setViewNow("list"); } catch { /* cards */ } }, []);
  const setView = (next: "cards" | "list") => { setViewNow(next); try { localStorage.setItem(VIEW, next); } catch { /* until the page is left */ } };
  const maker = useSeriesMaker((id) => { setShowJob(false); setSide("series"); go(id, false); refreshWords(router); });
  const openId = params.get("set") ?? "", openList = params.get("mylist") ?? "";
  const go = (id: string, list: boolean) => {
    const next = new URLSearchParams({ mode: "daily" });
    if (id) next.set(list ? "mylist" : "set", id);
    window.history.pushState(null, "", `/vocabulary?${next}`);
  };
  const setOpen = (pile: Pile) => go(pile.id, !!pile.list);
  const close = () => { setRedo(""); setNaming(""); if (returnTo) router.push(returnTo); else go("", false); };
  const byId = useMemo(() => new Map(words.map((word) => [word.id, word])), [words]);
  const wordsOf = (pile: Pile) => (pile.list ? words.filter((word) => word.lists?.includes(pile.id)) : pile.ids.map((id) => byId.get(id)).filter((word): word is Word => !!word));
  const all = side === "series" ? series : lists;
  const found = all.filter((pile) => plain(`${pile.title} ${pile.search}`).includes(plain(query.trim())));
  const left = found.length > limit;
  useEffect(() => {
    if (!left || !end.current) return;
    const seen = new IntersectionObserver((entries) => entries[0].isIntersecting && setLimit((old) => old + 24), { rootMargin: "700px" });
    seen.observe(end.current);
    return () => seen.disconnect();
  }, [left, limit]);
  const send = async (address: string, method: string, body: unknown, or: string) => {
    setError("");
    try {
      const answer = await fetch(address, { method, headers: { "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
      const result = await answer.json().catch(() => ({}));
      if (!answer.ok) throw new Error(result.error || or);
      return result;
    } catch (cause) { setError(cause instanceof Error ? cause.message : or); return null; }
  };
  const put = (pile: Pile, change: (old: Pile[]) => Pile[]) => (pile.list ? setLists(change) : setSeries(change));
  const rename = async (pile: Pile, title?: string) => {
    setNaming("");
    if (!title || title === pile.title) return;
    const result = pile.list ? await send("/api/vocabulary/lists", "PATCH", { listId: pile.id, name: title }, "La liste n’a pas pu être renommée.") : await send("/api/vocabulary/daily", "PATCH", { id: pile.id, title }, "La série n’a pas pu être renommée.");
    if (result) { put(pile, (old) => old.map((item) => (item.id === pile.id ? { ...item, title } : item))); refreshWords(router); }
  };
  const remove = async (pile: Pile) => {
    if (!(await confirm({ title: `Supprimer « ${pile.title} » ?`, message: "Ses mots resteront dans votre dictionnaire.", confirmLabel: pile.list ? "Supprimer la liste" : "Supprimer la série", destructive: true }))) return;
    const result = pile.list ? await send("/api/vocabulary/lists", "DELETE", { listId: pile.id }, "La liste n’a pas pu être supprimée.") : await send(`/api/vocabulary/daily?id=${encodeURIComponent(pile.id)}`, "DELETE", null, "La série n’a pas pu être supprimée.");
    if (result) { if (openId === pile.id || openList === pile.id) go("", false); put(pile, (old) => old.filter((item) => item.id !== pile.id)); refreshWords(router); }
  };
  const create = async (name: string) => {
    const result = await send("/api/vocabulary/lists", "POST", { name }, "La liste n’a pas pu être créée.");
    if (!result) return;
    setLists((old) => [{ id: result.list.id, title: result.list.name, subject: "", number: 1, date: new Date().toISOString(), search: "", ids: [], list: true }, ...old]);
    go(result.list.id, true);
    refreshWords(router);
  };
  const near = (id: string, step: number) => { const at = found.findIndex((item) => item.id === id); return at < 0 ? undefined : found[at + step]; };
  const pile = series.find((item) => item.id === openId), list = lists.find((item) => item.id === openList);
  const shown = pile ?? list;
  const names = useMemo(() => lists.map(({ id, title }) => ({ id, name: title })), [lists]);
  const inList = useMemo(() => (openList ? words.filter((word) => word.lists?.includes(openList)) : []), [words, openList]);
  const shared = {
    lists: names, onBack: close, back: returnTo ? "Revenir à l’activité" : list ? "Revenir à mes listes" : "Revenir à mes séries",
    before: near(shown?.id ?? "", -1), after: near(shown?.id ?? "", 1), onOpen: (id: string) => { setNaming(""); go(id, !!list); },
    naming: shown && naming === shown.id ? <Name first={shown.title} max={shown.list ? 40 : 120} onDone={(title) => void rename(shown, title)} /> : undefined,
    actions: shown ? (update: () => void) => <Actions always autoUpdate={redo === shown.id} title={shown.title} onRename={() => setNaming(shown.id)} onUpdate={update} onDelete={() => void remove(shown)} /> : undefined,
  };
  return (
    <PronunciationModeProvider>
      {openId && <SeriesWindow key={openId} id={openId} title={pile?.title} onChanged={() => refreshWords(router)} {...shared} />}
      {list && <Opened key={list.id} title={list.title} about={`${inList.length} mot${inList.length === 1 ? "" : "s"} · créée le ${day(list.date)}`} words={inList} listId={list.id} scope={{ listId: list.id }} onAdd={{ from: words, put: async (ids) => { if (await send("/api/vocabulary/lists", "PATCH", { listId: list.id, wordIds: ids, inList: true }, "Les mots n’ont pas pu être ajoutés.")) refreshWords(router); } }} {...shared} />}
      <Creator words={words} maker={maker} first={asked} onShow={() => setShowJob(true)} />
      <ErrorMessage message={error} report="Vocabulary: series" />
      <div className={m.bar}>
        <div className={s.libraries} role="tablist" aria-label="Séries ou listes">
          {([["series", "Mes séries", series.length], ["lists", "Mes listes", lists.length]] as const).map(([id, label, count]) => <SurfaceButton key={id} role="tab" aria-selected={side === id} onClick={() => { setSide(id); setQuery(""); }}>{label}<small>{count}</small></SurfaceButton>)}
        </div>
        <label className={m.find}><SearchIcon size={iconSize.md} /><input type="search" value={query} placeholder="Un nom, un thème ou un mot" aria-label="Chercher une série" onChange={(event) => setQuery(event.target.value)} /></label>
        <Display value={view} choices={[{ id: "cards", label: "Cartes" }, { id: "list", label: "Liste" }]} onChange={(id) => setView(id as "cards" | "list")} />
      </div>
      {side === "lists" && (creating
        ? <div className={m.newList}><Name first="" max={40} onDone={(title) => { setCreating(false); if (title) void create(title); }} /></div>
        : <div><Tool icon={<AddIcon size={iconSize.md} />} onClick={() => setCreating(true)}>Nouvelle liste</Tool></div>)}
      {!found.length ? (
        <div className={m.empty}><h3>{query ? "Aucun résultat" : side === "lists" ? "Regroupez vos mots comme vous voulez" : "Votre première série commence en haut de la page"}</h3><p>{query ? "Essayez un autre nom, un thème ou un mot de la série." : side === "lists" ? "Une liste rassemble des mots de votre dictionnaire : pour un examen, un projet, un voyage." : "Complétez la phrase, et l’IA prépare vos mots."}</p></div>
      ) : (
        <div className={view === "cards" ? m.piles : m.rows}>
          {found.slice(0, limit).map((item) => {
            const inside = wordsOf(item);
            const Icon = pictureOf(`${item.title} ${item.subject}`, inside, item.list);
            return (
              <article key={item.id} className={m.pile} data-series-item={item.id} onClick={() => setOpen(item)}>
                <i><Icon size={iconSize.xl} /></i>
                {naming === item.id && !shown ? <Name first={item.title} max={item.list ? 40 : 120} onDone={(title) => void rename(item, title)} /> : <h3><SurfaceButton onClick={() => setOpen(item)}>{item.title}</SurfaceButton></h3>}
                <p lang="fr">{inside.slice(0, 5).map((word) => word.french).join(" · ")}{inside.length > 5 && <span> +{inside.length - 5}</span>}</p>
                <footer><small>{item.ids.length} mots{item.number > 1 ? ` · n° ${item.number}` : ""} · {day(item.date)}</small><span onClick={(event) => event.stopPropagation()}><Actions title={item.title} onRename={() => setNaming(item.id)} onUpdate={() => { setRedo(item.id); setOpen(item); }} onDelete={() => void remove(item)} /></span></footer>
              </article>
            );
          })}
        </div>
      )}
      {left && <span ref={end} className={s.end} />}
      {showJob && maker.job && <Making key={maker.job.request.theme} maker={maker} onClose={() => setShowJob(false)} />}
      {confirmDialog}
    </PronunciationModeProvider>
  );
}
