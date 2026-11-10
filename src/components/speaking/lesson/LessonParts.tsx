"use client";

import ControlButton from "@/components/ui/ControlButton";
import Badge from "@/components/ui/Badge";
import RingMeter from "@/components/ui/RingMeter";
import SkillMark from "@/components/ui/SkillMark";
import SoundBars from "@/components/ui/SoundBars";
import TextArea from "@/components/ui/TextArea";
import TickBloom from "@/components/ui/TickBloom";
import TimerCapsule from "@/components/ui/TimerCapsule";
import t from "@/components/ui/Type.module.css";
import {
  AiIcon,
  ConcealIcon,
  FinishIcon,
  HintIcon,
  ListenIcon,
  PauseIcon,
  PlayIcon,
  RecordIcon,
  RestartIcon,
  RevealIcon,
  SelectedIcon,
  iconSize,
} from "@/components/ui/icons";
import VoiceRecorder from "../VoiceRecorder";
import FreeFlowConversation from "../FreeFlowConversation";
import {
  formatClock,
  formatMinutes,
  type SpeakingLesson,
} from "./useSpeakingLesson";
import s from "./Lesson.module.css";

/** The lesson's title row: the speaking mark, the title and one quiet line of what it is. */
export function LessonHead({ lesson }: { lesson: SpeakingLesson }) {
  const { task } = lesson;
  return (
    <header className={s.head}>
      <SkillMark skill="speaking" size="lg" />
      <span className={s.headText}>
        <h1 className={t.pageTitle}>{task.title}</h1>
        <span className={`${t.meta} ${s.headMeta}`}>
          <span>{task.type}</span>
          <Badge>{task.level}</Badge>
          {task.prepMinutes > 0 && (
            <span>{formatMinutes(task.prepMinutes)} de préparation</span>
          )}
          <span>{formatMinutes(task.speakMinutes)} de parole</span>
        </span>
      </span>
    </header>
  );
}

/** The situation to read, without a box of its own. */
export function LessonBrief({
  lesson,
  heading = true,
}: {
  lesson: SpeakingLesson;
  heading?: boolean;
}) {
  return (
    <div className={s.brief}>
      {heading && (
        <h2 className={t.panelTitle}>Lisez la consigne, puis prenez la parole.</h2>
      )}
      <p className={`${t.body} ${s.scenario}`}>{lesson.task.scenario}</p>
    </div>
  );
}

/**
 * The preparation clock. « ring » leads a stage or a rail section: the time inside a purple ring that
 * empties as it runs. « capsule » is the slim row version: the shared clock capsule.
 */
export function PrepClock({
  lesson,
  look = "ring",
}: {
  lesson: SpeakingLesson;
  look?: "ring" | "capsule";
}) {
  const { prep } = lesson;
  const over = prep.remaining <= 0;
  const paused = !prep.running && !over && prep.remaining < prep.total;
  const state = over
    ? "Temps écoulé : à vous de parler."
    : prep.running
      ? "Repérez votre objectif, deux idées et un exemple concret."
      : paused
        ? "En pause."
        : "Repérez votre objectif, deux idées et un exemple concret.";
  const toggle = (
    <ControlButton
      variant="primary"
      size="row"
      icon={prep.running ? <PauseIcon size={iconSize.md} /> : <PlayIcon size={iconSize.md} />}
      disabled={over}
      onClick={prep.toggle}
    >
      {prep.running ? "Pause" : paused ? "Reprendre" : "Démarrer"}
    </ControlButton>
  );
  const reset = (
    <ControlButton
      variant="icon"
      size="row"
      tooltip="Réinitialiser le minuteur"
      disabled={prep.remaining === prep.total && !prep.running}
      onClick={prep.reset}
    >
      <RestartIcon size={iconSize.md} />
    </ControlButton>
  );

  if (look === "capsule") {
    return (
      <div className={s.prepRow}>
        <TimerCapsule
          timerLabel="Temps de préparation"
          figures={formatClock(prep.remaining)}
          detail="préparation"
          tone={over ? "over" : "calm"}
          paused={paused}
          action={
            <ControlButton
              variant="icon"
              tooltip={prep.running ? "Mettre la préparation en pause" : "Démarrer la préparation"}
              disabled={over}
              onClick={prep.toggle}
            >
              {prep.running ? <PauseIcon size={iconSize.md} /> : <PlayIcon size={iconSize.md} />}
            </ControlButton>
          }
        />
        {reset}
        <span className={t.meta} aria-live="polite">{state}</span>
      </div>
    );
  }

  return (
    <div className={s.prepRing}>
      <RingMeter
        share={prep.total ? prep.remaining / prep.total : 0}
        tone="speaking"
        size="lg"
      >
        <span role="timer" aria-label="Temps de préparation" className={s.ringFigures}>
          {formatClock(prep.remaining)}
        </span>
      </RingMeter>
      <span className={s.prepSide}>
        <span className={t.label}>Préparez vos idées</span>
        <span className={t.meta} aria-live="polite">{state}</span>
        <span className={s.row}>
          {toggle}
          {reset}
        </span>
      </span>
    </div>
  );
}

/** How to build the answer: the structure as numbered steps on a line, then the tips. */
export function LessonAdvice({ lesson }: { lesson: SpeakingLesson }) {
  const { tips, responseStructure } = lesson.task;
  if (!tips.length && !responseStructure?.length) return null;
  return (
    <div className={s.advice}>
      {responseStructure && responseStructure.length > 0 && (
        <section className={s.adviceBlock}>
          <h3 className={t.label}>Le fil de votre réponse</h3>
          <ol className={s.thread}>
            {responseStructure.map((item, index) => (
              <li key={`${item.step}-${index}`}>
                <span className={s.threadNumber}>{index + 1}</span>
                <span className={s.threadText}>
                  <span className={s.threadStep}>{item.step}</span>
                  <span className={t.meta}>{item.purpose}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {tips.length > 0 && (
        <section className={s.adviceBlock}>
          <h3 className={t.label}>Conseils</h3>
          <ul className={s.tips}>
            {tips.map((tip, index) => (
              <li key={index}>
                <HintIcon size={iconSize.sm} aria-hidden="true" />
                <span className={t.body}>{tip}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** The soft speaking clock: elapsed time against the goal, and a way to hide it. */
export function SpeakClock({ lesson }: { lesson: SpeakingLesson }) {
  const { speak, task } = lesson;
  const over = speak.enabled && speak.overtime > 0;
  return (
    <TimerCapsule
      timerLabel="Temps de parole"
      figures={speak.enabled ? formatClock(speak.elapsed) : "—"}
      detail={
        speak.enabled
          ? over
            ? `+ ${formatClock(speak.overtime)}`
            : `objectif ${formatMinutes(task.speakMinutes)}`
          : "non chronométré"
      }
      tone={over ? "over" : "calm"}
      paused={!speak.enabled || !speak.started || speak.ended}
      action={
        <ControlButton
          variant="icon"
          tooltip={speak.enabled ? "Ne plus chronométrer" : "Chronométrer ma prise de parole"}
          aria-pressed={speak.enabled}
          onClick={speak.toggleEnabled}
        >
          {speak.enabled ? <ConcealIcon size={iconSize.md} /> : <RevealIcon size={iconSize.md} />}
        </ControlButton>
      }
    />
  );
}

/** The speaking part: the conversation for a dialogue, the recorder and transcript for a monologue. */
export function SpeakArea({
  lesson,
  showResultHere = true,
}: {
  lesson: SpeakingLesson;
  /** Off when the layout shows the session's end in its own place (the stages' « Bilan »). */
  showResultHere?: boolean;
}) {
  const { task, speak, answer } = lesson;
  return (
    <div className={s.speak}>
      <div className={s.speakHead}>
        <span className={s.speakTitle}>
          <RecordIcon size={iconSize.lg} aria-hidden="true" className={s.accentIcon} />
          <span>
            <h2 className={t.panelTitle}>
              {lesson.isInteractive
                ? "Échangez avec votre interlocuteur"
                : "Enregistrez ou écrivez votre réponse"}
            </h2>
            <span className={t.meta}>
              Parlez naturellement : le but est de progresser, pas d’être parfait dès le premier essai.
            </span>
          </span>
        </span>
        <span className={s.row}>
          <SpeakClock lesson={lesson} />
          {lesson.isInteractive && speak.started && !speak.ended && (
            <ControlButton size="row" icon={<FinishIcon size={iconSize.md} />} onClick={() => speak.finish()}>
              Terminer
            </ControlButton>
          )}
          {lesson.isInteractive && speak.ended && (
            <ControlButton size="row" icon={<PlayIcon size={iconSize.md} />} onClick={speak.resume}>
              Reprendre
            </ControlButton>
          )}
        </span>
      </div>

      {lesson.isInteractive ? (
        speak.ended ? (
          showResultHere ? <SessionDone lesson={lesson} /> : <SessionDone lesson={lesson} quiet />
        ) : (
          <div className={s.conversation}>
            <FreeFlowConversation
              key={task.id}
              targetLevel={task.level}
              guidedLesson={{
                promptId: task.id,
                title: task.title,
                scenario: task.scenario,
                taskType: task.type,
                level: task.level,
                tips: task.tips,
                continuationTopics: task.continuationTopics,
                coachActions: task.coachActions,
                responseStructure: task.responseStructure,
                openingLine: task.openingLine,
                openingSuggestions: task.openingSuggestions,
              }}
              onConversationStarted={speak.start}
              onConversationEnded={speak.finish}
            />
          </div>
        )
      ) : (
        <div className={s.monologue}>
          <VoiceRecorder
            onRecordingStarted={speak.start}
            onTranscriptionComplete={answer.recordingDone}
            language="fr-FR"
            maxDurationSec={3600}
          />
          <TextArea
            label="Transcription à évaluer"
            value={answer.transcript}
            onChange={(event) => answer.setTranscript(event.target.value)}
            rows={5}
            placeholder="Votre transcription apparaîtra ici. Vous pouvez aussi écrire votre réponse…"
          />
          <div className={s.submit}>
            <span className={t.meta}>
              {answer.durationSec > 0
                ? `${answer.durationSec} secondes enregistrées`
                : "Votre réponse est enregistrée dans cette leçon après l’évaluation."}
            </span>
            <ControlButton
              variant="primary"
              size="comfortable"
              icon={<AiIcon size={iconSize.md} />}
              disabled={answer.busy || answer.transcript.trim().length < 5}
              onClick={() => void answer.evaluate()}
            >
              {answer.busy ? "Analyse en cours…" : "Évaluer ma réponse"}
            </ControlButton>
          </div>
          {answer.error && (
            <p role="alert" className={s.error}>
              {answer.error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** A dialogue finished: the time against the goal, with a tick that blooms once. */
export function SessionDone({
  lesson,
  quiet = false,
}: {
  lesson: SpeakingLesson;
  /** In the speaking area of a layout that shows the full end elsewhere. */
  quiet?: boolean;
}) {
  const { speak } = lesson;
  return (
    <div className={`${s.done} ${quiet ? s.doneQuiet : ""}`}>
      <span className={s.doneMark}>
        <SelectedIcon size={iconSize.lg} aria-hidden="true" />
        <TickBloom trigger={speak.finishes} />
      </span>
      <span>
        <span className={t.label}>Séance terminée · {formatClock(speak.elapsed)}</span>
        <span className={`${t.meta} ${s.block}`}>
          {speak.overtime > 0 && speak.enabled
            ? `Vous avez dépassé le temps conseillé de ${formatClock(speak.overtime)}.`
            : speak.enabled
              ? "Vous avez terminé dans le temps conseillé."
              : "Votre échange est terminé."}
        </span>
      </span>
    </div>
  );
}

/** The written feedback on a monologue's transcript (content only, never the voice). */
export function LessonResult({ lesson }: { lesson: SpeakingLesson }) {
  const { evaluation, playingModel, listenToModel } = lesson.answer;
  if (!evaluation) return null;
  return (
    <div className={`${s.result} motion-enter`}>
      <div className={s.resultHead}>
        <RingMeter share={evaluation.score / 10} tone="speaking" size="md">
          {evaluation.score}
        </RingMeter>
        <span>
          <h2 className={t.panelTitle}>Une étape de plus vers l’aisance.</h2>
          <span className={t.meta}>
            {evaluation.score}/10 · {evaluation.cefrEstimated} estimé sur le contenu. La prononciation et le
            niveau oral global ne sont pas évalués ici.
          </span>
        </span>
      </div>
      <p className={t.body}>{evaluation.verdict}</p>
      <div className={s.columns}>
        <section>
          <h3 className={t.label}>Points forts</h3>
          {evaluation.strengths.map((item, index) => (
            <p key={index} className={t.body}>{item}</p>
          ))}
        </section>
        <section>
          <h3 className={t.label}>À travailler</h3>
          {evaluation.weaknesses.map((item, index) => (
            <p key={index} className={t.body}>{item}</p>
          ))}
        </section>
      </div>
      {evaluation.suggestedConnectors.length > 0 && (
        <div className={s.connectors}>
          <span className={t.label}>À réutiliser</span>
          {evaluation.suggestedConnectors.map((item) => (
            <Badge key={item}>{item}</Badge>
          ))}
        </div>
      )}
      <section className={s.model}>
        <span className={s.modelHead}>
          <h3 className={t.label}>Exemple naturel</h3>
          <ControlButton
            size="row"
            icon={playingModel ? <SoundBars /> : <ListenIcon size={iconSize.md} />}
            onClick={() => void listenToModel()}
          >
            {playingModel ? "Lecture…" : "Écouter"}
          </ControlButton>
        </span>
        <p className={t.body}>« {evaluation.nativeModelResponse} »</p>
        <span className={t.meta}>{evaluation.pedagogicalAdvice}</span>
      </section>
    </div>
  );
}

