// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
import IconMark from "@/components/ui/IconMark";
import SoundBars from "@/components/ui/SoundBars";
import {
  HintIcon,
  ListenIcon,
  TranslateIcon,
  iconSize,
} from "@/components/ui/icons";
import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { wordActionTone } from "@/lib/word-action-tones";
import s from "./WordExampleRow.module.css";

/**
 * One example sentence of a word (12.19): its number, the sentence leading, listen and translate as
 * round tools, the English unfolding in the same faint box, and an optional note to remember.
 * The word card's saved examples and the AI's new sentences share it, so they read as one list.
 */
export default function WordExampleRow({
  number,
  sentence,
  english,
  note,
  playing = false,
  onListen,
  listenLabel = "Écouter cet exemple en français",
}: {
  number: number;
  /** The French, usually an InteractiveText with the word marked. */
  sentence: ReactNode;
  english?: string;
  note?: string;
  playing?: boolean;
  onListen: () => void;
  listenLabel?: string;
}) {
  const [shown, setShown] = useState(false);
  return (
    <article className={`${s.row} word-example-row`}>
      <span className={s.number} aria-hidden="true">
        {number}
      </span>
      <div className={s.body}>
        <p className={s.sentence} lang="fr">
          {sentence}
        </p>
        {shown && english && (
          <p className={`${s.english} word-example-english`} lang="en">
            {english}
          </p>
        )}
        {note && (
          <p className={s.note}>
            <IconMark tint={wordActionTone.examples} size="bare">
              <HintIcon size={iconSize.sm} />
            </IconMark>
            <span>{formatQuotedNodes(note)}</span>
          </p>
        )}
      </div>
      <div className={`${s.tools} word-example-actions`}>
        <ControlButton
          variant="icon"
          size="inline"
          className={s.listen}
          aria-label={listenLabel}
          tooltip="Écouter"
          onClick={onListen}
        >
          {playing ? <SoundBars /> : <ListenIcon size={iconSize.sm} />}
        </ControlButton>
        {english && (
          <ControlButton
            variant="icon"
            size="inline"
            className={s.translate}
            aria-label="Voir la traduction"
            tooltip={shown ? "Masquer la traduction" : "Voir la traduction"}
            aria-expanded={shown}
            onClick={() => setShown((value) => !value)}
          >
            <TranslateIcon size={iconSize.sm} />
          </ControlButton>
        )}
      </div>
    </article>
  );
}
