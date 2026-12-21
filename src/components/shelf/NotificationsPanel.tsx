// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { JobMark } from "@/components/ui/ActivityMarks";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import IconMark from "@/components/ui/IconMark";
import SubjectMark from "@/components/ui/SubjectMark";
import GroupedList, { DismissButton, ListViewTools } from "@/components/ui/GroupedList";
import {
  ClearListIcon,
  GoIcon,
  iconSize,
  LaterIcon,
  MoreIcon,
  NoticeIcon,
  PlanIcon,
  RecurringIcon,
  StreakIcon,
  ChartIcon,
  MilestoneIcon,
  RestartIcon,
  ReviewNextIcon,
} from "@/components/ui/icons";
import SurfaceButton from "@/components/ui/SurfaceButton";
import type { Notice, NoticeKind } from "@/lib/notifications";
import { usePanelPrefs } from "@/lib/panel-prefs";
import { groupRows, spanLabel, type GroupMode } from "@/lib/row-groups";
import { leaveThen, useGlide } from "@/lib/use-glide";
import { PanelHead } from "./ShelfPanels";
import s from "./ShelfButtons.module.css";
import { ReportFailureButton } from "@/components/ui/ProblemReport";

/** Each row's element id, so a dismissed row can leave and the others glide (lib/use-glide). */
const noticeRowId = (id: string) => `notice-row-${id}`;

const icon = iconSize.sm;
/** The app's event for opening a word's result where it opens: in the job bar's own dialog. */
export const OPEN_JOB_RESULT = "frenchprep:open-job-result";

/** What the day asks for in the flag's blue, what was missed or is worth a cheer in its red. */
const TINTS: Partial<Record<NoticeKind, string>> = {
  missed: "var(--tint-flag-b)",
  mistakes: "var(--tint-flag-b)",
  streak: "var(--tint-flag-b)",
  milestone: "var(--tint-flag-b)",
  review: "var(--skill-vocabulary)",
};

function KindMark({ kind, subject }: { kind: NoticeKind; subject?: Notice["subject"] }) {
  if (subject && (kind === "ready" || kind === "failed"))
    return <SubjectMark subject={subject} state={kind === "ready" ? "done" : "failed"} />;
  if (kind === "ready") return <JobMark state="done" />;
  if (kind === "failed") return <JobMark state="failed" />;
  const Icon = {
    plan: PlanIcon,
    missed: LaterIcon,
    review: RecurringIcon,
    mistakes: ReviewNextIcon,
    update: NoticeIcon,
    streak: StreakIcon,
    recap: ChartIcon,
    milestone: MilestoneIcon,
  }[kind];
  return (
    <IconMark size="large" tint={TINTS[kind] ?? "var(--tint-flag-a)"}>
      <Icon />
    </IconMark>
  );
}

function Words({ notice, isNew }: { notice: Notice; isNew: boolean }) {
  return (
    <>
      <KindMark kind={notice.kind} subject={notice.subject} />
      <span className={s.words}>
        <span className={s.wordsName}>{notice.title}</span>
        <span className={s.wordsLine}>{notice.line}</span>
      </span>
      {isNew && <span className={s.newDot} data-new aria-label="Nouveau" role="img" />}
    </>
  );
}

function Row({
  notice,
  isNew,
  retry,
  onOpened,
  onDismiss,
}: {
  notice: Notice;
  isNew: boolean;
  retry: (notice: Notice) => Promise<void>;
  onOpened: () => void;
  /** Off the bell only: the job stays in the generations' history. */
  onDismiss: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [refused, setRefused] = useState(false);
  const attrs = { id: noticeRowId(notice.id), "data-notice": notice.kind };
  const dismiss = <DismissButton label="Retirer la notification" onClick={onDismiss} />;

  if (notice.kind === "failed")
    return (
      <li className={s.notice} {...attrs}>
        <span className={s.noticeStatic}>
          <Words notice={notice} isNew={isNew} />
        </span>
        <ControlButton
          variant="icon"
          tooltip="Réessayer"
          aria-label={`Réessayer ${notice.title}`}
          onClick={() => {
            setRefused(false);
            retry(notice).catch(() => setRefused(true));
          }}
        >
          <RestartIcon size={icon} />
        </ControlButton>
        <ReportFailureButton
          jobId={notice.job?.id}
          where={`Generation: ${notice.title}`}
          error={notice.line}
        />
        {dismiss}
        {refused && (
          <span className={s.refused} role="alert">
            La reprise n’a pas pu démarrer. Réessayez depuis la file.
          </span>
        )}
      </li>
    );

  if (notice.details)
    return (
      <li className={s.noticeColumn} {...attrs}>
        <span className={s.notice}>
          <SurfaceButton className={s.noticeLink} aria-expanded={open} onClick={() => setOpen(!open)}>
            <Words notice={notice} isNew={isNew} />
            <MoreIcon size={icon} className={s.quiet} />
          </SurfaceButton>
          {dismiss}
        </span>
        {open && (
          <ul className={`${s.details} motion-enter`} data-notice-details>
            {notice.details.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
      </li>
    );

  const result = notice.job?.contextResult;
  if (result)
    return (
      <li className={s.notice} {...attrs}>
        <SurfaceButton
          className={s.noticeLink}
          onClick={() => {
            window.dispatchEvent(new CustomEvent(OPEN_JOB_RESULT, { detail: result }));
            onOpened();
          }}
        >
          <Words notice={notice} isNew={isNew} />
        </SurfaceButton>
        <ControlButton
          variant="icon"
          tooltip="Ouvrir"
          aria-label={`Ouvrir ${notice.title}`}
          onClick={() => {
            window.dispatchEvent(new CustomEvent(OPEN_JOB_RESULT, { detail: result }));
            onOpened();
          }}
        >
          <GoIcon size={icon} />
        </ControlButton>
        {dismiss}
      </li>
    );

  return (
    <li className={s.notice} {...attrs}>
      {notice.href ? (
        <SurfaceButton href={notice.href} className={s.noticeLink}>
          <Words notice={notice} isNew={isNew} />
        </SurfaceButton>
      ) : (
        <span className={s.noticeStatic}>
          <Words notice={notice} isNew={isNew} />
        </span>
      )}
      {notice.href && (
        <ControlLink href={notice.href} variant="icon" tooltip="Ouvrir" aria-label={`Ouvrir ${notice.title}`}>
          <GoIcon size={icon} />
        </ControlLink>
      )}
      {dismiss}
    </li>
  );
}

/** A group's words: what its notices are, and when. The count sits on the row. */
function groupHead(notices: Notice[], mode: GroupMode, span: { from: number; to: number }) {
  const first = notices[0];
  const when = spanLabel(span);
  if (mode === "kind")
    return {
      mark: <KindMark kind={first.kind} subject={first.subject} />,
      title: first.title,
      line: `${first.kind === "failed" ? "N’ont pas abouti" : "Prêtes"} · ${when}`,
    };
  const failed = notices.filter((notice) => notice.kind === "failed").length;
  return {
    mark: <KindMark kind={failed ? "failed" : "ready"} />,
    title: "Séance de travail",
    line: failed ? `${failed} sans résultat · ${when}` : `Toutes prêtes · ${when}`,
  };
}

export default function NotificationsPanel({
  notices,
  wasNew,
  retry,
  dismiss,
  onClose,
  onOpened,
}: {
  notices: Notice[];
  wasNew: string[];
  retry: (notice: Notice) => Promise<void>;
  /** Off the bell only: a job stays in the generations' history. */
  dismiss: (notices: Notice[]) => void;
  onClose: () => void;
  onOpened: () => void;
}) {
  const [{ grouping }] = usePanelPrefs();
  // Only jobs fold together: what the day asks for, and updates, each stay a row of their own.
  const groups = useMemo(
    () =>
      groupRows(notices, {
        mode: grouping,
        keyOf: (notice) => notice.id,
        kindOf: (notice) => `${notice.kind}:${notice.title}`,
        timeOf: (notice) => (notice.job ? notice.at : undefined),
      }),
    [notices, grouping],
  );
  // A dismissed row leaves (slide and fade) before it goes, and the rows below glide up.
  const list = useRef<HTMLDivElement>(null);
  const remember = useGlide(list, "li[id]", notices.map((notice) => notice.id).join());
  const leave = (gone: Notice[]) =>
    void leaveThen(
      gone.map((notice) => document.getElementById(noticeRowId(notice.id))),
      () => {
        remember();
        dismiss(gone);
      },
    );
  const row = (notice: Notice): ReactNode => (
    <Row
      key={notice.id}
      notice={notice}
      isNew={wasNew.includes(notice.id)}
      retry={retry}
      onOpened={onOpened}
      onDismiss={() => leave([notice])}
    />
  );
  return (
    <>
      <PanelHead title="Notifications" onClose={onClose} tools={<ListViewTools />} />
      {notices.length ? (
        <>
          <div ref={list} className={s.glide}>
          <GroupedList
            className={s.notices}
            aria-label="Notifications"
            groups={groups}
            renderRow={row}
            head={(group) => groupHead(group.items, grouping, group)}
            onDismissGroup={(group) => leave(group.items)}
            dismissLabel={(group) => `Retirer ces ${group.items.length} notifications`}
          />
          </div>
          <div className={s.foot}>
            <ControlButton size="row" icon={<ClearListIcon size={icon} />} onClick={() => leave(notices)}>
              Vider les notifications
            </ControlButton>
          </div>
        </>
      ) : (
        <p className={s.laterWords} data-notices-empty>
          Rien de nouveau pour l’instant.
        </p>
      )}
    </>
  );
}
