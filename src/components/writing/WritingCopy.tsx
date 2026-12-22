// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useMemo, type Ref } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Tabs from "@/components/ui/Tabs";
import t from "@/components/ui/Type.module.css";
import { BackIcon, ConcealIcon, CopyTypingIcon, CorrectIcon, EditIcon, HintIcon, RestartIcon, TextGapIcon, iconSize } from "@/components/ui/icons";
import { hiddenWords, readCopy, restOfCopy, tokensOf, type CopyMode } from "@/lib/writing/copy-practice";
import { wordCount } from "@/lib/schemas";
import type { CopyPractice } from "./useCopyPractice";
import WritingPaper from "./WritingPaper";
import s from "./WritingCopy.module.css";

const HELP: Record<CopyMode, string> = {
  full: "Écrivez par-dessus le texte en gris, mot après mot.",
  gaps: "Quelques mots sont cachés : retrouvez-les en écrivant.",
  memory: "Seul le début de chaque phrase est donné. Le reste vient de vous.",
};

/**
 * « Recopier » (the user, 21 Dec 2026): the example written again, to get used to writing it. Three
 * ways, chosen freely and in any order; each keeps its own text. Nothing here is evaluated.
 */
export default function WritingCopy({ practice, onChange, onClose, editorRef }: {
  practice: CopyPractice;
  onChange: (next: CopyPractice) => void;
  onClose: () => void;
  editorRef: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const { source, mode } = practice;
  const typed = practice.typed[mode];
  const shown = practice.shown[mode];
  const hidden = useMemo(() => hiddenWords(source, mode), [source, mode]);
  const reading = useMemo(() => readCopy(source, typed, mode === "full"), [source, typed, mode]);
  const tokens = useMemo(() => tokensOf(source), [source]);
  const rest = restOfCopy(source, reading, typed, new Set([...hidden].filter((index) => !shown.includes(index))));
  const write = (value: string) => onChange({ ...practice, typed: { ...practice.typed, [mode]: value } });
  const focus = () => requestAnimationFrame(() => editorRef.current?.focus({ preventScroll: true }));
  const helpable = !reading.done && hidden.has(reading.next);
  const asked = !reading.done && shown.includes(reading.next) ? tokens[reading.next].text : "";
  return (
    <>
      <div className={s.modes}>
        <div className={s.top}>
        <Tabs<CopyMode>
          label="Façon de recopier"
          className={s.ways}
          value={mode}
          onChange={(next) => {
            onChange({ ...practice, mode: next });
            focus();
          }}
          items={[
            { id: "full", label: "Recopier", icon: <EditIcon size={iconSize.md} aria-hidden="true" /> },
            { id: "gaps", label: "À trous", icon: <TextGapIcon size={iconSize.md} aria-hidden="true" /> },
            { id: "memory", label: "De mémoire", icon: <ConcealIcon size={iconSize.md} aria-hidden="true" /> },
          ]}
        />
        {/* The way out stands where the copy starts, not under it (the user, 21 Dec 2026). */}
        <ControlButton size="row" icon={<BackIcon size={iconSize.md} aria-hidden="true" />} onClick={onClose}>
          Revenir à mon texte
        </ControlButton>
        </div>
        <p className={t.meta}>{HELP[mode]}</p>
      </div>
      <WritingPaper
        key={mode}
        text={typed}
        onText={write}
        label="Recopier l’exemple"
        placeholder=""
        suggestedWords={wordCount(source)}
        connectors={false}
        spellCheck={false}
        editorRef={editorRef as Ref<HTMLTextAreaElement>}
        under={
          <>
            {reading.pieces.map((piece, index) => (
              <span key={index} className={piece.wrong ? s.wrong : undefined}>{piece.text}</span>
            ))}
            {/* A break is allowed here, so the text under the cursor wraps exactly as it is typed. */}
            <wbr />
            <span className={s.rest} data-copy-rest>
              {rest.map((part, index) => (part.hidden ? <span key={index} className={s.hidden}>{part.text}</span> : part.text))}
            </span>
          </>
        }
        status="Enregistré ici"
        tools={
          <>
            {mode !== "full" && (
              <ControlButton
                variant="icon"
                tooltip="Montrer le mot"
                aria-label="Montrer le mot"
                disabled={!helpable || !!asked}
                onClick={() => {
                  onChange({ ...practice, shown: { ...practice.shown, [mode]: [...shown, reading.next] } });
                  focus();
                }}
              >
                <HintIcon size={iconSize.md} />
              </ControlButton>
            )}
            <ControlButton
              variant="icon"
              tooltip="Recommencer"
              aria-label="Recommencer"
              disabled={!typed}
              onClick={() => {
                onChange({ ...practice, typed: { ...practice.typed, [mode]: "" }, shown: { ...practice.shown, [mode]: [] } });
                focus();
              }}
            >
              <RestartIcon size={iconSize.md} />
            </ControlButton>
          </>
        }
      />
      <div className={s.after}>
        <div role="status" className={s.outcome}>
          {asked && <p className={t.body}>Le mot : <strong>{asked}</strong></p>}
          {reading.done && <Outcome mistakes={reading.mistakes} shown={shown.length} />}
        </div>
        <span className={t.meta}>Votre brouillon n’a pas changé. La copie sert à s’entraîner : elle n’est jamais évaluée.</span>
      </div>
    </>
  );
}

function Outcome({ mistakes, shown }: { mistakes: { typed: string; wanted: string }[]; shown: number }) {
  const helped = shown ? ` ${shown} mot${shown > 1 ? "s" : ""} montré${shown > 1 ? "s" : ""}.` : "";
  if (!mistakes.length)
    return (
      <p className={`${t.body} ${s.right} motion-fade-in`}>
        <CorrectIcon size={iconSize.md} aria-hidden="true" />
        <span>Texte complet, sans faute.{helped}</span>
      </p>
    );
  return (
    <div className={`${s.toCheck} motion-fade-in`}>
      <p className={t.body}>
        <strong>Texte complet. {mistakes.length} point{mistakes.length > 1 ? "s" : ""} à revoir.</strong>{helped}
      </p>
      <ul>
        {mistakes.map(({ typed, wanted }, index) => (
          <li key={index} className={t.body}>
            {typed && <del>{typed}</del>} {wanted ? <ins>{wanted}</ins> : <span className={t.meta}>en trop</span>}
            {!typed && <span className={t.meta}> oublié</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The model, out of sight while the learner writes it from memory. */
export function HiddenModel() {
  return (
    <p className={`${t.meta} ${s.away}`}>
      <CopyTypingIcon size={iconSize.md} aria-hidden="true" />
      Le modèle est caché pendant que vous l’écrivez. Il revient avec « Recopier », ou quand vous retrouvez votre texte.
    </p>
  );
}
