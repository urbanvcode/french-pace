// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useMemo, type CSSProperties, type Ref } from "react";
import { BackIcon, CorrectIcon, HintIcon, RestartIcon, iconSize } from "@/components/ui/icons";
import { hiddenWords, readCopy, restOfCopy, tokensOf, type CopyMode } from "@/lib/writing/copy-practice";
import { Act, Choice } from "./panel/parts";
import type { CopyPractice } from "./useCopyPractice";
import WritingPaper from "./WritingPaper";
import s from "./WritingCopy.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const;
const WAYS: { id: CopyMode; name: string; line: string }[] = [
  { id: "full", name: "Recopier", line: "Écrivez par-dessus le texte pâle, mot après mot." },
  { id: "gaps", name: "À trous", line: "Des mots manquent : retrouvez-les en écrivant." },
  { id: "memory", name: "De mémoire", line: "Seul le début de chaque phrase est donné. Le reste vient de vous." },
];
/**
 * « Recopier » (the user, 21 Dec 2026): the example written again, on the same page as your own text, in
 * the example's colour. Three ways, in any order; each keeps its own text. Nothing here is evaluated.
 */
export default function WritingCopy({ practice, onChange, onClose, editorRef }: { practice: CopyPractice; onChange: (next: CopyPractice) => void; onClose: () => void; editorRef: React.RefObject<HTMLTextAreaElement | null> }) {
  const { source, mode } = practice;
  const typed = practice.typed[mode], shown = practice.shown[mode];
  const hidden = useMemo(() => hiddenWords(source, mode), [source, mode]);
  const reading = useMemo(() => readCopy(source, typed, mode === "full"), [source, typed, mode]);
  const tokens = useMemo(() => tokensOf(source), [source]);
  const rest = restOfCopy(source, reading, typed, new Set([...hidden].filter((index) => !shown.includes(index))));
  const change = (text: string, seen = shown) => onChange({ ...practice, typed: { ...practice.typed, [mode]: text }, shown: { ...practice.shown, [mode]: seen } });
  const focus = () => requestAnimationFrame(() => editorRef.current?.focus({ preventScroll: true }));
  const asked = !reading.done && shown.includes(reading.next) ? tokens[reading.next].text : "";
  const words = tokens.filter((one) => one.word).length;
  const done = reading.done ? words : tokens.slice(0, reading.next).filter((one) => one.word).length;
  const share = words ? done / words : 0;
  return (
    <div className={s.copy} style={{ "--tone": "var(--skill-grammar)" } as CSSProperties}>
      <header>
        <div><h2>Écrire le modèle</h2><p>{WAYS.find((one) => one.id === mode)!.line}</p></div>
        {/* The way out stands where the copy starts, not under it (the user, 21 Dec 2026). */}
        <Act icon={<BackIcon {...md} />} onClick={onClose}>Revenir à mon texte</Act>
      </header>
      <Choice label="Façon de recopier" value={mode} onPick={(next) => { onChange({ ...practice, mode: next }); focus(); }} items={WAYS} />
      <WritingPaper
        key={mode}
        text={typed}
        onText={(value) => change(value)}
        label="Recopier l’exemple"
        placeholder=""
        connectors={false}
        spellCheck={false}
        editorRef={editorRef as Ref<HTMLTextAreaElement>}
        under={
          <>
            {reading.pieces.map((piece, index) => <span key={index} className={piece.wrong ? s.wrong : undefined}>{piece.text}</span>)}
            {/* A break is allowed here, so the text under the cursor wraps exactly as it is typed. */}
            <wbr />
            <span className={s.rest} data-copy-rest>{rest.map((part, index) => (part.hidden ? <span key={index} className={s.hidden}>{part.text}</span> : part.text))}</span>
          </>
        }
        meter={<div className={s.progress}><strong>{Math.round(share * 100)}%</strong><span aria-hidden="true"><i style={{ transform: `scaleX(${share})` }} /></span><small>{done} mots sur {words}</small></div>}
        status="Enregistré ici"
        tools={<>
          {mode !== "full" && <Act icon={<HintIcon {...md} />} disabled={reading.done || !hidden.has(reading.next) || !!asked} onClick={() => { change(typed, [...shown, reading.next]); focus(); }}>Montrer le mot</Act>}
          <Act icon={<RestartIcon {...md} />} disabled={!typed} onClick={() => { change("", []); focus(); }}>Recommencer</Act>
        </>}
      />
      <div role="status" className={s.told} data-empty={(!asked && !reading.done) || undefined}>
        {asked && <p>Le mot : <strong>{asked}</strong></p>}
        {reading.done && <Outcome mistakes={reading.mistakes} shown={shown.length} />}
      </div>
      <small>Votre brouillon n’a pas changé, et cette copie n’est jamais évaluée.</small>
    </div>
  );
}
function Outcome({ mistakes, shown }: { mistakes: { typed: string; wanted: string }[]; shown: number }) {
  const helped = shown ? ` ${shown} mot${shown > 1 ? "s" : ""} montré${shown > 1 ? "s" : ""}.` : "";
  if (!mistakes.length) return <p className="motion-fade-in"><CorrectIcon {...md} /><span>Texte complet, sans faute.{helped}</span></p>;
  return (
    <div className="motion-fade-in">
      <p><strong>Texte complet. {mistakes.length} point{mistakes.length > 1 ? "s" : ""} à revoir.</strong>{helped}</p>
      <ul>{mistakes.map(({ typed, wanted }, index) => <li key={index}>{typed && <del>{typed}</del>} {wanted ? <ins>{wanted}</ins> : <small>en trop</small>}{!typed && <small> oublié</small>}</li>)}</ul>
    </div>
  );
}
