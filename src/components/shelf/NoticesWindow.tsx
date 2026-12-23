// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState } from "react";
import { openProblemReport, recordPageProblem } from "@/components/ui/ProblemReport";
import QuotedText from "@/components/ui/QuotedText";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import TooltipButton from "@/components/ui/TooltipButton";
import { ChartIcon, CorrectIcon, DisclosureIcon, MilestoneIcon, NoticeIcon, PlannerIcon, ProblemReportIcon, RefreshIcon, RevisionIcon, StreakIcon, TrainTaskIcon, WarningIcon, iconSize } from "@/components/ui/icons";
import type { Notice, NoticeKind } from "@/lib/notifications";
import type { WordContextResult } from "@/lib/word-context-result";
import { Mark, Titled } from "./QueueWindow";
import { tint } from "./row-parts";
import v from "./Windows.module.css";

type Side = "all" | "todo" | "good";
const LOOKS: Record<NoticeKind, { Icon: typeof NoticeIcon; tone: string; side: Side }> = {
  plan: { Icon: PlannerIcon, tone: "var(--tint-flag-a)", side: "todo" },
  missed: { Icon: PlannerIcon, tone: "var(--tint-flag-b)", side: "todo" },
  review: { Icon: RevisionIcon, tone: "var(--skill-vocabulary)", side: "todo" },
  mistakes: { Icon: TrainTaskIcon, tone: "var(--tint-flag-b)", side: "todo" },
  failed: { Icon: WarningIcon, tone: "var(--tint-flag-b)", side: "todo" },
  ready: { Icon: CorrectIcon, tone: "var(--tint-flag-a)", side: "good" },
  update: { Icon: NoticeIcon, tone: "var(--tint-flag-a)", side: "good" },
  streak: { Icon: StreakIcon, tone: "var(--tint-flag-b)", side: "good" },
  recap: { Icon: ChartIcon, tone: "var(--tint-flag-a)", side: "good" },
  milestone: { Icon: MilestoneIcon, tone: "var(--tint-flag-b)", side: "good" },
};
/** From this many of one kind, they are one line that opens. */
const TOGETHER = 3;
const MANY: Partial<Record<NoticeKind, string>> = { ready: "préparations prêtes", failed: "préparations arrêtées", milestone: "réussites" };

/** The report opens on that failure: the job when it is known, else what the notice says. */
const report = ({ job, title, line }: Notice) => {
  if (job?.id) return openProblemReport({ jobId: job.id });
  void recordPageProblem(`Generation: ${title}`, line, "generation").then(() => openProblemReport());
};

type Acts = { isNew: (notice: Notice) => boolean; retry: (notice: Notice) => Promise<void>; away: (gone: Notice[]) => void; onOpen: (result: WordContextResult) => void };

/** One line: its place to go, what can be done about it, and its tick to put it away. */
function Line({ notice, isNew, retry, away, onOpen }: { notice: Notice } & Acts) {
  const { Icon, tone } = LOOKS[notice.kind];
  const [refused, setRefused] = useState(false);
  const [open, setOpen] = useState(false);
  const inside = (
    <>
      {notice.subject ? (
        <Mark subject={notice.subject} />
      ) : (
        <i>
          <Icon size={iconSize.md} aria-hidden="true" />
        </i>
      )}
      <span>
        <b>
          {notice.title}
          {isNew(notice) && <em data-new role="img" aria-label="Nouveau" />}
        </b>
        <small>
          <QuotedText text={notice.line} />
        </small>
      </span>
      {notice.details && <DisclosureIcon size={iconSize.md} aria-hidden="true" />}
    </>
  );
  const result = notice.job?.contextResult;
  return (
    <li data-notice={notice.kind} style={tint(tone)}>
      {notice.details ? (
        <SurfaceButton aria-expanded={open} onClick={() => setOpen(!open)}>
          {inside}
        </SurfaceButton>
      ) : result ? (
        <SurfaceButton onClick={() => onOpen(result)}>{inside}</SurfaceButton>
      ) : notice.href ? (
        <SurfaceButton href={notice.href}>{inside}</SurfaceButton>
      ) : (
        <div>{inside}</div>
      )}
      {notice.kind === "failed" && (
        <span className={v.acts}>
          <TooltipButton
            tooltip="Réessayer"
            aria-label={`Réessayer : ${notice.title}`}
            onClick={() => {
              setRefused(false);
              retry(notice).catch(() => setRefused(true));
            }}
          >
            <RefreshIcon size={iconSize.md} aria-hidden="true" />
          </TooltipButton>
          <TooltipButton tooltip="Signaler un problème" aria-label={`Signaler un problème : ${notice.title}`} onClick={() => report(notice)}>
            <ProblemReportIcon size={iconSize.md} aria-hidden="true" />
          </TooltipButton>
        </span>
      )}
      <TooltipButton tooltip="Ranger" aria-label={`Ranger : ${notice.title}`} onClick={() => away([notice])}>
        <CorrectIcon size={iconSize.md} aria-hidden="true" />
      </TooltipButton>
      {open && (
        <ul data-notice-details>
          {notice.details!.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      {refused && (
        <p className={v.reason} role="alert">
          La reprise n’a pas pu démarrer. Réessayez depuis les préparations.
        </p>
      )}
    </li>
  );
}

/** An inbox that stays short: what asks for you first, and many of the same kind folded into one line with its count. */
export default function NoticesWindow({ notices, ...acts }: { notices: Notice[] } & Acts) {
  const [side, setSide] = useState<Side>("all");
  const [open, setOpen] = useState<NoticeKind | null>(null);
  const on = (of: Side) => notices.filter((notice) => of === "all" || LOOKS[notice.kind].side === of);
  const groups = (["todo", "good"] as const).filter((of) => (side === "all" || side === of) && on(of).length);
  return (
    <>
      <Tabs<Side>
        size="row"
        label="Lesquelles"
        value={side}
        onChange={setSide}
        items={[
          { id: "all", label: `Tout ${on("all").length || ""}`, icon: <NoticeIcon size={iconSize.md} aria-hidden="true" /> },
          { id: "todo", label: `À faire ${on("todo").length || ""}`, icon: <PlannerIcon size={iconSize.md} aria-hidden="true" /> },
          { id: "good", label: `Du neuf ${on("good").length || ""}`, icon: <MilestoneIcon size={iconSize.md} aria-hidden="true" /> },
        ]}
      />
      {!groups.length && (
        <p className={v.calm} data-notices-empty>
          Tout est vu. Bonne journée !
        </p>
      )}
      {groups.map((of) => {
        const list = on(of);
        const kinds = [...new Set(list.map((notice) => notice.kind))];
        return (
          <section key={of} className={v.group}>
            <Titled name={of === "todo" ? "À faire" : "Du neuf"} count={list.length} onClear={() => acts.away(list)} />
            <ul className={v.inbox} aria-label={of === "todo" ? "À faire" : "Du neuf"}>
              {kinds.map((kind) => {
                const same = list.filter((notice) => notice.kind === kind);
                if (same.length < TOGETHER || !MANY[kind]) return same.map((notice) => <Line key={notice.id} notice={notice} {...acts} />);
                const unfolded = open === kind;
                return (
                  <li key={kind} data-group={kind} style={tint(LOOKS[kind].tone)}>
                    <SurfaceButton aria-expanded={unfolded} onClick={() => setOpen(unfolded ? null : kind)}>
                      <strong>{same.length}</strong>
                      <span>
                        <b>
                          {MANY[kind]}
                          {same.some(acts.isNew) && <em data-new role="img" aria-label="Nouveau" />}
                        </b>
                        <small>{same.slice(0, 3).map((notice) => notice.title.replace(/^.* : /, "")).join(", ")}…</small>
                      </span>
                      <DisclosureIcon size={iconSize.md} aria-hidden="true" />
                    </SurfaceButton>
                    <TooltipButton tooltip="Tout ranger" aria-label={`Tout ranger : ${MANY[kind]}`} onClick={() => acts.away(same)}>
                      <CorrectIcon size={iconSize.md} aria-hidden="true" />
                    </TooltipButton>
                    {unfolded && (
                      <ul>
                        {same.map((notice) => (
                          <Line key={notice.id} notice={notice} {...acts} />
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </>
  );
}
