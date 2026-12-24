// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import SurfaceButton from "@/components/ui/SurfaceButton";
import { ConfirmIcon, GoIcon, InSentenceIcon, LoadingIcon, SaveWordIcon, iconSize, learningStatusIcons } from "@/components/ui/icons";
import { useWordLooks } from "@/lib/word-looks";
import { About, English, Frequency, Listen, Pronunciation, Say, Sentence, Star, Tags, reviewed, useSound } from "./Bits";
import { STATUS, rankOf, type Word } from "./model";
import s from "./Words.module.css";

type Props = {
  word: Word;
  /** Several words are being chosen: a press ticks the card instead of opening it. */
  picking?: boolean;
  picked?: boolean;
  onPick?: () => void;
  onOpen: () => void;
  onAdd?: () => void;
  adding?: boolean;
  onChange: (what: Partial<Word>) => void;
  onTag: (tag: string) => void;
};
export const Ticked = ({ on }: { on?: boolean }) => <i className={s.tick} data-on={on || undefined}><ConfirmIcon size={iconSize.md} /></i>;
const Act = ({ word, onOpen, onAdd, adding }: Pick<Props, "word" | "onOpen" | "onAdd" | "adding">) =>
  word.saved ? (
    <SurfaceButton className={s.act} aria-label={`Ouvrir la fiche : ${word.french}`} onClick={(event) => { event.stopPropagation(); onOpen(); }}>La fiche<GoIcon size={iconSize.md} /></SurfaceButton>
  ) : onAdd ? (
    <SurfaceButton className={s.act} disabled={adding} aria-label={`Ajouter ${word.french} à mes mots`} onClick={(event) => { event.stopPropagation(); onAdd(); }}>{adding ? <LoadingIcon size={iconSize.md} className="motion-turn" /> : <SaveWordIcon size={iconSize.md} />}Ajouter</SurfaceButton>
  ) : null;

/** Where the word stands, said with its mark and in words. */
function Standing({ word }: { word: Word }) {
  if (!word.saved) return <span className={s.standing}><small>{word.rank ? `N° ${word.rank} en français` : "Pas encore dans vos mots"}</small></span>;
  const status = STATUS.find((item) => item.id === word.status) ?? STATUS[0];
  const Icon = learningStatusIcons[status.id];
  return <span className={s.standing}><Icon size={iconSize.lg} aria-hidden="true" /><span><b>{status.label}</b><small>{reviewed(word)}</small></span></span>;
}
const fit = (word: Word, least: number) => ({ "--letters": Math.max(least, ...word.french.split(/[\s-]/).map((part) => part.length), word.french.length / 2) }) as React.CSSProperties;

/* ---- 1: read from top to bottom, the sentence in its own soft box ---- */
function Claire({ word, picking, picked, onPick, onOpen, onAdd, adding, onChange, onTag }: Props) {
  const sound = useSound(word.french);
  const press = () => (picking ? onPick?.() : word.saved && onOpen());
  return (
    <article className={s.card} data-word-tile={word.id} data-press={picking || word.saved || undefined} data-picked={(picking && picked) || undefined} onClick={press}>
      <header>
        <About word={word} />
        {(rankOf(word) || word.usage) ? <Frequency word={word} /> : null}
        {picking ? <Ticked on={picked} /> : <span className={s.marks}><Listen sound={sound} name={word.french} /><Star word={word} onChange={onChange} /></span>}
      </header>
      <h3 style={fit(word, 9)}><Say word={word} sound={sound} /></h3>
      <Pronunciation word={word} />
      <English>{word.english}</English>
      {word.meaning && <p className={s.clamp} lang="fr">{word.meaning}</p>}
      <div className={s.bottom}>
        {word.example && <blockquote><Sentence word={word} /></blockquote>}
        <Tags word={word} onPick={onTag} max={2} />
      </div>
      <footer><Standing word={word} /><Act word={word} onOpen={onOpen} onAdd={onAdd} adding={adding} /></footer>
    </article>
  );
}

/* ---- 2: the word on its colour, as on a card to learn from ---- */
function Rose({ word, picking, picked, onPick, onOpen, onAdd, adding, onChange, onTag }: Props) {
  const sound = useSound(word.french);
  const press = () => (picking ? onPick?.() : word.saved && onOpen());
  return (
    <article className={s.card2} data-word-tile={word.id} data-press={picking || word.saved || undefined} data-picked={(picking && picked) || undefined} onClick={press}>
      <div>
        <span className={s.top2}><About word={word} />{(rankOf(word) || word.usage) ? <Frequency word={word} /> : null}{picking ? <Ticked on={picked} /> : <Star word={word} onChange={onChange} />}</span>
        <h3 style={fit(word, 8)}><Say word={word} sound={sound} /></h3>
        <span className={s.voice2}><Listen sound={sound} name={word.french} /><Pronunciation word={word} /></span>
        <English>{word.english}</English>
      </div>
      <div>
        {word.meaning && <p className={s.clamp} lang="fr">{word.meaning}</p>}
        {word.example && <p className={s.quote2}><InSentenceIcon size={iconSize.md} aria-hidden="true" /><Sentence word={word} /></p>}
        <Tags word={word} onPick={onTag} max={2} />
      </div>
      <footer><Standing word={word} /><Act word={word} onOpen={onOpen} onAdd={onAdd} adding={adding} /></footer>
    </article>
  );
}

/** A word in a list: everything needed to know it at a glance, in the card the learner chose. */
export default function MiniCard(props: Props) {
  const { mini } = useWordLooks();
  return <div className={`${s.look} ${s.tile}`}>{mini === 2 ? <Rose {...props} /> : <Claire {...props} />}</div>;
}
