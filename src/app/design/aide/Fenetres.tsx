// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import Chip from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import QuotedText from "@/components/ui/QuotedText";
import Slider from "@/components/ui/Slider";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import Toggle from "@/components/ui/Toggle";
import TooltipButton from "@/components/ui/TooltipButton";
import DepthControl from "@/components/tutor/DepthControl";
import LevelControl from "@/components/tutor/LevelControl";
import type { TutorDepth } from "@/lib/tutor/prompt";
import { openProblemReport } from "@/components/ui/ProblemReport";
import { useLearnerProfile } from "@/components/shelf/ProfilePanel";
import { openCreator } from "@/components/create/events";
import { AddIcon, ClearListIcon, CorrectIcon, DisclosureIcon, DismissIcon, EditIcon, GoIcon, HistoryIcon, ImageIcon, LockedIcon, TranscriptIcon, LessonIcon, MilestoneIcon, MoreIcon, MoveUpIcon, NextIcon, NoticeIcon, OptionsIcon, PictureIcon, PlannerIcon, ProfileIcon, RefreshIcon, RunNextIcon, SettingsIcon, StreakIcon, UndoIcon, WarningIcon, iconSize } from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import type { ServerNotice } from "@/lib/notifications";
import { endedAgo } from "@/lib/job-list";
import type { JobSubject } from "@/lib/job-subject";
import { skillColors, skills, type SkillId } from "@/lib/skill-appearance";
import { ART, BACKDROPS, COLLECTIONS, type ArtId, type Rule } from "./Portraits";
import { LONG, clock, type Player as PlayerState, type Sound } from "./Son";
import { DAY, MenuChoice, RowChoice, Said, Write, busyJobs, colour, openable, tint, useJobs, useStreak, waysOut, type Shown, type X } from "./partage";
import { SoundIcon } from "@/components/ui/SoundIcon";
import r from "./rangee.module.css";
import v from "./fenetres.module.css";

/* The windows the row opens, as chosen on 23 Dec 2026. They are the same whatever the row's style. */

/* ------------------------------------------------------------------ the tutor */

const QUESTIONS: Record<string, { fr: string; en: string }[]> = {
  grammar: [{ fr: "Quand utilise-t-on « il faut que » ?", en: "When do we use « il faut que »?" }, { fr: "Imparfait ou passé composé ?", en: "Imparfait or passé composé?" }, { fr: "Un exercice sur les pronoms", en: "An exercise on pronouns" }],
  vocabulary: [{ fr: "La différence entre « an » et « année »", en: "The difference between « an » and « année »" }, { fr: "Cinq mots pour parler du travail", en: "Five words to talk about work" }, { fr: "Un synonyme de « très »", en: "A synonym for « très »" }],
  speaking: [{ fr: "Je suis au café, parlez-moi", en: "I’m at a café, talk to me" }, { fr: "Comment ouvrir une conversation ?", en: "How do I open a conversation?" }, { fr: "Préparer l’oral du TCF", en: "Prepare for the TCF speaking test" }],
  writing: [{ fr: "Corrige ma phrase sans donner la réponse", en: "Correct my sentence without giving the answer" }, { fr: "Un plan pour une lettre formelle", en: "An outline for a formal letter" }, { fr: "Des connecteurs pour nuancer", en: "Connectors to add nuance" }],
  reading: [{ fr: "Résume cet article avec moi", en: "Sum up this article with me" }, { fr: "Comment trouver l’idée principale ?", en: "How do I find the main idea?" }, { fr: "Un texte court à mon niveau", en: "A short text at my level" }],
  listening: [{ fr: "Pourquoi je n’entends pas le « ne » ?", en: "Why can’t I hear the « ne »?" }, { fr: "Les liaisons les plus fréquentes", en: "The most common liaisons" }, { fr: "Comprendre un accent québécois", en: "Understand a Quebec accent" }],
};
const SIX: SkillId[] = ["speaking", "grammar", "vocabulary", "writing", "listening", "reading"];

/**
 * A conversation from the first second: the tutor speaks first. You answer with a press, in your own
 * words, or pick a skill and it asks what you would like to know about it.
 */
export function AiChat({ turns, view, ask, go, x }: Shown) {
  const [skill, setSkill] = useState<SkillId | null>(null);
  const [level, setLevel] = useState("B1");
  const [frenchOnly, setFrenchOnly] = useState(false);
  const [depth, setDepth] = useState<TutorDepth>("normal");
  const [sees, setSees] = useState(true);
  const [picture, setPicture] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const answers = skill ? QUESTIONS[skill].map((question) => x(question.fr, question.en)) : [x("Oui, on y va", "Yes, let’s go"), x("Plutôt parler un peu", "I’d rather talk"), x("J’ai une phrase à corriger", "I have a sentence to correct")];
  return (
    <>
      <div className={v.thread}>
        <div className={v.bubble} key={skill ?? "hello"}>
          {skill ? (
            <QuotedText text={x(`${skills[skill].shortLabel} : qu’est-ce que vous aimeriez savoir ?`, `${skills[skill].shortLabel}: what would you like to know?`)} />
          ) : (
            <>
              <b>{x("Bonjour !", "Hello!")}</b>
              <QuotedText text={x(" Hier, « il faut que » vous a résisté. On le reprend ensemble ?", " Yesterday « il faut que » gave you trouble. Shall we take it again together?")} />
            </>
          )}
        </div>
        {view === "talk" ? (
          <Said turns={turns} x={x} />
        ) : (
          <div className={v.replies} key={`${skill}-replies`} style={skill ? tint(skillColors[skill]) : undefined}>
            {answers.map((answer) => (
              <SurfaceButton key={answer} onClick={() => ask(answer)}>
                <QuotedText text={answer} />
              </SurfaceButton>
            ))}
          </div>
        )}
      </div>
      {view !== "talk" && (
        <ul className={v.subjects} aria-label={x("Parler d’une compétence", "Talk about a skill")}>
          {SIX.map((id) => {
            const Icon = skillIcons[id];
            return (
              <li key={id} style={tint(skillColors[id])}>
                <SurfaceButton aria-pressed={skill === id} onClick={() => setSkill(skill === id ? null : id)}>
                  <Icon size={iconSize.md} aria-hidden="true" />
                  {skills[id].shortLabel}
                </SurfaceButton>
              </li>
            );
          })}
        </ul>
      )}
      <Write label={x("Votre message", "Your message")} ask={ask} x={x} />
      <div className={v.tools}>
        <ControlButton variant="icon" size="row" tooltip={x("Joindre une image", "Attach a picture")} aria-label={x("Joindre une image", "Attach a picture")} onClick={() => file.current?.click()}>
          <PictureIcon size={iconSize.md} aria-hidden="true" />
        </ControlButton>
        <input ref={file} type="file" accept="image/*" hidden onChange={(event) => setPicture(event.target.files?.[0]?.name ?? null)} />
        <LevelControl level={level} onLevel={setLevel} frenchOnly={frenchOnly} onFrenchOnly={setFrenchOnly} compact />
        <DepthControl depth={depth} onDepth={setDepth} />
        {picture && (
          <Chip selected onClick={() => setPicture(null)} aria-label={`${x("Retirer", "Remove")} ${picture}`}>
            {picture.slice(0, 18)} ×
          </Chip>
        )}
        <Chip selected={sees} onClick={() => setSees(!sees)}>
          {sees ? x("Il voit cette page", "It sees this page") : x("Il ne voit pas la page", "It doesn’t see the page")}
        </Chip>
      </div>
      <div className={r.foot}>
        <ControlButton size="row" icon={<HistoryIcon size={iconSize.md} aria-hidden="true" />} onClick={() => go("talks")}>
          {x("Conversations", "Conversations")}
        </ControlButton>
        {view === "talk" && (
          <ControlButton size="row" icon={<AddIcon size={iconSize.md} aria-hidden="true" />} onClick={() => go("main")}>
            {x("Nouvelle", "New")}
          </ControlButton>
        )}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ preparations */

/** A group's title, how many it holds, and the button that empties it, in plain sight. */
function Titled({ name, count, clear, x }: { name: string; count: number; clear: () => void; x: X }) {
  return (
    <div className={v.titled}>
      <h3>
        {name} <span>{count}</span>
      </h3>
      <ControlButton variant="quiet" icon={<ClearListIcon size={iconSize.md} aria-hidden="true" />} aria-label={`${x("Vider", "Clear")} : ${name}`} onClick={clear}>
        {x("Vider", "Clear")}
      </ControlButton>
    </div>
  );
}

/** What a line is about, as its skill's icon in its colour. */
function Mark({ subject }: { subject?: JobSubject }) {
  const Icon = subject && subject in skillIcons ? skillIcons[subject as SkillId] : LessonIcon;
  return (
    <i className={v.mark} style={subject ? tint(subject in skillColors ? skillColors[subject as SkillId] : "var(--tint-flag-a)") : undefined}>
      <Icon size={iconSize.md} aria-hidden="true" />
    </i>
  );
}

/** What is being made, on one line; what waits behind it, folded; then a dense list of what is ready, as long as it needs to be. */
export function Making({ work, setWork, go, many, x }: Shown) {
  const { jobs, now } = useJobs();
  const [waiting, setWaiting] = useState(false);
  // Clearing tidies the list alone: the activities stay where they are, and one press brings the lines back.
  const [cleared, setCleared] = useState<string[]>([]);
  const ready = [...(many ? busyJobs(now) : []), ...openable(jobs, 60)].filter((job) => !cleared.includes(job.id));
  const today = ready.filter((job) => now - (job.endedAt ?? now) < 12 * 3_600_000);
  const before = ready.filter((job) => !today.includes(job));
  const [line, setLine] = useState(["Le conditionnel", "Au téléphone", "Mots de la ville", "Un avis sur un film"]);
  const queue = many && work !== "idle" ? line : [];
  const [details, setDetails] = useState(false);
  const steps = [x("Écrire", "Write"), x("Relire", "Read over"), x("Vérifier", "Check"), x("Voix", "Voice")];
  const more = x("Détails et actions", "Details and actions");
  return (
    <>
      <div className={v.now} style={tint(work === "failed" ? "var(--tint-flag-b)" : work === "idle" ? "var(--tint-flag-a)" : "var(--skill-listening)")}>
        {work === "idle" ? (
          <>
            <span>
              <b>{x("Rien en préparation", "Nothing in the making")}</b>
            </span>
            <ControlButton variant="primary" size="row" icon={<AddIcon size={iconSize.md} aria-hidden="true" />} onClick={() => openCreator("activity")}>
              {x("Créer", "Create")}
            </ControlButton>
          </>
        ) : (
          <>
            <span>
              <b>À la gare</b>
              <small>{{ working: x("Vérification · 3 sur 4", "Checking · 3 of 4"), paused: x("En pause", "Paused"), failed: x("Votre IA n’a pas répondu", "Your AI didn’t answer") }[work]}</small>
            </span>
            <TooltipButton tooltip={work === "working" ? "Pause" : work === "failed" ? x("Réessayer", "Try again") : x("Reprendre", "Resume")} aria-label={work === "working" ? "Pause" : work === "failed" ? x("Réessayer", "Try again") : x("Reprendre", "Resume")} onClick={() => setWork(work === "working" ? "paused" : "working")}>
              {work === "failed" ? <RefreshIcon size={iconSize.md} aria-hidden="true" /> : <SoundIcon shape={work === "working" ? "pause" : "play"} />}
            </TooltipButton>
            <TooltipButton tooltip={x("Arrêter", "Stop")} aria-label={x("Arrêter", "Stop")} onClick={() => setWork("idle")}>
              <SoundIcon shape="stop" />
            </TooltipButton>
            <TooltipButton tooltip={more} aria-label={more} aria-expanded={details} onClick={() => setDetails(!details)}>
              <MoreIcon size={iconSize.md} aria-hidden="true" />
            </TooltipButton>
            <ol aria-label={x("Étapes", "Steps")}>
              {steps.map((name, step) => (
                <li key={name} aria-label={name} data-done={step < 2 || undefined} data-now={(work === "working" && step === 2) || undefined} />
              ))}
            </ol>
            {details && (
              <div className={v.details}>
                <p>{steps.map((name, step) => `${step < 2 ? "✓ " : ""}${name}`).join(" · ")}</p>
                <ul>
                  {[
                    { name: work === "paused" ? x("Tout reprendre", "Resume all") : x("Tout mettre en pause", "Pause all"), go: { onClick: () => setWork(work === "paused" ? "working" : "paused") } },
                    { name: x("Tout arrêter", "Stop all"), go: { onClick: () => { setLine([]); setWork("idle"); } } },
                    { name: x("Pourquoi ce temps ?", "Why this long?"), go: { href: "/aide/pendant-une-preparation" } },
                    { name: x("Signaler un problème", "Report a problem"), go: { onClick: () => openProblemReport() } },
                  ].map(({ name, go: to }) => (
                    <li key={name}>
                      <SurfaceButton {...(to as { onClick?: () => void })}>{name}</SurfaceButton>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
      {queue.length > 0 && (
        <div className={v.behind}>
          <SurfaceButton aria-expanded={waiting} onClick={() => setWaiting(!waiting)}>
            {x(`${queue.length} attendent leur tour`, `${queue.length} waiting their turn`)}
            <DisclosureIcon size={iconSize.md} aria-hidden="true" />
          </SurfaceButton>
          {waiting && (
            <ol>
              {queue.map((title, index) => {
                const next = x("Lancer ensuite", "Make this next");
                const up = x("Monter d’une place", "Move up one");
                const out = x("Retirer", "Remove");
                return (
                  <li key={title}>
                    <span>{title}</span>
                    <TooltipButton tooltip={next} aria-label={`${next} : ${title}`} disabled={!index} onClick={() => setLine([title, ...queue.filter((one) => one !== title)])}>
                      <RunNextIcon size={iconSize.md} aria-hidden="true" />
                    </TooltipButton>
                    <TooltipButton tooltip={up} aria-label={`${up} : ${title}`} disabled={!index} onClick={() => setLine(queue.map((one, at) => (at === index - 1 ? title : at === index ? queue[index - 1] : one)))}>
                      <MoveUpIcon size={iconSize.md} aria-hidden="true" />
                    </TooltipButton>
                    <TooltipButton tooltip={out} aria-label={`${out} : ${title}`} onClick={() => setLine(queue.filter((one) => one !== title))}>
                      <DismissIcon size={iconSize.md} aria-hidden="true" />
                    </TooltipButton>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
      {[
        { name: x("Prêtes aujourd’hui", "Ready today"), list: today },
        { name: x("Plus tôt", "Earlier"), list: before },
      ].map(({ name, list }) =>
        list.length ? (
          <section key={name} className={v.group}>
            <Titled name={name} count={list.length} clear={() => setCleared([...cleared, ...list.map((job) => job.id)])} x={x} />
            <ul className={v.dense}>
              {list.map((job) => (
                <li key={job.id} style={tint(colour(job))}>
                  <SurfaceButton href={job.href ?? "/"}>
                    <Mark subject={job.subject} />
                    <b>{job.title}</b>
                    <small>{endedAgo(job, now)}</small>
                  </SurfaceButton>
                  <TooltipButton tooltip={x("Retirer de la liste", "Take off the list")} aria-label={`${x("Retirer de la liste", "Take off the list")} : ${job.title}`} onClick={() => setCleared([...cleared, job.id])}>
                    <DismissIcon size={iconSize.md} aria-hidden="true" />
                  </TooltipButton>
                </li>
              ))}
            </ul>
          </section>
        ) : null,
      )}
      {cleared.length > 0 && (
        <div className={v.undo} role="status">
          {x("Liste vidée. Vos activités sont toujours dans Activités.", "List cleared. Your activities are still in Activities.")}
          <ControlButton variant="quiet" icon={<UndoIcon size={iconSize.md} aria-hidden="true" />} onClick={() => setCleared([])}>
            {x("Annuler", "Undo")}
          </ControlButton>
        </div>
      )}
      <div className={v.stay}>
        <ControlButton size="row" icon={<HistoryIcon size={iconSize.md} aria-hidden="true" />} onClick={() => go("history")}>
          {x("Historique", "History")}
        </ControlButton>
        <ControlButton variant="icon" size="row" tooltip={x("Régler cette liste", "Set this list")} aria-label={x("Régler cette liste", "Set this list")} onClick={() => go("settings")}>
          <SettingsIcon size={iconSize.md} aria-hidden="true" />
        </ControlButton>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ notifications */

type Side = "all" | "todo" | "good";
const sideOf = (notice: ServerNotice): Side => (notice.kind in DAY || notice.kind === "failed" ? "todo" : "good");

/** One line of the inbox: its place to go, and its tick to put it away. */
function Notice({ notice, away, x }: { notice: ServerNotice; away: () => void; x: X }) {
  const kind = DAY[notice.kind as keyof typeof DAY];
  const Icon = kind?.Icon ?? (notice.kind === "failed" ? WarningIcon : MilestoneIcon);
  return (
    <li style={tint(kind?.tone ?? (notice.kind === "ready" ? "var(--tint-flag-a)" : "var(--tint-flag-b)"))}>
      <SurfaceButton href={notice.href ?? "/"}>
        {notice.subject ? <Mark subject={notice.subject} /> : <i><Icon size={iconSize.md} aria-hidden="true" /></i>}
        <span>
          <b>{notice.title}</b>
          <small>
            <QuotedText text={notice.line} />
          </small>
        </span>
      </SurfaceButton>
      {notice.kind === "failed" && (
        <TooltipButton tooltip={x("Réessayer", "Try again")} aria-label={`${x("Réessayer", "Try again")} : ${notice.title}`} onClick={away}>
          <RefreshIcon size={iconSize.md} aria-hidden="true" />
        </TooltipButton>
      )}
      <TooltipButton tooltip={x("Ranger", "Put away")} aria-label={`${x("Ranger", "Put away")} : ${notice.title}`} onClick={away}>
        <CorrectIcon size={iconSize.md} aria-hidden="true" />
      </TooltipButton>
    </li>
  );
}

/** From this many of one kind, they are one line that opens. */
const TOGETHER = 3;

/** An inbox that stays short: what asks for you first, and many of the same kind folded into one line with its count. */
export function Inbox({ notices, setNotices, x }: Shown) {
  const [side, setSide] = useState<Side>("all");
  const [open, setOpen] = useState<string | null>(null);
  const [gone, setGone] = useState<string[]>([]);
  if (!notices) return null;
  const left = notices.filter((notice) => !gone.includes(notice.id));
  const away = (ids: string[]) => {
    setGone([...gone, ...ids]);
    setNotices(notices.filter((notice) => !ids.includes(notice.id) && !gone.includes(notice.id)));
  };
  const count = (of: Side) => left.filter((notice) => of === "all" || sideOf(notice) === of).length;
  const names: Partial<Record<ServerNotice["kind"], string>> = { ready: x("activités prêtes", "activities ready"), failed: x("préparations arrêtées", "jobs that stopped"), milestone: x("réussites", "achievements") };
  const kinds = [...new Set(left.map((notice) => notice.kind))].sort((a, b) => Number(a === "ready" || a === "milestone") - Number(b === "ready" || b === "milestone"));
  const groups = (["todo", "good"] as const)
    .filter((of) => side === "all" || side === of)
    .map((of) => ({ of, name: of === "todo" ? x("À faire", "To do") : x("Du neuf", "New"), kinds: kinds.map((kind) => left.filter((notice) => notice.kind === kind && sideOf(notice) === of)).filter((list) => list.length) }))
    .filter((group) => group.kinds.length);
  return (
    <>
      <Tabs<Side>
        size="row"
        label={x("Lesquelles", "Which ones")}
        value={side}
        onChange={setSide}
        items={[
          { id: "all", label: `${x("Tout", "All")} ${count("all") || ""}`, icon: <NoticeIcon size={iconSize.md} aria-hidden="true" /> },
          { id: "todo", label: `${x("À faire", "To do")} ${count("todo") || ""}`, icon: <PlannerIcon size={iconSize.md} aria-hidden="true" /> },
          { id: "good", label: `${x("Du neuf", "New")} ${count("good") || ""}`, icon: <MilestoneIcon size={iconSize.md} aria-hidden="true" /> },
        ]}
      />
      {!groups.length && (
        <div className={r.calm}>
          <p>{x("Tout est vu. Bonne journée !", "All seen. Have a good day!")}</p>
        </div>
      )}
      {groups.map(({ of, name, kinds: lists }) => (
        <section key={of} className={v.group}>
          <Titled name={name} count={lists.flat().length} clear={() => away(lists.flat().map((notice) => notice.id))} x={x} />
          <ul className={v.inbox}>
            {lists.map((list) => {
              const kind = list[0].kind;
              if (list.length < TOGETHER || !names[kind]) return list.map((notice) => <Notice key={notice.id} notice={notice} away={() => away([notice.id])} x={x} />);
              const unfolded = open === kind;
              return (
                <li key={kind} data-group style={tint(kind === "ready" ? "var(--tint-flag-a)" : "var(--tint-flag-b)")}>
                  <SurfaceButton aria-expanded={unfolded} onClick={() => setOpen(unfolded ? null : kind)}>
                    <strong>{list.length}</strong>
                    <span>
                      <b>{names[kind]}</b>
                      <small>{list.slice(0, 3).map((notice) => notice.title.replace(/^.* : /, "")).join(", ")}…</small>
                    </span>
                    <DisclosureIcon size={iconSize.md} aria-hidden="true" />
                  </SurfaceButton>
                  <TooltipButton tooltip={x("Tout ranger", "Put all away")} aria-label={`${x("Tout ranger", "Put all away")} : ${names[kind]}`} onClick={() => away(list.map((notice) => notice.id))}>
                    <CorrectIcon size={iconSize.md} aria-hidden="true" />
                  </TooltipButton>
                  {unfolded && (
                    <ul>
                      {list.map((notice) => (
                        <Notice key={notice.id} notice={notice} away={() => away([notice.id])} x={x} />
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ messages */

/** The place as it will be, still in outline: you see what is coming without anyone invented. */
export function Outline({ x }: Shown) {
  return (
    <>
      <ul className={v.ghosts} aria-hidden="true">
        {["var(--skill-speaking)", "var(--tint-flag-a)", "var(--skill-reading)"].map((tone, index) => (
          <li key={tone} style={tint(tone)}>
            <i />
            <span>
              <b style={{ width: `${46 - index * 8}%` }} />
              <em style={{ width: `${88 - index * 14}%` }} />
            </span>
          </li>
        ))}
      </ul>
      <div className={v.caption}>
        <b>{x("Vos conversations seront ici", "Your conversations will be here")}</b>
        <p>{x("Bientôt : écrire à d’autres apprenants et à des enseignants, en français.", "Soon: write to other learners and to teachers, in French.")}</p>
      </div>
    </>
  );
}


/* ------------------------------------------------------------------ you */

/** The picture of the learner: their own, one from the collections, or a plain mark. */
function Face({ art }: { art: ArtId | null }) {
  const { saved } = useLearnerProfile();
  return (
    <span className={v.face}>
      {art ? (
        ART[art].draw
      ) : saved.picture ? (
        // A data address the learner chose: there's nothing for the image optimiser to do.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={saved.picture} alt="" />
      ) : (
        <ProfileIcon data-plain aria-hidden="true" />
      )}
    </span>
  );
}

function ThemeTabs({ look, setLook, x }: Pick<Shown, "look" | "setLook" | "x">) {
  return (
    <div className={v.pills} role="group" aria-label={x("Thème", "Theme")}>
      {(["light", "dark", "system"] as const).map((id) => (
        <Chip key={id} selected={look.theme === id} onClick={() => setLook({ ...look, theme: id })}>
          {{ light: x("Clair", "Light"), dark: x("Sombre", "Dark"), system: x("Système", "System") }[id]}
        </Chip>
      ))}
    </div>
  );
}

type Reached = { days: number; streak: number; hours: number };
const reached = (rule: Rule, progress: Reached | null) => rule.kind === "free" || (progress?.[rule.kind] ?? 0) >= rule.count;
/** Days studied, best run and hours listened, which open the pictures. */
function useReached() {
  const [progress, setProgress] = useState<Reached | null>(null);
  useEffect(() => {
    fetch("/api/settings/portraits", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then(setProgress)
      .catch(() => {});
  }, []);
  return progress;
}
const asked = (rule: Rule, x: X) => (rule.kind === "free" ? "" : rule.kind === "days" ? x(`${rule.count} jours d’étude`, `${rule.count} days studied`) : rule.kind === "hours" ? x(`${rule.count} h d’écoute`, `${rule.count} h of listening`) : x(`${rule.count} jours de suite`, `${rule.count} days in a row`));

/** The pictures and graphics to choose from, by collection. A locked one is face down and says what opens it. */
function Gallery({ art, setArt, backdrop, setBackdrop, go, x }: Shown) {
  const streak = useReached();
  const [use, setUse] = useState<"picture" | "backdrop">("picture");
  const chosen = use === "picture" ? art : backdrop;
  const choose = use === "picture" ? setArt : setBackdrop;
  return (
    <>
      <Tabs<"picture" | "backdrop">
        size="row"
        label={x("Pour quoi", "What for")}
        value={use}
        onChange={setUse}
        items={[
          { id: "picture", label: x("Votre image", "Your picture"), icon: <ProfileIcon size={iconSize.md} aria-hidden="true" /> },
          { id: "backdrop", label: x("Le décor", "The backdrop"), icon: <ImageIcon size={iconSize.md} aria-hidden="true" /> },
        ]}
      />
      {(use === "picture" ? COLLECTIONS : BACKDROPS).map((collection) => {
        const mine = collection.ids.filter((id) => reached(ART[id].rule, streak));
        return (
          <section key={collection.id} className={v.group}>
            <h3>
              {x(collection.fr, collection.en)}{" "}
              <span>
                {mine.length}/{collection.ids.length}
              </span>
            </h3>
            <ul className={v.gallery} data-use={use}>
              {collection.ids.map((id) => {
                const free = mine.includes(id);
                const name = x(ART[id].fr, ART[id].en);
                // Still to be earned: its place and its name, never the picture.
                return (
                  <li key={id}>
                    <SurfaceButton aria-pressed={chosen === id} disabled={!free} aria-label={free ? name : `${name}, ${asked(ART[id].rule, x)}`} onClick={() => choose(chosen === id ? null : id)}>
                      {free ? ART[id].draw : <LockedIcon aria-hidden="true" />}
                    </SurfaceButton>
                    <small>
                      {name}
                      {!free && <em>{asked(ART[id].rule, x)}</em>}
                    </small>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <div className={v.stay}>
        <ControlButton size="row" icon={<ImageIcon size={iconSize.md} aria-hidden="true" />}>
          {x("Ma photo", "My photo")}
        </ControlButton>
        {chosen && (
          <ControlButton size="row" icon={<DismissIcon size={iconSize.md} aria-hidden="true" />} onClick={() => choose(null)}>
            {use === "picture" ? x("Sans image", "No picture") : x("Sans décor", "No backdrop")}
          </ControlButton>
        )}
        <ControlButton variant="primary" size="row" icon={<CorrectIcon size={iconSize.md} aria-hidden="true" />} onClick={() => go("main")}>
          {x("Voilà", "Done")}
        </ControlButton>
      </div>
    </>
  );
}

/** Two sides: your week, which opens your streak, and the app's settings. */
export function Sides(shown: Shown) {
  const { onHelp, look, setLook, layout, setLayout, menu, setMenu, art, backdrop, view, go, x } = shown;
  const { saved } = useLearnerProfile();
  const streak = useStreak();
  const [name, setName] = useState<string | null>(null);
  const [side, setSide] = useState<"you" | "app">("you");
  const days = x("L M M J V S D", "M T W T F S S").split(" ");
  if (view === "picture") return <Gallery {...shown} />;
  const links = (list: ReturnType<typeof waysOut>) =>
    list.map(({ name, Icon, go: to }) => (
      <li key={name}>
        <SurfaceButton {...to}>
          <Icon size={iconSize.md} aria-hidden="true" />
          {name}
        </SurfaceButton>
      </li>
    ));
  return (
    <>
      <Tabs<"you" | "app">
        size="row"
        label={x("Quel côté", "Which side")}
        value={side}
        onChange={setSide}
        items={[
          { id: "you", label: x("Votre semaine", "Your week"), icon: <ProfileIcon size={iconSize.md} aria-hidden="true" /> },
          { id: "app", label: x("L’application", "The app"), icon: <OptionsIcon size={iconSize.md} aria-hidden="true" /> },
        ]}
      />
      {side === "you" ? (
        <div className={v.side} key="you">
          <div className={v.me} data-dressed={backdrop ? "" : undefined}>
            {backdrop && <span className={v.backdrop}>{ART[backdrop].draw}</span>}
            <SurfaceButton aria-label={x("Changer votre image", "Change your picture")} onClick={() => go("picture")}>
              <Face art={art} />
            </SurfaceButton>
            <div>
              <input className={r.name} value={name ?? saved.name} maxLength={60} autoComplete="off" placeholder={x("Votre nom", "Your name")} aria-label={x("Votre nom", "Your name")} onChange={(event) => setName(event.target.value)} />
              <SurfaceButton onClick={() => go("picture")}>
                <EditIcon size={iconSize.sm} aria-hidden="true" /> {x("Image et décor", "Picture and backdrop")}
              </SurfaceButton>
            </div>
          </div>
          <SurfaceButton className={v.week} href="/serie">
            <span>
              <strong>{streak?.currentStreak ?? 0}</strong> {x("jours de suite", "days in a row")}
              <em>
                <StreakIcon size={iconSize.md} aria-hidden="true" /> {x("Ma série", "My streak")} <NextIcon size={iconSize.sm} aria-hidden="true" />
              </em>
            </span>
            <span>
              {days.map((day, index) => (
                <span key={index} data-day={streak?.week?.[index]}>
                  <i>{streak?.week?.[index] === "done" && <CorrectIcon size={iconSize.sm} aria-hidden="true" />}</i>
                  {day}
                </span>
              ))}
            </span>
          </SurfaceButton>
          <ul className={`${r.links} ${r.two}`}>{links(waysOut(x, onHelp).slice(2))}</ul>
        </div>
      ) : (
        <div className={v.side} key="app">
          <h3>{x("L’allure", "The look")}</h3>
          <ThemeTabs look={look} setLook={setLook} x={x} />
          <h3>{x("Le menu", "The menu")}</h3>
          <MenuChoice menu={menu} setMenu={setMenu} x={x} />
          <h3>{x("La rangée du bas", "The bottom row")}</h3>
          <RowChoice layout={layout} setLayout={setLayout} x={x} />
          <Toggle layout="row" label={x("Sons", "Sounds")} checked={look.sounds} onChange={(event) => setLook({ ...look, sounds: event.target.checked })} />
          <ul className={`${r.links} ${r.two}`}>{links(waysOut(x, onHelp).slice(0, 2))}</ul>
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ the sound */

export type SoundProps = { sound: Sound; setSound: (sound: Sound) => void; player: PlayerState; x: X };
const SPEEDS = [0.75, 1, 1.25, 1.5];
const LINES = ["Bonjour, je voudrais un billet pour Lyon.", "Aller simple ou aller-retour ?", "Aller simple, s’il vous plaît.", "Le prochain train part à dix heures vingt.", "Parfait. C’est quelle voie ?", "Voie sept, au bout du quai."];

function Speed({ player, x }: { player: PlayerState; x: X }) {
  const label = x("Changer la vitesse", "Change the speed");
  return (
    <TooltipButton className={v.speed} tooltip={label} aria-label={label} onClick={() => player.setSpeed(SPEEDS[(SPEEDS.indexOf(player.speed) + 1) % SPEEDS.length])}>
      {String(player.speed).replace(".", x(",", "."))}×
    </TooltipButton>
  );
}

function Play({ sound, setSound, x, big = false }: Omit<SoundProps, "player"> & { big?: boolean }) {
  const label = sound === "recording" ? x("J’ai fini", "I’m done") : sound === "playing" ? "Pause" : x("Reprendre", "Resume");
  return (
    <TooltipButton className={v.play} data-big={big || undefined} tooltip={label} aria-label={label} onClick={() => setSound(sound === "recording" ? "off" : sound === "playing" ? "paused" : "playing")}>
      <SoundIcon shape={sound === "recording" ? "stop" : sound === "playing" ? "pause" : "play"} size={big ? iconSize.xl : iconSize.lg} />
    </TooltipButton>
  );
}

function Jump({ by, player, x }: { by: number; player: PlayerState; x: X }) {
  const label = by < 0 ? x("Reculer de 5 secondes", "Back 5 seconds") : x("Avancer de 5 secondes", "Forward 5 seconds");
  return (
    <TooltipButton className={v.jump} tooltip={label} aria-label={label} onClick={() => player.setTime(Math.min(LONG, Math.max(0, player.time + by)))}>
      <SoundIcon shape={by < 0 ? "back" : "forward"} size={iconSize.lg} />
    </TooltipButton>
  );
}


/** The small one: what you hear and which voice reads it, on two lines, so the page stays in view. The words are one press away. */
export function Player({ sound, setSound, player, x }: SoundProps) {
  const [words, setWords] = useState(false);
  const recording = sound === "recording";
  const at = Math.min(LINES.length - 1, Math.floor((player.time / LONG) * LINES.length));
  const follow = x("Suivre les mots", "Follow the words");
  const stop = x("Tout arrêter", "Stop it all");
  return (
    <div className={v.small} data-recording={recording || undefined}>
      <Play sound={sound} setSound={setSound} x={x} big />
      <div>
        <p>
          {recording ? (
            <b>{x("On vous écoute", "We’re listening")}</b>
          ) : (
            <SurfaceButton href="/listening" aria-label={x("Retourner à « À la gare »", "Back to « À la gare »")}>
              <b>À la gare</b> <GoIcon size={iconSize.sm} aria-hidden="true" />
            </SurfaceButton>
          )}
          <span>
            {clock(player.time)}
            {!recording && ` / ${clock(LONG)}`}
          </span>
        </p>
        <small data-voice>{recording ? x("Votre voix · Whisper", "Your voice · Whisper") : x("Voix Denise et Henri · Microsoft Edge", "Voices Denise and Henri · Microsoft Edge")}</small>
        {!recording && <Slider compact label={x("Position dans la lecture", "Place in the audio")} min={0} max={LONG} step={0.25} value={player.time} valueText={clock(player.time)} onChange={player.setTime} />}
      </div>
      {recording && (
        <div>
          <ControlButton size="row" icon={<DismissIcon size={iconSize.md} aria-hidden="true" />} onClick={() => setSound("off")}>
            {x("Abandonner", "Give up")}
          </ControlButton>
        </div>
      )}
      {!recording && (
        <div>
          <Jump by={-5} player={player} x={x} />
          <Jump by={5} player={player} x={x} />
          <Speed player={player} x={x} />
          <TooltipButton className={v.jump} tooltip={follow} aria-label={follow} aria-pressed={words} onClick={() => setWords(!words)}>
            <TranscriptIcon size={iconSize.md} aria-hidden="true" />
          </TooltipButton>
          <TooltipButton className={v.jump} tooltip={stop} aria-label={stop} onClick={() => setSound("off")}>
            <SoundIcon shape="stop" size={iconSize.md} />
          </TooltipButton>
        </div>
      )}
      {words && !recording && (
        <blockquote key={at} lang="fr">
          {LINES[at]}
        </blockquote>
      )}
    </div>
  );
}
