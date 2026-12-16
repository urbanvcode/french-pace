// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { CorrectIcon, iconSize } from "@/components/ui/icons";
import ListeningAvatar from "@/components/flashcards/ListeningAvatar";
import type { DailyFrenchContent } from "@/lib/daily-french";
import type { dailyFrenchPersonas } from "@/lib/daily-french-personas";
import { turnEmotion } from "@/lib/listening-scene";
import ConversationText, { FrenchWords } from "./ConversationText";
import c from "./ConversationScene.module.css";

type Person = ReturnType<typeof dailyFrenchPersonas>[number];
type Turn = DailyFrenchContent["turns"][number];

/** The partner's line with its coach notes marked: pointing at one brings up its note beside the scene. */
function HighlightedText({
  text,
  notes,
  selected,
  onSelect,
}: {
  text: string;
  notes: Turn["coach"];
  selected: number;
  onSelect: (index: number) => void;
}) {
  const matches = notes
    .map((note, index) => ({
      index,
      target: note.target,
      start: text.toLocaleLowerCase("fr").indexOf(note.target.toLocaleLowerCase("fr")),
    }))
    .filter((item) => item.start >= 0)
    .sort((a, b) => a.start - b.start);
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const match of matches) {
    if (match.start < cursor) continue;
    if (match.start > cursor)
      parts.push(<FrenchWords key={`p${cursor}`} text={text.slice(cursor, match.start)} context={text} />);
    parts.push(
      <span
        key={`n${match.index}`}
        className={`${c.highlight} ${selected === match.index ? c.highlightSelected : ""}`}
        onMouseEnter={() => onSelect(match.index)}
        onFocus={() => onSelect(match.index)}
      >
        <FrenchWords text={text.slice(match.start, match.start + match.target.length)} context={text} />
      </span>,
    );
    cursor = match.start + match.target.length;
  }
  if (cursor < text.length) parts.push(<FrenchWords key={`p${cursor}`} text={text.slice(cursor)} context={text} />);
  return <>{parts}</>;
}

/**
 * The exchange so far: each partner line with the learner's reply under it, as a conversation. The
 * current turn's line carries the coach notes, and while the partner is typing, three dots. With no
 * current turn it is the whole conversation, to read.
 */
export default function ConversationThread({
  turns,
  people,
  answers,
  upTo,
  current,
  typing,
  speakingName,
  selectedCoach,
  onSelectCoach,
  label,
}: {
  turns: Turn[];
  people: Person[];
  answers: Record<string, number>;
  /** The last turn shown, counting from 0. */
  upTo: number;
  /** The turn the learner is on, if any. */
  current: number | null;
  typing: boolean;
  speakingName?: string;
  selectedCoach: number;
  onSelectCoach: (index: number) => void;
  label: string;
}) {
  const thread = useRef<HTMLElement>(null);
  useEffect(() => {
    if (current !== null && thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [typing, current, answers]);
  return (
    <section aria-label={label} className={c.thread} ref={thread} tabIndex={0}>
      {turns.slice(0, upTo + 1).map((item, turnIndex) => {
        const cast = people.find((entry) => entry.name === item.speaker) ?? people[0];
        const answerIndex = answers[String(turnIndex)];
        const answer = answerIndex === undefined ? undefined : item.options[answerIndex];
        const isCurrent = turnIndex === current;
        return (
          <article className={c.exchange} key={turnIndex} aria-label={`Échange ${turnIndex + 1}`}>
            <div className={`${c.partnerRow} motion-enter`}>
              <div className={c.smallPortrait}>
                <ListeningAvatar
                  seed={cast.seed}
                  gender={cast.gender}
                  small
                  emotion={turnEmotion({ text: item.partnerFrench })}
                  speaking={!!(speakingName === cast.name && isCurrent)}
                />
              </div>
              <div className={c.partnerMessage}>
                <span className={c.sender}>{item.speaker}</span>
                {isCurrent && typing ? (
                  <div className={`${c.typing} motion-breathe`} role="status" aria-label={`${item.speaker} prépare sa réplique`}>
                    <i />
                    <i />
                    <i />
                  </div>
                ) : (
                  <ConversationText
                    text={item.partnerFrench}
                    english={item.partnerEnglish}
                    label={`réplique ${turnIndex + 1}`}
                    speaker={item.speaker}
                  >
                    {isCurrent ? (
                      <HighlightedText text={item.partnerFrench} notes={item.coach} selected={selectedCoach} onSelect={onSelectCoach} />
                    ) : undefined}
                  </ConversationText>
                )}
              </div>
            </div>
            {answer && (
              <div className={`${c.learnerRow} motion-enter`}>
                <div className={c.learnerMessage}>
                  <span className={c.sender}>
                    Vous <CorrectIcon size={iconSize.xs} aria-label="envoyé" />
                  </span>
                  <ConversationText
                    key={answer.french}
                    text={answer.french}
                    english={answer.english}
                    label={`votre message ${turnIndex + 1}`}
                  />
                </div>
              </div>
            )}
            {current === null && answer && answerIndex !== item.correctIndex && (
              <div className={c.reviewCorrection}>
                <span className={c.feedbackHead}>Une formulation plus naturelle</span>
                <ConversationText
                  text={item.options[item.correctIndex].french}
                  english={item.options[item.correctIndex].english}
                  label={`suggestion du coach ${turnIndex + 1}`}
                />
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}
