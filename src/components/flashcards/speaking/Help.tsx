// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useContext, useState, type ReactNode } from "react";
import { ConversationContext, FrenchWords } from "@/components/daily-french/ConversationText";
import QuotedText from "@/components/ui/QuotedText";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AddIcon, AiIcon, ConfirmIcon, DialogueIcon, LoadingIcon, PhrasesIcon, RefreshIcon, RescueIcon, ScreenIcon, iconSize } from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import type { PublicSpeakingExercise } from "@/lib/schedule/speaking-content";
import { speakingRescueLines } from "@/lib/schedule/speaking-rescue";
import type { SpeakingNotes } from "@/lib/speaking-notes";
import type { Speaker } from "./model";
import { Marks, type Voice } from "./voice";
import s from "./Speaking.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const, own = "var(--skill-speaking)";
export const DOORS = [
  { id: "scene", name: "Scène", icon: DialogueIcon, tone: own },
  { id: "phrases", name: "Expressions", icon: PhrasesIcon, tone: own },
  { id: "rescue", name: "Secours", icon: RescueIcon, tone: own },
  { id: "grammar", name: "Grammaire", icon: skillIcons.grammar, tone: "var(--skill-grammar)" },
  { id: "vocabulary", name: "Vocabulaire", icon: skillIcons.vocabulary, tone: "var(--skill-vocabulary)" },
  { id: "look", name: "Affichage", icon: ScreenIcon, tone: own },
] as const;
export type Door = (typeof DOORS)[number]["id"];
export type MarkKind = "phrases" | "grammar" | "vocabulary";
type Props = {
  door: Door;
  exercise: PublicSpeakingExercise;
  marks: Record<MarkKind, boolean>;
  /** How many places each kind marks in the whole scene. */
  counts: Record<MarkKind, number>;
  onMark: (kind: MarkKind) => void;
  notes: SpeakingNotes | null;
  notesBusy: boolean;
  notesError: string;
  onAnalyse: (refresh?: boolean) => void;
  voice: Voice;
  mine: Speaker;
  /** The two looks of this step. */
  look: ReactNode;
};

/** What one mark opens, beside the scene or in its place. */
export default function Help({ door, exercise, marks, counts, onMark, notes, notesBusy, notesError, onAnalyse, voice, mine, look }: Props) {
  const lines = [...exercise.turns.flatMap((turn) => [turn.partnerFrench ?? "", ...turn.options.map((option) => option.french)]), exercise.situation].filter(Boolean);
  const sentenceFor = (word: string) => lines.find((line) => line.toLocaleLowerCase("fr").includes(word.toLocaleLowerCase("fr"))) ?? exercise.situation;
  const mark = (kind: MarkKind, note?: string) => (
    <SurfaceButton role="switch" aria-checked={marks[kind]} aria-label="Marquer dans l’activité" className={s.switch} onClick={() => onMark(kind)}>
      <i /><span>Marquer dans l’activité<small>{!marks[kind] ? "Rien n’est marqué" : counts[kind] ? `${counts[kind]} endroit${counts[kind] > 1 ? "s" : ""}${note ? `. ${note}` : ""}` : "Absent du texte de cette scène"}</small></span>
    </SurfaceButton>
  );
  const analyse = (text: string) => <Prepare icon={door === "grammar" ? skillIcons.grammar : skillIcons.vocabulary} act={notesBusy ? "Analyse en cours…" : "Analyser l’activité"} busy={notesBusy} onAct={() => onAnalyse()}>{text}</Prepare>;
  const again = notes && <TooltipButton className={s.quiet} tooltip="Refaire l’analyse" aria-label="Refaire l’analyse" disabled={notesBusy} onClick={() => onAnalyse(true)}>{notesBusy ? <LoadingIcon {...md} className="motion-turn" /> : <RefreshIcon {...md} />}</TooltipButton>;
  return (
    <div key={door} className={`${s.inside} motion-fade-in`} data-door={door}>
      {door === "phrases" && <><h2>Des expressions à placer</h2>{mark("phrases", "Les façons de dire, après votre choix")}<Lines lines={exercise.phraseBank} mine={mine} voice={voice} group="bank" /></>}
      {door === "rescue" && <><h2>Si vous bloquez</h2><p>Une question mal comprise, un mot qui manque, une interruption ou une objection : les mêmes phrases servent dans chaque activité.</p><Lines lines={speakingRescueLines} mine={mine} voice={voice} group="rescue" /></>}
      {door === "grammar" && (
        <>
          <h2>La grammaire de la scène{again}</h2>
          {notes ? <>{mark("grammar")}<ul className={s.lines}>{notes.grammar.map((item) => <li key={`${item.title}-${item.text}`}><div><b>{item.title}</b><p><mark className="grammar-highlight" lang="fr">{item.text}</mark></p><small><QuotedText text={item.explanation} /></small></div></li>)}</ul></>
            : analyse("Les formes de grammaire que vous allez dire, marquées dans la scène et expliquées au survol. L’analyse est faite une fois par votre IA.")}
        </>
      )}
      {door === "vocabulary" && (
        <>
          <h2>Les mots de la scène{again}</h2>
          {notes ? <>{mark("vocabulary")}<Lines lines={notes.vocabulary.map((item) => ({ french: item.french, english: item.english, use: item.definition || item.note || "" }))} mine={mine} voice={voice} group="word" add={sentenceFor} /></>
            : analyse("Les mots utiles, marqués dans la scène, à écouter et à ajouter à votre vocabulaire. L’analyse est faite une fois par votre IA.")}
        </>
      )}
      {(door === "grammar" || door === "vocabulary") && notesError && <small role="alert">{notesError}</small>}
      {door === "look" && <><h2>L’affichage de cette étape</h2>{look}<small>Gardé pour toutes vos activités orales.</small></>}
    </div>
  );
}

/** Something your AI, or the premium voice, can add when you ask. */
export function Prepare({ icon: Icon, act, busy = false, onAct, children }: { icon: typeof AiIcon; act: string; busy?: boolean; onAct: () => void; children: ReactNode }) {
  return <div className={s.prepare}><i><Icon size={iconSize.xl} aria-hidden="true" /></i><div><p>{children}</p><SurfaceButton className={s.act} disabled={busy} onClick={onAct}>{busy ? <LoadingIcon {...md} className="motion-turn" /> : <AiIcon {...md} />}{act}</SurfaceButton></div></div>;
}

/** Saves the word with a full dictionary card, in the sentence it came from. */
export function AddWord({ word, english, sentence }: { word: string; english: string; sentence: string }) {
  const { onAddWord } = useContext(ConversationContext)!, [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const tell = state === "done" ? "Ajouté au vocabulaire" : state === "error" ? "Ajout impossible, réessayer" : `Ajouter à mon vocabulaire : ${word}`;
  return <TooltipButton className={s.quiet} tooltip={tell} aria-label={tell} disabled={state === "busy" || state === "done"} onClick={() => { setState("busy"); onAddWord(word, sentence, english).then(() => setState("done"), () => setState("error")); }}>{state === "busy" ? <LoadingIcon {...md} className="motion-turn" /> : state === "done" ? <ConfirmIcon {...md} /> : <AddIcon {...md} />}</TooltipButton>;
}

/** Lines to keep at hand: what they say, when they serve, their sound, their English. */
export function Lines({ lines, mine, voice, group, add }: { lines: readonly { french: string; english: string; use: string }[]; mine: Speaker; voice: Voice; group: string; /** The sentence a word comes from, to add it to the vocabulary. */ add?: (word: string) => string }) {
  const [open, setOpen] = useState("");
  return <ul className={s.lines}>{lines.map((one) => <li key={one.french}><div><b lang="fr"><FrenchWords text={one.french} highlight={false} /></b>{one.use && <small><QuotedText text={one.use} /></small>}{open === one.french && <small lang="en" className="motion-unfold">{one.english}</small>}</div><Marks id={`${group}-${one.french}`} french={one.french} english={one.english} by={mine} voice={voice} open={open === one.french} onEnglish={() => setOpen(open === one.french ? "" : one.french)} />{add && <AddWord word={one.french} english={one.english} sentence={add(one.french)} />}</li>)}</ul>;
}
