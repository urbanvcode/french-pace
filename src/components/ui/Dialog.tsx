// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { motionMs } from "@/lib/motion";
import ControlButton, { ControlGroup } from "./ControlButton";
import { CloseIcon, CorrectIcon, MinimizeIcon, iconSize } from "./icons";
import { readPopupLook, subscribePopupLook, type PopupLook } from "@/lib/popup-look";
import { tuck, untuck, type Tucked } from "@/lib/tucked";
import s from "./Dialog.module.css";

/**
 * The page stays still while any dialog is open. One shared count, not a value saved per dialog: two
 * dialogs closing together (« Vos programmes » with « Régénérer » inside it) could otherwise put back
 * each other's "hidden" and leave the page unable to scroll.
 */
let openDialogs = 0;
let pageOverflow = "";
function lockPageScroll() {
  if (openDialogs++ === 0) {
    pageOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
}
function unlockPageScroll() {
  openDialogs = Math.max(0, openDialogs - 1);
  if (openDialogs === 0) document.body.style.overflow = pageOverflow === "hidden" ? "" : pageOverflow;
}

/**
 * The one modal: a real <dialog>, so focus stays inside, Escape closes it and the page behind is
 * inert. It stays mounted long enough to play its exit, then returns focus to what opened it.
 */
export default function Dialog({
  open,
  onClose,
  title,
  label,
  description,
  icon,
  actions,
  children,
  role = "dialog",
  size = "regular",
  dismissible = true,
  initialFocus,
  closeButton = false,
  scrollBody = false,
  headRow = false,
  tools,
  tone,
  minimize,
  onMinimize,
  look: fixedLook,
  className = "",
}: {
  open: boolean;
  /** Escape, a click outside or the close button. Set `open` to false in response. */
  onClose: () => void;
  title: ReactNode;
  /** For content that draws its own heading: the window's name, and `title` isn't shown. */
  label?: string;
  description?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  role?: "dialog" | "alertdialog";
  /** "wide" for a dialog that holds a list or a form, such as the Planifier's. */
  size?: "small" | "regular" | "wide" | "large" | "full";
  /** Icon, title and tools on one line, for a window whose content needs the height. */
  headRow?: boolean;
  /** Round tools beside « Réduire » and « Fermer ». */
  tools?: ReactNode;
  /** A round « Fermer » button in the corner, for dialogs with no cancel action of their own. */
  closeButton?: boolean;
  /**
   * For long content: the title and « Fermer » stay put while the body scrolls in its own region,
   * which the keyboard can reach.
   */
  scrollBody?: boolean;
  /** False while something must finish: Escape and outside clicks do nothing. */
  dismissible?: boolean;
  initialFocus?: RefObject<HTMLElement | null>;
  /** The colour of what the window is about, such as a skill's: its title and its soft ground take it. */
  tone?: string;
  /**
   * « Réduire » (the user, 23 Dec 2026: every popup can be put aside): on for any window with a « Fermer ».
   * What it says once tucked away, and the work it follows; false for one that makes no sense out of sight.
   */
  minimize?: false | Partial<Pick<Tucked, "title" | "text" | "state" | "share" | "startedAt" | "job" | "skill">>;
  /** For a popup whose place at the foot is kept elsewhere: « Réduire » only tells it. */
  onMinimize?: () => void;
  /** For a window that always opens the same way, such as « Créer », in the middle. */
  look?: PopupLook;
  className?: string;
}) {
  const element = useRef<HTMLDialogElement>(null);
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const chosen = useSyncExternalStore<PopupLook>(subscribePopupLook, readPopupLook, () => "band"), look = fixedLook ?? chosen;
  const [tucked, setTucked] = useState(false), [tucking, setTucking] = useState(false);
  const aside = useRef(false);
  const tuckId = useId();
  const canTuck = minimize !== false && role === "dialog" && (closeButton || !!minimize);
  const titleId = useId();
  const descriptionId = useId();

  if (open && !mounted) setMounted(true);

  useEffect(() => {
    if (open) {
      setClosing(false);
      return;
    }
    if (!mounted) return;
    setClosing(true);
    const timer = setTimeout(() => setMounted(false), motionMs("--motion-exit"));
    return () => clearTimeout(timer);
  }, [open, mounted]);

  useEffect(() => {
    const dialog = element.current;
    if (!mounted || !dialog) return;
    const opener = document.activeElement;
    aside.current = false;
    lockPageScroll();
    if (!dialog.open) dialog.showModal();
    initialFocus?.current?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      // Put aside, it has let the page go already.
      if (!aside.current) unlockPageScroll();
      // Back to what opened it, unless the learner has moved on (typing in a field meanwhile).
      const now = document.activeElement;
      const stillHere = !now || now === document.body || dialog.contains(now);
      if (stillHere && opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
    // initialFocus is read once, when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted]);

  // The browser may close a <dialog> on Escape whatever « cancel » answers. While it should be open, it opens again.
  const wanted = useRef(open);
  useEffect(() => {
    wanted.current = open;
  }, [open]);
  /** Out of the way, still there: what is in it goes on, and the row at the foot keeps its place. */
  const putAside = useCallback(() => {
    setTucking(true);
    setTimeout(() => {
      aside.current = true;
      element.current?.close();
      unlockPageScroll();
      setTucking(false);
      setTucked(true);
    }, motionMs("--motion-exit"));
  }, []);
  const bringBack = useCallback(() => {
    aside.current = false;
    setTucked(false);
    lockPageScroll();
    if (element.current && !element.current.open) element.current.showModal();
  }, []);
  const said = minimize || {};
  const name = said.title ?? label ?? (typeof title === "string" ? title : "Fenêtre");
  const requestId = said.job?.requestId, href = said.job?.href;
  useEffect(() => {
    if (!tucked) return;
    tuck({ id: tuckId, title: name, text: said.text, tone, state: said.state ?? "still", share: said.share, startedAt: said.startedAt, skill: said.skill, job: requestId && href ? { requestId, href } : undefined, open: bringBack });
  }, [tucked, tuckId, name, said.text, said.state, said.share, said.startedAt, said.skill, requestId, href, tone, bringBack]);
  // Brought back, closed, or its page left: only work still going on keeps its place at the foot.
  const lasting = useRef<Tucked["job"]>(undefined);
  useEffect(() => {
    lasting.current = requestId && href ? { requestId, href } : undefined;
  }, [requestId, href]);
  useEffect(() => {
    if (!tucked || !mounted) return;
    return () => {
      if (aside.current === false || !lasting.current) untuck(tuckId);
      else tuck({ id: tuckId, title: name, state: "working", job: lasting.current, open: undefined });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the name it had when it was put aside
  }, [tucked, mounted, tuckId]);
  const request = useCallback(() => {
    if (dismissible) onClose();
    else if (canTuck) putAside();
  }, [dismissible, onClose, canTuck, putAside]);

  if (!mounted || typeof document === "undefined") return null;

  const heading = (
    <>
      <h2 id={titleId} className={`${s.title} ${closeButton && !headRow ? s.titleBesideClose : ""}`}>
        {title}
      </h2>
      {description && (
        <p id={descriptionId} className={s.description}>
          {description}
        </p>
      )}
    </>
  );

  const corner = (canTuck || onMinimize || closeButton || tools) && (
    <div className={headRow ? s.cornerRow : s.close} data-dialog-corner>
      {!headRow && tools}
      {(canTuck || onMinimize) && (
        <ControlButton variant="icon" size={headRow ? "row" : undefined} tooltip="Réduire" aria-label="Réduire" onClick={onMinimize ?? putAside}>
          <MinimizeIcon size={iconSize.md} />
        </ControlButton>
      )}
      {closeButton && (
        <ControlButton variant="icon" size={headRow ? "row" : undefined} tooltip="Fermer" aria-label="Fermer" disabled={!dismissible} onClick={onClose}>
          <CloseIcon size={iconSize.md} />
        </ControlButton>
      )}
    </div>
  );

  return createPortal(
    <dialog
      ref={element}
      role={role}
      aria-modal="true"
      aria-label={label}
      aria-labelledby={label ? undefined : titleId}
      aria-describedby={description ? descriptionId : undefined}
      data-closing={closing || undefined}
      data-toned={tone ? "" : undefined}
      data-look={look}
      data-tucking={tucking || undefined}
      style={tone ? ({ "--tone": tone, "--control-tint": tone } as CSSProperties) : undefined}
      className={`material-dialog ${closing ? "motion-exit" : "motion-enter"} ${s.dialog} ${s[size]} ${scrollBody ? s.scrolling : ""} ${className}`}
      onCancel={(event) => {
        event.preventDefault();
        request();
      }}
      onClose={(event) => {
        if (event.target === event.currentTarget && wanted.current && !aside.current && event.currentTarget.isConnected && !event.currentTarget.open) event.currentTarget.showModal();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        // Outside, a popup is put aside, not lost (the user, 23 Dec 2026); a question is cancelled. Without a box, the bare ground is outside.
        const away = canTuck ? putAside : request;
        if (look === "open") return away();
        const box = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < box.left ||
          event.clientX > box.right ||
          event.clientY < box.top ||
          event.clientY > box.bottom
        )
          away();
      }}
    >
      {!headRow && corner}
      {headRow ? (
        <header className={s.headRow}>
          {icon}
          <div className={s.headText}>{heading}</div>
          {tools}
          {corner}
        </header>
      ) : (
        <>
          {icon && <div className={s.icon} data-part="dialog-icon">{icon}</div>}
          {!label && heading}
        </>
      )}
      {children &&
        (scrollBody ? (
          <div
            className={`${s.body} ${s.scrollRegion}`}
            role="region"
            aria-label="Contenu de la fenêtre"
            tabIndex={0}
          >
            {children}
          </div>
        ) : (
          <div className={s.body}>{children}</div>
        ))}
      {actions && <div className={s.actions}>{actions}</div>}
    </dialog>,
    document.body,
  );
}

/**
 * A confirmation: circular icon-only X and checkmark, as AGENTS.md asks. Focus starts on cancel,
 * so a stray Enter can't confirm something destructive.
 */
export function Confirmation({
  open,
  onCancel,
  onConfirm,
  title,
  description,
  icon,
  cancelLabel = "Annuler",
  confirmLabel = "Confirmer",
  destructive = false,
  choiceLabel = "Confirmer votre choix",
}: {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  cancelLabel?: string;
  confirmLabel?: string;
  destructive?: boolean;
  choiceLabel?: string;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      role="alertdialog"
      size="small"
      title={title}
      description={description}
      icon={icon}
      initialFocus={cancel}
      className={s.confirmation}
      actions={
        <ControlGroup bare aria-label={choiceLabel} className={s.choice}>
          <ControlButton
            ref={cancel}
            variant="icon"
            size="comfortable"
            tooltip={cancelLabel}
            onClick={onCancel}
            className={s.cancel}
          >
            <CloseIcon size={20} />
          </ControlButton>
          <ControlButton
            variant="icon"
            size="comfortable"
            tooltip={confirmLabel}
            onClick={onConfirm}
            className={`${s.accept} ${destructive ? s.destructive : ""}`}
          >
            <CorrectIcon size={20} />
          </ControlButton>
        </ControlGroup>
      }
    />
  );
}
