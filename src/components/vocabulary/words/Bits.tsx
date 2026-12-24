// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type ReactNode } from "react";
import AnimatedWord from "@/components/ui/AnimatedWord";
import SoundBars from "@/components/ui/SoundBars";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { ContinueIcon, FavoriteIcon, KeywordIcon, ListenIcon, iconSize, vocabularyThemeIcons } from "@/components/ui/icons";
import { PronunciationText, usePronunciationMode } from "@/components/vocabulary/PronunciationToggle";
import { playFrenchAudio } from "@/lib/audioSettings";
import { VOCABULARY_THEMES, vocabularyThemeMatches } from "@/lib/vocabulary-themes";
import { STATUS, frequency, key, type Word } from "./model";
import s from "./Words.module.css";

/** Listening to a word: who is speaking now, so its letters light up. */
export function useSound(text: string) {
  const [on, setOn] = useState(false);
  const say = async () => {
    setOn(true);
    try { await playFrenchAudio(text, { source: { title: "Dictionnaire" } }); } catch {} finally { setOn(false); }
  };
  return { on, say };
}
/** English is told apart by its look alone: slanted and softer. */
export const English = ({ children }: { children: ReactNode }) => <i className={s.english} lang="en">{children}</i>;
/** A word whose letters rise and light up, and which only ever breaks between two words. */
export const Letters = ({ text, lit = false, rise = true }: { text: string; lit?: boolean; rise?: boolean }) => <>{text.split(" ").map((part, index) => <span key={index}>{index > 0 && " "}<span className={s.whole}><AnimatedWord text={part} lit={lit} rise={rise} /></span></span>)}</>;
/** The word itself: a click says it. */
export function Say({ word, sound, big = false }: { word: Word; sound: ReturnType<typeof useSound>; big?: boolean }) {
  return (
    <SurfaceButton className={s.say} lang="fr" aria-label={`Écouter : ${word.french}`} onClick={(event) => { event.stopPropagation(); void sound.say(); }}>
      {sound.on || big ? <Letters key={word.id} text={word.french} rise={big} lit={sound.on} /> : word.french}
    </SurfaceButton>
  );
}
export function Listen({ sound, name }: { sound: ReturnType<typeof useSound>; name: string }) {
  return (
    <TooltipButton tooltip="Écouter" aria-label={`Écouter ${name}`} className={s.mark} onClick={(event) => { event.stopPropagation(); void sound.say(); }}>
      {sound.on ? <SoundBars /> : <ListenIcon size={iconSize.lg} />}
    </TooltipButton>
  );
}
export function Star({ word, onChange }: { word: Word; onChange: (what: Partial<Word>) => void }) {
  if (!word.saved) return null;
  return (
    <TooltipButton tooltip={word.favorite ? "Retirer des favoris" : "Ajouter aux favoris"} aria-label={`Favori : ${word.french}`} aria-pressed={word.favorite} className={s.mark} onClick={(event) => { event.stopPropagation(); onChange({ favorite: !word.favorite }); }}>
      <FavoriteIcon size={iconSize.lg} fill={word.favorite ? "currentColor" : "none"} />
    </TooltipButton>
  );
}
/** « Simplifiée » or IPA: a click changes it everywhere, and it is remembered. */
export function Pronunciation({ word }: { word: Word }) {
  const { mode, setMode } = usePronunciationMode();
  if (!word.ipa && !word.simple) return null;
  return (
    <TooltipButton className={s.pron} tooltip={mode === "simple" ? "Voir en alphabet phonétique (IPA)" : "Voir la prononciation simplifiée"} onClick={(event) => { event.stopPropagation(); setMode(mode === "simple" ? "ipa" : "simple"); }}>
      [<PronunciationText word={word.french} ipa={word.ipa} simplified={word.simple} />]
    </TooltipButton>
  );
}
export function Frequency({ word }: { word: Word }) {
  const { label, bars, rank } = frequency(word);
  return (
    <span className={s.frequency} title={rank ? `Rang ${rank} sur 5 000` : undefined}>
      <span aria-hidden="true">{[1, 2, 3, 4].map((bar) => <i key={bar} data-on={bar <= bars || undefined} />)}</span>
      {label}
    </span>
  );
}
export const About = ({ word, level = true }: { word: Word; level?: boolean }) => (
  <span className={s.about}>
    {word.kind}
    {level && word.level ? ` · ${word.level}` : ""}
    {word.register ? ` · ${word.register}` : ""}
  </span>
);
/** The sentence, with the word in it standing out. */
export function Sentence({ word }: { word: Word }) {
  const stem = key(word.french).replace(/^(se |s['’])/, "").split(" ")[0];
  const parts = word.example.split(/([\p{L}]+)/u);
  const plain = (part: string) => key(`x ${part}`).slice(2);
  // A verb that changes a lot (rire, rient) is found by its first two letters, when nothing closer is there.
  const root = [stem.length - 2, 3, 2].map((size) => stem.slice(0, Math.max(2, size))).find((start) => parts.some((part) => part.length > 2 && plain(part).startsWith(start))) ?? stem;
  if (!word.example) return null;
  let done = false;
  return (
    <span lang="fr">
      {parts.map((part, index) => {
        const hit = !done && part.length > 2 && plain(part).startsWith(root);
        if (hit) done = true;
        return hit ? <b key={index}>{part}</b> : part;
      })}
    </span>
  );
}
/** How far the word is: four stops, each one a click. */
export function Path({ word, onChange }: { word: Word; onChange: (what: Partial<Word>) => void }) {
  const now = STATUS.findIndex((item) => item.id === word.status);
  if (!word.saved) return null;
  return (
    <div className={s.path} role="group" aria-label="Où en êtes-vous avec ce mot ?">
      {STATUS.map((item, index) => (
        <SurfaceButton key={item.id} aria-pressed={index === now} data-past={index < now || undefined} onClick={(event) => { event.stopPropagation(); onChange({ status: item.id }); }}>
          <i />
          {item.label}
        </SurfaceButton>
      ))}
    </div>
  );
}
/** The same four stops, only to be read. */
export function Dots({ word }: { word: Word }) {
  const now = Math.max(0, STATUS.findIndex((item) => item.id === word.status));
  return (
    <span className={s.dots}>
      <span aria-hidden="true">{STATUS.map((item, index) => <i key={item.id} data-on={index <= now || undefined} />)}</span>
      {STATUS[now].label}
    </span>
  );
}
/** A tag's picture: its theme's, or the plain tag when it belongs to none. */
const themeOf = (tag: string) => VOCABULARY_THEMES.find(({ id, label }) => id !== "language" && (label === tag || vocabularyThemeMatches(id, tag)));
function TagMark({ tag }: { tag: string }) {
  const theme = themeOf(tag);
  const Icon = (theme && vocabularyThemeIcons[theme.id]) || KeywordIcon;
  return <i><Icon size={iconSize.sm} aria-hidden="true" /></i>;
}
export function Tags({ word, max = 3, onPick }: { word: Word; max?: number; onPick: (tag: string) => void }) {
  if (!word.tags.length) return null;
  // Those with a picture of their own come first, each picture once.
  const pictures = new Set<string>();
  const first = word.tags.filter((tag) => { const theme = themeOf(tag); return theme && !pictures.has(theme.id) && pictures.add(theme.id); });
  const tags = [...first, ...word.tags.filter((tag) => !first.includes(tag))];
  return (
    <span className={s.tags}>
      {tags.slice(0, max).map((tag) => (
        <SurfaceButton key={tag} onClick={(event) => { event.stopPropagation(); onPick(tag); }}>
          <TagMark tag={tag} />
          <span>{tag}</span>
        </SurfaceButton>
      ))}
      {word.tags.length > max && <small>+{word.tags.length - max}</small>}
    </span>
  );
}
export const reviewed = (word: Word) => (word.repetitions ? `Revu ${word.repetitions} fois` : "Pas encore révisé");

/** The two named buttons every words screen uses: a quiet one, and the one main action. */
export const Tool = ({ icon, children, ...props }: { icon: ReactNode; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) => <SurfaceButton {...props} className={s.tool}>{icon}{children}</SurfaceButton>;
export const Main = ({ children, icon, ...props }: { children: ReactNode; icon?: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) => <SurfaceButton {...props} className={s.main}>{children}<i>{icon ?? <ContinueIcon size={iconSize.lg} />}</i></SurfaceButton>;
