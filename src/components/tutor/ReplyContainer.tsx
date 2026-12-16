// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import { CopyIcon, CorrectIcon, ListenIcon, StopIcon, iconSize } from "@/components/ui/icons";
import { playFrenchAudio } from "@/lib/audioSettings";
import { extractFrenchForSpeech } from "@/lib/tutorMessageParser";
import type { StoredMessage } from "@/lib/tutor/request";
import { ReplyParts, type OnTutorAction } from "./parts/ReplyParts";
import s from "./TutorPage.module.css";

/** One tutor reply: its parts, which T.3c draws, and listening and copying beneath them. */
export default function ReplyContainer({
  message,
  onAction,
  copyText,
  settled = 0,
}: {
  message: StoredMessage;
  onAction: OnTutorAction;
  copyText: string;
  /** Parts already shown while the reply was written. */
  settled?: number;
}) {
  const [copied, setCopied] = useState(false);
  const [playing, setPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      audio.current?.pause();
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );

  async function listen() {
    if (playing) {
      audio.current?.pause();
      audio.current = null;
      setPlaying(false);
      return;
    }
    const text = extractFrenchForSpeech(copyText);
    if (!text) return;
    setPlaying(true);
    const finished = () => {
      audio.current = null;
      setPlaying(false);
    };
    try {
      audio.current = await playFrenchAudio(text, { source: { title: "Réponse du tuteur" }, onEnded: finished, onError: finished });
    } catch {
      finished();
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(copyText);
      setCopied(true);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      // The browser refused; the text can still be selected by hand.
    }
  }

  return (
    <div className={s.reply} data-role="tutor">
      <div className={s.replyBody}>
        <ReplyParts parts={message.parts} onAction={onAction} settled={settled} />
      </div>
      <div className={s.replyTools}>
        <ControlButton
          variant="icon"
          tooltip={playing ? "Arrêter la lecture" : "Écouter la réponse"}
          size="inline"
          className={s.toolButton}
          onClick={listen}
        >
          {playing ? <StopIcon size={iconSize.sm} /> : <ListenIcon size={iconSize.md} />}
        </ControlButton>
        <ControlButton
          variant="icon"
          tooltip={copied ? "Copié" : "Copier la réponse"}
          size="inline"
          className={s.toolButton}
          onClick={copy}
        >
          {copied ? <CorrectIcon size={iconSize.md} /> : <CopyIcon size={iconSize.md} />}
        </ControlButton>
      </div>
    </div>
  );
}
