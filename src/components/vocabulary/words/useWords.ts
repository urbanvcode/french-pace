// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/components/ui";
import { openWordCard } from "@/lib/open-word-card";
import { useAIProvider } from "@/lib/use-ai-provider";
import type { WordDetails } from "@/lib/vocabulary";
import { onWordChange, refreshWords } from "@/lib/word-changes";
import type { UpdateScope } from "./useCardUpdates";
import { FREQUENT, groupsOf, key, select, type Filters, type Library, type NamedList, type Sort, type Word } from "./model";

type Looked = { details: WordDetails; family: WordDetails[] };
export type Panel = null | { kind: "filters" } | { kind: "update"; scope: UpdateScope } | {
  kind: "lookup"; query: string; state: "busy" | "found" | "failed" | "manual"; saving?: boolean;
  found?: Looked; corrected?: boolean; prompt?: string; error?: string; doing?: string; draft?: { draftId?: string; candidate?: string };
};
export type Start = { library?: Library; query?: string; filters?: Filters; sort?: Sort; lists?: NamedList[]; /** A list that is open: words can be taken out of it. */ listId?: string; /** Where a tag leads; it searches here otherwise. */ onTag?: (tag: string) => void };
export const NEWEST: Sort = { by: "date", down: true };
type Change = Partial<Pick<Word, "status" | "difficulty" | "favorite">>;
type Draft = { draftId?: string; candidate?: string; prompt?: string; ready?: boolean; preview?: WordDetails; currentWord?: string };

/** Everything a list of words can do: searched, filtered, sorted, seen three ways, several at once, and new words looked up. */
export function useWords(saved: Word[], start: Start = {}) {
  const router = useRouter();
  const { provider, ready } = useAIProvider();
  const [library, setLibraryNow] = useState<Library>(start.library ?? "mine");
  const [query, setQueryNow] = useState(start.query ?? "");
  const [filters, setFilters] = useState<Filters>(start.filters ?? {});
  const [sort, setSortNow] = useState<Sort>(start.sort ?? NEWEST);
  const [mine, setMine] = useState(saved);
  const [panel, setPanel] = useState<Panel>(null);
  const [picking, setPickingNow] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [limit, setLimit] = useState(60);
  const [current, setCurrent] = useState(saved[0]?.id ?? "");
  const [message, setMessage] = useState("");
  const [adding, setAdding] = useState("");
  const [close, setClose] = useState<{ query: string; ids: string[] }>({ query: "", ids: [] });
  // The server's own words replace what was changed here as soon as they come.
  const [given, setGiven] = useState(saved);
  if (given !== saved) { setGiven(saved); setMine(saved); }
  useEffect(() => onWordChange(({ id, what }) => setMine((words) => (what ? words.map((word) => (word.id === id ? { ...word, ...what } : word)) : words.filter((word) => word.id !== id)))), []);
  // The page only holds what a mini card shows: a conjugated form or a slip is found by the server.
  useEffect(() => {
    const text = query.trim();
    if (text.length < 2 || library !== "mine") return;
    const stop = new AbortController();
    const timer = setTimeout(() => {
      void fetch(`/api/vocabulary/words?q=${encodeURIComponent(text)}`, { signal: stop.signal }).then((answer) => (answer.ok ? answer.json() : null)).then((data) => data && setClose({ query: text, ids: data.ids })).catch(() => undefined);
    }, 280);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [query, library]);

  const owned = useMemo(() => new Map(mine.map((word) => [key(word.french), word])), [mine]);
  // A frequent word that is already saved shows its own card.
  const frequent = useMemo(() => FREQUENT.map((word) => { const own = owned.get(key(word.french)); return own ? { ...own, rank: word.rank } : word; }), [owned]);
  const all = library === "mine" ? mine : frequent;
  const groups = useMemo(() => groupsOf(library, all, start.lists), [library, all, start.lists]);
  const also = close.query === query.trim() ? close.ids : undefined;
  const found = useMemo(() => select(all, query, filters, sort, also), [all, query, filters, sort, also]);
  const elsewhere = useMemo(() => (library === "mine" && query.trim().length > 1 ? select(frequent.filter((word) => !word.saved), query, {}, sort).slice(0, 4) : []), [library, query, frequent, sort]);
  const word = all.find((item) => item.id === current) ?? found[0];

  const run = useRef(0);
  const fail = (cause: unknown, or: string) => (cause instanceof Error ? cause.message : or);
  const back = () => setLimit(60);
  const settle = (next: Panel) => setPanel(next);
  const lookup = async (text: string, response?: string) => {
    const own = owned.get(key(text));
    if (own) { setPanel(null); setCurrent(own.id); openWordCard(own.id); return; }
    if (!ready) return;
    const mineNow = ++run.current;
    settle({ kind: "lookup", query: text, state: "busy" });
    try {
      const result = await post("/api/vocabulary/search", { query: text, provider, response, previewOnly: true });
      if (run.current !== mineNow) return;
      if (result.prompt) settle({ kind: "lookup", query: text, state: "manual", prompt: result.prompt });
      else if (result.word?.id) { settle(null); openWordCard(result.word.id); window.dispatchEvent(new Event("frenchprep:vocabulary-changed")); }
      else settle({ kind: "lookup", query: text, state: "found", found: { details: result.preview, family: result.familyEntries || [] }, corrected: !!result.didYouMean && key(result.didYouMean) !== key(text) });
    } catch (cause) { if (run.current === mineNow) settle({ kind: "lookup", query: text, state: "failed", error: fail(cause, "La recherche a échoué.") }); }
  };
  /** A word nobody asked for: its name is only known once it is ready. */
  const discover = async (from: Draft = {}, response?: string) => {
    const mineNow = ++run.current;
    settle({ kind: "lookup", query: "", state: "busy" });
    let draft = from;
    try {
      draft = await post<Draft>("/api/vocabulary/random", { provider, draftId: from.draftId, candidate: from.candidate, response });
      while (run.current === mineNow && !draft.ready && !draft.prompt) {
        settle({ kind: "lookup", query: "", state: "busy", doing: draft.currentWord || draft.candidate, draft });
        draft = await post<Draft>("/api/vocabulary/random", { provider, draftId: draft.draftId });
      }
      if (run.current !== mineNow) return;
      if (draft.prompt) settle({ kind: "lookup", query: "", state: "manual", prompt: draft.prompt, draft });
      else if (draft.preview) settle({ kind: "lookup", query: "", state: "found", found: { details: draft.preview, family: [] } });
    } catch (cause) { if (run.current === mineNow) settle({ kind: "lookup", query: "", state: "failed", error: fail(cause, "Le mot n’a pas pu être préparé."), draft }); }
  };
  const bulk = async (ids: string[], action: Record<string, unknown>, done: () => void) => {
    setMessage("");
    try {
      const { count } = await post<{ count: number }>("/api/vocabulary/bulk", { ...action, ids });
      done();
      refreshWords(router);
      return count;
    } catch (cause) { setMessage(fail(cause, "Action indisponible.")); refreshWords(router); return 0; }
  };
  const change = (ids: string[], what: Change) => {
    const before = mine;
    setMine((words) => words.map((item) => (ids.includes(item.id) ? { ...item, ...what } : item)));
    const [name, value] = Object.entries(what)[0];
    return bulk(ids, { action: name, [name]: value }, () => undefined).then((count) => { if (!count) setMine(before); return count; });
  };
  return {
    library, query, filters, sort, all, mine, groups, found, elsewhere, word, panel, picking, picked, limit, message, adding, lists: start.lists ?? [], listId: start.listId, ready,
    setPanel, setMessage, change, lookup, discover,
    onTag: start.onTag ?? ((tag: string) => { setLibraryNow("mine"); setFilters({}); setQueryNow(tag); setPanel(null); back(); window.scrollTo({ top: 0, behavior: "smooth" }); }),
    active: Object.values(filters).flat().length,
    closePanel() { run.current++; setPanel(null); },
    show: (id: string) => openWordCard(id),
    setLibrary(next: Library) { setLibraryNow(next); setFilters({}); setSortNow(NEWEST); setPickingNow(false); setPicked(new Set()); setPanel(null); back(); setCurrent((next === "mine" ? mine : frequent)[0]?.id ?? ""); },
    setQuery(next: string) { setQueryNow(next); setPanel(null); back(); },
    toggle(group: string, value: string, one?: boolean) {
      setFilters((old) => { const had = old[group] ?? []; return { ...old, [group]: had.includes(value) ? had.filter((item) => item !== value) : one ? [value] : [...had, value] }; });
      back();
    },
    clear() { setFilters({}); setQueryNow(""); back(); },
    setSort(next: Sort) { setSortNow(next); back(); },
    more: () => setLimit((old) => old + 60),
    reach: (index: number) => setLimit((old) => Math.max(old, index + 60)),
    open(id: string) { setCurrent(id); setPanel(null); },
    pick(id: string) { setPicked((old) => { const next = new Set(old); if (!next.delete(id)) next.add(id); return next; }); setMessage(""); },
    pickAll: (ids: string[]) => setPicked(new Set(ids)),
    setPicking(on: boolean) { setPickingNow(on); setPicked(new Set()); setMessage(""); setPanel(null); },
    /** A frequent word joins the learner's words at once; the AI completes its card behind. */
    async add(item: Word) {
      setAdding(item.id); setMessage("");
      try {
        const result = await post("/api/vocabulary/quick-add", { french: item.french, english: item.english, definitionFrench: item.meaning || undefined, contextSentence: item.example || undefined, contextSentenceEnglish: item.exampleEnglish || undefined, partOfSpeech: item.kind, cefrLevel: item.level || "—", tags: ["fréquent", ...(item.rank ? [`rang ${item.rank}`] : [])] });
        const own = { ...item, id: result.item.id as string, saved: true, level: item.level || result.item.cefrLevel || "", date: new Date().toISOString() };
        setMine((words) => [own, ...words.filter((old) => old.id !== own.id)]);
        setCurrent(own.id);
        window.dispatchEvent(new Event("frenchprep:vocabulary-changed"));
        if (ready && provider !== "manual") void post("/api/vocabulary/enrich", { id: own.id, provider }).then(() => refreshWords(router)).catch(() => undefined);
      } catch (cause) { setMessage(fail(cause, "Ce mot n’a pas pu être ajouté.")); } finally { setAdding(""); }
    },
    /** The word that was looked up joins the learner's words, and its card opens. */
    async keep() {
      if (panel?.kind !== "lookup" || !panel.found || panel.saving) return;
      const before = panel;
      setPanel({ ...panel, saving: true });
      try {
        const result = await post("/api/vocabulary/search", { query: panel.found.details.french, provider, saveWord: panel.found.details, familyEntries: panel.found.family });
        setPanel(null); setQueryNow("");
        window.dispatchEvent(new Event("frenchprep:vocabulary-changed"));
        refreshWords(router);
        openWordCard(result.word.id);
      } catch (cause) { setPanel({ ...before, saving: false, error: fail(cause, "Ce mot n’a pas pu être enregistré.") }); }
    },
    remove: (ids: string[]) => bulk(ids, { action: "remove" }, () => { setMine((words) => words.filter((item) => !ids.includes(item.id))); setPicked(new Set()); }),
    putInList: (ids: string[], listId: string, inList: boolean) => bulk(ids, { action: "list", listId, inList }, () => {
      setMine((words) => (!inList && listId === start.listId ? words.filter((item) => !ids.includes(item.id)) : words.map((item) => (ids.includes(item.id) ? { ...item, lists: [...(item.lists ?? []).filter((id) => id !== listId), ...(inList ? [listId] : [])] } : item))));
      setPicked(new Set());
    }),
  };
}
export type Words = ReturnType<typeof useWords>;
