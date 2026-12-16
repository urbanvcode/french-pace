// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import {
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import SoundBars from "@/components/ui/SoundBars";
import TimerCapsule from "@/components/ui/TimerCapsule";
import {
  CancelIcon,
  CollapseIcon,
  DeleteIcon,
  DiagnosticIcon,
  DisclosureIcon,
  LoadingIcon,
  PauseIcon,
  PlayIcon,
  RecordIcon,
  StopIcon,
  WarningIcon,
  iconSize,
} from "@/components/ui/icons";
import {
  formatRecorderTime,
  useVoiceRecorder,
  type VoiceRecorderOptions,
  type VoiceRecorderState,
} from "./recorder/useVoiceRecorder";
import s from "./recorder/VoiceRecorder.module.css";

type VoiceRecorderProps = VoiceRecorderOptions & {
  /** The composer's dock (the conversation): a mic button, the full recorder floating above it. */
  compact?: boolean;
  detailsOpen?: boolean;
  onDetailsOpenChange?: (open: boolean) => void;
  detailsExtra?: ReactNode;
  /**
   * Réglages' microphone test: the recognition model's name and the diagnostic log. Learning screens
   * leave it off, since technical details live in Réglages (9.5's rule).
   */
  diagnostics?: boolean;
};

type Words = ReturnType<typeof wordsFor>;

function wordsFor(en: boolean) {
  return {
    start: en ? "Start recording" : "Commencer l’enregistrement",
    stop: en ? "Stop and transcribe" : "Terminer et transcrire",
    pause: en ? "Pause recording" : "Mettre l’enregistrement en pause",
    resume: en ? "Resume recording" : "Reprendre l’enregistrement",
    cancel: en ? "Cancel recording" : "Annuler l’enregistrement",
    cancelAnalysis: en ? "Stop the analysis" : "Arrêter l’analyse",
    idle: en ? "Ready to record" : "Prêt à enregistrer",
    idleHint: en
      ? "Press the microphone and speak in French."
      : "Appuyez sur le micro et parlez en français.",
    recording: en ? "Recording" : "Enregistrement en cours",
    paused: en ? "Recording paused" : "Enregistrement en pause",
    transcribing: en ? "Transcribing your answer…" : "Transcription en cours…",
    clock: en ? "Recording time" : "Durée de l’enregistrement",
    level: en ? "Input level" : "Niveau du micro",
    model: en ? "Recognition" : "Reconnaissance",
    log: en
      ? "Activity and diagnostic log"
      : "Journal d’activité et de diagnostic",
    clearLog: en ? "Clear the log" : "Effacer le journal",
    emptyLog: en
      ? "No activity yet. Speak or transcribe to see live diagnostics."
      : "Aucune activité pour l’instant. Parlez ou transcrivez pour voir les diagnostics en direct.",
    expand: en
      ? "Show the recorder and diagnostics"
      : "Afficher l’enregistreur et les diagnostics",
    collapse: en ? "Hide the recorder" : "Réduire les commandes vocales",
    speak: en ? "Record voice" : "Parler au micro",
  };
}

/**
 * The microphone (12.8): one large round button in the speaking colour that starts, finishes or
 * resumes; pause and cancel beside it; the clock as the shared capsule; the live level as a halo
 * round the button and sound bars while it records. Nothing moves while it waits. The diagnostic log
 * sits behind one round button. Used by the speaking lesson, the conversation's composer (compact)
 * and Réglages' microphone test.
 */
export default function VoiceRecorder({
  compact = false,
  detailsOpen,
  onDetailsOpenChange,
  detailsExtra,
  diagnostics = false,
  ...options
}: VoiceRecorderProps) {
  const recorder = useVoiceRecorder(options);
  const words = wordsFor(options.uiLang === "en");
  if (!compact)
    return (
      <RecorderPanel
        recorder={recorder}
        words={words}
        diagnostics={diagnostics}
      />
    );
  return (
    <RecorderDock
      recorder={recorder}
      words={words}
      open={Boolean(detailsOpen)}
      onOpenChange={(open) => onDetailsOpenChange?.(open)}
      extra={detailsExtra}
    />
  );
}

/** The recorder in full: the main button, its state, the clock, the log. */
function RecorderPanel({
  recorder,
  words,
  extra,
  diagnostics = false,
}: {
  recorder: VoiceRecorderState;
  words: Words;
  extra?: ReactNode;
  diagnostics?: boolean;
}) {
  const { status } = recorder;
  const live = status === "recording";
  return (
    <div className={s.recorder} data-status={status}>
      <div className={s.main}>
        <span
          className={s.heroWrap}
          style={
            { "--level": live ? recorder.audioLevel / 100 : 0 } as CSSProperties
          }
        >
          <span className={s.halo} aria-hidden="true" />
          <MainButton recorder={recorder} words={words} />
        </span>
        <span className={s.state}>
          <span className={s.stateTitle}>
            {status === "recording" && words.recording}
            {status === "paused" && words.paused}
            {status === "transcribing" && words.transcribing}
            {status === "idle" && words.idle}
            {live && <SoundBars />}
          </span>
          {status === "idle" && (
            <span className={s.meta}>{words.idleHint}</span>
          )}
          {live && (
            <span
              className={s.meta}
              role="meter"
              aria-label={words.level}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={recorder.audioLevel}
            >
              {words.level} · {recorder.audioLevel} %
            </span>
          )}
        </span>
        <span className={s.side}>
          <SideControls recorder={recorder} words={words} />
          <TimerCapsule
            timerLabel={words.clock}
            figures={formatRecorderTime(recorder.elapsedSec)}
            paused={status !== "recording"}
            icon={<RecordIcon size={iconSize.md} />}
          />
        </span>
      </div>

      {extra}

      {recorder.errorMsg && (
        <p role="alert" className={s.error}>
          <WarningIcon size={iconSize.md} aria-hidden="true" />
          {recorder.errorMsg}
        </p>
      )}

      {diagnostics && (
        <div className={s.foot}>
          <span className={s.meta}>
            {words.model} :{" "}
            <span className={s.model}>{recorder.modelName}</span> (
            {recorder.asrSettings.locale})
          </span>
          <span className={s.footTools}>
            {recorder.showLogs && recorder.logs.length > 0 && (
              <ControlButton
                variant="icon"
                tooltip={words.clearLog}
                onClick={recorder.clearLogs}
              >
                <DeleteIcon size={iconSize.md} />
              </ControlButton>
            )}
            <ControlButton
              variant="icon"
              tooltip={`${words.log} (${recorder.logs.length})`}
              aria-expanded={recorder.showLogs}
              onClick={() => recorder.setShowLogs(!recorder.showLogs)}
            >
              <DiagnosticIcon size={iconSize.md} />
            </ControlButton>
          </span>
        </div>
      )}

      {diagnostics && recorder.showLogs && (
        <ol className={`${s.log} motion-unfold`} aria-label={words.log}>
          {recorder.logs.length === 0 ? (
            <li className={s.logEmpty}>{words.emptyLog}</li>
          ) : (
            recorder.logs.map((log) => (
              <li key={log.id} data-type={log.type}>
                <span className={s.logTime}>{log.time}</span>
                <span className={s.logMessage}>{log.message}</span>
              </li>
            ))
          )}
        </ol>
      )}
    </div>
  );
}

/** Idle: record. Recording: finish and transcribe. Paused: resume. Transcribing: waits. */
function MainButton({
  recorder,
  words,
  size = "hero",
}: {
  recorder: VoiceRecorderState;
  words: Words;
  size?: "hero" | "row";
}) {
  const { status } = recorder;
  const icon = size === "hero" ? iconSize.xl : iconSize.md;
  if (status === "transcribing")
    return (
      <ControlButton
        variant="icon"
        size={size}
        tooltip={words.transcribing}
        className={s.mic}
        disabled
      >
        <LoadingIcon size={icon} className="motion-turn" />
      </ControlButton>
    );
  if (status === "recording")
    return (
      <ControlButton
        variant="icon"
        size={size}
        tooltip={words.stop}
        className={s.mic}
        onClick={recorder.stopRecording}
      >
        <StopIcon size={icon} />
      </ControlButton>
    );
  if (status === "paused")
    return (
      <ControlButton
        variant="icon"
        size={size}
        tooltip={words.resume}
        className={s.mic}
        onClick={recorder.resumeRecording}
      >
        <PlayIcon size={icon} />
      </ControlButton>
    );
  return (
    <ControlButton
      variant="icon"
      size={size}
      tooltip={words.start}
      className={s.mic}
      onClick={() => void recorder.startRecording()}
    >
      <RecordIcon size={icon} />
    </ControlButton>
  );
}

/** Pause or finish, and cancel, while something is under way. */
function SideControls({
  recorder,
  words,
}: {
  recorder: VoiceRecorderState;
  words: Words;
}) {
  const { status } = recorder;
  if (status === "idle") return null;
  if (status === "transcribing")
    return (
      <ControlButton
        size="row"
        icon={<CancelIcon size={iconSize.md} />}
        onClick={recorder.cancel}
      >
        {words.cancelAnalysis}
      </ControlButton>
    );
  return (
    <ControlGroup aria-label={words.recording}>
      {status === "recording" ? (
        <ControlButton
          variant="icon"
          tooltip={words.pause}
          onClick={recorder.pauseRecording}
        >
          <PauseIcon size={iconSize.md} />
        </ControlButton>
      ) : (
        <ControlButton
          variant="icon"
          tooltip={words.stop}
          onClick={recorder.stopRecording}
        >
          <StopIcon size={iconSize.md} />
        </ControlButton>
      )}
      <ControlButton
        variant="icon"
        tooltip={words.cancel}
        onClick={recorder.cancel}
      >
        <CancelIcon size={iconSize.md} />
      </ControlButton>
    </ControlGroup>
  );
}

/**
 * The composer's dock: the mic button (or what's under way, in one line) and a button that opens the
 * full recorder. Open, the recorder floats above the dock in the top layer, so no panel clips it.
 */
function RecorderDock({
  recorder,
  words,
  open,
  onOpenChange,
  extra,
}: {
  recorder: VoiceRecorderState;
  words: Words;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  extra?: ReactNode;
}) {
  const { status } = recorder;
  const anchor = useRef<HTMLDivElement>(null);
  const floating = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = floating.current;
    const dock = anchor.current;
    if (!open || !element || !dock) return;
    if (!element.matches(":popover-open")) element.showPopover();
    const place = () => {
      const rect = dock.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      const left = Math.max(
        8,
        Math.min(rect.right - box.width, innerWidth - box.width - 8),
      );
      const above = rect.top - box.height - 12;
      element.style.left = `${left}px`;
      element.style.top = `${Math.max(8, above >= 8 ? above : rect.bottom + 12)}px`;
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(element);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  return (
    <div ref={anchor} className={s.dock} data-status={status}>
      {!open && status === "recording" && (
        <span className={s.dockLive}>
          <SoundBars />
          <span role="timer" aria-label={words.clock} className={s.dockClock}>
            {formatRecorderTime(recorder.elapsedSec)}
          </span>
        </span>
      )}
      {!open && status === "paused" && (
        <span className={s.dockLive}>
          <span className={s.meta}>{words.paused}</span>
          <span role="timer" aria-label={words.clock} className={s.dockClock}>
            {formatRecorderTime(recorder.elapsedSec)}
          </span>
        </span>
      )}
      {!open && status === "transcribing" && (
        <span className={s.meta}>{words.transcribing}</span>
      )}
      <ControlGroup aria-label={words.speak}>
        {status === "idle" ? (
          <ControlButton
            variant="icon"
            tooltip={words.speak}
            className={s.mic}
            onClick={() => void recorder.startRecording()}
          >
            <RecordIcon size={iconSize.md} />
          </ControlButton>
        ) : (
          <MainButton recorder={recorder} words={words} size="row" />
        )}
        {!open && (status === "recording" || status === "paused") && (
          <ControlButton
            variant="icon"
            tooltip={status === "recording" ? words.pause : words.stop}
            onClick={
              status === "recording"
                ? recorder.pauseRecording
                : recorder.stopRecording
            }
          >
            {status === "recording" ? (
              <PauseIcon size={iconSize.md} />
            ) : (
              <StopIcon size={iconSize.md} />
            )}
          </ControlButton>
        )}
        {!open && status !== "idle" && (
          <ControlButton
            variant="icon"
            tooltip={
              status === "transcribing" ? words.cancelAnalysis : words.cancel
            }
            onClick={recorder.cancel}
          >
            <CancelIcon size={iconSize.md} />
          </ControlButton>
        )}
        <ControlButton
          variant="icon"
          tooltip={open ? words.collapse : words.expand}
          aria-expanded={open}
          onClick={() => onOpenChange(!open)}
        >
          {open ? (
            <CollapseIcon size={iconSize.md} />
          ) : (
            <DisclosureIcon size={iconSize.md} />
          )}
        </ControlButton>
      </ControlGroup>
      {open && (
        <div
          ref={floating}
          popover="manual"
          role="dialog"
          aria-label={words.expand}
          className={`material-frost motion-enter ${s.floating}`}
        >
          <RecorderPanel recorder={recorder} words={words} extra={extra} />
        </div>
      )}
    </div>
  );
}
