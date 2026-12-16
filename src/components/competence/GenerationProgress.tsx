// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { ReactNode } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import { PauseIcon, PlayIcon, StopIcon } from "@/components/ui/icons";
import { GeneratingState } from "@/components/ui/Progress";
import Surface from "@/components/ui/Surface";
import type { JobView } from "@/lib/generation/api/client";
import PartialState from "./PartialState";
import {
  currentStageIndex,
  isRunning,
  progressNote,
  stageParts,
  stageSteps,
} from "./shell-logic";
import { ReportFailureButton } from "@/components/ui/ProblemReport";

/** The part of the 4.4 job view this shows. `useGenerationJob().job` fits. */
export type ProgressJob = Pick<JobView, "status" | "stages"> &
  Partial<Pick<JobView, "id" | "title" | "error">>;

/**
 * One generation, from waiting to done, drawn from the job data the 4.4 API already returns:
 * its `status` and its `stages`. It keeps no second copy of progress.
 *
 * While the job runs it shows the steps in learner language. If the job fails or is stopped it
 * becomes a PartialState (what is ready, and a retry), so the learner never meets a bare error.
 */
export default function GenerationProgress({
  job,
  title,
  doneTitle = "C’est prêt",
  labels,
  onStop,
  onPause,
  onResume,
  onRetry,
  retrying = false,
  actions,
  children,
}: {
  job: ProgressJob;
  /** Heading while the job runs. Defaults to the job's own title. */
  title?: string;
  doneTitle?: string;
  /** Learner names for stage keys, over the shared defaults in shell-logic. */
  labels?: Record<string, string>;
  onStop?: () => void;
  onPause?: () => void;
  onResume?: () => void;
  onRetry?: () => void;
  retrying?: boolean;
  /** Shown once the job is complete, for example the button that opens the result. */
  actions?: ReactNode;
  /** What is ready so far, shown by the partial state if the job did not finish. */
  children?: ReactNode;
}) {
  const steps = stageSteps(job.stages, labels);
  const current = currentStageIndex(job.stages);

  if (job.status === "failed" || job.status === "stopped")
    return (
      <PartialState
        parts={stageParts(job.stages, labels)}
        title={job.status === "stopped" ? "Génération arrêtée" : undefined}
        note={
          job.status === "stopped"
            ? "Vous l’avez arrêtée. Ce qui était prêt est gardé."
            : job.error?.message
        }
        onRetry={onRetry}
        retrying={retrying}
        retryLabel={job.status === "stopped" ? "Relancer" : "Réessayer"}
        actions={
          job.status === "failed" ? (
            <>
              {actions}
              <ReportFailureButton
                jobId={job.id}
                where={`Generation: ${job.title ?? "untitled"}`}
                error={job.error?.message}
              />
            </>
          ) : (
            actions
          )
        }
      >
        {children}
      </PartialState>
    );

  const done = job.status === "completed";
  const paused = job.status === "paused" || job.status === "pausing";
  const running = isRunning(job.status);
  return (
    <Surface padding="roomy" className="motion-enter" data-generation-progress={job.status}>
      <GeneratingState
        title={done ? doneTitle : (title ?? job.title ?? "Préparation en cours")}
        steps={steps}
        // Waiting for its turn: nothing has started, so no step spins yet.
        current={
          job.status === "queued"
            ? -1
            : Math.min(current, Math.max(steps.length - 1, 0))
        }
        done={done}
        note={progressNote(job.status, current, steps.length)}
        actions={
          done ? (
            actions
          ) : running || paused ? (
            <>
              {paused && onResume && (
                <ControlButton
                  variant="primary"
                  size="comfortable"
                  icon={<PlayIcon size={16} />}
                  disabled={job.status === "pausing"}
                  onClick={onResume}
                >
                  Reprendre
                </ControlButton>
              )}
              {(onPause || onStop) && (
                <ControlGroup aria-label="Contrôles de la génération">
                  {onPause && !paused && (
                    <ControlButton
                      variant="icon"
                      tooltip="Mettre en pause"
                      onClick={onPause}
                    >
                      <PauseIcon size={16} />
                    </ControlButton>
                  )}
                  {onStop && (
                    <ControlButton
                      variant="icon"
                      tooltip="Arrêter"
                      onClick={onStop}
                    >
                      <StopIcon size={16} />
                    </ControlButton>
                  )}
                </ControlGroup>
              )}
            </>
          ) : undefined
        }
      />
    </Surface>
  );
}
