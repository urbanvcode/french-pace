// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import ControlButton from "@/components/ui/ControlButton";
import TextField from "@/components/ui/TextField";
import { subjectTint } from "@/components/ui/SubjectMark";
import { openProblemReport } from "@/components/ui/ProblemReport";
import TooltipButton from "@/components/ui/TooltipButton";
import { CopyIcon, CorrectIcon, GuideIcon, IdeaIcon, ListenIcon, NextIcon, NoteIcon, PlannerIcon, ProblemReportIcon, RevisionIcon, SaveIcon, SendIcon, SettingsIcon, SupportIcon, TrainTaskIcon, iconSize } from "@/components/ui/icons";
import { ideaUrl } from "@/lib/feature-request";
import { jobListItems, newestFirst, type JobListItem, type JobSnapshot } from "@/lib/job-list";
import { skills, type SkillId } from "@/lib/skill-appearance";
import { SUPPORT_URL } from "@/lib/support";
import type { ServerNotice } from "@/lib/notifications";
import type { MenuKind } from "./Menu";
import type { ArtId } from "./Portraits";
import appPackage from "../../../../package.json";
import r from "./rangee.module.css";

/* What the three rows share: the facts they show and the ways out. How each shows them is its own. */

export type Layout = "capsule" | "centre" | "bar";
export type Panel = "hub" | "sound" | "tutor" | "queue" | "bell" | "mail" | "user";
export type Work = "idle" | "working" | "paused" | "failed";
/** What a drawer shows: its first page, or one behind it. */
export type View = "picture" | "main" | "history" | "settings" | "talk" | "talks";
export type X = (fr: string, en: string) => string;
export const tint = (tone: string) => ({ "--tone": tone }) as CSSProperties;

export function Row({ tone, mark, name, line, end, href, onClick }: { tone: string; mark: ReactNode; name: ReactNode; line?: ReactNode; end?: ReactNode; href?: string; onClick?: () => void }) {
  const inside = (
    <>
      <i>{mark}</i>
      <span>
        <b>{name}</b>
        {line && <small>{line}</small>}
      </span>
      {end ?? <NextIcon size={iconSize.md} aria-hidden="true" />}
    </>
  );
  return (
    <li style={tint(tone)}>
      {href ? <SurfaceButton href={href}>{inside}</SurfaceButton> : <SurfaceButton onClick={onClick}>{inside}</SurfaceButton>}
    </li>
  );
}

export function useJobs() {
  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [now, setNow] = useState(0);
  useEffect(() => {
    fetch("/api/ai/queue", { cache: "no-store" })
      .then((response) => (response.ok ? (response.json() as Promise<JobSnapshot>) : null))
      .then((snapshot) => {
        setNow(Date.now());
        if (snapshot) setJobs(jobListItems(snapshot).filter((job) => job.status === "completed").sort(newestFirst));
      })
      .catch(() => {});
  }, []);
  return { jobs, now };
}
export const colour = (job: JobListItem) => (job.subject ? subjectTint(job.subject) : "var(--tint-flag-a)");
export const about = (job: JobListItem) => (job.subject && job.subject in skills ? `${skills[job.subject as SkillId].shortLabel} · ` : "");

export const DAY = { plan: { Icon: PlannerIcon, tone: "var(--tint-flag-a)" }, missed: { Icon: PlannerIcon, tone: "var(--tint-flag-b)" }, review: { Icon: RevisionIcon, tone: "var(--skill-vocabulary)" }, mistakes: { Icon: TrainTaskIcon, tone: "var(--tint-flag-b)" } };

export type Turn = { mine: boolean; text: string };
export const STARTERS = [
  { fr: "Explique-moi « il faut que » avec trois exemples", en: "Explain « il faut que » with three examples", tone: "var(--skill-grammar)", skill: "grammar" },
  { fr: "Fais-moi parler : je suis au café", en: "Get me talking: I’m at a café", tone: "var(--skill-speaking)", skill: "speaking" },
  { fr: "Corrige ma phrase, sans me donner la réponse", en: "Correct my sentence without giving the answer", tone: "var(--skill-writing)", skill: "writing" },
] as { fr: string; en: string; tone: string; skill: SkillId }[];


/** What a learner sets in « Vous ». In the sample it stays here. */
export type Look = { theme: "light" | "dark" | "system"; sounds: boolean };
export type LookProps = { look: Look; setLook: (look: Look) => void; layout: Layout; setLayout: (layout: Layout) => void; menu: MenuKind; setMenu: (menu: MenuKind) => void };

/** Every drawer's props, so the three rows can swap theirs. */
export type Shown = LookProps & { many: boolean; art: ArtId | null; setArt: (art: ArtId | null) => void; backdrop: ArtId | null; setBackdrop: (art: ArtId | null) => void; x: X; work: Work; setWork: (work: Work) => void; go: (view: View) => void; view: View; turns: Turn[]; ask: (text: string) => void; notices: ServerNotice[] | null; setNotices: (notices: ServerNotice[]) => void; onHelp: () => void };

export function useStreak() {
  const [streak, setStreak] = useState<{ currentStreak: number; longestStreak: number; totalDaysStudied: number; week?: string[] } | null>(null);
  useEffect(() => {
    fetch("/api/streak", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then(setStreak)
      .catch(() => {});
  }, []);
  return streak;
}

/** A job once per thing it opens. */
export const openable = (jobs: JobListItem[], most: number) => jobs.filter((job, index) => job.href && jobs.findIndex((one) => one.href === job.href) === index).slice(0, most);

export const waysOut = (x: X, onHelp: () => void) => [
  { name: x("Tous les réglages", "All settings"), Icon: SettingsIcon, go: { href: "/settings" } },
  { name: x("Sauvegarde", "Backup"), Icon: SaveIcon, go: { href: "/settings?tab=data" } },
  { name: x("Un problème ?", "A problem?"), Icon: ProblemReportIcon, go: { onClick: () => openProblemReport() } },
  { name: x("Une idée ?", "An idea?"), Icon: IdeaIcon, go: { href: ideaUrl(appPackage.version), target: "_blank", rel: "noreferrer" } },
  { name: x("Offrir un café", "Buy me a coffee"), Icon: SupportIcon, go: { href: SUPPORT_URL, target: "_blank", rel: "noreferrer" } },
  { name: x("Aide", "Help"), Icon: GuideIcon, go: { onClick: onHelp } },
];

/** The three rows, drawn small, to choose from. */
export function RowChoice({ layout, setLayout, x }: Pick<LookProps, "layout" | "setLayout"> & { x: X }) {
  const rows: { id: Layout; name: string }[] = [
    { id: "capsule", name: x("Capsule", "Capsule") },
    { id: "centre", name: x("Un bouton", "One button") },
    { id: "bar", name: x("Barre", "Bar") },
  ];
  return (
    <div className={r.looks} role="group" aria-label={x("La rangée du bas", "The bottom row")}>
      {rows.map(({ id, name }) => (
        <SurfaceButton key={id} aria-pressed={layout === id} data-row={id} onClick={() => setLayout(id)}>
          <span data-row-picture={id}>
            {(id === "capsule" ? [0, 1, 2, 3] : [0]).map((dot) => (
              <i key={dot} />
            ))}
          </span>
          <b>{name}</b>
        </SurfaceButton>
      ))}
    </div>
  );
}

/** The three menus, drawn small. */
export function MenuChoice({ menu, setMenu, x }: Pick<LookProps, "menu" | "setMenu"> & { x: X }) {
  const menus: { id: MenuKind; name: string }[] = [
    { id: "full", name: x("Complet", "Full") },
    { id: "rail", name: x("Rail", "Rail") },
    { id: "grid", name: x("Grille", "Grid") },
  ];
  return (
    <div className={r.looks} role="group" aria-label={x("Le menu", "The menu")}>
      {menus.map(({ id, name }) => (
        <SurfaceButton key={id} aria-pressed={menu === id} onClick={() => setMenu(id)}>
          <span data-menu-picture={id}>
            <i />
          </span>
          <b>{name}</b>
        </SurfaceButton>
      ))}
    </div>
  );
}

/** The field to write to the tutor in. */
export function Write({ label, ask, x }: { label: string; ask: (text: string) => void; x: X }) {
  const [text, setText] = useState("");
  return (
    <form
      className={r.write}
      onSubmit={(event) => {
        event.preventDefault();
        ask(text);
        setText("");
      }}
    >
      <TextField label={label} value={text} onChange={(event) => setText(event.target.value)} />
      <ControlButton type="submit" variant="icon" size="row" tooltip={x("Envoyer", "Send")} disabled={!text.trim()}>
        <SendIcon size={iconSize.md} aria-hidden="true" />
      </ControlButton>
    </form>
  );
}

/** What an answer lets you do: hear it, copy it, keep it as a note. */
function ReplyTools({ x }: { x: X }) {
  const [done, setDone] = useState<string>();
  const tools = [
    { id: "hear", name: x("Écouter la réponse", "Listen to the answer"), Icon: ListenIcon },
    { id: "copy", name: x("Copier la réponse", "Copy the answer"), Icon: CopyIcon },
    { id: "note", name: x("Garder en note", "Keep as a note"), Icon: NoteIcon },
  ];
  return (
    <span className={r.replyTools}>
      {tools.map(({ id, name, Icon }) => (
        <TooltipButton key={id} tooltip={name} aria-label={name} onClick={() => setDone(id)}>
          {done === id ? <CorrectIcon size={iconSize.sm} aria-hidden="true" /> : <Icon size={iconSize.sm} aria-hidden="true" />}
        </TooltipButton>
      ))}
    </span>
  );
}

/** What was said so far. */
export function Said({ turns, x }: { turns: Turn[]; x: X }) {
  const end = useRef<HTMLDivElement>(null);
  // The newest words in view, in the drawer alone: the page behind never moves.
  useEffect(() => {
    const box = end.current?.closest("[data-panel-view]");
    if (box) box.scrollTop = box.scrollHeight;
  }, [turns.length]);
  return (
    <>
      <ol className={r.talk}>
        {turns.map((turn, index) => (
          <li key={index} data-mine={turn.mine || undefined}>
            {turn.text}
            {!turn.mine && <ReplyTools x={x} />}
          </li>
        ))}
      </ol>
      <div ref={end} />
    </>
  );
}

/** The sample's busy day: what the inbox and the list must stay readable with. */
const TITLES = ["À la gare", "Louer un appartement", "Le subjonctif présent", "Au marché", "Une lettre formelle", "Les pronoms relatifs", "Chez le médecin", "Mots du travail", "Prendre rendez-vous", "Les connecteurs", "Un débat sur la ville", "Le passé composé"];
const SUBJECTS = ["listening", "speaking", "grammar", "vocabulary", "writing", "grammar", "speaking", "vocabulary", "listening", "writing", "speaking", "grammar"] as const;
export const busyJobs = (now: number): JobListItem[] => TITLES.map((title, index) => ({ id: `busy-${index}`, target: "generation", title, subject: SUBJECTS[index], status: "completed", href: `/flashcards?sample=${index}`, endedAt: now - (index * 47 + 6) * 60_000 }));
export const busy = (x: X): ServerNotice[] => [
  ...TITLES.map((title, index) => ({ id: `ready-${index}`, kind: "ready" as const, title, line: x("Activité prête", "Activity ready"), subject: SUBJECTS[index], href: "/flashcards" })),
  ...["Un débat radio", "Écrire un courriel", "Les accents"].map((title, index) => ({ id: `failed-${index}`, kind: "failed" as const, title, line: x("Votre IA n’a pas répondu", "Your AI didn’t answer"), href: "/flashcards" })),
  ...["Le kiosque", "La boussole", "Le phare", "La lavande"].map((title, index) => ({ id: `badge-${index}`, kind: "milestone" as const, title: `${x("Nouveau badge", "New badge")} : ${title}`, line: x("Étape 2", "Stage 2"), href: "/serie" })),
];
