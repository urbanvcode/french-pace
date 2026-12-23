// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { CopyTypingIcon, EditIcon, NextIcon, PreviousIcon, TranslateIcon, iconSize } from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import type { AssistContent } from "@/lib/writing/assistance";
import { Act, Dot, toned } from "./parts";
import s from "./Example.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const;
type Point = { term: string; why: string; /** Where it is in the text; none when it isn't quoted there. */ places: [number, number][] };
type LayerId = "parts" | "links" | "words" | "style";
type Layer = { id: LayerId; name: string; tone: string; points: Point[] };

const plain = (text: string) => text.replace(/[’‘]/g, "'").replace(/\s/g, " ").toLowerCase();
const cut = (text: string, size: number) => (text.length > size ? `${text.slice(0, size).replace(/\s\S*$/, "")}…` : text);
/** The model's notes as layers over the same text, one looked at a time. A layer without notes isn't offered. */
function layersOf({ content, analysis }: AssistContent): Layer[] {
  const text = plain(content);
  const at = (term: string): [number, number][] => {
    const wanted = plain(term).trim();
    if (!wanted) return [];
    // A whole word first: « car » is not in « carte ».
    const letter = /\p{L}/u;
    for (let index = text.indexOf(wanted); index >= 0; index = text.indexOf(wanted, index + 1))
      if (!letter.test(text[index - 1] ?? "") && !letter.test(text[index + wanted.length] ?? "")) return [[index, index + wanted.length]];
    return [];
  };
  const layers: Layer[] = [
    { id: "parts", name: "Parties", tone: "var(--skill-grammar)", points: analysis.sections.map((one) => ({ term: one.label, why: one.purpose, places: at(one.excerpt) })) },
    { id: "links", name: "Liens", tone: "var(--tint-flag-a)", points: analysis.connectors.map((one) => ({ term: one.term, why: one.role, places: at(one.term) })) },
    { id: "words", name: "Mots", tone: "var(--skill-writing)", points: analysis.importantWords.map((one) => ({ term: one.term, why: one.reason, places: at(one.term) })) },
    { id: "style", name: "Style", tone: "var(--tint-flag-b)", points: analysis.languageChoices.map((line) => {
      const quoted = [...line.matchAll(/«\s*([^»]+?)\s*»/g)].map((found) => found[1]);
      return { term: quoted[0] ?? cut(line, 34), why: line, places: quoted.flatMap(at) };
    }) },
  ];
  return layers.filter((one) => one.points.length);
}

/** The model is out of sight while the learner writes it from memory. */
export const HiddenModel = () => <p className={s.away}>Le modèle est caché pendant que vous l’écrivez. Il revient avec « Recopier », ou quand vous retrouvez votre texte.</p>;

/**
 * The model text is the lesson: read it plain, or choose what to look at. What you chose lights up in
 * the text itself, and one explanation stands above it, with the next one a press away.
 */
export default function Example({ content, onCopy, onUse }: { content: AssistContent; onCopy: () => void; onUse: () => void }) {
  const TEXT = content.content;
  const layers = useMemo(() => layersOf(content), [content]);
  const [layerId, setLayer] = useState<LayerId | null>(null);
  const [pick, setPick] = useState(0);
  const [english, setEnglish] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const layer = layers.find((one) => one.id === layerId);
  const point = layer?.points[pick];
  useEffect(() => {
    const lit = box.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (lit) box.current!.scrollTo({ top: lit.offsetTop - 40, behavior: "smooth" });
  }, [layerId, pick]);
  const pieces = useMemo(() => {
    const spans = (layer?.points ?? []).flatMap(({ places }, index) => places.map(([from, to]) => ({ from, to, index }))).sort((a, b) => a.from - b.from);
    const out: { text: string; index?: number }[] = [];
    let done = 0;
    for (const { from, to, index } of spans) {
      if (from < done) continue;
      if (from > done) out.push({ text: TEXT.slice(done, from) });
      out.push({ text: TEXT.slice(from, to), index });
      done = to;
    }
    out.push({ text: TEXT.slice(done) });
    return out;
  }, [layer, TEXT]);
  return (
    <div className={s.example}>
      {layers.length > 0 && (
        <ul className={s.layers} aria-label="Ce que vous regardez dans le texte">
          {layers.map(({ id, name, tone, points }) => <li key={id} style={toned(tone)}><SurfaceButton aria-pressed={id === layerId} onClick={() => { setLayer(id === layerId ? null : id); setPick(0); setEnglish(false); }}><strong>{points.length}</strong>{name}</SurfaceButton></li>)}
        </ul>
      )}
      {layer && point && (
        <article className={`${s.note} motion-fade-in`} style={toned(layer.tone)} key={`${layerId}${pick}`} aria-live="polite">
          <h3 lang="fr"><InteractiveText text={point.term} /></h3>
          <p><InteractiveText text={point.why} /></p>
          <footer>
            <Dot tip="Précédent" disabled={!pick} icon={<PreviousIcon {...md} />} onClick={() => setPick(pick - 1)} />
            <span>{layer.points.map((_, index) => <i key={index} data-on={index === pick || undefined} />)}</span>
            <Dot tip="Suivant" disabled={pick === layer.points.length - 1} icon={<NextIcon {...md} />} onClick={() => setPick(pick + 1)} />
          </footer>
        </article>
      )}
      <div ref={box} className={s.text} style={layer ? toned(layer.tone) : undefined} data-layer={layerId ?? undefined} lang={english ? "en" : "fr"} data-model-text>
        {english ? content.englishTranslation : pieces.map((piece, index) => piece.index === undefined
          ? <Fragment key={index}><InteractiveText text={piece.text} contextText={TEXT} /></Fragment>
          : <SurfaceButton key={index} aria-pressed={piece.index === pick} onClick={() => setPick(piece.index!)}>{piece.text}</SurfaceButton>)}
      </div>
      <div className={s.actions}>
        <Act icon={<CopyTypingIcon {...md} />} onClick={onCopy}>Recopier</Act>
        <Act icon={<EditIcon {...md} />} onClick={onUse}>Partir de là</Act>
        <Dot tip={!content.englishTranslation ? "Pas de traduction dans cette version" : english ? "En français" : "En anglais"} disabled={!content.englishTranslation} icon={<TranslateIcon {...md} />} onClick={() => { setEnglish(!english); setLayer(null); }} />
      </div>
    </div>
  );
}
