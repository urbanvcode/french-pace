"use client";

import { useState } from "react";
import { JobMark } from "@/components/ui/ActivityMarks";
import ControlButton from "@/components/ui/ControlButton";
import {
  ExpandIcon,
  iconSize,
  LaterIcon,
  NoticeIcon,
  PlanIcon,
  RecurringIcon,
  RestartIcon,
  ReviewNextIcon,
} from "@/components/ui/icons";
import SurfaceButton from "@/components/ui/SurfaceButton";
import type { Notice, NoticeKind } from "@/lib/notifications";
import { PanelHead } from "./ShelfPanels";
import s from "./ShelfButtons.module.css";

const icon = iconSize.sm;
/** The app's event for opening a word's result where it opens: in the job bar's own dialog. */
export const OPEN_JOB_RESULT = "frenchprep:open-job-result";

function KindMark({ kind }: { kind: NoticeKind }) {
  if (kind === "ready") return <JobMark state="done" />;
  if (kind === "failed") return <JobMark state="failed" />;
  const Icon = { plan: PlanIcon, missed: LaterIcon, review: RecurringIcon, mistakes: ReviewNextIcon, update: NoticeIcon }[kind];
  return (
    <span className={s.kindMark}>
      <Icon size={iconSize.md} />
    </span>
  );
}

function Words({ notice, isNew }: { notice: Notice; isNew: boolean }) {
  return (
    <>
      <KindMark kind={notice.kind} />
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
}: {
  notice: Notice;
  isNew: boolean;
  retry: (notice: Notice) => Promise<void>;
  onOpened: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [refused, setRefused] = useState(false);
  const attrs = { "data-notice": notice.kind };

  if (notice.kind === "failed")
    return (
      <li className={s.notice} {...attrs}>
        <span className={s.noticeStatic}>
          <Words notice={notice} isNew={isNew} />
        </span>
        <ControlButton
          size="row"
          icon={<RestartIcon size={icon} />}
          onClick={() => {
            setRefused(false);
            retry(notice).catch(() => setRefused(true));
          }}
        >
          Réessayer
        </ControlButton>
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
        <SurfaceButton className={s.noticeLink} aria-expanded={open} onClick={() => setOpen(!open)}>
          <Words notice={notice} isNew={isNew} />
          <ExpandIcon size={icon} className={s.quiet} />
        </SurfaceButton>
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
    </li>
  );
}

export default function NotificationsPanel({
  notices,
  wasNew,
  retry,
  onClose,
  onOpened,
}: {
  notices: Notice[];
  wasNew: string[];
  retry: (notice: Notice) => Promise<void>;
  onClose: () => void;
  onOpened: () => void;
}) {
  return (
    <>
      <PanelHead title="Notifications" onClose={onClose} />
      {notices.length ? (
        <ul className={s.notices}>
          {notices.map((notice) => (
            <Row
              key={notice.id}
              notice={notice}
              isNew={wasNew.includes(notice.id)}
              retry={retry}
              onOpened={onOpened}
            />
          ))}
        </ul>
      ) : (
        <p className={s.laterWords} data-notices-empty>
          Rien de nouveau pour l’instant.
        </p>
      )}
    </>
  );
}
