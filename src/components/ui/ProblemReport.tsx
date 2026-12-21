// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useSavedText } from "@/lib/use-saved-text";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  issueBody,
  issueTitle,
  issueUrl,
  type ProblemFacts,
} from "@/lib/problem-report";
import ControlButton from "./ControlButton";
import Dialog from "./Dialog";
import TextArea from "./TextArea";
import { CopyIcon, ProblemReportIcon, SourceIcon, iconSize } from "./icons";
import s from "./ProblemReport.module.css";

const OPEN_EVENT = "frenchprep:report-problem";

/** Opens « Signaler un problème » from anywhere. `jobId` puts that failed generation first. */
export function openProblemReport(options: { jobId?: string } = {}) {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: options }));
}

/** Records a page error locally, so a later report can include it. Never throws. */
export function recordPageProblem(
  where: string,
  error: unknown,
  kind: "page" | "generation" = "page",
): Promise<void> {
  const message = error instanceof Error ? error.message : String(error);
  const details =
    error instanceof Error
      ? error.stack?.split("\n").slice(1, 6).join("\n")
      : undefined;
  return fetch("/api/problems", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      where: where.slice(0, 300),
      message: message.slice(0, 2000),
      details,
      kind,
    }),
  })
    .then(() => undefined)
    .catch(() => undefined);
}

/** A labelled button that opens the report. */
export function ProblemReportButton({
  jobId,
  variant = "quiet",
  size,
  label = "Report a problem",
}: {
  jobId?: string;
  variant?: "primary" | "secondary" | "quiet";
  size?: "default" | "comfortable" | "row";
  label?: string;
}) {
  return (
    <ControlButton
      variant={variant}
      size={size}
      icon={<ProblemReportIcon size={iconSize.md} />}
      onClick={() => openProblemReport({ jobId })}
    >
      {label}
    </ControlButton>
  );
}

/**
 * The round button beside a failed generation. It opens the report on that failure: the job when
 * the screen knows it, else the screen's own message, recorded first so the report includes it.
 */
export function ReportFailureButton({
  jobId,
  where,
  error,
  size,
}: {
  jobId?: string;
  /** Names the screen and the action, in English, for the maintainer: « Easy news: daily summary ». */
  where?: string;
  error?: unknown;
  size?: "default" | "row";
}) {
  return (
    <ControlButton
      variant="icon"
      size={size}
      tooltip="Report this problem on GitHub"
      data-report-failure={jobId ?? where ?? ""}
      onClick={async () => {
        if (!jobId && where) await recordPageProblem(where, error ?? "The generation failed.", "generation");
        openProblemReport({ jobId });
      }}
    >
      <ProblemReportIcon size={iconSize.md} />
    </ControlButton>
  );
}

/**
 * The one report window, mounted once in the layout. It gathers the facts locally, shows exactly
 * what would be shared, and opens a prefilled GitHub issue only when the learner chooses to.
 */
export default function ProblemReportHost() {
  const [open, setOpen] = useState(false);
  const [jobId, setJobId] = useState<string | undefined>();
  const [facts, setFacts] = useState<ProblemFacts | null>(null);
  const [failed, setFailed] = useState(false);
  const [note, setNote, forgetNote] = useSavedText("problem-report");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<{ jobId?: string }>).detail ?? {};
      setJobId(detail.jobId);
      setFacts(null);
      setFailed(false);
      setCopied(false);
      setOpen(true);
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    let live = true;
    fetch(`/api/problems${jobId ? `?job=${encodeURIComponent(jobId)}` : ""}`, {
      cache: "no-store",
    })
      .then((r) =>
        r.ok
          ? (r.json() as Promise<ProblemFacts>)
          : Promise.reject(new Error(String(r.status))),
      )
      .then((value) => live && setFacts(value))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [open, jobId]);

  const report = useMemo(() => {
    if (!facts) return null;
    const focus = facts.entries.find((e) => e.reported);
    const title = issueTitle(facts, focus);
    const body = issueBody(facts, note);
    const labels = facts.entries.some((e) => e.kind === "generation")
      ? ["bug", "ai-failure"]
      : ["bug"];
    return { title, body, ...issueUrl(title, body, labels) };
  }, [facts, note, jobId]);

  const copy = useCallback(async () => {
    if (!report) return;
    await navigator.clipboard
      .writeText(`${report.title}\n\n${report.body}`)
      .catch(() => {});
    setCopied(true);
  }, [report]);

  const openOnGitHub = useCallback(async () => {
    // Even when the facts could not be gathered, the learner can still describe it on GitHub.
    const target = report ?? issueUrl("Problem report", note, ["bug"]);
    if (report?.shortened) await copy();
    window.open(target.url, "_blank", "noopener,noreferrer");
    forgetNote();
  }, [report, note, copy, forgetNote]);

  return (
    <Dialog
      open={open}
      onClose={() => setOpen(false)}
      title="Report a problem"
      description="The report opens on GitHub, where you can read it before you send it."
      icon={<ProblemReportIcon size={iconSize.lg} />}
      size="wide"
      closeButton
      scrollBody
    >
      <div className={s.body}>
        <p className={s.intro}>
          It holds the version, the system and recent errors. Keys, email
          addresses, folders and your own texts are removed.
        </p>
        <TextArea
          label="What you were doing (optional)"
          rows={3}
          maxLength={1500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="For example: I was creating a B1 listening activity and the generation stopped."
        />
        <div>
          <span className={s.previewLabel}>The report</span>
          <pre className={s.preview} aria-live="polite">
            {failed
              ? "The details could not be gathered. You can still describe the problem on GitHub."
              : report
                ? `${report.title}\n\n${report.body}`
                : "Preparing the report…"}
          </pre>
        </div>
        <p className={s.note}>
          You need a (free) GitHub account. Nothing is sent until you submit it
          on GitHub.
          {report?.shortened
            ? " The report is long: it will be copied, for you to paste into the message."
            : ""}
        </p>
        <div className={s.actions}>
          <ControlButton
            variant="secondary"
            icon={<CopyIcon size={iconSize.md} />}
            onClick={() => void copy()}
            disabled={!report}
          >
            {copied ? "Copied" : "Copy the report"}
          </ControlButton>
          <ControlButton
            variant="primary"
            icon={<SourceIcon size={iconSize.md} />}
            onClick={() => void openOnGitHub()}
            disabled={!report && !failed}
          >
            Open on GitHub
          </ControlButton>
        </div>
      </div>
    </Dialog>
  );
}
