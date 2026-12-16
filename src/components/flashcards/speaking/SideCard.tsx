// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useContext, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  CollapseIcon,
  DisclosureIcon,
  MissionIcon,
  PhrasesIcon,
  iconSize,
  CorrectIcon,
  LoadingIcon,
  AddIcon,
  RefreshIcon,
  AiIcon,
  RescueIcon,
} from "@/components/ui/icons";
import ControlButton from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Surface from "@/components/ui/Surface";
import { skillIcons } from "@/components/ui/skill-icons";
import QuotedText from "@/components/ui/QuotedText";
import ConversationText, {
  ConversationContext,
  FrenchWords,
} from "@/components/daily-french/ConversationText";
import type { PublicSpeakingExercise } from "@/lib/schedule/speaking-content";
import { speakingRescueLines } from "@/lib/schedule/speaking-rescue";
import type { SpeakingNotes } from "@/lib/speaking-notes";
import type { ReactNode } from "react";
import s from "./Speaking.module.css";

export type MarkKind = "phrases" | "grammar" | "vocabulary";
export type SideTab = "mission" | MarkKind | "rescue";

const tabs: {
  id: SideTab;
  label: string;
  title: string;
  Icon: LucideIcon;
}[] = [
  { id: "mission", label: "Mission", title: "Votre mission", Icon: MissionIcon },
  {
    id: "phrases",
    label: "Expressions",
    title: "Expressions de la scène",
    Icon: PhrasesIcon,
  },
  { id: "grammar", label: "Grammaire", title: "Grammaire", Icon: skillIcons.grammar },
  {
    id: "vocabulary",
    label: "Vocabulaire",
    title: "Vocabulaire",
    Icon: skillIcons.vocabulary,
  },
  { id: "rescue", label: "Si vous bloquez", title: "Si vous bloquez", Icon: RescueIcon },
];

/** A sample of how each kind is marked in the activity. */
const samples: Record<MarkKind, string> = {
  phrases: s.samplePhrase,
  grammar: s.sampleGrammar,
  vocabulary: s.sampleWord,
};

/** Saves the word with a full dictionary card, in the sentence it came from. */
export function AddWord({
  word,
  english,
  sentence,
}: {
  word: string;
  english: string;
  sentence: string;
}) {
  const value = useContext(ConversationContext)!;
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">(
    "idle",
  );
  return (
    <ControlButton
      variant="icon"
      size="inline"
      className={s.addWord}
      tooltip={
        state === "done"
          ? "Ajouté au vocabulaire"
          : state === "error"
            ? "Ajout impossible, réessayer"
            : `Ajouter « ${word} » au vocabulaire`
      }
      disabled={state === "busy" || state === "done"}
      onClick={async () => {
        setState("busy");
        try {
          await value.onAddWord(word, sentence, english);
          setState("done");
        } catch {
          setState("error");
        }
      }}
    >
      {state === "busy" ? (
        <LoadingIcon size={14} className="motion-turn" />
      ) : state === "done" ? (
        <CorrectIcon size={14} />
      ) : (
        <AddIcon size={14} />
      )}
    </ControlButton>
  );
}

export default function SideCard({
  persona,
  intro,
  exercise,
  tab,
  onTab,
  marks,
  markCounts,
  onMark,
  notes,
  notesBusy,
  notesError,
  onAnalyse,
}: {
  /** The person in the scene, at the top of this one panel. */
  persona?: ReactNode;
  /** The task line and mission, above the sections. */
  intro?: ReactNode;
  exercise: PublicSpeakingExercise;
  tab: SideTab;
  onTab: (tab: SideTab) => void;
  marks: Record<MarkKind, boolean>;
  markCounts: Record<MarkKind, number>;
  onMark: (kind: MarkKind) => void;
  notes: SpeakingNotes | null;
  notesBusy: boolean;
  notesError: string;
  onAnalyse: (refresh?: boolean) => void;
}) {
  const [more, setMore] = useState(false);
  // A second click closes the open section, so all four can be closed (the user, 12.6).
  const [closed, setClosed] = useState(false);
  const isOpen = (id: SideTab) => tab === id && !closed;
  const toggle = (id: SideTab) => {
    if (isOpen(id)) return setClosed(true);
    setClosed(false);
    onTab(id);
  };
  const current = tabs.find((item) => item.id === tab)!;
  const phrases = more ? exercise.phraseBank : exercise.phraseBank.slice(0, 5);
  const kind = tab === "mission" || tab === "rescue" ? null : tab;
  const markable = kind && (kind === "phrases" || notes);
  const lines = [
    ...exercise.turns.flatMap((turn) => [
      turn.partnerFrench || "",
      ...turn.options.map((option) => option.french),
    ]),
    exercise.situation,
  ].filter(Boolean);
  const sentenceFor = (word: string) =>
    lines.find((line) =>
      line.toLocaleLowerCase("fr").includes(word.toLocaleLowerCase("fr")),
    ) || exercise.situation;

  const body = (
        <div
          id="oral-tab-panel"
          role="region"
          aria-labelledby={`oral-tab-${tab}`}
          className={s.tabPanel}
        >
          <div className={s.panelHead}>
            <h3>
              {current.title}
              {kind && (
                <span className={samples[kind]} aria-hidden="true">
                  Aa
                </span>
              )}
            </h3>
            {(kind === "grammar" || kind === "vocabulary") && notes && (
              <ControlButton
                variant="icon"
                className={s.quietIcon}
                tooltip="Refaire l’analyse"
                disabled={notesBusy}
                onClick={() => onAnalyse(true)}
              >
                {notesBusy ? (
                  <LoadingIcon size={14} className="motion-turn" />
                ) : (
                  <RefreshIcon size={14} />
                )}
              </ControlButton>
            )}
          </div>
          {markable && (
            <div className={s.markRow}>
              <span className={s.markStatus} role="status">
                {!marks[kind]
                  ? "Non marqué dans l’activité"
                  : markCounts[kind]
                    ? `Marqué dans l’activité · ${markCounts[kind]} endroit${markCounts[kind] > 1 ? "s" : ""}`
                    : "Absent du texte de cette scène"}
              </span>
              <SurfaceButton
                role="switch"
                aria-checked={marks[kind]}
                aria-label="Marquer dans l’activité"
                className={s.switch}
                onClick={() => onMark(kind)}
              >
                <span aria-hidden="true" />
              </SurfaceButton>
              {kind === "phrases" && marks.phrases && (
                <small>Les façons de dire sont marquées après votre choix.</small>
              )}
            </div>
          )}

          {tab === "mission" && (
            <dl className={s.facts}>
              {exercise.role && (
                <div>
                  <dt>Votre rôle</dt>
                  <dd>
                    <QuotedText text={exercise.role} />
                  </dd>
                </div>
              )}
              {exercise.goal && (
                <div>
                  <dt>Votre objectif</dt>
                  <dd>
                    <QuotedText text={exercise.goal} />
                  </dd>
                </div>
              )}
              <div>
                <dt>La situation</dt>
                <dd>
                  <ConversationText
                    text={exercise.situation}
                    label="la situation"
                  />
                </dd>
              </div>
              <div>
                <dt>La consigne</dt>
                <dd>
                  <ConversationText
                    text={exercise.instructions}
                    english={exercise.instructionsEnglish}
                    label="la consigne"
                  />
                </dd>
              </div>
            </dl>
          )}

          {tab === "rescue" && (
            <>
              <p className={s.status}>
                Pour ne pas rester bloqué : une question mal comprise, un mot qui manque, une
                interruption ou une objection. Les mêmes dans chaque activité.
              </p>
              <div className={s.phrases}>
                {speakingRescueLines.map((line, index) => (
                  <div className={s.phrase} key={index}>
                    <ConversationText
                      className={s.phraseText}
                      text={line.french}
                      english={line.english}
                      label={`phrase de secours ${index + 1}`}
                    >
                      <FrenchWords text={line.french} highlight={false} />
                    </ConversationText>
                    <small>{line.use}</small>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === "phrases" && (
            <>
              <div className={s.phrases}>
                {phrases.map((phrase, index) => (
                  <div className={s.phrase} key={index}>
                    <ConversationText
                      className={s.phraseText}
                      text={phrase.french}
                      english={phrase.english}
                      label={`expression ${index + 1}`}
                    >
                      <FrenchWords text={phrase.french} highlight={false} />
                    </ConversationText>
                    <small>
                      <QuotedText text={phrase.use} />
                    </small>
                  </div>
                ))}
              </div>
              {exercise.phraseBank.length > 5 && (
                <ControlButton
                  variant="quiet"
                  aria-expanded={more}
                  icon={more ? <CollapseIcon size={iconSize.sm} /> : <DisclosureIcon size={iconSize.sm} />}
                  onClick={() => setMore(!more)}
                >
                  {more
                    ? "Moins d’expressions"
                    : `Voir les ${exercise.phraseBank.length} expressions`}
                </ControlButton>
              )}
            </>
          )}

          {(tab === "grammar" || tab === "vocabulary") && !notes && (
            <div className={s.analyse}>
              <p>
                {tab === "grammar"
                  ? "Repérez les formes de grammaire que vous allez dire : chacune est marquée dans l’activité, avec une explication au survol."
                  : "Repérez les mots utiles de la scène : chacun est mis en gras dans l’activité, avec une courte explication."}
              </p>
              <ControlButton
                variant="primary"
                disabled={notesBusy}
                onClick={() => onAnalyse()}
              >
                {notesBusy ? (
                  <LoadingIcon size={15} className="motion-turn" />
                ) : (
                  <AiIcon size={15} />
                )}
                {notesBusy ? "Analyse en cours…" : "Analyser l’activité"}
              </ControlButton>
            </div>
          )}
          {(tab === "grammar" || tab === "vocabulary") && notesError && (
            <small role="alert" className={s.status}>
              {notesError}
            </small>
          )}

          {tab === "grammar" && notes && (
            <div className={s.phrases}>
              {notes.grammar.map((item, index) => (
                <div className={s.phrase} key={index}>
                  <strong className={s.noteTitle}>{item.title}</strong>
                  <span className={s.sampleText}>
                    <mark className="grammar-highlight">{item.text}</mark>
                  </span>
                  <small>
                    <QuotedText text={item.explanation} />
                  </small>
                </div>
              ))}
            </div>
          )}

          {tab === "vocabulary" && notes && (
            <div className={s.phrases}>
              {notes.vocabulary.map((item, index) => (
                <div className={`${s.phrase} ${s.wordRow}`} key={index}>
                  <ConversationText
                    className={s.phraseText}
                    text={item.french}
                    english={item.english}
                    label={`mot ${index + 1}`}
                  >
                    <FrenchWords text={item.french} highlight={false} />
                  </ConversationText>
                  <AddWord
                    word={item.french}
                    english={item.english}
                    sentence={sentenceFor(item.french)}
                  />
                  {(item.definition || item.note) && (
                    <small>
                      <QuotedText text={item.definition || item.note || ""} />
                    </small>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
  );
  // The rail (12.6, the user's pick « C »): one panel with the person, the task and mission, then
  // four named sections that open one at a time.
  return (
      <Surface material="panel" padding="none" className={`${s.railCard} ${s.tabbedCard}`}>
        {persona}
        {intro && <div className={s.railIntro}>{intro}</div>}
        <div className={s.sections}>
          {tabs.map(({ id, title, Icon }) => (
            <section key={id} className={s.section} data-open={isOpen(id) || undefined}>
              <SurfaceButton
                id={`oral-tab-${id}`}
                className={`${s.sectionToggle} ${s[`tab_${id}`]}`}
                aria-expanded={isOpen(id)}
                aria-controls={isOpen(id) ? "oral-tab-panel" : undefined}
                onClick={() => toggle(id)}
              >
                <span className={s.sectionIcon} aria-hidden="true">
                  <Icon size={iconSize.md} />
                </span>
                <span className={s.sectionName}>{title}</span>
                {id === "phrases" && (
                  <span className={s.sectionCount} aria-hidden="true">
                    {exercise.phraseBank.length}
                  </span>
                )}
                <DisclosureIcon size={iconSize.md} aria-hidden="true" className={s.sectionChevron} />
              </SurfaceButton>
              {isOpen(id) && <div className="motion-unfold">{body}</div>}
            </section>
          ))}
        </div>
      </Surface>
    );

}
