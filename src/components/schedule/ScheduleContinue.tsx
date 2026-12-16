// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Chip from "@/components/ui/Chip";
import SectionHeading from "@/components/ui/SectionHeading";
import { HelpTip } from "@/components/ui/InfoTip";
import Surface from "@/components/ui/Surface";
import { ManualExchange, patch, post } from "@/components/ui";
import {
  CancelIcon,
  ConfirmIcon,
  ExtendIcon,
  LevelIcon,
  MilestoneIcon,
  OpenEndedIcon,
  iconSize,
} from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import type { Provider } from "@/lib/ai/client";
import { formatMinutes } from "@/lib/schedule/planner";
import GenerationProgress from "./GenerationProgress";
import { DialogActions, PlanifierDialog } from "./PlannerPrimitives";
import s from "./ScheduleContinue.module.css";

type Step = {
  ready?: boolean;
  draftId?: string;
  token?: string;
  prompt?: string;
  completedDays?: number;
  totalDays?: number;
  updatedDays?: number;
};

/** The weeks « Prolonger » offers. */
export const EXTEND_WEEKS = [2, 4, 8];
/** Open-ended practice adds this many weeks when fewer than a week of sessions is left. */
export const OPEN_EXTEND_WEEKS = 2;

/**
 * Plans more weeks after a programme's last day, through the regenerate route's extension. It runs
 * the AI batches until the draft is ready, then applies it. A manual provider stops at each prompt:
 * the returned step carries it, and the caller passes the answer back.
 */
export async function extendProgramme(
  id: string,
  weeks: number,
  provider: Provider,
  onStep: (step: Step) => void = () => {},
  resume?: { draftId?: string; response?: string },
) {
  let draftId = resume?.draftId;
  let response = resume?.response;
  let token: string | undefined;
  while (true) {
    const step = await post<Step>(`/api/schedule/${id}/regenerate`, {
      mode: "preview",
      provider,
      extendWeeks: weeks,
      draftId,
      ...(response ? { response } : {}),
    });
    onStep(step);
    draftId = step.draftId;
    token = step.token;
    response = undefined;
    if (step.ready) break;
    if (provider === "manual") return step;
  }
  const applied = await post<{ updatedDays: number }>(`/api/schedule/${id}/regenerate`, {
    mode: "apply",
    draftId,
    token,
  });
  return { ready: true, updatedDays: applied.updatedDays } as Step;
}

/**
 * When a programme reaches its goal (its volume validated, or its last day past), three ways on:
 * « Prolonger » adds weeks to this programme, « Niveau suivant » starts the next level with the
 * same choices, and « Pratique continue » keeps adding weeks for as long as the learner practises.
 */
export default function ScheduleContinue({
  id,
  title,
  targetLevel,
  validatedMinutes,
  hoursPerDay,
  studyDaysPerWeek,
  provider,
  providerReady,
  canFollow,
  onNextLevel,
  onDone,
}: {
  id: string;
  title: string;
  targetLevel: string;
  validatedMinutes: number;
  hoursPerDay: number;
  studyDaysPerWeek: number;
  provider: Provider;
  providerReady: boolean;
  /** False at the top level (nothing follows C1). */
  canFollow: boolean;
  onNextLevel: () => void;
  onDone: (message: string) => void;
}) {
  const [dialog, setDialog] = useState<"extend" | "open" | null>(null);
  const [weeks, setWeeks] = useState(4);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [step, setStep] = useState<Step | null>(null);
  const [response, setResponse] = useState("");
  const weeksFor = dialog === "open" ? OPEN_EXTEND_WEEKS * 2 : weeks;
  const added = Math.round(weeksFor * studyDaysPerWeek * hoursPerDay * 60);

  async function run() {
    setBusy(true);
    setError("");
    try {
      if (dialog === "open") await patch(`/api/schedule/${id}`, { openEnded: true });
      const result = await extendProgramme(id, weeksFor, provider, setStep, {
        draftId: step?.draftId,
        response: response || undefined,
      });
      setResponse("");
      if (!result.ready) return;
      setDialog(null);
      setStep(null);
      onDone(
        dialog === "open"
          ? `Pratique continue : ${weeksFor} semaines ajoutées. De nouvelles semaines suivront tant que vous pratiquez.`
          : `${weeksFor} semaines ajoutées à « ${title} ».`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible d’ajouter des semaines.");
    } finally {
      setBusy(false);
    }
  }

  const choices = [
    {
      key: "extend",
      icon: <ExtendIcon size={iconSize.md} />,
      label: "Prolonger",
      detail: "Ajoutez 2, 4 ou 8 semaines à ce programme, au même rythme.",
      onClick: () => setDialog("extend"),
      disabled: false,
    },
    {
      key: "next",
      icon: <LevelIcon size={iconSize.md} />,
      label: "Niveau suivant",
      detail: canFollow
        ? `Un nouveau programme à partir de ${targetLevel}, avec vos réglages.`
        : "Vous visez déjà le plus haut niveau proposé.",
      onClick: onNextLevel,
      disabled: !canFollow,
    },
    {
      key: "open",
      icon: <OpenEndedIcon size={iconSize.md} />,
      label: "Pratique continue",
      detail: "Sans date de fin : de nouvelles semaines s’ajoutent tant que vous pratiquez.",
      onClick: () => setDialog("open"),
      disabled: false,
    },
  ];

  return (
    <>
      <Surface as="section" material="panel" padding="none" className={`${s.panel} motion-enter`} aria-label="Et maintenant ?" data-part="continue">
        <div className={s.head}>
          <SectionHeading as="span" icon={MilestoneIcon} tone="flag-1">
            Objectif atteint
          </SectionHeading>
          <h2 className={`${t.panelTitle} ${s.titleTip}`}>
            Et maintenant ?
            <HelpTip text="Your programme reached its goal. « Prolonger » adds 2, 4 or 8 weeks to this same programme. « Niveau suivant » starts a new programme at the next level with your settings. « Pratique continue » removes the end date and keeps adding weeks while you practise." />
          </h2>
          <p className={t.meta}>
            {formatMinutes(validatedMinutes)} validées dans « {title} ». Le niveau CECR s’évalue à part ; la pratique, elle,
            peut continuer.
          </p>
        </div>
        <div className={s.choices}>
          {choices.map((choice, i) => (
            <div key={choice.key} className={`${s.choice} motion-enter`} style={{ "--motion-order": i + 1 } as CSSProperties}>
              <span className={t.body}>{choice.detail}</span>
              <ControlButton
                variant={i === 0 ? "primary" : "secondary"}
                size="row"
                icon={choice.icon}
                disabled={choice.disabled || busy}
                onClick={choice.onClick}
              >
                {choice.label}
              </ControlButton>
            </div>
          ))}
        </div>
      </Surface>
      {dialog && (
        <PlanifierDialog
          title={dialog === "open" ? "Pratique continue" : "Prolonger mon programme"}
          onClose={() => {
            if (!busy) {
              setDialog(null);
              setStep(null);
              setError("");
            }
          }}
        >
          {dialog === "extend" ? (
            <div className={s.field}>
              <span className={t.label}>Semaines à ajouter</span>
              <div className={s.chips} role="group" aria-label="Semaines à ajouter">
                {EXTEND_WEEKS.map((n) => (
                  <Chip key={n} selected={weeks === n} disabled={busy} onClick={() => setWeeks(n)}>
                    {n} semaines
                  </Chip>
                ))}
              </div>
            </div>
          ) : (
            <p className={t.body}>
              Le programme n’a plus de date de fin. {weeksFor} semaines sont préparées maintenant ; quand il reste moins
              d’une semaine de séances, {OPEN_EXTEND_WEEKS} nouvelles semaines s’ajoutent. Vous pouvez arrêter à tout moment.
            </p>
          )}
          <p className={t.meta}>
            Environ {formatMinutes(added)} de nouvelles activités, au rythme de {formatMinutes(hoursPerDay * 60)} par jour
            d’étude. Vos séances passées et ce que vous avez validé ne changent pas.
          </p>
          {(busy || step) && (
            <GenerationProgress
              busy={busy}
              paused={!!error}
              ready={!!step?.ready}
              completed={step?.completedDays || 0}
              total={step?.totalDays}
            />
          )}
          {step?.prompt && !step.ready && (
            <ManualExchange prompt={step.prompt} response={response} setResponse={setResponse} placeholder={'{"activities": [...]}'} />
          )}
          {error && (
            <p role="alert" className={t.meta}>
              {error}
            </p>
          )}
          <DialogActions>
            <ControlButton
              variant="secondary"
              size="row"
              icon={<CancelIcon size={iconSize.md} />}
              disabled={busy}
              onClick={() => {
                setDialog(null);
                setStep(null);
              }}
            >
              Annuler
            </ControlButton>
            <ControlButton
              variant="primary"
              size="row"
              icon={
                step?.prompt ? (
                  <ConfirmIcon size={iconSize.md} />
                ) : dialog === "open" ? (
                  <OpenEndedIcon size={iconSize.md} />
                ) : (
                  <ExtendIcon size={iconSize.md} />
                )
              }
              disabled={busy || !providerReady || (!!step?.prompt && !response.trim())}
              onClick={() => void run()}
            >
              {busy ? "Préparation…" : dialog === "open" ? "Passer en pratique continue" : `Ajouter ${weeks} semaines`}
            </ControlButton>
          </DialogActions>
        </PlanifierDialog>
      )}
    </>
  );
}
