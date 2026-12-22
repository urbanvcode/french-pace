// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, type CSSProperties } from "react";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import ControlButton from "@/components/ui/ControlButton";
import PlayPauseMark from "@/components/ui/PlayPauseMark";
import type { ReviewItem } from "@/components/quiz-system/results";
import Avatar from "./ListeningAvatar";
import { clock, useListeningStage, voiceTone } from "./listening-stage";
import s from "./ListeningProof.module.css";

/** Where the answer was said: who, their exact words, and one press to hear them again. */
export default function ListeningProof({ evidence }: { evidence: ReviewItem["evidence"] }) {
  const stage = useListeningStage();
  const live = stage?.live;
  const setProof = stage?.setProof;
  const entry = evidence?.find((item) => !item.itemLabel) ?? evidence?.[0];
  const named = entry?.location?.turnNumber;
  const turn = !entry || !live ? -1 : named ? named - 1 : live.turns.findIndex((item) => item.text.includes(entry.quote));
  useEffect(() => {
    setProof?.(turn >= 0 ? turn : null);
    return () => setProof?.(null);
  }, [setProof, turn]);
  if (!entry || !live || turn < 0) return null;
  const at = live.speakers.findIndex((speaker) => speaker.id === live.turns[turn]?.speakerId);
  const speaker = live.speakers[at];
  if (!speaker) return null;
  const heard = live.speaking === turn;
  return (
    <figure className={s.said} data-listening-proof={turn} style={{ "--tone": voiceTone(at) } as CSSProperties}>
      <span className={s.face}>
        <Avatar seed={live.face(speaker.id)} gender={speaker.gender} speaking={heard} />
      </span>
      <div>
        <figcaption>
          <b>{speaker.name}</b>
          {live.starts[turn] !== undefined && ` à ${clock(live.starts[turn])}`}
        </figcaption>
        <blockquote lang="fr">
          <French text={entry.quote} />
        </blockquote>
      </div>
      {live.starts[turn] !== undefined && (
        <ControlButton variant="icon" size="comfortable" className={s.play} tooltip={heard ? "Pause" : "Réécouter ce passage"} onClick={() => (heard ? live.pause() : live.replay(turn))}>
          <PlayPauseMark playing={heard} />
        </ControlButton>
      )}
    </figure>
  );
}
