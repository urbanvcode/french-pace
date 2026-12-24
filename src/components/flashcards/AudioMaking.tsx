// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import { ReportFailureButton } from "@/components/ui/ProblemReport";
import { ListenIcon, RestartIcon, iconSize } from "@/components/ui/icons";
import { audioParts, audioRequestId, audioShare, audioState, audioTitle, type AudioWork } from "@/lib/audio-work";
import { skillColors, type SkillId } from "@/lib/skill-appearance";
import Making from "./Making";

const md = { size: iconSize.md, "aria-hidden": true } as const;

/** Where a recording is: the same drawing, steps and clock as an activity being made. */
export function AudioMakingProgress({ work, skill = "listening", tone, startedAt, children }: { work: AudioWork | null; skill?: SkillId; /** The colour of what it is for, when no skill gives it. */ tone?: string; startedAt: number; children?: ReactNode }) {
  const state = audioState(work), parts = work && audioParts(work);
  const waiting = work?.status === "queued" || work?.status === "quoted";
  const recorded = !!parts && parts.done >= parts.total;
  return (
    <Making
      name="Progression de votre audio"
      skill={skill}
      tone={tone}
      startedAt={startedAt}
      state={state === "working" && waiting ? "waiting" : state}
      title={audioTitle(work)}
      text={
        state === "ready" ? "Il est gardé avec vos versions." :
        state === "failed" ? "Ce qui est déjà enregistré est gardé." :
        waiting ? "L’enregistrement démarre dès que le précédent est fini." :
        parts && parts.total > 1 && !recorded ? `Partie ${parts.done + 1} sur ${parts.total}. Vous pouvez continuer pendant ce temps.` : "Vous pouvez continuer pendant ce temps."
      }
      steps={["Enregistrer les voix", "Assembler l’audio", "Prêt à écouter"]}
      at={state === "ready" ? 2 : waiting ? -1 : recorded ? 1 : 0}
      actions={children}
      error={state === "failed" ? work?.error : undefined}
    />
  );
}

/** What a recording just started is: remembered by the screen that started it. */
export type AudioStarted = { id: string; startedAt: number; href: string };
export const audioStarted = (id: string): AudioStarted => ({ id, startedAt: Date.now(), href: `${location.pathname}?${new URLSearchParams(location.search)}` });

/**
 * The popup of a recording being made (the user, 24 Dec 2026: "like when we are generating activity i want
 * a popup"). It opens once the learner has said yes, can be put aside, and keeps its place at the foot when
 * the page is left.
 */
export default function AudioMaking({ started, work, url, skill = "listening", tone, retry, onClose }: {
  started: AudioStarted | null;
  work: AudioWork | null;
  /** Where its versions are read once this page is gone. */
  url: string;
  skill?: SkillId;
  tone?: string;
  retry?: () => void;
  onClose: () => void;
}) {
  // What it was about stays while the popup leaves.
  const [last, setLast] = useState(started);
  if (started && started !== last) setLast(started);
  if (!last) return null;
  const state = audioState(work), title = audioTitle(work);
  return (
    <Dialog
      open={!!started}
      onClose={onClose}
      title={title}
      label={title}
      size="large"
      closeButton
      tone={tone ?? skillColors[skill]}
      minimize={{ title, state, share: audioShare(work), startedAt: last.startedAt, skill, job: state === "working" ? { requestId: audioRequestId(url, last.id), href: last.href } : undefined }}
    >
      <AudioMakingProgress work={work} skill={skill} tone={tone} startedAt={last.startedAt}>
        {state === "ready" && <ControlButton variant="primary" size="row" icon={<ListenIcon {...md} />} onClick={onClose}>Passer à l’écoute</ControlButton>}
        {state === "failed" && (
          <>
            {retry && <ControlButton variant="primary" size="row" icon={<RestartIcon {...md} />} onClick={retry}>Reprendre</ControlButton>}
            <ReportFailureButton where="Audio recording" error={work?.error} />
          </>
        )}
      </AudioMakingProgress>
    </Dialog>
  );
}
