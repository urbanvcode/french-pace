// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { openWordCard } from "@/lib/open-word-card";
import { setWordLooks, useWordLooks } from "@/lib/word-looks";
import { PronunciationModeProvider } from "../PronunciationToggle";
import { Applied, Libraries, PanelView, Picked, Search, Sources, Table, Tools } from "./Parts";
import { NEWEST, useWords, type Start, type Words } from "./useWords";
import { useFresh } from "./useFresh";
import { Book, Cards } from "./Views";
import Window from "./Window";
import type { Filters, NamedList, Sort, Word } from "./model";
import s from "./Words.module.css";

// What the address calls each filter: links from the search, the tutor and the queue use these names.
const NAMES: Record<string, string> = { kind: "pos", theme: "theme", list: "list", status: "status", level: "level", difficulty: "diff", favorite: "favorite", rank: "rank" };
const SORTS: Record<string, Sort> = { newest: NEWEST, oldest: { by: "date", down: false }, az: { by: "french", down: false }, za: { by: "french", down: true }, favorites: { by: "favorite", down: true } };
const COLUMNS: Record<string, string> = { french: "french", english: "english", partOfSpeech: "kind", cefrLevel: "level", status: "status", createdAt: "date", favorite: "favorite" };

function readAddress(params: URLSearchParams): Start {
  const filters: Filters = {};
  for (const [group, name] of Object.entries(NAMES)) {
    const values = (params.get(name) || "").split(",").filter((value) => value && value !== "all").map((value) => (group === "status" && value === "learned" ? "mastered" : value));
    if (values.length) filters[group] = values;
  }
  const column = COLUMNS[params.get("sortBy") || ""];
  return { library: params.get("view") === "corpus" ? "frequent" : "mine", query: params.get("q") || "", filters, sort: column ? { by: column, down: params.get("dir") === "desc" } : SORTS[params.get("sort") || ""] ?? NEWEST };
}
function writeAddress(w: Words) {
  const params = new URLSearchParams({ mode: "dictionary" });
  if (w.library === "frequent") params.set("view", "corpus");
  if (w.query.trim()) params.set("q", w.query.trim());
  for (const [group, values] of Object.entries(w.filters)) if (values.length && NAMES[group]) params.set(NAMES[group], values.join(","));
  const named = Object.entries(SORTS).find(([, sort]) => sort.by === w.sort.by && sort.down === w.sort.down)?.[0];
  if (named && named !== "newest") params.set("sort", named);
  else if (!named) { params.set("sortBy", Object.entries(COLUMNS).find(([, by]) => by === w.sort.by)?.[0] ?? w.sort.by); params.set("dir", w.sort.down ? "desc" : "asc"); }
  return params.toString();
}

function Screen({ words, lists, start, wrote }: { words: Word[]; lists: NamedList[]; start: Start; wrote: (address: string) => void }) {
  const w = useWords(words, { ...start, lists });
  const { view } = useWordLooks();
  const address = writeAddress(w);
  // Written only once something changed: writing on arrival would call back somebody already on their way to another page.
  const kept = useRef(address);
  useEffect(() => {
    if (kept.current === address) return;
    const timer = setTimeout(() => { kept.current = address; wrote(address); window.history.replaceState(null, "", `/vocabulary?${address}`); }, 250);
    return () => clearTimeout(timer);
  }, [address, wrote]);
  // The frequent words have no progress or date to put in columns.
  const shown = view === "table" && w.library === "frequent" ? "cards" : view;
  return (
    <>
      <div className={s.desk}>
        <Search w={w} />
        <Libraries w={w} />
        <Tools w={w} />
        <Applied w={w} />
      </div>
      {w.picking && <Picked w={w} />}
      {!w.picking && w.message && <p role="status">{w.message}</p>}
      {w.panel?.kind === "filters" && <section className={s.sheet}><PanelView w={w} /></section>}
      {shown === "cards" ? <Cards w={w} /> : shown === "book" ? <Book w={w} /> : <section className={s.sheet}><Table w={w} /></section>}
      {w.library === "frequent" && <Sources />}
      <Window w={w} />
    </>
  );
}
/** Dictionnaire: the learner's words and the frequent ones, in one place. What is chosen stays in the address. */
export default function Dictionary({ words: first, lists: named }: { words: Word[]; lists: NamedList[] }) {
  const fresh = useFresh({ words: first });
  const words = fresh.words;
  const lists = useMemo(() => fresh.lists?.map(({ id, title }) => ({ id, name: title })).sort((a, b) => a.name.localeCompare(b.name, "fr")) ?? named, [fresh.lists, named]);
  const params = useSearchParams();
  const now = params.toString();
  const own = useRef<string | null>(null);
  const start = useRef<{ key: string; value: Start }>(null);
  const wrote = useRef((address: string) => { own.current = address; });
  // A link followed from elsewhere starts the screen again; its own writing does not.
  // eslint-disable-next-line react-hooks/refs -- the address last read is not drawn
  if (!start.current || (now !== start.current.key && now !== own.current)) start.current = { key: now, value: readAddress(new URLSearchParams(now)) };
  const open = params.get("open"), layout = params.get("layout");
  useEffect(() => { if (open) openWordCard(open); }, [open]);
  useEffect(() => { if (layout === "table") setWordLooks({ view: "table" }); }, [layout]);
  // eslint-disable-next-line react-hooks/refs -- as above
  const from = start.current;
  return <PronunciationModeProvider><Screen key={from.key} words={words} lists={lists} start={from.value} wrote={wrote.current} /></PronunciationModeProvider>;
}
