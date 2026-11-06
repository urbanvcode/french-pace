"use client";

import { useCallback, useEffect, useRef, type KeyboardEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import ControlButton from "@/components/ui/ControlButton";
import { AiIcon, iconSize } from "@/components/ui/icons";
import type { ContextPack } from "@/lib/tutor/context";
import { contextTitle, fitContext, OPEN_TUTOR_EVENT, type OpenTutorRequest } from "@/lib/tutor/open";
import { useTutor } from "./TutorProvider";
import TutorSurface from "./TutorSurface";
import s from "./TutorPage.module.css";

const FULL_PAGES = ["/tutor", "/design/tutor/live"];

/** With no sender to say otherwise, the tutor sees the page the learner is on: its title and its text. */
function currentScreen(pathname: string): ContextPack | null {
  const page = document.querySelector<HTMLElement>(".page");
  const title = page?.querySelector("h1")?.textContent?.trim();
  if (!page || !title) return null;
  return fitContext({ kind: "screen", title: contextTitle("Écran", title), text: page.innerText, href: pathname });
}

/**
 * The mini form: a panel docked to the edge, with the page moved aside so the lesson stays readable.
 * Also where `openTutor` calls arrive, on every page. On the full page they go straight into it.
 */
export default function TutorDock() {
  const session = useTutor();
  const { dockOpen, setDockOpen, receive, pack, setPack } = session;
  const pathname = usePathname();
  const router = useRouter();
  const onFullPage = FULL_PAGES.includes(pathname);
  const launcher = useRef<HTMLButtonElement>(null);
  const reopenFocus = useRef(false);

  const open = useCallback(
    (request: OpenTutorRequest) => {
      const here = FULL_PAGES.includes(window.location.pathname);
      receive(request, here ? null : currentScreen(window.location.pathname));
      if (!here) setDockOpen(true);
    },
    [receive, setDockOpen],
  );

  useEffect(() => {
    const onOpen = (event: Event) => open((event as CustomEvent<OpenTutorRequest>).detail ?? {});
    window.addEventListener(OPEN_TUTOR_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_TUTOR_EVENT, onOpen);
  }, [open]);

  // Moving page with the panel open: what it sees moves too, unless a sender attached something else
  // or the learner took it off.
  const seesScreen = pack?.kind === "screen";
  useEffect(() => {
    if (!dockOpen || !seesScreen || onFullPage) return;
    const timer = setTimeout(() => setPack(currentScreen(pathname)), 500);
    return () => clearTimeout(timer);
  }, [pathname, dockOpen, seesScreen, onFullPage, setPack]);

  // Expanded: the page holds the conversation now.
  useEffect(() => {
    if (onFullPage) setDockOpen(false);
  }, [onFullPage, setDockOpen]);

  useEffect(() => {
    if (!dockOpen && reopenFocus.current) {
      reopenFocus.current = false;
      launcher.current?.focus();
    }
  }, [dockOpen]);

  const close = () => {
    reopenFocus.current = true;
    setDockOpen(false);
  };

  if (onFullPage) return null;
  if (!dockOpen)
    return (
      <div className={s.launcher} data-tutor-launcher>
        <ControlButton
          ref={launcher}
          size="row"
          variant="primary"
          icon={<AiIcon size={iconSize.md} />}
          onClick={() => open({})}
        >
          Demander au tuteur
        </ControlButton>
      </div>
    );
  return (
    <aside
      className={`${s.panel} material-surface motion-enter`}
      aria-label="Tuteur"
      data-tutor-dock
      onKeyDown={(event: KeyboardEvent) => {
        // A popup inside handles its own Escape and stops it there.
        if (event.key === "Escape") close();
      }}
    >
      <TutorSurface
        form="mini"
        onClose={close}
        onExpand={() => {
          setDockOpen(false);
          router.push("/tutor");
        }}
      />
    </aside>
  );
}
