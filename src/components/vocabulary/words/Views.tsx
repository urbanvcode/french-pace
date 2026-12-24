// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { ConfirmIcon, GoIcon, SaveWordIcon, iconSize } from "@/components/ui/icons";
import { About, English, Frequency, Listen, Main, Path, Pronunciation, Say, Sentence, Star, Tags, reviewed, useSound } from "./Bits";
import MiniCard, { Ticked } from "./MiniCard";
import { headingOf, letterOf, type Word } from "./model";
import { Beyond, Nothing } from "./Parts";
import type { Words } from "./useWords";
import s from "./Words.module.css";

/* ---- The book: a line in the index, and the page it opens ---- */
function Line({ word, w }: { word: Word; w: Words }) {
  return (
    <SurfaceButton className={s.lineA} aria-current={!w.picking && w.word?.id === word.id && !w.panel ? "true" : undefined} aria-pressed={w.picking ? w.picked.has(word.id) : undefined} onClick={() => (w.picking ? w.pick(word.id) : w.open(word.id))}>
      {w.picking && <Ticked on={w.picked.has(word.id)} />}
      <span><b lang="fr">{word.french}</b><i lang="en">{word.english}</i></span>
      {w.library === "frequent" && (word.saved ? <ConfirmIcon size={iconSize.md} aria-label="Dans vos mots" /> : word.rank ? <small>{word.rank}</small> : null)}
    </SurfaceButton>
  );
}
function Page({ word, w }: { word: Word; w: Words }) {
  const sound = useSound(word.french);
  return (
    <div className={s.pageA}>
      <div className={s.over}><About word={word} /><Frequency word={word} /><span className={s.marks}><Listen sound={sound} name={word.french} /><Star word={word} onChange={(what) => void w.change([word.id], what)} /></span></div>
      <h2 style={{ "--letters": Math.max(9, word.french.length) } as React.CSSProperties}><Say word={word} sound={sound} big /></h2>
      <Pronunciation word={word} />
      <p className={s.sense}><English>{word.english}</English></p>
      {word.meaning && <p className={s.meaning} lang="fr">{word.meaning}</p>}
      {word.example && <div className={s.example}><p><Sentence word={word} /></p>{word.exampleEnglish && <English>{word.exampleEnglish}</English>}</div>}
      <Tags word={word} max={5} onPick={w.onTag} />
      <Path word={word} onChange={(what) => void w.change([word.id], what)} />
    </div>
  );
}

function Foot({ word, w, list }: { word: Word; w: Words; list: Word[] }) {
  const at = list.findIndex((item) => item.id === word.id);
  const go = (step: number) => list[at + step] && w.open(list[at + step].id);
  return (
    <footer className={s.foot}>
      <SurfaceButton className={s.tool} disabled={at < 1} onClick={() => go(-1)}>← {list[at - 1]?.french ?? "Début"}</SurfaceButton>
      <SurfaceButton className={s.tool} disabled={at < 0 || at + 1 >= list.length} onClick={() => go(1)}>{list[at + 1]?.french ?? "Fin"} →</SurfaceButton>
      <small>{word.saved ? reviewed(word) : ""}</small>
      {word.saved ? <Main icon={<GoIcon size={iconSize.lg} />} onClick={() => w.show(word.id)}>Ouvrir la fiche</Main> : <Main icon={<SaveWordIcon size={iconSize.lg} />} disabled={w.adding === word.id} onClick={() => void w.add(word)}>Ajouter à mes mots</Main>}
    </footer>
  );
}
/** The words under their headings: the day they came in, their letter or their rank. */
function useGroups(w: Words) {
  return useMemo(() => {
    const groups: { label: string; words: Word[] }[] = [];
    for (const word of w.found.slice(0, w.limit)) {
      const label = w.query ? "" : headingOf(word, w.library, w.sort, Date.now());
      if (groups.at(-1)?.label === label) groups.at(-1)!.words.push(word);
      else groups.push({ label, words: [word] });
    }
    return groups;
  }, [w.found, w.limit, w.library, w.sort, w.query]);
}
/** More words come as the end of the list gets near. */
function End({ w }: { w: Words }) {
  const mark = useRef<HTMLSpanElement>(null);
  const more = useRef(w.more);
  more.current = w.more;
  const left = w.found.length > w.limit;
  useEffect(() => {
    if (!left || !mark.current) return;
    const seen = new IntersectionObserver((entries) => entries[0].isIntersecting && more.current(), { rootMargin: "700px" });
    seen.observe(mark.current);
    return () => seen.disconnect();
  }, [left, w.limit]);
  return left ? <span ref={mark} className={s.end} /> : null;
}
const ALPHABET = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
function Letters({ w, onGo }: { w: Words; onGo: (id: string) => void }) {
  const first = useMemo(() => {
    const all = new Map<string, number>();
    [...w.found].sort((a, b) => letterOf(a).localeCompare(letterOf(b))).forEach((word) => { const letter = letterOf(word); all.set(letter, (all.get(letter) ?? 0) + 1); });
    return all;
  }, [w.found]);
  return (
    <nav className={s.letters} aria-label="Aller à une lettre">
      {ALPHABET.map((letter) => <SurfaceButton key={letter} disabled={!first.has(letter)} onClick={() => { w.setSort({ by: "french", down: false }); let before = 0; for (const other of ALPHABET) { if (other === letter) break; before += first.get(other) ?? 0; } w.reach(before); onGo(letter); }}>{letter}</SurfaceButton>)}
    </nav>
  );
}

/** The cards in rows. With `deal` they leave a pile in the middle one after the other and slide to their place. */
export function Grid({ words, w, deal = false }: { words: Word[]; w: Words; deal?: boolean }) {
  return (
    <div className={s.grid}>
      {words.map((word, index) => (
        <div key={word.id} className={`${s.place} ${deal ? s.dealt : ""}`} style={{ "--n": Math.min(index, 11), "--side": 1 - (index % 3), "--row": Math.floor(index / 3), zIndex: deal ? words.length - index : undefined } as CSSProperties}>
          <MiniCard word={word} picking={w.picking} picked={w.picked.has(word.id)} onPick={() => w.pick(word.id)} onOpen={() => w.show(word.id)} onAdd={() => void w.add(word)} adding={w.adding === word.id} onChange={(what) => void w.change([word.id], what)} onTag={w.onTag} />
        </div>
      ))}
    </div>
  );
}
const MET = "frenchprep:words-met";
/** Les cartes: every word whole, under the day it came in. */
export function Cards({ w }: { w: Words }) {
  const all = useGroups(w);
  // Once per session, on the first look at the dictionary: the first rows are dealt too.
  const [deal, setDeal] = useState(false);
  useLayoutEffect(() => {
    try { if (sessionStorage.getItem(MET)) return; sessionStorage.setItem(MET, "1"); } catch { return; }
    setDeal(true);
  }, []);
  useEffect(() => {
    if (!deal) return;
    const timer = setTimeout(() => setDeal(false), 3000);
    return () => clearTimeout(timer);
  }, [deal]);
  // One or two words never sit alone on a row: they join what follows.
  const groups = all.reduce<typeof all>((rows, group) => {
    const last = rows.at(-1);
    if (last && last.words.length < 3 && last.label && w.sort.by === "date") rows[rows.length - 1] = { label: `${last.label} et ${group.label.toLowerCase()}`, words: [...last.words, ...group.words] };
    else rows.push(group);
    return rows;
  }, []);
  return (
    <>
      {groups.map((group, index) => (
        <section key={index + group.label} className={s.day}>
          {group.label && <h2>{group.label}</h2>}
          <Grid deal={deal && index === 0} words={group.words} w={w} />
        </section>
      ))}
      {!w.found.length && <Nothing w={w} />}
      <Beyond w={w} />
      <End w={w} />
    </>
  );
}
/** Le livre: the list on the left, one word open on the right. */
export function Book({ w }: { w: Words }) {
  const groups = useGroups(w);
  const list = useRef<HTMLDivElement>(null);
  const [letter, setLetter] = useState("");
  useEffect(() => {
    if (!letter) return;
    const head = list.current?.querySelector<HTMLElement>(`[data-head="${letter}"]`);
    if (head) list.current!.scrollTop = head.offsetTop;
    setLetter("");
  }, [letter, groups]);
  return (
    <section className={s.book}>
      <aside className={s.index}>
        <div ref={list}>
          {groups.map((group, index) => (
            <section key={index + group.label}>
              {group.label && <h3 data-head={group.label}>{group.label}</h3>}
              {group.words.map((word) => <Line key={word.id} word={word} w={w} />)}
            </section>
          ))}
          {!w.found.length && <Nothing w={w} />}
          <Beyond w={w} />
          <End w={w} />
        </div>
        <Letters w={w} onGo={setLetter} />
      </aside>
      <div className={s.stage}>{w.word && <><Page key={w.word.id} word={w.word} w={w} /><Foot word={w.word} w={w} list={w.found} /></>}</div>
    </section>
  );
}
