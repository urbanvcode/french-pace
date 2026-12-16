// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import FloatingLayer from "@/components/ui/FloatingLayer";
import { ShelfMark, useGesture, type MarkKind } from "@/components/ui/GlassMarks";
import { MarkLook } from "@/components/ui/mark-look-context";
import { useLinkOpened } from "@/lib/use-link-opened";
import { usePanelPrefs } from "@/lib/panel-prefs";
import NotificationsPanel from "./NotificationsPanel";
import ProfilePanel, { useLearnerProfile } from "./ProfilePanel";
import { ShelfPiece } from "./ShelfProvider";
import { useNotifications } from "./useNotifications";
import { LaterPanel } from "./ShelfPanels";
import s from "./ShelfButtons.module.css";

const FOCUSABLE =
  "button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex='0']";
const NAMES: Record<MarkKind, string> = { bell: "Notifications", mail: "Messages", user: "Profil" };
/** Each mark's tint, the flag's two colours in turn along the row, as in the compact menu. */
const TINT: Record<MarkKind, string> = { bell: s.flagA, mail: s.flagB, user: s.flagA };
/** Only one panel at a time sits in this spot: the queue and the sound close theirs on this. */
export const SHELF_PANEL_OPENED = "frenchprep:shelf-panel-opened";

function ShelfButton({
  kind,
  label,
  open,
  unread = 0,
  arrivals = 0,
  picture,
  onToggle,
}: {
  kind: MarkKind;
  label: string;
  open: boolean;
  unread?: number;
  arrivals?: number;
  picture?: string | null;
  onToggle: () => void;
}) {
  const { gesture, play, done } = useGesture();
  useEffect(() => {
    if (arrivals) play("arrive", true);
  }, [arrivals, play]);
  return (
    <span className={s.item}>
      <ControlButton
        variant="icon"
        className={TINT[kind]}
        data-shelf-mark
        tooltip={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-shelf-button={kind}
        onPointerEnter={() => play("hover")}
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) play("hover");
        }}
        onClick={() => {
          if (!open) play("open", true);
          else if (kind === "mail") play("close", true);
          onToggle();
        }}
      >
        {picture ? (
          // A data address the learner chose: there's nothing for the image optimiser to do.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={picture} alt="" className={s.picture} data-profile-picture />
        ) : (
          <ShelfMark kind={kind} gesture={gesture} open={open} onDone={done} />
        )}
      </ControlButton>
      {!!unread && (
        <span key={unread} className={`${s.count} motion-mark`} data-unread>
          {unread}
        </span>
      )}
    </span>
  );
}

/**
 * Notifications, messages and the learner on the shelf: each its own tinted circle with a line mark
 * that moves on hover, on opening and when something arrives (icons pass, 11 Nov). Always the drawn
 * marks: the colourful set stays for the queue's rows, the sound and the tutor elsewhere.
 */
export default function ShelfButtons() {
  const pathname = usePathname();
  const [open, setOpen] = useState<MarkKind | null>(null);
  const notifications = useNotifications();
  const profile = useLearnerProfile();
  const capsule = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const { refresh, notices, readAll } = notifications;
  const [{ size }] = usePanelPrefs();

  const close = useCallback((returnFocus = false) => {
    setOpen((now) => {
      if (now && returnFocus)
        capsule.current?.querySelector<HTMLElement>(`[data-shelf-button="${now}"]`)?.focus();
      return null;
    });
  }, []);

  const toggle = (kind: MarkKind) => {
    if (open === kind) return close();
    window.dispatchEvent(new Event(SHELF_PANEL_OPENED));
    if (kind === "bell") void refresh();
    setOpen(kind);
  };

  // A link inside goes somewhere: the panel's job is done.
  useLinkOpened(panel, () => close());
  // Only on going somewhere: a click made while the page was starting up still opens its panel.
  const shownOn = useRef(pathname);
  useEffect(() => {
    if (shownOn.current !== pathname) close();
    shownOn.current = pathname;
  }, [pathname, close]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target instanceof Node ? event.target : null;
      if (target && !panel.current?.contains(target) && !capsule.current?.contains(target)) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") close(true);
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
    };
  }, [open, close]);

  // The panel sits in the floating layer, away from its button in the page's order: the keyboard
  // goes in on opening (as Popover does), and leaving it at either end comes back to the button.
  useEffect(() => {
    if (!open) return;
    // A frame later: the floating layer may only just have taken the panel in.
    const frame = requestAnimationFrame(() => {
      const first = panel.current?.querySelector<HTMLElement>(FOCUSABLE);
      (first ?? panel.current)?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  // Seen as soon as it's open. What was new stays marked in the list until it closes.
  const [wasNew, setWasNew] = useState<string[]>([]);
  useEffect(() => {
    if (open !== "bell") return setWasNew([]);
    setWasNew((before) => [...new Set([...before, ...notifications.unread.map((notice) => notice.id)])]);
    if (notifications.unread.length) readAll(notices);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, notifications.unread.length, notices.length]);

  const unread = notifications.unread.length;
  // The bell's count only changes its name, which a screen reader doesn't read out: say it once
  // when something new arrives, politely, after what is being read.
  const [announced, setAnnounced] = useState("");
  useEffect(() => {
    if (!notifications.arrivals) return;
    setAnnounced(
      unread ? `${unread} ${unread === 1 ? "notification non lue" : "notifications non lues"}` : "",
    );
    // Only on an arrival, not on every read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notifications.arrivals]);
  return (
    <>
      <ShelfPiece slot="tools">
        <div ref={capsule} className={s.host} data-floating-piece data-shelf-capsule>
        <MarkLook.Provider value="drawn">
          <span aria-live="polite" aria-atomic="true" className={s.announce} data-shelf-announce>
            {announced}
          </span>
          <div role="group" aria-label="Notifications, messages et profil" className={s.row}>
            <ShelfButton
              kind="bell"
              label={unread ? `${NAMES.bell} : ${unread} non ${unread === 1 ? "lue" : "lues"}` : NAMES.bell}
              open={open === "bell"}
              unread={open === "bell" ? 0 : unread}
              arrivals={notifications.arrivals}
              onToggle={() => toggle("bell")}
            />
            <ShelfButton kind="mail" label={NAMES.mail} open={open === "mail"} onToggle={() => toggle("mail")} />
            <ShelfButton
              kind="user"
              label={profile.saved.name ? `${NAMES.user} : ${profile.saved.name}` : NAMES.user}
              open={open === "user"}
              picture={profile.saved.picture}
              onToggle={() => toggle("user")}
            />
          </div>
        </MarkLook.Provider>
        </div>
      </ShelfPiece>
      {open && (
        <FloatingLayer>
          <section
            ref={panel}
            role="dialog"
            aria-label={NAMES[open]}
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key !== "Tab" || event.defaultPrevented) return;
              const controls = [...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)];
              const edge = event.shiftKey ? controls[0] : controls.at(-1);
              if (controls.length && document.activeElement !== edge) return;
              event.preventDefault();
              close(true);
            }}
            className={`${s.panel} material-frost motion-enter`}
            data-floating-piece
            data-shelf-panel={open}
            data-panel-size={size}
          >
            {open === "bell" && (
              <NotificationsPanel
                notices={notices}
                wasNew={wasNew}
                retry={notifications.retry}
                dismiss={notifications.dismiss}
                onClose={() => close(true)}
                onOpened={() => close()}
              />
            )}
            {open === "mail" && <LaterPanel onClose={() => close(true)} />}
            {open === "user" && <ProfilePanel profile={profile} onClose={() => close(true)} />}
          </section>
        </FloatingLayer>
      )}
    </>
  );
}
