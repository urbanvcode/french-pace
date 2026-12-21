// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import SubjectMark from "@/components/ui/SubjectMark";
import { JobMark } from "@/components/ui/ActivityMarks";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import {
  CloseIcon,
  iconSize,
  OpenIcon,
  RestartIcon,
} from "@/components/ui/icons";
import {
  subscribeJobEvents,
  worthANotice,
  type JobEvent,
} from "@/lib/job-events";
import { jobReason } from "@/lib/job-list";
import { NOTICE_HANDLED, readyLine, type NoticeHandled } from "@/lib/notifications";
import { useLinkOpened } from "@/lib/use-link-opened";
import s from "./WordQueuePanel.module.css";

const icon = iconSize.sm;
/** Long enough to read and reach. What it said stays in the list. */
const SHOWN_MS = 10_000;

/** A popup has the learner's attention, and this would push it aside: the list still says it.
 * The open notifications panel says the same thing itself, so this would only repeat it. */
const popupOpen = () =>
  !!document.querySelector("dialog:modal, [aria-modal='true'], [data-shelf-panel='bell']");

/**
 * The small notice when a job ends. It reads the shared job events and knows nothing about the
 * panel beside it, which only tells it when it would repeat what's already on screen.
 */
export default function JobNotice({
  silent,
  kinds,
  onOpen,
  onRetry,
}: {
  /** The list is open, so it says this itself. */
  silent: boolean;
  /** The learner's settings: hidden, the list speaks only of what failed. */
  kinds: "all" | "failures" | "none";
  /** For a result that opens in place rather than at an address. */
  onOpen: (event: JobEvent) => void;
  onRetry: (event: JobEvent) => void;
}) {
  const [event, setEvent] = useState<JobEvent | null>(null);
  // Read when an event arrives: one kept while the list was open would show when it closes.
  const quiet = useRef(silent);
  quiet.current = silent;
  const allowed = useRef(kinds);
  allowed.current = kinds;
  useEffect(
    () =>
      subscribeJobEvents((next) => {
        if (
          allowed.current === "none" ||
          (allowed.current === "failures" && next.kind !== "failed")
        )
          return;
        if (worthANotice(next) && !quiet.current && !popupOpen())
          setEvent(next);
      }),
    [],
  );
  useEffect(() => {
    if (!event) return;
    const timer = window.setTimeout(() => setEvent(null), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [event]);
  useEffect(() => {
    if (silent) setEvent(null);
  }, [silent]);
  const place = useRef<HTMLDivElement>(null);
  const close = () => setEvent(null);
  /** Dealt with here, so the bell doesn't count it as new. Simply timing out isn't dealing with it. */
  const handled = (retried = false) => {
    if (event)
      window.dispatchEvent(
        new CustomEvent<NoticeHandled>(NOTICE_HANDLED, {
          detail: { id: event.id, kind: event.kind, retried },
        }),
      );
    close();
  };
  useLinkOpened(place, () => handled());
  if (!event || silent) return null;
  const failed = event.kind === "failed";
  return (
    <div
      ref={place}
      className={`${s.notice} material-frost motion-enter`}
      role="status"
      data-floating-piece
      data-job-notice={event.kind}
    >
      {event.subject ? (
        <SubjectMark subject={event.subject} state={failed ? "failed" : "done"} fresh={!failed} />
      ) : (
        <JobMark state={failed ? "failed" : "done"} fresh={!failed} />
      )}
      <span className={s.noticeText}>
        <span className={s.noticeTitle}>
          {failed ? `${event.title} n’a pas abouti` : event.title}
        </span>
        <span className={s.rowLine}>
          {failed
            ? jobReason(event.error ?? "")
            : readyLine(event)}
        </span>
      </span>
      <span className={s.noticeActions}>
        {failed ? (
          <ControlButton
            variant="primary"
            size="row"
            icon={<RestartIcon size={icon} />}
            onClick={() => {
              handled(true);
              onRetry(event);
            }}
          >
            Réessayer
          </ControlButton>
        ) : event.contextResult ? (
          <ControlButton
            variant="primary"
            size="row"
            icon={<OpenIcon size={icon} />}
            onClick={() => {
              handled();
              onOpen(event);
            }}
          >
            Ouvrir
          </ControlButton>
        ) : event.href ? (
          <ControlLink
            href={event.href}
            variant="primary"
            size="row"
            icon={<OpenIcon size={icon} />}
          >
            Ouvrir
          </ControlLink>
        ) : null}
        <ControlButton
          variant="icon"
          size="row"
          tooltip="Fermer la notification"
          onClick={() => handled()}
        >
          <CloseIcon size={icon} />
        </ControlButton>
      </span>
    </div>
  );
}
