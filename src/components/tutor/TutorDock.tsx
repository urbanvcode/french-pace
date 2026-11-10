"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import FloatingLayer from "@/components/ui/FloatingLayer";
import Surface from "@/components/ui/Surface";
import { SKILLS } from "@/lib/tutor/parts";
import type { SkillId } from "@/lib/skill-appearance";
import { useTutorBackdrop } from "@/lib/tutor/look";
import type { ContextPack } from "@/lib/tutor/context";
import { contextTitle, fitContext, OPEN_TUTOR_EVENT, type OpenTutorRequest } from "@/lib/tutor/open";
import TutorLauncher from "./TutorLauncher";
import { useTutor } from "./TutorProvider";
import TutorSurface from "./TutorSurface";
import s from "./TutorPage.module.css";

const FULL_PAGES = ["/tutor"];

/** With no sender to say otherwise, the tutor sees the page the learner is on: its title and its text. */
function currentScreen(pathname: string): ContextPack | null {
  const page = document.querySelector<HTMLElement>(".page");
  const title = page?.querySelector("h1")?.textContent?.trim();
  if (!page || !title) return null;
  return fitContext({ kind: "screen", title: contextTitle("Écran", title), text: page.innerText, href: pathname });
}

/** The open screen's competence, from its wash: the mini tutor takes its colour. None on mixed screens. */
function screenSkill(): SkillId | undefined {
  const skill = document.querySelector<HTMLElement>(".page-wash[data-skill]")?.dataset.skill;
  return SKILLS.find((item) => item === skill);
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
  const [skill, setSkill] = useState<SkillId | undefined>();
  const [backdrop] = useTutorBackdrop();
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

  // The screen draws its wash after it opens, so the colour is read once it has.
  useEffect(() => {
    if (!dockOpen) return;
    setSkill(screenSkill());
    const timer = setTimeout(() => setSkill(screenSkill()), 400);
    return () => clearTimeout(timer);
  }, [dockOpen, pathname]);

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
  return (
    <>
    <TutorLauncher ref={launcher} open={dockOpen} onClose={close} />
    {dockOpen && <FloatingLayer>
      <Surface
        as="aside"
        material={backdrop === "plain" ? "surface" : "panel"}
        padding="none"
        tint={backdrop === "plain" ? undefined : skill}
        className={`${s.panel} motion-enter`}
        aria-label="Tuteur"
        data-tutor-dock
        data-floating-piece
        data-floating-whole
        onKeyDown={(event: KeyboardEvent) => {
          // A popup inside handles its own Escape and stops it there.
          if (event.key !== "Escape") return;
          // This one closes the panel, not a popup it may be open above.
          event.preventDefault();
          close();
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
      </Surface>
    </FloatingLayer>}
    </>
  );
}
