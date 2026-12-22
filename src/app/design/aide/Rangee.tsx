// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Chip from "@/components/ui/Chip";
import QuotedText from "@/components/ui/QuotedText";
import SearchField from "@/components/ui/SearchField";
import Tabs from "@/components/ui/Tabs";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import ControlButton from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Toggle from "@/components/ui/Toggle";
import TooltipButton from "@/components/ui/TooltipButton";
import { Tiles } from "@/components/create/CreateFlow";
import { AddIcon, AllActivitiesIcon, ArchiveIcon, BackIcon, CardsIcon, ClearListIcon, CloseIcon, CollapseIcon, CorrectIcon, DeleteIcon, EditIcon, ExpandIcon, MessageTaskIcon, NoteIcon, NoticeIcon, ProfileIcon, TutorNavIcon, UnarchiveIcon, iconSize } from "@/components/ui/icons";
import type { HelpLang } from "@/lib/help-content";
import { endedAgo, type JobListItem } from "@/lib/job-list";
import type { ServerNotice } from "@/lib/notifications";
import { SoundMark, clock, useSound, type Sound } from "./Son";
import type { MenuKind } from "./Menu";
import { AiChat, Inbox, Making, Outline, Player, Sides } from "./Fenetres";
import { ART, type ArtId } from "./Portraits";
import { busy, Row, about, colour, tint, useJobs, type Layout, type Look, type Panel, type Shown, type Turn, type View, type Work, type X } from "./partage";
import { SoundIcon } from "@/components/ui/SoundIcon";
import r from "./rangee.module.css";

const PANELS: { id: Panel; fr: string; en: string; Icon: typeof NoticeIcon; tone: string }[] = [
  { id: "tutor", fr: "Tuteur", en: "Tutor", Icon: TutorNavIcon, tone: "var(--tint-flag-a)" },
  { id: "queue", fr: "Préparations", en: "In the making", Icon: CardsIcon, tone: "var(--tint-flag-b)" },
  { id: "bell", fr: "Notifications", en: "Notifications", Icon: NoticeIcon, tone: "var(--tint-flag-a)" },
  { id: "mail", fr: "Messages", en: "Messages", Icon: MessageTaskIcon, tone: "var(--tint-flag-b)" },
  { id: "user", fr: "Vous", en: "You", Icon: ProfileIcon, tone: "var(--tint-flag-a)" },
];
/** The two that come and go: the sound while there is some, and the centre of version 2. */
const EXTRA = {
  sound: { id: "sound", fr: "Le son", en: "Sound", tone: "var(--skill-listening)" },
  hub: { id: "hub", fr: "Tout", en: "Everything", tone: "var(--tint-flag-a)" },
} as const;
/** Everything made, newest first; the same thing made several times in a row is one line. */
function Made({ x }: { x: X }) {
  const { jobs, now } = useJobs();
  const [gone, setGone] = useState(false);
  const groups: { job: JobListItem; count: number }[] = [];
  for (const job of jobs) {
    const before = groups.at(-1);
    if (before && !job.href && before.job.title === job.title) before.count++;
    else groups.push({ job, count: 1 });
  }
  if (gone || !groups.length)
    return (
      <div className={r.calm}>
        <p>{x("L’historique est vide. Vos résultats, eux, restent.", "The history is empty. Your results stay.")}</p>
      </div>
    );
  return (
    <>
      <div className={r.foot}>
        <ControlButton size="row" icon={<ClearListIcon size={iconSize.md} aria-hidden="true" />} onClick={() => setGone(true)}>
          {x("Vider l’historique", "Clear the history")}
        </ControlButton>
      </div>
      <ul className={r.rows}>
        {groups.map(({ job, count }) => (
          <Row key={job.id} tone={colour(job)} mark={<CorrectIcon size={iconSize.lg} aria-hidden="true" />} name={job.title} line={`${about(job)}${endedAgo(job, now)}`} href={job.href} end={job.href ? undefined : count > 1 ? <em>× {count}</em> : <span />} />
        ))}
      </ul>
    </>
  );
}

/** When the list shows, when it empties, and how it tells you. */
function QueueRules({ x }: { x: X }) {
  const [show, setShow] = useState("job");
  const [cleanup, setCleanup] = useState("7d");
  return (
    <>
      <h3>{x("La montrer", "Show it")}</h3>
      <Tiles label={x("La montrer", "Show it")} items={[{ id: "job", name: x("Pendant un travail", "During a job") }, { id: "always", name: x("Toujours", "Always") }, { id: "hidden", name: x("Jamais", "Never"), hint: x("Sauf si un travail échoue", "Unless a job fails") }]} chosen={(id) => id === show} onPick={setShow} />
      <h3>{x("La vider", "Empty it")}</h3>
      <Tiles label={x("La vider", "Empty it")} items={[{ id: "1h", name: x("Après 1 heure", "After 1 hour") }, { id: "1d", name: x("Après 1 jour", "After 1 day") }, { id: "7d", name: x("Après 7 jours", "After 7 days") }, { id: "never", name: x("Jamais", "Never") }]} chosen={(id) => id === cleanup} onPick={setCleanup} />
      <Toggle layout="row" label={x("Refermer quand tout est terminé", "Close when everything is done")} />
      <Toggle layout="row" label={x("Me prévenir quand c’est prêt", "Tell me when it’s ready")} defaultChecked />
      <Toggle layout="row" label={x("L’indiquer dans le titre de l’onglet", "Show it in the tab’s title")} defaultChecked />
    </>
  );
}

type Talk = { id: string; title: string; updatedAt: string; messageCount: number; archived?: boolean };
/** The conversations kept: found, renamed, archived or deleted; and the notes kept from them. In the sample the real ones never change. */
function Talks({ go, setTurns, x }: { go: (view: View) => void; setTurns: (turns: Turn[]) => void; x: X }) {
  const [talks, setTalks] = useState<Talk[]>([]);
  const [notes, setNotes] = useState([{ id: "n1", text: x("« Il faut que » demande le subjonctif.", "« Il faut que » takes the subjunctive.") }]);
  const [tab, setTab] = useState<"talks" | "notes">("talks");
  const [query, setQuery] = useState("");
  const [archived, setArchived] = useState(false);
  const [naming, setNaming] = useState<string | null>(null);
  const { confirm, confirmDialog } = useConfirmDialog();
  useEffect(() => {
    fetch("/api/tutor/conversations", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : { conversations: [] }))
      .then((body) => setTalks(body.conversations))
      .catch(() => {});
  }, []);
  const has = (text: string) => text.toLowerCase().includes(query.trim().toLowerCase());
  const shown = talks.filter((talk) => !!talk.archived === archived && has(talk.title));
  const change = (id: string, next: Partial<Talk>) => setTalks(talks.map((talk) => (talk.id === id ? { ...talk, ...next } : talk)));
  const tools = (talk: Talk) => [
    { name: x("Renommer", "Rename"), Icon: EditIcon, go: () => setNaming(talk.id) },
    { name: talk.archived ? x("Sortir des archives", "Take out of the archive") : x("Archiver", "Archive"), Icon: talk.archived ? UnarchiveIcon : ArchiveIcon, go: () => change(talk.id, { archived: !talk.archived }) },
    {
      name: x("Supprimer", "Delete"),
      Icon: DeleteIcon,
      go: async () => {
        if (await confirm({ title: x("Supprimer cette conversation ?", "Delete this conversation?"), message: talk.title, destructive: true })) setTalks((now) => now.filter((one) => one.id !== talk.id));
      },
    },
  ];
  return (
    <>
      {confirmDialog}
      <SearchField label={x("Chercher dans l’historique", "Search the history")} placeholder={x("Chercher…", "Search…")} value={query} onChange={(event) => setQuery(event.target.value)} />
      <div className={r.filters}>
        <Tabs<"talks" | "notes">
          size="row"
          label={x("Historique", "History")}
          value={tab}
          onChange={setTab}
          items={[
            { id: "talks", label: x("Conversations", "Conversations"), icon: <TutorNavIcon size={iconSize.md} aria-hidden="true" /> },
            { id: "notes", label: "Notes", icon: <NoteIcon size={iconSize.md} aria-hidden="true" /> },
          ]}
        />
        {tab === "talks" && (
          <Chip selected={archived} onClick={() => setArchived(!archived)}>
            {x("Archivées", "Archived")}
          </Chip>
        )}
      </div>
      {tab === "talks" && !shown.length && (
        <div className={r.calm}>
          <p>{query.trim() ? x("Rien ne correspond.", "Nothing matches.") : archived ? x("Aucune conversation archivée.", "No archived conversations.") : x("Vos conversations apparaîtront ici.", "Your conversations will appear here.")}</p>
        </div>
      )}
      <ul className={r.talks}>
        {tab === "talks" &&
          shown.map((talk) => (
            <li key={talk.id}>
              {naming === talk.id ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const title = String(new FormData(event.currentTarget).get("title") ?? "").trim();
                    if (title) change(talk.id, { title });
                    setNaming(null);
                  }}
                >
                  <input name="title" defaultValue={talk.title} autoFocus aria-label={x("Nom de la conversation", "Conversation name")} onKeyDown={(event) => event.key === "Escape" && (event.stopPropagation(), setNaming(null))} />
                  <TooltipButton type="submit" tooltip={x("Enregistrer le nom", "Save the name")} aria-label={x("Enregistrer le nom", "Save the name")}>
                    <CorrectIcon size={iconSize.md} aria-hidden="true" />
                  </TooltipButton>
                </form>
              ) : (
                <>
                  <SurfaceButton
                    onClick={() => {
                      setTurns([{ mine: true, text: talk.title }]);
                      go("talk");
                    }}
                  >
                    <b>{talk.title}</b>
                    <small>{`${new Date(talk.updatedAt).toLocaleDateString(x("fr", "en"), { day: "numeric", month: "long" })} · ${talk.messageCount} messages`}</small>
                  </SurfaceButton>
                  {tools(talk).map(({ name, Icon, go: act }) => (
                    <TooltipButton key={name} tooltip={name} aria-label={`${name} : ${talk.title}`} onClick={() => void act()}>
                      <Icon size={iconSize.md} aria-hidden="true" />
                    </TooltipButton>
                  ))}
                </>
              )}
            </li>
          ))}
        {tab === "notes" &&
          notes
            .filter((note) => has(note.text))
            .map((note) => (
              <li key={note.id}>
                <span>
                  <QuotedText text={note.text} />
                </span>
                <TooltipButton tooltip={x("Supprimer la note", "Delete the note")} aria-label={x("Supprimer la note", "Delete the note")} onClick={() => setNotes(notes.filter((one) => one !== note))}>
                  <DeleteIcon size={iconSize.md} aria-hidden="true" />
                </TooltipButton>
              </li>
            ))}
      </ul>
      <div className={r.foot}>
        <ControlButton variant="primary" size="row" icon={<AddIcon size={iconSize.md} aria-hidden="true" />} onClick={() => go("main")}>
          {x("Nouvelle conversation", "New conversation")}
        </ControlButton>
      </div>
    </>
  );
}

/**
 * The row at the foot of every page, in three styles: a capsule of marks, a single button that
 * unfolds them with their names, and a bar in words with the question field always there. What
 * they open is always the same windows.
 */
export default function Rangee({ lang, layout, setLayout, look, setLook, menu, setMenu, menuOpen, many, work, setWork, sound, setSound, onHelp }: { lang: HelpLang; menu: MenuKind; setMenu: (menu: MenuKind) => void; menuOpen: boolean; /** The sample's own: a very busy day. */ many: boolean; look: Look; setLook: (look: Look) => void; layout: Layout; setLayout: (layout: Layout) => void; work: Work; setWork: (work: Work) => void; sound: Sound; setSound: (sound: Sound) => void; onHelp: () => void }) {
  const x: X = (fr, en) => (lang === "fr" ? fr : en);
  const [asked, setOpen] = useState<Panel | null>(null);
  const [view, setView] = useState<View>("main");
  const [large, setWide] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [all, setNotices] = useState<ServerNotice[] | null>(null);
  const notices = all && many ? [...busy(x), ...all] : all;
  const [seen, setSeen] = useState(false);
  const [question, setQuestion] = useState("");
  // The picture and the graphic behind the name. In the sample they stay here.
  const [art, setArt] = useState<ArtId | null>(null);
  const [backdrop, setBackdrop] = useState<ArtId | null>(null);
  const place = useRef<HTMLDivElement>(null);
  const player = useSound(sound);
  // The sound's drawer goes with the sound.
  const open = asked === "sound" && sound === "off" ? null : asked;
  const here = open === "sound" || open === "hub" ? EXTRA[open] : PANELS.find((panel) => panel.id === open);
  const canGrow = (open === "tutor" || open === "queue" || open === "bell");
  const wide = large && canGrow;
  useEffect(() => {
    fetch("/api/notifications", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : { notices: [] }))
      .then((body: { notices: ServerNotice[] }) => setNotices(body.notices))
      .catch(() => setNotices([]));
  }, []);
  // A click elsewhere, or Escape, puts the drawer away.
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Element && !place.current?.contains(event.target) && !event.target.closest("dialog, [popover], [data-sample-states]")) setOpen(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(null);
      place.current?.querySelector<HTMLElement>(layout === "centre" ? '[data-panel="hub"]' : `[data-panel="${open}"]`)?.focus();
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
    };
  }, [open, layout]);
  const go = (panel: Panel) => {
    setOpen(panel);
    setView("main");
    if (panel === "bell") setSeen(true);
  };
  const show = (panel: Panel) => (open === panel ? setOpen(null) : go(panel));
  const titles: Record<Panel, string> = {
    hub: x("Quoi de neuf", "What’s new"),
    sound: sound === "recording" ? x("À vous", "Your turn") : sound === "paused" ? x("En pause", "Paused") : x("Vous écoutez", "Now playing"),
    tutor: x("On travaille sur quoi ?", "What shall we work on?"),
    queue: { working: x("Une activité arrive", "An activity is coming"), paused: x("En pause", "Paused"), failed: x("Un petit accroc", "A small hitch"), idle: x("Tout est prêt", "All ready") }[work],
    bell: "Notifications",
    mail: "Messages",
    user: x("Vous", "You"),
  };
  const behind: Partial<Record<View, string>> = { picture: x("Votre image", "Your picture"), history: x("L’historique", "The history"), settings: x("Cette liste", "This list"), talk: x("Le tuteur", "The tutor"), talks: x("Vos conversations", "Your conversations") };
  const count = seen ? 0 : (notices?.length ?? 0);
  const back = view !== "main" ? () => setView("main") : null;
  const today = notices?.find((notice) => notice.kind === "plan")?.title.match(/^\d+ \S+/)?.[0];
  const mini = sound !== "off" && (
    <span className={r.mini} style={tint("var(--skill-listening)")} data-open={open === "sound" || undefined}>
      <TooltipButton tooltip={x("Le son", "Sound")} aria-label={x("Le son", "Sound")} aria-expanded={open === "sound"} data-panel="sound" onClick={() => show("sound")}>
        <SoundMark sound={sound} />
        <b>{sound === "recording" ? clock(player.time) : `${clock(player.time)}`}</b>
      </TooltipButton>
      <TooltipButton
        tooltip={sound === "recording" ? x("J’ai fini", "I’m done") : sound === "playing" ? "Pause" : x("Reprendre", "Resume")} aria-label={sound === "recording" ? x("J’ai fini", "I’m done") : sound === "playing" ? "Pause" : x("Reprendre", "Resume")}
        onClick={() => setSound(sound === "recording" ? "off" : sound === "playing" ? "paused" : "playing")}
      >
        <SoundIcon shape={sound === "recording" ? "stop" : sound === "playing" ? "pause" : "play"} />
      </TooltipButton>
    </span>
  );
  const ask = (text: string) => {
    if (!text.trim()) return;
    const before = open === "tutor" && view === "talk" ? turns : [];
    setTurns([...before, { mine: true, text: text.trim() }, { mine: false, text: x("Voici où arrive la réponse du tuteur. Dans la maquette, rien n’est envoyé à votre IA.", "This is where the tutor’s answer arrives. In the sample, nothing is sent to your AI.") }]);
    setQuestion("");
    setOpen("tutor");
    setView("talk");
  };
  const shown: Shown = { x, work, setWork, go: setView, view, turns, ask, notices, setNotices, look, setLook, layout, setLayout, menu, setMenu, many, art, setArt, backdrop, setBackdrop, onHelp: () => { setOpen(null); onHelp(); } };
  const kind = open && open !== "hub" ? open : null;
  const Content = kind && kind !== "sound" ? { tutor: AiChat, queue: Making, bell: Inbox, mail: Outline, user: Sides }[kind] : null;
  // What the tour lights, whatever the layout.
  const targets = (id: Panel) => ({ "data-tutor-launcher": id === "tutor" ? "" : undefined, "data-shelf-button": id === "bell" || id === "user" ? id : undefined });
  return (
    <div ref={place} className={r.place} data-layout={layout} data-menu={menu} data-menu-open={menuOpen || undefined} data-wide={wide || undefined}>
      {here && open && open !== "hub" && (
        <section className={r.drawer} style={tint(here.tone)} role="dialog" aria-label={x(here.fr, here.en)}>
          <header>
            {back && (
              <ControlButton variant="icon" tooltip={x("Retour", "Back")} onClick={back}>
                <BackIcon size={iconSize.md} aria-hidden="true" />
              </ControlButton>
            )}
            <h2>{behind[view] ?? titles[open]}</h2>
            {canGrow && (
              <ControlButton variant="icon" className={r.larger} tooltip={wide ? x("Réduire", "Make smaller") : x("Ouvrir en grand", "Open large")} onClick={() => setWide(!wide)}>
                {wide ? <CollapseIcon size={iconSize.md} aria-hidden="true" /> : <ExpandIcon size={iconSize.md} aria-hidden="true" />}
              </ControlButton>
            )}
            <ControlButton variant="icon" tooltip={x("Fermer", "Close")} onClick={() => setOpen(null)}>
              <CloseIcon size={iconSize.md} aria-hidden="true" />
            </ControlButton>
          </header>
          <div className={r.inside} key={open + view} data-panel-view={`${open}-${view}`}>
            {open === "sound" ? (
              <Player sound={sound} setSound={setSound} player={player} x={x} />
            ) : view === "talks" ? (
              <Talks go={setView} setTurns={setTurns} x={x} />
            ) : view === "history" ? (
              <Made x={x} />
            ) : view === "settings" ? (
              <QueueRules x={x} />
            ) : (
              Content && <Content {...shown} />
            )}
          </div>
        </section>
      )}

      {layout === "capsule" && (
        <div className={r.dock} role="group" aria-label={x("Tuteur, préparations, notifications, messages et vous", "Tutor, the making, notifications, messages and you")}>
          {mini}
          {PANELS.map((panel) => (
            <TooltipButton key={panel.id} tooltip={x(panel.fr, panel.en)} aria-label={panel.id === "bell" && count ? `${x(panel.fr, panel.en)} : ${count}` : x(panel.fr, panel.en)} aria-expanded={open === panel.id} data-panel={panel.id} data-work={panel.id === "queue" ? work : undefined} {...targets(panel.id)} style={tint(panel.tone)} onClick={() => show(panel.id)}>
              <i>
                {panel.id === "user" && art ? <span className={r.artMark}>{ART[art].draw}</span> : <panel.Icon size={iconSize.lg} aria-hidden="true" />}
                {panel.id === "bell" && count > 0 && <em>{count}</em>}
              </i>
              <span>
                <b>{x(panel.fr, panel.en)}</b>
              </span>
            </TooltipButton>
          ))}
        </div>
      )}

      {layout === "centre" && open === "hub" && (
        <ul className={r.fan}>
          {PANELS.map((panel, index) => (
            <li key={panel.id} style={{ ...tint(panel.tone), "--i": PANELS.length - index } as CSSProperties}>
              <SurfaceButton data-panel={panel.id} onClick={() => go(panel.id)}>
                <i>
                  {panel.id === "user" && art ? <span className={r.artMark}>{ART[art].draw}</span> : <panel.Icon size={iconSize.lg} aria-hidden="true" />}
                  {panel.id === "bell" && count > 0 && <em>{count}</em>}
                </i>
                {x(panel.fr, panel.en)}
              </SurfaceButton>
            </li>
          ))}
        </ul>
      )}
      {layout === "centre" && (
        <div className={r.one}>
          <TooltipButton tooltip={x("Tuteur, nouvelles, préparations, vous", "Tutor, news, the making, you")} aria-label={count ? `${x("Tout", "Everything")} : ${count}` : x("Tout", "Everything")} aria-expanded={!!open} data-panel="hub" data-work={work} data-tutor-launcher="" data-shelf-button="user" style={tint(work === "failed" ? "var(--tint-flag-b)" : "var(--tint-flag-a)")} onClick={() => (open ? setOpen(null) : go("hub"))}>
            {open ? <CloseIcon size={iconSize.xl} aria-hidden="true" /> : <AllActivitiesIcon size={iconSize.xl} aria-hidden="true" />}
            {!open && count > 0 && <em data-shelf-button="bell">{count}</em>}
          </TooltipButton>
          {!open && sound !== "off" && mini}
          {!open && sound === "off" && work !== "idle" && (
            <SurfaceButton className={r.says} style={tint(work === "failed" ? "var(--tint-flag-b)" : "var(--skill-listening)")} onClick={() => go("queue")}>
              <b>À la gare</b>
              <small>{{ working: x("étape 3 sur 4", "step 3 of 4"), paused: x("en pause", "paused"), failed: x("à reprendre", "needs a retry") }[work]}</small>
            </SurfaceButton>
          )}
        </div>
      )}

      {layout === "bar" && (
        <div className={r.bar}>
          <TooltipButton tooltip={x("Vous", "You")} aria-label={x("Vous", "You")} aria-expanded={open === "user"} data-panel="user" {...targets("user")} style={tint("var(--tint-flag-a)")} onClick={() => show("user")}>
            {art ? <span className={r.artMark}>{ART[art].draw}</span> : <ProfileIcon size={iconSize.lg} aria-hidden="true" />}
          </TooltipButton>
          <form
            data-tutor-launcher=""
            onSubmit={(event) => {
              event.preventDefault();
              if (question.trim()) ask(question);
              else show("tutor");
            }}
          >
            <TooltipButton type="submit" tooltip={x("Le tuteur", "The tutor")} aria-expanded={open === "tutor"} data-panel="tutor">
              <TutorNavIcon size={iconSize.lg} aria-hidden="true" />
            </TooltipButton>
            <input value={question} placeholder={x("Une question sur le français ?", "A question about French?")} aria-label={x("Votre question au tuteur", "Your question for the tutor")} onChange={(event) => setQuestion(event.target.value)} />
          </form>
          {mini}
          {work !== "idle" && (
            <SurfaceButton className={r.told} aria-expanded={open === "queue"} data-panel="queue" data-work={work} style={tint(work === "failed" ? "var(--tint-flag-b)" : "var(--skill-listening)")} onClick={() => show("queue")}>
              <i>
                <CardsIcon size={iconSize.md} aria-hidden="true" />
              </i>
              <span>
                <b>À la gare</b>
                <small>{{ working: x("étape 3 sur 4", "step 3 of 4"), paused: x("en pause", "paused"), failed: x("à reprendre", "needs a retry") }[work]}</small>
              </span>
            </SurfaceButton>
          )}
          {work === "idle" && (
            <TooltipButton tooltip={x("Préparations", "In the making")} aria-label={x("Préparations", "In the making")} aria-expanded={open === "queue"} data-panel="queue" style={tint("var(--tint-flag-b)")} onClick={() => show("queue")}>
              <CardsIcon size={iconSize.lg} aria-hidden="true" />
            </TooltipButton>
          )}
          <SurfaceButton className={r.told} aria-expanded={open === "bell"} data-panel="bell" {...targets("bell")} style={tint("var(--tint-flag-b)")} onClick={() => show("bell")}>
            <i>
              <NoticeIcon size={iconSize.md} aria-hidden="true" />
              {count > 0 && <em>{count}</em>}
            </i>
            <span>
              <b>{today ?? x("Tout est vu", "All seen")}</b>
              <small>{x("aujourd’hui", "today")}</small>
            </span>
          </SurfaceButton>
          <TooltipButton tooltip="Messages" aria-label="Messages" aria-expanded={open === "mail"} data-panel="mail" style={tint("var(--tint-flag-b)")} onClick={() => show("mail")}>
            <MessageTaskIcon size={iconSize.lg} aria-hidden="true" />
          </TooltipButton>
        </div>
      )}
    </div>
  );
}
