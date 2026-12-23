// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect } from "react";
import { usePathname } from "next/navigation";
import type { ContextPack } from "@/lib/tutor/context";
import { contextTitle, fitContext, OPEN_TUTOR_EVENT, type OpenTutorRequest } from "@/lib/tutor/open";
import { useTutor } from "./TutorProvider";

export const FULL_PAGES = ["/tutor"];

/** With no sender to say otherwise, the tutor sees the page the learner is on: its title and its text. */
function currentScreen(pathname: string): ContextPack | null {
  const page = document.querySelector<HTMLElement>(".page");
  const title = page?.querySelector("h1")?.textContent?.trim();
  if (!page || !title) return null;
  return fitContext({ kind: "screen", title: contextTitle("Écran", title), text: page.innerText, href: pathname });
}

/**
 * Where `openTutor` calls arrive, on every page. The window itself is the row's (components/shelf);
 * on the full page they go straight into it.
 */
export default function TutorDock() {
  const { dockOpen, setDockOpen, receive, pack, setPack } = useTutor();
  const pathname = usePathname();
  const onFullPage = FULL_PAGES.includes(pathname);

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

  return null;
}
