// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { CAST_NAMES } from "@/lib/schedule/cast-names";
import ListeningAvatar from "./ListeningAvatar";
import s from "./DialogueText.module.css";

export type DialogueTurn = { speaker: string; text: string };

/** Persona gender from the speaker label: the cast's own names are known; unknown names alternate by first appearance. */
export function speakerGender(speaker: string, order: number): "female" | "male" {
  const known = CAST_NAMES.find((person) => person.name === speaker.trim());
  if (known) return known.gender === "f" ? "female" : "male";
  const label = speaker.trim().toLocaleLowerCase("fr");
  if (/^(mme|mlle|madame|mademoiselle)\b/u.test(label) || /^la\s/u.test(label)) return "female";
  if (/^(m\.|monsieur)\s?/u.test(label) || /^le\s/u.test(label)) return "male";
  if (/(ienne|euse|trice|ière|esse)$/u.test(label)) return "female";
  return order % 2 ? "male" : "female";
}

/** A written dialogue shown as a conversation between personas. */
export default function DialogueText({
  turns,
  seed,
}: {
  turns: DialogueTurn[];
  seed: string;
}) {
  const speakers = [...new Set(turns.map((t) => t.speaker))];
  const context = turns.map((t) => t.text).join(" ");
  return (
    <ol className={s.dialogue}>
      {turns.map((turn, i) => {
        const order = speakers.indexOf(turn.speaker);
        return (
          <li key={i} className={order % 2 ? s.right : s.left}>
            <span className={s.persona}>
              <ListeningAvatar
                seed={`${seed}:${turn.speaker}`}
                gender={speakerGender(turn.speaker, order)}
                small
              />
            </span>
            <div className={s.bubble}>
              <span className={s.speaker}>{turn.speaker}</span>
              <p>
                <InteractiveText text={turn.text} contextText={context} />
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
