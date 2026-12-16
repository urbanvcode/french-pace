// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { ReactNode } from "react";
import ChoiceCards from "@/components/ui/ChoiceCards";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import PageWash from "@/components/ui/PageWash";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import t from "@/components/ui/Type.module.css";
import { BackIcon, DurationIcon, GuideIcon, HistoryIcon, LoadingIcon, PlayIcon, VoiceIcon, WarningIcon, iconSize } from "@/components/ui/icons";
import type { SkillId } from "@/lib/skill-appearance";
import s from "./ExamPlayer.module.css";

export type SessionMode = "practice" | "simulation";

const skillWords: Record<SkillId, { back: string; href: string; name: string }> = {
  reading: { back: "Lecture", href: "/reading", name: "Compréhension écrite" },
  listening: { back: "Écoute", href: "/listening", name: "Compréhension orale" },
  writing: { back: "Écriture", href: "/writing", name: "Expression écrite" },
  speaking: { back: "Oral", href: "/speaking", name: "Expression orale" },
  grammar: { back: "Grammaire", href: "/grammar", name: "Grammaire" },
  vocabulary: { back: "Vocabulaire", href: "/vocabulary", name: "Vocabulaire" },
};

/**
 * An exam screen (13.7, 13.8): the competence's wash, the way back, the series' name, then one
 * column at reading width, like an exam sheet. `wide` gives the writing desk more room.
 */
export function ExamPage({
  skill,
  title,
  attemptsHref,
  wide = false,
  badge,
  children,
}: {
  skill: SkillId;
  title: string;
  /** « Sessions et tentatives », once an attempt exists. */
  attemptsHref?: string;
  wide?: boolean;
  /** A tag beside the format, such as « Démo ». */
  badge?: ReactNode;
  children: ReactNode;
}) {
  const words = skillWords[skill];
  return (
    <div className={`${s.screen} ${wide ? s.wide : ""}`} data-skill={skill} data-exam-player={skill}>
      <PageWash skill={skill} />
      <nav className={s.back} aria-label="Navigation de l’épreuve">
        <ControlLink href={words.href} icon={<BackIcon size={iconSize.md} />}>
          {words.back}
        </ControlLink>
        {attemptsHref && (
          <ControlLink href={attemptsHref} icon={<HistoryIcon size={iconSize.md} />}>
            Sessions et tentatives
          </ControlLink>
        )}
      </nav>
      <header className={s.pageHead}>
        <span className={s.kicker}>
          <SkillMark skill={skill} size="md" />
          <span className={t.label}>{words.name} · format examen</span>
          {badge}
        </span>
        <h1 className={t.pageTitle}>{title}</h1>
      </header>
      {children}
    </div>
  );
}

/** A short line that something failed, with its way on. Neutral, never green. */
export function ExamAlert({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className={`${s.alert} motion-fade-in`} role="alert">
      <WarningIcon size={iconSize.md} aria-hidden="true" className={s.alertIcon} />
      <span className={t.body}>{children}</span>
      {action}
    </div>
  );
}

/**
 * « Préparer votre session » (13.7's B, for every exam): what the attempt holds beside the choice of
 * session, then one action. The facts are the screen's own; the attempts list comes after it.
 */
export function ExamStart({
  skill,
  facts,
  mode,
  onMode,
  practiceDetail,
  simulationDetail,
  busy,
  ready = true,
  waiting,
  error,
  onBegin,
  onSoundCheck,
  note,
}: {
  skill: SkillId;
  facts: { icon: ReactNode; text: ReactNode }[];
  mode: SessionMode;
  onMode: (mode: SessionMode) => void;
  practiceDetail: string;
  simulationDetail: string;
  busy: boolean;
  /** False while something must load first, such as the audios. */
  ready?: boolean;
  /** Words on the action while not ready. */
  waiting?: string;
  error?: string;
  onBegin: () => void;
  /** Offers « Vérifier le son » where the exam is heard or spoken. */
  onSoundCheck?: () => void;
  note: string;
}) {
  return (
    <Surface as="section" material="panel" padding="none" tint={skill} className={`${s.panel} ${s.briefing} motion-enter`} aria-labelledby="exam-start-title" data-exam-start>
      <div className={s.briefFacts}>
        <h2 id="exam-start-title" className={t.panelTitle}>
          Préparer votre session
        </h2>
        <ul className={s.factList}>
          {facts.map((fact, i) => (
            <li key={i}>
              <span className={s.factIcon} aria-hidden="true">
                {fact.icon}
              </span>
              <span>{fact.text}</span>
            </li>
          ))}
        </ul>
        <span className={t.meta}>{note}</span>
      </div>
      <div className={s.briefChoice}>
        <ChoiceCards
          label="Votre session"
          value={mode}
          onChange={onMode}
          disabled={busy}
          options={[
            { value: "practice", label: "Pratique accompagnée", icon: <GuideIcon size={iconSize.md} />, detail: practiceDetail },
            { value: "simulation", label: "Simulation chronométrée", icon: <DurationIcon size={iconSize.md} />, detail: simulationDetail },
          ]}
        />
        {error && <ExamAlert>{error}</ExamAlert>}
        <div className={s.actions}>
          {onSoundCheck && (
            <ControlButton size="comfortable" icon={<VoiceIcon size={iconSize.md} />} onClick={onSoundCheck}>
              Vérifier le son
            </ControlButton>
          )}
          <ControlButton
            variant="primary"
            size="comfortable"
            icon={busy || !ready ? <LoadingIcon size={iconSize.md} className="motion-turn" /> : <PlayIcon size={iconSize.md} />}
            disabled={busy || !ready}
            aria-busy={busy || !ready || undefined}
            onClick={onBegin}
            data-exam-begin
          >
            {!ready && waiting ? waiting : busy ? "Ouverture…" : "Commencer ou reprendre"}
          </ControlButton>
        </div>
      </div>
    </Surface>
  );
}
