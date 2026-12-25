// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import JobNotice from "@/components/JobNotice";
import TutorSurface from "@/components/tutor/TutorSurface";
import { FULL_PAGES } from "@/components/tutor/TutorDock";
import { useTutor } from "@/components/tutor/TutorProvider";
import WordContextResultDialog from "@/components/vocabulary/WordContextResultDialog";
import ControlButton from "@/components/ui/ControlButton";
import FloatingLayer from "@/components/ui/FloatingLayer";
import { SoundIcon } from "@/components/ui/SoundIcon";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AllActivitiesIcon, BackIcon, CardsIcon, CloseIcon, CollapseIcon, CorrectIcon, DismissIcon, ExpandIcon, MessageTaskIcon, NoticeIcon, ProfileIcon, TutorNavIcon, iconSize } from "@/components/ui/icons";
import { MarkLook } from "@/components/ui/mark-look-context";
import { readRowStyle, readShelfSide, subscribeMenuLayout, type RowStyle, type ShelfSide } from "@/lib/menu-layout";
import type { Notice } from "@/lib/notifications";
import { formatClock } from "@/lib/now-playing";
import { usePanelPrefs } from "@/lib/panel-prefs";
import { openTutor } from "@/lib/tutor/open";
import { useLinkOpened } from "@/lib/use-link-opened";
import type { WordContextResult } from "@/lib/word-context-result";
import MessagesWindow from "./MessagesWindow";
import UpdateStory from "./UpdateStory";
import { useMessages } from "./useMessages";
import type { AppMessage } from "@/lib/app-messages";
import NoticesWindow from "./NoticesWindow";
import QueueWindow from "./QueueWindow";
import SoundWindow from "./SoundWindow";
import YouWindow from "./YouWindow";
import { Face, tint, type Panel, type View } from "./row-parts";
import { useLearnerProfile, type LearnerProfile } from "./use-learner-profile";
import { useNotifications } from "./useNotifications";
import { useQueue, type QueueState } from "./useQueue";
import { useSound, type SoundNow } from "./useSound";
import r from "./Row.module.css";

const FOCUSABLE = "button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex='0']";
const LOOKS: Record<Panel, { name: string; tone: string }> = {
  tutor: { name: "Tuteur", tone: "var(--tint-flag-a)" },
  queue: { name: "Préparations", tone: "var(--tint-flag-b)" },
  bell: { name: "Notifications", tone: "var(--tint-flag-a)" },
  mail: { name: "Messages", tone: "var(--tint-flag-b)" },
  user: { name: "Vous", tone: "var(--tint-flag-a)" },
  sound: { name: "Le son", tone: "var(--skill-listening)" },
};
const TITLES: Record<QueueState, string> = { working: "En préparation", paused: "En pause", failed: "Un petit accroc", stopped: "À reprendre", idle: "Tout est prêt" };
const BEHIND: Partial<Record<View, string>> = { picture: "Votre image", history: "L’historique", settings: "Cette liste" };

/** The list of preparations left open is open again after a reload, for this browser session. */
const KEPT_OPEN = "frenchprep:job-bar-open";
const keepOpen = (open: boolean) => {
  try {
    if (open) sessionStorage.setItem(KEPT_OPEN, "true");
    else sessionStorage.removeItem(KEPT_OPEN);
  } catch {
    /* storage unavailable: it lasts until the next reload */
  }
};
const wasOpen = () => {
  try {
    return sessionStorage.getItem(KEPT_OPEN) === "true";
  } catch {
    return false;
  }
};

/** Which of the three rows, and on which side, as chosen in « Vous » and in Réglages. */
function useRowLook() {
  const [look, setLook] = useState<{ style: RowStyle; side: ShelfSide }>({ style: "capsule", side: "left" });
  useEffect(() => {
    const read = () => setLook({ style: readRowStyle(), side: readShelfSide() });
    read();
    return subscribeMenuLayout(read);
  }, []);
  return look;
}

const ICONS = { tutor: TutorNavIcon, queue: CardsIcon, bell: NoticeIcon, mail: MessageTaskIcon, user: ProfileIcon } as const;

/** A mark: one family of line icons, each in the middle of its circle. The making turns while it works, the bell swings when something arrives. */
function Sign({ id, arrivals, count, queue, face }: { id: Exclude<Panel, "sound">; arrivals: number; /** What waits under the bell or in the messages. */ count: number; queue: { state: QueueState; fresh: boolean }; face: LearnerProfile }) {
  const Icon = id === "queue" && queue.fresh ? CorrectIcon : ICONS[id];
  return (
    <i data-work={id === "queue" ? queue.state : undefined} data-sign={id}>
      {id === "user" && (face.art || face.picture) ? (
        <span className={r.face} data-profile-picture>
          <Face profile={face} />
        </span>
      ) : (
        // A new arrival is a new bell, so it swings again.
        <Icon key={`mark-${id === "bell" ? arrivals : 0}`} size={iconSize.lg} aria-hidden="true" data-arrived={arrivals || undefined} className={id === "queue" && queue.fresh ? "motion-mark" : undefined} data-job-done={(id === "queue" && queue.fresh) || undefined} />
      )}
      {count > 0 && (
        <em key={`count-${count}`} className="motion-mark" data-unread>
          {count}
        </em>
      )}
    </i>
  );
}

/** The sound in the row while there is some: its bars and its clock open the player, and its one button is beside them. */
function Mini({ sound, open, onOpen }: { sound: SoundNow; open: boolean; onOpen: () => void }) {
  const view = sound.kind === "playback" ? sound.view : null;
  const playing = !!view && view.status !== "paused";
  const act =
    sound.kind === "recording"
      ? { name: "Terminer l’enregistrement", shape: "stop" as const, go: sound.finish }
      : sound.kind === "analyzing"
        ? { name: "Annuler l’analyse vocale", shape: null, go: sound.cancel }
        : playing
          ? { name: "Mettre en pause la lecture audio", shape: "pause" as const, go: () => view!.pause() }
          : { name: "Reprendre la lecture audio", shape: "play" as const, go: () => view!.play() };
  const label = { recording: "Enregistrement vocal en cours", analyzing: "Analyse vocale en cours", playback: playing ? "Lecture audio en cours" : "Lecture audio en pause" }[sound.kind];
  return (
    <span className={r.mini} style={tint(sound.kind === "playback" ? LOOKS.sound.tone : "var(--tint-flag-b)")} role="status" aria-live="polite" aria-label={label} data-sound={sound.kind}>
      <TooltipButton tooltip={sound.kind === "playback" ? sound.view.title : label} aria-label="Le son" aria-expanded={open} data-shelf-button="sound" data-sound-entry onClick={onOpen}>
        {sound.kind === "playback" ? (
          <span className={r.bars} data-still={!playing || undefined} aria-hidden="true">
            <i className="motion-level" />
            <i className="motion-level" />
            <i className="motion-level" />
            <i className="motion-level" />
          </span>
        ) : (
          <SoundIcon shape="mic" size={iconSize.lg} />
        )}
        <b aria-live="off">{sound.kind === "analyzing" ? "…" : formatClock(sound.kind === "playback" ? sound.view.position : sound.seconds)}</b>
      </TooltipButton>
      <TooltipButton tooltip={act.name} aria-label={act.name} onClick={act.go}>
        {act.shape ? <SoundIcon shape={act.shape} /> : <DismissIcon size={iconSize.md} aria-hidden="true" />}
      </TooltipButton>
    </span>
  );
}

/**
 * The row at the foot of every page: the sound while there is some, the tutor, what is being made,
 * notifications, messages and the learner. In three styles (a capsule of marks, one button that
 * unfolds them with their names, a bar in words with the question field always there), and always
 * the same windows. One window at a time; it sits above every popup, in the floating layer.
 */
export default function Row() {
  const pathname = usePathname();
  const router = useRouter();
  const { style, side } = useRowLook();
  const tutor = useTutor();
  const queue = useQueue();
  const sound = useSound();
  const profile = useLearnerProfile();
  const notifications = useNotifications();
  const { notices, unread, arrivals, readAll, refresh } = notifications;
  const [{ size }, setPrefs] = usePanelPrefs();
  const [asked, setAsked] = useState<Panel | null>(null);
  const [fan, setFan] = useState(false);
  const [view, setView] = useState<View>("main");
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<WordContextResult | null>(null);
  const messages = useMessages();
  const [story, setStory] = useState<AppMessage | null>(null);
  const place = useRef<HTMLDivElement>(null);
  const drawer = useRef<HTMLElement>(null);

  const fullTutor = FULL_PAGES.includes(pathname);
  const { dockOpen, setDockOpen } = tutor;
  // The tutor's window opens from anywhere (openTutor), and takes the place of the one that was open.
  const open: Panel | null = dockOpen && !fullTutor ? "tutor" : asked === "sound" && !sound ? null : asked;
  useEffect(() => {
    if (dockOpen) {
      setAsked(null);
      setFan(false);
    }
  }, [dockOpen]);

  const mark = useCallback((id: Panel) => place.current?.querySelector<HTMLElement>(`[data-shelf-button="${id}"], [data-shelf-button="hub"]`), []);
  const close = useCallback(
    (back = false) => {
      const was = open;
      setAsked(null);
      setFan(false);
      setDockOpen(false);
      if (back && was) requestAnimationFrame(() => mark(was)?.focus());
    },
    [open, setDockOpen, mark],
  );
  const show = (id: Panel) => {
    if (open === id) return close();
    setFan(false);
    setView("main");
    if (id === "tutor") return openTutor();
    setDockOpen(false);
    if (id === "bell") void refresh();
    if (id === "queue") queue.settle();
    setAsked(id);
  };

  /** From the bar's field: sent at once when the tutor is ready, else kept in its writing box. */
  const latest = useRef(tutor);
  useEffect(() => {
    latest.current = tutor;
  });
  const ask = (text: string) => {
    const ready = tutor.ready && !tutor.offline && tutor.active && tutor.chat.loaded && tutor.chat.phase !== "sending";
    openTutor(ready ? {} : { draft: text });
    // A moment later: the tutor has then taken in the page it is asked from.
    if (ready) window.setTimeout(() => void latest.current.chat.send(text, "mini"), 60);
  };

  // Once the list is read, or the window would open on nothing.
  const { read, shows } = queue;
  const restored = useRef(false);
  useEffect(() => {
    if (!read) return;
    if (!restored.current) {
      restored.current = true;
      if (wasOpen()) return setAsked("queue");
    }
    keepOpen(asked === "queue");
  }, [read, asked]);

  // Set to go once everything is done, or hidden: its window goes with it.
  useEffect(() => {
    if (read && !shows) setAsked((now) => (now === "queue" ? null : now));
  }, [read, shows]);

  // A link inside goes somewhere: the window's job is done. The tutor stays, beside the page.
  const stays = open === "tutor";
  useLinkOpened(drawer, () => {
    if (!stays) close();
  });
  // Only on going somewhere: a click made while the page was starting up still opens its window.
  const shownOn = useRef(pathname);
  useEffect(() => {
    if (shownOn.current !== pathname) {
      setAsked(null);
      setFan(false);
    }
    shownOn.current = pathname;
  }, [pathname]);
  // A click elsewhere, or Escape, puts it away; the tutor only by its own buttons, or Escape inside it.
  useEffect(() => {
    if (!open && !fan) return;
    const outside = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target || stays || place.current?.contains(target)) return;
      // A question asked from inside the window opens over it.
      const over = target.closest("dialog");
      if (over && !over.contains(place.current)) return;
      close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (stays && !drawer.current?.contains(event.target as Node)) return;
      // This one closes the window, not a popup it may be open above.
      event.preventDefault();
      // What is unfolded inside folds first, back on its button; then a page behind; then the window.
      const unfolded = stays ? null : drawer.current?.querySelector<HTMLElement>('[data-panel-view] button[aria-expanded="true"]:not([disabled], [data-standing])');
      if (unfolded) {
        unfolded.click();
        unfolded.focus({ preventScroll: true });
        return;
      }
      if (view !== "main") return setView("main");
      close(true);
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
    };
  }, [open, fan, stays, view, close]);
  // The window sits away from its button in the page's order: the keyboard goes in as it opens.
  useEffect(() => {
    if (!open || open === "tutor") return;
    const frame = requestAnimationFrame(() => {
      const first = drawer.current?.querySelector<HTMLElement>(`[data-panel-view] :is(${FOCUSABLE})`) ?? [...(drawer.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].at(-1);
      (first ?? drawer.current)?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, view]);

  // Seen as soon as it's open. What was new stays marked in the list until it closes.
  const [wasNew, setWasNew] = useState<string[]>([]);
  useEffect(() => {
    if (open !== "bell") return setWasNew([]);
    setWasNew((before) => [...new Set([...before, ...unread.map((notice) => notice.id)])]);
    if (unread.length) readAll(notices);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, unread.length, notices.length]);
  const count = open === "bell" ? 0 : unread.length;
  const mail = open === "mail" ? 0 : messages.unread.length;
  const waiting = count + mail;
  useEffect(() => {
    if (open === "mail" && messages.unread.length) messages.readAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, messages.unread.length]);
  // The bell's count only changes its name, which a screen reader doesn't read out: say it once on an arrival.
  const [announced, setAnnounced] = useState("");
  useEffect(() => {
    if (arrivals) setAnnounced(unread.length ? `${unread.length} ${unread.length === 1 ? "notification non lue" : "notifications non lues"}` : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrivals]);

  const { items, choices, state, fresh } = queue;
  const lead = items.find((job) => job.status === "processing") ?? items.find((job) => ["queued", "paused", "pausing", "waiting_input", "failed", "stopped"].includes(job.status));
  const under = items.filter((job) => ["queued", "processing", "paused", "pausing", "waiting_input"].includes(job.status)).length;
  const { saved } = profile;
  const label = (id: Panel) =>
    id === "mail" && mail
      ? `Messages : ${mail} non ${mail === 1 ? "lu" : "lus"}`
      : id === "bell" && count
      ? `Notifications : ${count} non ${count === 1 ? "lue" : "lues"}`
      : id === "queue" && under
        ? `Préparations : ${under} en cours`
        : id === "queue" && state === "failed"
          ? "Préparations : une n’a pas abouti"
          : id === "user" && saved.name
            ? `Vous : ${saved.name}`
            : id === "tutor"
              ? open === "tutor"
                ? "Fermer le tuteur"
                : "Demander au tuteur"
              : LOOKS[id].name;
  const panels = (["tutor", "queue", "bell", "mail", "user"] as const).filter((id) => (id !== "queue" || shows || open === "queue") && (id !== "tutor" || !fullTutor));
  const button = (id: Panel) => ({
    tooltip: id === "tutor" ? label(id) : LOOKS[id].name,
    "aria-label": label(id),
    "aria-haspopup": "dialog" as const,
    "aria-expanded": open === id,
    "data-shelf-button": id,
    "data-tutor-launcher": id === "tutor" ? "" : undefined,
    style: tint(LOOKS[id].tone),
    onClick: () => show(id),
  });
  const sign = (id: Exclude<Panel, "sound">) => <Sign id={id} arrivals={id === "bell" ? arrivals : 0} count={id === "bell" ? count : id === "mail" ? mail : 0} queue={{ state, fresh }} face={saved} />;
  const openResult = (next: WordContextResult) => {
    setResult(next);
    close();
  };
  const canGrow = open === "queue" || open === "bell";
  const wide = canGrow && size === "long";
  const told = lead?.progress ?? { working: "en préparation", paused: "en pause", failed: "à reprendre", stopped: "à reprendre", idle: "" }[state];
  const today = notices.find((notice) => notice.kind === "plan");
  const title = { tutor: "Tuteur", queue: TITLES[state], bell: "Notifications", mail: "Messages", user: "Vous", sound: !sound ? "" : sound.kind === "playback" ? (sound.view.status === "paused" ? "En pause" : "Vous écoutez") : "À vous" };

  return (
    <>
      {story && <UpdateStory message={story} english={messages.english} onEnglish={messages.setEnglish} onClose={() => setStory(null)} />}
      {result && <WordContextResultDialog result={result} onClose={() => setResult(null)} />}
      <FloatingLayer>
        <MarkLook.Provider value="drawn">
          <div ref={place} className={r.place} data-shelf data-floating-whole data-row={style} data-side={style === "bar" ? "center" : side} data-window={open ?? undefined} data-wide={wide || undefined}>
            <span aria-live="polite" aria-atomic="true" className={r.announce} data-shelf-announce>
              {announced}
            </span>
            {open && (
              <section
                ref={drawer}
                className={r.drawer}
                style={tint(LOOKS[open].tone)}
                role="dialog"
                aria-label={LOOKS[open].name}
                tabIndex={-1}
                data-floating-piece
                data-shelf-panel={open}
                data-tutor-dock={open === "tutor" ? "" : undefined}
                onKeyDown={(event) => {
                  if (stays || event.key !== "Tab" || event.defaultPrevented) return;
                  const controls = [...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)];
                  const edge = event.shiftKey ? controls[0] : controls.at(-1);
                  if (controls.length && document.activeElement !== edge) return;
                  event.preventDefault();
                  close(true);
                }}
              >
                {open === "tutor" ? (
                  <TutorSurface
                    form="mini"
                    onClose={() => close(true)}
                    onExpand={() => {
                      setDockOpen(false);
                      router.push("/tutor");
                    }}
                  />
                ) : (
                  <>
                    <header>
                      {view !== "main" && (
                        <ControlButton variant="icon" tooltip="Retour" onClick={() => setView("main")}>
                          <BackIcon size={iconSize.md} aria-hidden="true" />
                        </ControlButton>
                      )}
                      <h2>{BEHIND[view] ?? title[open]}</h2>
                      {canGrow && (
                        <ControlButton variant="icon" className={r.larger} tooltip={wide ? "Réduire" : "Ouvrir en grand"} onClick={() => setPrefs({ size: wide ? "compact" : "long" })}>
                          {wide ? <CollapseIcon size={iconSize.md} aria-hidden="true" /> : <ExpandIcon size={iconSize.md} aria-hidden="true" />}
                        </ControlButton>
                      )}
                      <ControlButton variant="icon" tooltip="Fermer" onClick={() => close(true)}>
                        <CloseIcon size={iconSize.md} aria-hidden="true" />
                      </ControlButton>
                    </header>
                    <div className={r.inside} key={open + view} data-panel-view={`${open}-${view}`}>
                      {open === "sound" && sound && <SoundWindow sound={sound} />}
                      {open === "queue" && <QueueWindow queue={queue} view={view} go={setView} onOpen={openResult} />}
                      {open === "bell" && <NoticesWindow notices={notices} isNew={(notice: Notice) => wasNew.includes(notice.id)} retry={notifications.retry} away={notifications.dismiss} onOpen={openResult} />}
                      {open === "mail" && <MessagesWindow messages={messages} onStory={(message) => { setStory(message); close(); }} />}
                      {open === "user" && <YouWindow profile={profile} view={view} go={setView} />}
                    </div>
                  </>
                )}
              </section>
            )}
            {!open && !fan && (
              <JobNotice
                silent={false}
                kinds={choices.notice ? (choices.show === "hidden" ? "failures" : "all") : "none"}
                onOpen={(event) => event.contextResult && setResult(event.contextResult)}
                onRetry={(event) => void queue.change({ action: "retry", id: event.id, target: event.target })}
              />
            )}

            {style === "capsule" && (
              <div className={r.dock} role="group" aria-label="Tuteur, préparations, notifications, messages et vous" data-floating-piece data-shelf-capsule>
                {sound && <Mini sound={sound} open={open === "sound"} onOpen={() => show("sound")} />}
                {panels.map((id) => (
                  <TooltipButton key={id} {...button(id)}>
                    {sign(id)}
                    <span>
                      <b>{LOOKS[id].name}</b>
                    </span>
                  </TooltipButton>
                ))}
              </div>
            )}

            {style === "button" && fan && !open && (
              <ul className={r.fan} data-floating-piece>
                {panels.map((id, index) => (
                  <li key={id} style={{ ...tint(LOOKS[id].tone), "--i": panels.length - index } as CSSProperties}>
                    <SurfaceButton {...{ ...button(id), tooltip: undefined }}>
                      {sign(id)}
                      {LOOKS[id].name}
                    </SurfaceButton>
                  </li>
                ))}
              </ul>
            )}
            {style === "button" && (
              <div className={r.one} data-floating-piece data-shelf-capsule>
                <TooltipButton
                  tooltip={open || fan ? "Fermer" : "Tuteur, préparations, nouvelles, vous"}
                  aria-label={open || fan ? "Fermer" : waiting ? `Tout : ${waiting} ${waiting === 1 ? "nouveauté" : "nouveautés"}` : "Tout"}
                  aria-expanded={!!open || fan}
                  data-shelf-button="hub"
                  data-work={state}
                  data-tutor-launcher=""
                  style={tint(state === "failed" ? "var(--tint-flag-b)" : "var(--tint-flag-a)")}
                  onClick={() => (open || fan ? close() : setFan(true))}
                >
                  {open || fan ? <CloseIcon size={iconSize.xl} aria-hidden="true" /> : <AllActivitiesIcon size={iconSize.xl} aria-hidden="true" />}
                  {!open && !fan && waiting > 0 && <em data-unread>{waiting}</em>}
                </TooltipButton>
                {!fan && sound && <Mini sound={sound} open={open === "sound"} onOpen={() => show("sound")} />}
                {!fan && !open && !sound && shows && lead && (
                  <SurfaceButton className={r.says} style={tint(state === "failed" ? "var(--tint-flag-b)" : "var(--skill-listening)")} onClick={() => show("queue")}>
                    <b>{lead.title}</b>
                    <small>{told}</small>
                  </SurfaceButton>
                )}
              </div>
            )}

            {style === "bar" && (
              <div className={r.bar} data-floating-piece data-shelf-capsule>
                <TooltipButton {...button("user")}>{sign("user")}</TooltipButton>
                {!fullTutor && (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (!question.trim()) return show("tutor");
                      ask(question.trim());
                      setQuestion("");
                    }}
                  >
                    <TooltipButton {...button("tutor")}>{sign("tutor")}</TooltipButton>
                    <input value={question} placeholder="Une question sur le français ?" aria-label="Votre question au tuteur" onChange={(event) => setQuestion(event.target.value)} />
                  </form>
                )}
                {sound && <Mini sound={sound} open={open === "sound"} onOpen={() => show("sound")} />}
                {panels.includes("queue") &&
                  (lead ? (
                    <SurfaceButton className={r.told} {...{ ...button("queue"), tooltip: undefined }}>
                      {sign("queue")}
                      <span>
                        <b>{lead.title}</b>
                        <small>{told}</small>
                      </span>
                    </SurfaceButton>
                  ) : (
                    <TooltipButton {...button("queue")}>{sign("queue")}</TooltipButton>
                  ))}
                <SurfaceButton className={r.told} {...{ ...button("bell"), tooltip: undefined }}>
                  {sign("bell")}
                  <span>
                    <b>{today?.title.match(/^\d+ \S+/)?.[0] ?? (count ? "Du neuf" : "Tout est vu")}</b>
                    <small>aujourd’hui</small>
                  </span>
                </SurfaceButton>
                <TooltipButton {...button("mail")}>{sign("mail")}</TooltipButton>
              </div>
            )}
          </div>
        </MarkLook.Provider>
      </FloatingLayer>
    </>
  );
}
