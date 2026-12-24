// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import Popover from "@/components/ui/Popover";
import SoundBars from "@/components/ui/SoundBars";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { EssentialsIcon, HomeIcon, ListenIcon, NextIcon, PreviousIcon, TopicDailyIcon, essentialCategoryIcons, iconSize, vocabularyThemeIcons } from "@/components/ui/icons";
import { playFrenchAudio } from "@/lib/audioSettings";
import type { EssentialTerm } from "@/lib/vocabulary-essentials";
import { English, Letters } from "./Bits";
import type { Topic } from "./EssentialsScreen";
import e from "./Essentials.module.css";
import s from "./Words.module.css";

const low = (text: string) => text.toLocaleLowerCase("fr").replace(/'/g, "’");
const bare = (text: string) => low(text).normalize("NFD").replace(/\p{M}/gu, "");
const swatch = (word: string) => { const parts = word.split(/\s+/).map(bare); return { "--swatch": `var(--essential-colour-${parts.at(-1)}, var(--essential-colour-${parts[0]}, var(--essential-colour-unknown)))` } as CSSProperties; };
type Pick = { term: EssentialTerm; speaking: boolean; choose: (term: EssentialTerm) => void };

/** The chosen word, large, over the board. A press anywhere on the board says the word and puts it here. */
function Chosen({ pick, figure, style }: { pick: Pick; figure?: ReactNode; style?: CSSProperties }) {
  return (
    <div className={e.chosen} style={style} aria-live="polite">
      {figure && <span className={e.figure}>{figure}</span>}
      <div>
        <h3 lang="fr" data-long={pick.term.french.length > 22 || undefined}><SurfaceButton className={s.say} aria-label={`Écouter : ${pick.term.french}`} onClick={() => pick.choose(pick.term)}><Letters key={pick.term.french} text={pick.term.french} rise={false} lit={pick.speaking} /></SurfaceButton></h3>
        <English>{pick.term.english}</English>
        {pick.term.note && !/^\d/.test(pick.term.note) && <small lang="fr"><French text={pick.term.note} /></small>}
      </div>
      <TooltipButton tooltip="Écouter" aria-label={`Écouter ${pick.term.french}`} className={s.mark} onClick={() => pick.choose(pick.term)}>{pick.speaking ? <SoundBars /> : <ListenIcon size={iconSize.lg} />}</TooltipButton>
    </div>
  );
}
type Image = { imageUrl: string; fileUrl: string; title: string; artist: string; license: string };
const CONTEXT: Record<string, string> = { clothing: "clothing apparel fashion", kitchen: "kitchen utensil cookware", cooking: "food preparation cooking", housing: "home apartment housing", home: "household home object", food: "food ingredient produce" };
/** A picture of the word when one exists; nothing at all when none does. */
function Photo({ term, context }: { term: EssentialTerm; context: string }) {
  const holder = useRef<HTMLSpanElement>(null);
  const [image, setImage] = useState<Image | null>(null);
  useEffect(() => {
    if (!holder.current) return;
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      seen.disconnect();
      void fetch(`/api/vocabulary/essentials/images?${new URLSearchParams({ v: "6", terms: JSON.stringify([{ french: term.french, english: term.english, context }]) })}`)
        .then((response) => (response.ok ? response.json() : { images: [] })).then((result: { images?: Image[] }) => setImage(result.images?.find((item) => item.imageUrl.startsWith("https://") && item.fileUrl.startsWith("https://")) ?? null)).catch(() => {});
    }, { rootMargin: "120px" });
    seen.observe(holder.current);
    return () => seen.disconnect();
  }, [term, context]);
  return (
    <span ref={holder} className={e.photo} data-here={!!image || undefined}>
      {image && (
        <Popover label={`Image : ${term.french}`} align="start" trigger={(props) => (
          <SurfaceButton {...props} aria-label={`Agrandir l’image : ${term.french}`} onClick={(event) => { event.stopPropagation(); props.onClick(); }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image.imageUrl} alt="" loading="lazy" onError={() => setImage(null)} />
          </SurfaceButton>
        )}>
          <figure className={e.large}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image.imageUrl} alt={term.french} />
            <figcaption>{image.title} · {image.artist} · <a href={image.fileUrl} target="_blank" rel="noreferrer">{image.license}</a></figcaption>
          </figure>
        </Popover>
      )}
    </span>
  );
}
function Tiles({ terms, pick, topic, title }: { terms: EssentialTerm[]; pick: Pick; topic: Topic; title?: string }) {
  if (!terms.length) return null;
  const context = CONTEXT[topic.category];
  return (
    <>
      {title && <h4>{title}</h4>}
      <ul className={e.words}>
        {terms.map((term) => (
          <li key={term.french} data-on={pick.term === term || undefined}>
            {context && !/^to\s/i.test(term.english) && term.english.length < 55 && <Photo term={term} context={context} />}
            <SurfaceButton onClick={() => pick.choose(term)}><b lang="fr">{term.french}</b><English>{term.english}</English></SurfaceButton>
            {term.level && term.level !== topic.level && <small>{term.level}</small>}
          </li>
        ))}
      </ul>
    </>
  );
}
/* ---- numbers ---- */
function Numbers({ topic, pick }: { topic: Topic; pick: Pick }) {
  return (
    <>
      <Chosen pick={pick} figure={pick.term.note} />
      <ol className={e.numbers}>{topic.terms.map((term) => <li key={term.french}><SurfaceButton aria-pressed={pick.term === term} aria-label={`${term.note}, ${term.french}`} onClick={() => pick.choose(term)}><b>{term.note}</b><span lang="fr">{term.french}</span></SurfaceButton></li>)}</ol>
    </>
  );
}
/* ---- a month to press ---- */
const DAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
function Calendar({ topic, pick }: { topic: Topic; pick: Pick }) {
  const [now] = useState(() => new Date());
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const of = (names: string[]) => names.map((name) => topic.terms.find((term) => low(term.french) === name)).filter((term): term is EssentialTerm => !!term);
  const days = of(DAYS);
  const months = of(MONTHS);
  const size = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const read = (day: number): EssentialTerm => {
    const date = new Date(month.getFullYear(), month.getMonth(), day);
    return { french: `le ${DAYS[(date.getDay() + 6) % 7]} ${day === 1 ? "premier" : day} ${MONTHS[date.getMonth()]}`, english: date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) };
  };
  const step = (by: number) => { const next = new Date(month.getFullYear(), month.getMonth() + by, 1); setMonth(next); const term = months[next.getMonth()]; if (term) pick.choose(term); };
  return (
    <>
      <Chosen pick={pick} />
      <div className={e.calendar}>
        <header><SurfaceButton className={s.mark} aria-label="Mois précédent" onClick={() => step(-1)}><PreviousIcon size={iconSize.lg} /></SurfaceButton><b lang="fr">{MONTHS[month.getMonth()]} {month.getFullYear()}</b><SurfaceButton className={s.mark} aria-label="Mois suivant" onClick={() => step(1)}><NextIcon size={iconSize.lg} /></SurfaceButton></header>
        <div>{days.map((term) => <SurfaceButton key={term.french} className={e.weekday} aria-pressed={pick.term === term} onClick={() => pick.choose(term)}>{term.french}</SurfaceButton>)}
          {Array.from({ length: size }, (_, index) => { const day = index + 1; const today = day === now.getDate() && month.getMonth() === now.getMonth() && month.getFullYear() === now.getFullYear(); return <SurfaceButton key={day} style={index ? undefined : { gridColumnStart: ((month.getDay() + 6) % 7) + 1 }} data-today={today || undefined} aria-pressed={pick.term.french === read(day).french} aria-label={read(day).french} onClick={() => pick.choose(read(day))}>{day}</SurfaceButton>; })}
        </div>
      </div>
      <h4>Les 12 mois</h4>
      <ol className={e.months}>{months.map((term, index) => <li key={term.french}><SurfaceButton aria-pressed={pick.term === term} onClick={() => { setMonth(new Date(month.getFullYear(), index, 1)); pick.choose(term); }}><small>{index + 1}</small>{term.french}</SurfaceButton></li>)}</ol>
      <Tiles title="Pour parler d’une date" terms={topic.terms.filter((term) => !days.includes(term) && !months.includes(term))} pick={pick} topic={topic} />
    </>
  );
}
/* ---- a clock to set ---- */
const HOURS = ["midi", "une heure", "deux heures", "trois heures", "quatre heures", "cinq heures", "six heures", "sept heures", "huit heures", "neuf heures", "dix heures", "onze heures"];
const QUARTERS: [number, string][] = [[0, "pile"], [15, "et quart"], [30, "et demie"], [45, "moins le quart"]];
function Dial({ hour, minute, onHour }: { hour: number; minute: number; onHour?: (hour: number) => void }) {
  const hand = (turn: number, length: number) => ({ x2: 50 + Math.sin(turn * Math.PI * 2) * length, y2: 50 - Math.cos(turn * Math.PI * 2) * length });
  return (
    <svg viewBox="0 0 100 100" className={e.dial} role={onHour ? "group" : undefined} aria-label={onHour ? "Horloge" : undefined}>
      <circle cx="50" cy="50" r="47" />
      {Array.from({ length: 12 }, (_, index) => { const turn = (index / 12) * Math.PI * 2; return <text key={index} x={50 + Math.sin(turn) * 38} y={50 - Math.cos(turn) * 38} data-on={onHour && index === hour ? "" : undefined} onClick={() => onHour?.(index)}>{index || 12}</text>; })}
      <line x1="50" y1="50" {...hand((hour + minute / 60) / 12, 20)} data-hour="" />
      <line x1="50" y1="50" {...hand(minute / 60, 29)} />
      <circle cx="50" cy="50" r="2.6" data-pin="" />
    </svg>
  );
}
function Clock({ topic, pick }: { topic: Topic; pick: Pick }) {
  const [hour, setHour] = useState(3);
  const [minute, setMinute] = useState(15);
  const read = (h: number, min: number): EssentialTerm => {
    const base = HOURS[min === 45 ? (h + 1) % 12 : h];
    const words = min === 0 ? base : `${base} ${min === 30 && base === "midi" ? "et demi" : QUARTERS.find(([value]) => value === min)![1]}`;
    return { french: `Il est ${words}`, english: `It is ${min === 0 ? "" : min === 15 ? "a quarter past " : min === 30 ? "half past " : "a quarter to "}${(min === 45 ? (h + 1) % 12 : h) || "noon"}${min === 0 && h ? " o’clock" : ""}` };
  };
  const set = (h: number, min: number) => { setHour(h); setMinute(min); pick.choose(read(h, min)); };
  return (
    <>
      <Chosen pick={pick} />
      <div className={e.clock}>
        <Dial hour={hour} minute={minute} onHour={(next) => set(next, minute)} />
        <div>
          <p>Touchez une heure sur le cadran, puis :</p>
          {QUARTERS.map(([value, label]) => <SurfaceButton key={value} aria-pressed={minute === value} onClick={() => set(hour, value)}>{label}</SurfaceButton>)}
          <p lang="fr">Dans un horaire : <b>{hour || 12} h {minute ? String(minute).padStart(2, "0") : ""}</b></p>
        </div>
      </div>
      <Tiles title="Les mots de l’heure" terms={topic.terms} pick={pick} topic={topic} />
    </>
  );
}
/* ---- a ball and a box ---- */
const PLACES: Record<string, [number, number, string?]> = {
  sur: [150, 62], sous: [150, 168], "au-dessus de": [150, 26], "en dessous de": [150, 178], devant: [150, 136, "front"], derrière: [176, 84, "back"], "à côté de": [214, 128], "près de": [232, 128], "loin de": [284, 128], "à droite de": [214, 128], "à gauche de": [86, 128],
  dans: [150, 110, "in"], "à l’intérieur de": [150, 110, "in"], "à l’extérieur de": [226, 128], entre: [205, 128, "two"], "en face de": [246, 128], "autour de": [214, 90], "contre": [203, 128], "au milieu de": [150, 110, "in"], "au centre de": [150, 110, "in"], "en haut de": [150, 62], "en bas de": [150, 138, "front"],
};
function Positions({ topic, pick }: { topic: Topic; pick: Pick }) {
  const place = PLACES[low(pick.term.french)];
  const [x, y, kind] = place ?? [214, 128];
  const ball = <g className={e.ball} style={{ transform: `translate(${x}px, ${y}px)` }}><circle r="18" /><path d="M-18 0a18 18 0 0 0 36 0M0-18a26 26 0 0 1 0 36" /></g>;
  return (
    <>
      <Chosen pick={pick} />
      <div className={e.scene} data-empty={!place || undefined}>
        <svg viewBox="0 0 320 200" role="img" aria-label={place ? `La balle est ${pick.term.french} la boîte` : "Une balle et une boîte"}>
          <path d="M20 148h280" className={e.floor} />
          {(kind === "back" || kind === "in") && ball}
          <g className={e.box} data-open={kind === "in" || undefined}><path d="M118 82h64v66h-64z" />{kind === "in" ? <path d="M118 82l-14-14M182 82l14-14" /> : <path d="M118 98h64M144 82v16M156 82v16" />}</g>
          {kind === "two" && <g className={e.box}><path d="M230 82h64v66h-64z" /><path d="M230 98h64" /></g>}
          {kind !== "back" && kind !== "in" && ball}
        </svg>
        <p>{place ? <>La balle est <b>{low(pick.term.french)}</b> {kind === "two" ? "les deux boîtes" : "la boîte"}.</> : "Ce mot ne se voit pas sur le dessin : écoutez-le."}</p>
      </div>
      <Tiles terms={topic.terms} pick={pick} topic={topic} />
      <h4>Dans le quartier</h4>
      <div className={e.plan}>
        <span data-at="home"><HomeIcon size={iconSize.xl} />la maison</span><span data-at="bank"><vocabularyThemeIcons.finance size={iconSize.xl} />la banque</span><span data-at="park"><vocabularyThemeIcons.nature size={iconSize.xl} />le parc</span><span data-at="cafe"><TopicDailyIcon size={iconSize.xl} />le café</span>
      </div>
    </>
  );
}
/* ---- the compass ---- */
const POINTS = ["le nord", "le nord-est", "l’est", "le sud-est", "le sud", "le sud-ouest", "l’ouest", "le nord-ouest"];
function Compass({ topic, pick }: { topic: Topic; pick: Pick }) {
  const at = POINTS.indexOf(low(pick.term.french));
  return (
    <>
      <Chosen pick={pick} />
      <div className={e.compass}>
        <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="24" /><g style={{ transform: `rotate(${Math.max(0, at) * 45}deg)` }}><path d="M50 31l6 19H44z" /><path d="M50 69l6-19H44z" /></g></svg>
        {POINTS.map((name, index) => { const term = topic.terms.find((item) => low(item.french) === name); const turn = (index / 8) * Math.PI * 2; return term && <SurfaceButton key={name} aria-pressed={pick.term === term} data-main={index % 2 === 0 || undefined} style={{ left: `${50 + Math.sin(turn) * 40}%`, top: `${50 - Math.cos(turn) * 41}%` }} onClick={() => pick.choose(term)}><b lang="fr">{name}</b><English>{term.english}</English></SurfaceButton>; })}
      </div>
      <Tiles title="Pour guider quelqu’un" terms={topic.terms.filter((term) => !POINTS.includes(low(term.french)))} pick={pick} topic={topic} />
    </>
  );
}
function Colours({ topic, pick }: { topic: Topic; pick: Pick }) {
  return (
    <>
      <Chosen pick={pick} figure={<i className={e.dot} style={swatch(pick.term.french)} />} />
      <ul className={e.colours}>{topic.terms.map((term) => <li key={term.french}><SurfaceButton aria-pressed={pick.term === term} onClick={() => pick.choose(term)}><i style={swatch(term.french)} /><b lang="fr">{term.french}</b><English>{term.english}</English></SurfaceButton></li>)}</ul>
    </>
  );
}
function Alphabet({ topic, pick }: { topic: Topic; pick: Pick }) {
  const letters = topic.terms.filter((term) => /^[A-Z] \(/.test(term.french));
  return (
    <>
      <Chosen pick={pick} />
      <ol className={e.letters}>{letters.map((term) => <li key={term.french}><SurfaceButton aria-pressed={pick.term === term} aria-label={term.french} onClick={() => pick.choose(term)}><b>{term.french[0]}</b><small lang="fr">{term.french.match(/\((.+)\)/)?.[1]}</small></SurfaceButton></li>)}</ol>
      <h4>Signes à reconnaître</h4>
      <p className={e.signs} lang="fr">{["é", "è", "ê", "ë", "à", "ù", "î", "ô", "ü", "ç"].map((sign) => <span key={sign}>{sign}</span>)}</p>
      <Tiles terms={topic.terms.filter((term) => !letters.includes(term))} pick={pick} topic={topic} />
    </>
  );
}
export default function Board({ topic, first }: { topic: Topic; first?: EssentialTerm }) {
  const [term, setTerm] = useState(first ?? (topic.id === "heure-duree" ? { french: "Il est trois heures et quart", english: "It is a quarter past 3" } : topic.terms[0]));
  const [speaking, setSpeaking] = useState(false);
  const turn = useRef(0);
  const choose = async (next: EssentialTerm) => {
    const mine = ++turn.current;
    setTerm(next);
    setSpeaking(true);
    const letter = topic.id === "alphabet-accents" && /^([A-Z]) \(/.exec(next.french)?.[1];
    try { await playFrenchAudio(letter || next.french, { source: { title: "Vocabulaire essentiel" } }); } catch {} finally { if (mine === turn.current) setSpeaking(false); }
  };
  const pick: Pick = { term, speaking, choose: (next) => void choose(next) };
  const Kind = topic.id === "nombres-cardinaux" ? Numbers : topic.id === "calendrier-dates" ? Calendar : topic.id === "heure-duree" ? Clock : topic.id === "espace-positions" ? Positions : topic.id === "directions-itineraire" ? Compass : topic.category === "colors" ? Colours : topic.id === "alphabet-accents" ? Alphabet : null;
  return <section className={e.board} aria-label="Les mots">{Kind ? <Kind topic={topic} pick={pick} /> : <><Chosen pick={pick} /><Tiles terms={topic.terms} pick={pick} topic={topic} /></>}</section>;
}
/** The tile's picture: the thing itself, small. */
export function Drawing({ topic }: { topic: Topic }) {
  const text = (value: string, note?: string) => <span className={e.sign}>{value}{note && <small>{note}</small>}</span>;
  if (topic.id === "nombres-cardinaux") return text("0…100");
  if (topic.id === "nombres-ordinaux") return <span className={e.sign}>1<sup>er</sup> 2<sup>e</sup> 3<sup>e</sup></span>;
  if (topic.id === "nombres-au-dela-cent") return text("1 000");
  if (topic.id === "calendrier-dates") return <span className={e.mini}>{Array.from({ length: 28 }, (_, index) => <i key={index} data-on={index === 16 || undefined} />)}</span>;
  if (topic.id === "heure-duree") return <Dial hour={10} minute={10} />;
  if (topic.id === "espace-positions") return <svg viewBox="80 30 160 125" className={e.scenery}><g className={e.box}><path d="M118 82h64v66h-64z" /><path d="M118 98h64M144 82v16M156 82v16" /></g><g className={e.ball} style={{ transform: "translate(150px, 62px)" }}><circle r="18" /><path d="M-18 0a18 18 0 0 0 36 0M0-18a26 26 0 0 1 0 36" /></g></svg>;
  if (topic.id === "couleurs-base") return <span className={e.fan}>{["rouge", "orange", "jaune", "vert", "bleu", "violet"].map((name) => <i key={name} style={swatch(name)} />)}</span>;
  if (topic.id === "couleurs-accord") return <span className={e.fan}>{["vert", "olive", "marine", "ciel"].map((name) => <i key={name} style={swatch(name)} />)}</span>;
  if (topic.id === "quantites-prix") return text("3,50 €");
  if (topic.id === "mesures-contenants") return <span className={e.ruler}>{Array.from({ length: 21 }, (_, index) => <i key={index} />)}</span>;
  if (topic.id === "alphabet-accents") return text("a b ç é");
  if (topic.id === "epeler-coordonnees") return text("n-o-m");
  if (topic.id === "vetements-tailles") return text("S M L");
  if (topic.id === "logement-location") return text("À louer");
  const Icon = essentialCategoryIcons[topic.category] ?? EssentialsIcon;
  return <Icon size={76} strokeWidth={1.4} />;
}
