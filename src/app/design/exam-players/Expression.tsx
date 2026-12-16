// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState } from "react";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import { ProgressBar } from "@/components/ui/Progress";
import RingMeter from "@/components/ui/RingMeter";
import SkillMark from "@/components/ui/SkillMark";
import SoundBars from "@/components/ui/SoundBars";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import TimerCapsule from "@/components/ui/TimerCapsule";
import t from "@/components/ui/Type.module.css";
import {
  BackIcon,
  ConversationIcon,
  CorrectIcon,
  EditIcon,
  FinishIcon,
  HistoryIcon,
  ContinueIcon,
  LoadingIcon,
  PauseIcon,
  PlayIcon,
  RecordIcon,
  RefreshIcon,
  RevealIcon,
  StopIcon,
  TaskIcon,
  WarningIcon,
  iconSize,
} from "@/components/ui/icons";
import { markedTasks, speakingTask, writingDraft, writingTasks } from "./content";
import type { Variant } from "./Comprehension";
import s from "./exam-players.module.css";

export type ExprState = "player" | "prep" | "recording" | "after" | "failed";

const Words = ({ text }: { text: string }) => <InteractiveText text={text} />;
const accents = ["é", "è", "ê", "à", "ç", "ù", "œ", "É"];
const countWords = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);

function PageHead({ skill }: { skill: "writing" | "speaking" }) {
  return (
    <>
      <nav className={s.back} aria-label="Navigation de l’épreuve">
        <ControlLink href="#" icon={<BackIcon size={iconSize.md} />}>
          {skill === "writing" ? "Écriture" : "Oral"}
        </ControlLink>
        <ControlLink href="#" icon={<HistoryIcon size={iconSize.md} />}>
          Sessions et tentatives
        </ControlLink>
      </nav>
      <header className={s.pageHead}>
        <span className={s.kicker}>
          <SkillMark skill={skill} size="md" />
          <span className={t.label}>{skill === "writing" ? "Expression écrite" : "Expression orale"} · format examen</span>
        </span>
        <h1 className={t.pageTitle}>TCF Canada · {skill === "writing" ? "Expression écrite" : "Expression orale"} · Examen complet</h1>
      </header>
    </>
  );
}

const clock = (
  <TimerCapsule
    figures="14:20"
    detail="sur 60:00"
    timerLabel="Temps passé"
    action={
      <ControlButton variant="icon" tooltip="Mettre en pause">
        <PauseIcon size={iconSize.md} />
      </ControlButton>
    }
  />
);

/* ---------- Writing ---------- */

export function WritingPlayer({ variant }: { variant: Variant }) {
  const [task, setTask] = useState("w1");
  const [draft, setDraft] = useState(writingDraft);
  const [view, setView] = useState<"write" | "read">("write");
  const current = writingTasks.find((w) => w.id === task)!;
  const words = countWords(draft);
  const keys = (
    <ControlGroup aria-label="Accents">
      {accents.map((char) => (
        <ControlButton key={char} variant="icon" tooltip={`Insérer ${char}`} onClick={() => setDraft(draft + char)}>
          <span className={s.accent}>{char}</span>
        </ControlButton>
      ))}
    </ControlGroup>
  );
  const editor = (
    <textarea
      className={s.editor}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      aria-label="Votre rédaction"
      spellCheck
    />
  );
  if (variant === "a")
    return (
      <div className={s.screen} data-skill="writing">
        <PageHead skill="writing" />
        <Surface as="header" material="panel" padding="none" tint="writing" className={`${s.panel} ${s.toolbar}`}>
          <div className={s.toolbarMain}>
            <span className={t.label}>TCF Canada · Pratique accompagnée</span>
            <h2 className={t.panelTitle}>{current.title}</h2>
            <span className={t.meta}>Tâche {writingTasks.indexOf(current) + 1} sur 3 · enregistré</span>
          </div>
          <ControlGroup aria-label="Outils de l’épreuve">{clock}</ControlGroup>
          <ControlButton size="row" icon={<FinishIcon size={iconSize.md} />}>
            Terminer l’épreuve
          </ControlButton>
        </Surface>
        <div className={s.taskPills} role="group" aria-label="Tâches">
          {writingTasks.map((w, i) => (
            <SurfaceButton key={w.id} className={s.mapButton} aria-current={w.id === task ? "step" : undefined} onClick={() => setTask(w.id)}>
              {i + 1}
            </SurfaceButton>
          ))}
        </div>
        <div className={s.split}>
          <Surface as="section" material="panel" padding="none" className={`${s.panel} ${s.source}`}>
            <span className={t.label}>Consigne</span>
            <p className={t.body}>
              <Words text={current.instructions} />
            </p>
          </Surface>
          <Surface as="section" material="panel" padding="none" tint="writing" className={`${s.panel} ${s.response}`}>
            <div className={s.responseHead}>
              <span className={t.panelTitle}>Votre réponse</span>
              <Badge>
                {words} mots · {current.min}–{current.max}
              </Badge>
            </div>
            {keys}
            {editor}
            <span className={t.meta}>Enregistrement automatique.</span>
            <div className={s.actions}>
              <ControlButton size="row" tinted icon={<ContinueIcon size={iconSize.md} />}>
                Tâche suivante
              </ControlButton>
            </div>
          </Surface>
        </div>
      </div>
    );
  return (
    <div className={`${s.screen} ${s.deskScreen}`} data-skill="writing">
      <PageHead skill="writing" />
      <Surface as="section" material="panel" padding="none" tint="writing" className={`${s.panel} ${s.desk}`}>
        <header className={s.deskBar}>
          <Tabs
            label="Tâches"
            value={task}
            onChange={setTask}
            size="row"
            items={writingTasks.map((w, i) => ({ id: w.id, label: `Tâche ${i + 1}`, icon: <TaskIcon size={iconSize.sm} />, marked: w.id === "w1" }))}
          />
          <ControlGroup aria-label="Outils de l’épreuve">{clock}</ControlGroup>
          <ControlButton size="row" icon={<FinishIcon size={iconSize.md} />}>
            Terminer
          </ControlButton>
        </header>
        <div className={s.brief}>
          <span className={t.label}>{current.title}</span>
          <p className={t.body}>
            <Words text={current.instructions} />
          </p>
        </div>
        <div className={s.wordMeter}>
          <ProgressBar value={words} max={current.max} label={`${words} mots sur ${current.min} à ${current.max}`} colour="var(--skill-writing)" />
          <span className={t.meta}>
            {words} mots · attendu {current.min} à {current.max}
          </span>
        </div>
        <div className={s.deskTools}>
          <Tabs
            label="Votre texte"
            value={view}
            onChange={setView}
            size="row"
            items={[
              { id: "write", label: "Écrire", icon: <EditIcon size={iconSize.sm} /> },
              { id: "read", label: "Relire", icon: <RevealIcon size={iconSize.sm} /> },
            ]}
          />
          {view === "write" && keys}
        </div>
        {view === "write" ? (
          editor
        ) : (
          <div className={s.reread}>
            {draft.split(/\n{2,}/).map((para, i) => (
              <p key={i} className={t.body}>
                <Words text={para} />
              </p>
            ))}
          </div>
        )}
        <span className={t.meta}>Enregistrement automatique · « Relire » garde le survol des mots et leur menu.</span>
      </Surface>
    </div>
  );
}

/* ---------- Speaking ---------- */

export function SpeakingPlayer({ variant, state }: { variant: Variant; state: "prep" | "player" | "recording" }) {
  const recording = state === "recording";
  const prep = state === "prep";
  const turns = (
    <ol className={s.turns} aria-label="Échange">
      {speakingTask.turns.map((turn, i) => (
        <li key={i} className={s.turn} data-role={turn.role}>
          <span className={t.label}>{turn.role === "candidate" ? "Vous" : "Interlocuteur"}</span>
          <span className={t.body}>
            <Words text={turn.text} />
          </span>
          {turn.role === "examiner" && i === 0 && (
            <ControlButton variant="icon" size="inline" tooltip="Écouter">
              <PlayIcon size={iconSize.sm} />
            </ControlButton>
          )}
        </li>
      ))}
    </ol>
  );
  const recorder = (
    <div className={s.recorder}>
      <ControlButton variant="icon" size="hero" tooltip={recording ? "Arrêter et garder l’audio" : "Enregistrer ma réponse"} aria-pressed={recording}>
        {recording ? <StopIcon size={iconSize.lg} /> : <RecordIcon size={iconSize.lg} />}
      </ControlButton>
      <span className={s.recordState}>
        {recording ? (
          <>
            <SoundBars /> Enregistrement · 0:18
          </>
        ) : (
          "Appuyez pour répondre à voix haute"
        )}
      </span>
      <ControlButton size="row" icon={<ConversationIcon size={iconSize.md} />} disabled={recording}>
        Faire répondre l’interlocuteur
      </ControlButton>
    </div>
  );
  const prepClock = <TimerCapsule figures="1:24" detail="de préparation" timerLabel="Préparation" tone="calm" />;
  if (variant === "a")
    return (
      <div className={s.screen} data-skill="speaking">
        <PageHead skill="speaking" />
        <Surface as="header" material="panel" padding="none" tint="speaking" className={`${s.panel} ${s.toolbar}`}>
          <div className={s.toolbarMain}>
            <span className={t.label}>TCF Canada · Simulation</span>
            <h2 className={t.panelTitle}>{speakingTask.title}</h2>
            <span className={t.meta}>Tâche 2 sur 3</span>
          </div>
          <ControlGroup aria-label="Outils de l’épreuve">{prep ? prepClock : <TimerCapsule figures="4:02" detail="d’échange" timerLabel="Temps de la tâche" />}</ControlGroup>
          <ControlButton size="row" icon={<FinishIcon size={iconSize.md} />}>
            Terminer l’épreuve
          </ControlButton>
        </Surface>
        <div className={s.split}>
          <Surface as="section" material="panel" padding="none" className={`${s.panel} ${s.source}`}>
            <span className={t.label}>Consigne</span>
            <p className={t.body}>
              <Words text={speakingTask.instructions} />
            </p>
            {!prep && turns}
          </Surface>
          <Surface as="section" material="panel" padding="none" tint="speaking" className={`${s.panel} ${s.response}`}>
            <h2 className={t.panelTitle}>{prep ? "Temps de préparation" : "Répondez à voix haute"}</h2>
            <span className={t.meta}>Votre audio et sa transcription sont gardés tels quels.</span>
            {prep ? (
              <ControlButton size="row" tinted icon={<PlayIcon size={iconSize.md} />}>
                Commencer l’échange
              </ControlButton>
            ) : (
              recorder
            )}
          </Surface>
        </div>
      </div>
    );
  return (
    <div className={`${s.screen} ${s.sheetScreen}`} data-skill="speaking">
      <PageHead skill="speaking" />
      <Surface as="section" material="panel" padding="none" tint="speaking" className={`${s.panel} ${s.sheet}`}>
        <header className={s.listenHead}>
          <SkillMark skill="speaking" />
          <span className={s.countText}>
            <span className={t.label}>{speakingTask.title}</span>
            <span className={t.meta}>Tâche 2 sur 3 · simulation</span>
          </span>
          <ControlGroup aria-label="Outils de l’épreuve">{prep ? prepClock : <TimerCapsule figures="4:02" detail="d’échange" timerLabel="Temps de la tâche" />}</ControlGroup>
        </header>
        {prep ? (
          <div className={s.prepStage}>
            <RingMeter share={0.3} tone="speaking" size="lg">
              <span className={t.label}>1:24</span>
            </RingMeter>
            <div className={s.stageCopy}>
              <h2 className={t.panelTitle}>Préparez vos questions</h2>
              <p className={t.body}>
                <Words text={speakingTask.instructions} />
              </p>
              <span className={t.meta}>L’échange commence seul à la fin du temps, ou quand vous êtes prêt.</span>
            </div>
            <ControlButton size="row" tinted icon={<PlayIcon size={iconSize.md} />}>
              Commencer l’échange
            </ControlButton>
          </div>
        ) : (
          <>
            <details className={s.fold}>
              <summary className={t.label}>Consigne</summary>
              <p className={t.body}>
                <Words text={speakingTask.instructions} />
              </p>
            </details>
            {turns}
            {recorder}
          </>
        )}
      </Surface>
    </div>
  );
}

/* ---------- After the session: marking, its failure and retry ---------- */

export function ExpressionAfter({ variant, failed }: { variant: Variant; failed: boolean }) {
  const failure = (
    <div className={s.alert} role="alert">
      <WarningIcon size={iconSize.md} aria-hidden="true" />
      <span className={t.body}>L’évaluation n’a pas abouti pour la tâche 2. Vos textes sont gardés ; la tâche 1 est déjà évaluée.</span>
      <ControlButton size="row" icon={<RefreshIcon size={iconSize.md} />}>
        Réessayer
      </ControlButton>
    </div>
  );
  const tasks = writingTasks.map((w, i) => {
    const marked = markedTasks.find((m) => m.id === w.id);
    return (
      <section key={w.id} className={variant === "a" ? s.taskRow : s.taskBlock} aria-label={w.title}>
        <div className={s.taskHead}>
          <span className={t.panelTitle}>{w.title}</span>
          {marked ? (
            <Badge tone="neutral" icon={<CorrectIcon />}>
              {marked.level} · évaluée
            </Badge>
          ) : failed && i === 1 ? (
            <Badge tone="neutral" icon={<WarningIcon />}>
              À réessayer
            </Badge>
          ) : (
            <Badge tone="neutral" icon={<LoadingIcon />}>
              En attente
            </Badge>
          )}
        </div>
        {marked?.criteria.map((c) => (
          <div key={c.label} className={s.criterion}>
            <span className={t.label}>
              {c.label} · {c.band}
            </span>
            <span className={t.body}>
              <Words text={c.feedback} />
            </span>
          </div>
        ))}
      </section>
    );
  });
  return (
    <div className={variant === "b" ? `${s.screen} ${s.sheetScreen}` : s.screen} data-skill="writing">
      <PageHead skill="writing" />
      <Surface as="section" material="panel" padding="none" tint="writing" className={`${s.panel} ${s.start}`}>
        <span className={t.label}>Épreuve terminée · 3 tâches remises</span>
        <h2 className={t.panelTitle}>{failed ? "Évaluation incomplète" : "Évaluation de l’épreuve"}</h2>
        {failed && failure}
        <div className={s.taskList}>{tasks}</div>
      </Surface>
    </div>
  );
}
