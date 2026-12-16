// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { ContextPack } from "@/lib/tutor/context";
import { prepareImage, type TutorImage } from "@/lib/tutor/image";
import type { OpenTutorRequest } from "@/lib/tutor/open";
import { useAIProvider } from "@/lib/use-ai-provider";
import { useAttachedContext } from "./AttachedControl";
import { useLevelSettings } from "./LevelControl";
import { useTutorChat } from "./useTutorChat";

type TutorSession = ReturnType<typeof useTutorSessionState>;
const Context = createContext<TutorSession | null>(null);

/**
 * One tutor in two forms: the page and the docked panel read this one session, so a conversation, a
 * turn on its way and what's attached all carry across when the learner expands or moves page. It
 * sits in the root layout and does nothing until a form first appears.
 */
function useTutorSessionState() {
  const { provider, ready, error: providerError } = useAIProvider();
  const offline = !!providerError || (ready && provider === "manual");
  const [active, setActive] = useState(false);
  const levelSettings = useLevelSettings();
  const attached = useAttachedContext(provider, active && ready && !offline);
  const [pack, setPack] = useState<ContextPack | null>(null);
  const [dockOpen, setDockOpen] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);
  const [image, setImage] = useState<TutorImage | null>(null);
  const [imageError, setImageError] = useState("");
  const chat = useTutorChat({
    active,
    provider,
    level: levelSettings.level,
    depth: levelSettings.depth,
    frenchOnly: levelSettings.frenchOnly,
    exclude: attached.excluded,
    context: pack,
    image: image && { mimeType: image.mimeType, base64: image.base64 },
  });
  const { setDraft } = chat;
  // A picture goes with one message: it stays through a failure and leaves once the turn is saved.
  const saved = chat.messages.length;
  useEffect(() => {
    if (saved) setImage(null);
  }, [saved]);
  const attachImage = useCallback(async (file: File) => {
    setImageError("");
    const result = await prepareImage(file);
    if ("error" in result) setImageError(result.error);
    else setImage(result.image);
  }, []);
  const removeImage = useCallback(() => setImage(null), []);
  const activate = useCallback(() => setActive(true), []);
  /** What an `openTutor` call brings: its context, and its question unless the learner is mid-sentence. */
  const receive = useCallback(
    ({ context, draft }: OpenTutorRequest, fallback: ContextPack | null) => {
      setActive(true);
      setPack(context ?? fallback);
      if (draft) setDraft((now) => (now.trim() ? now : draft));
      setFocusRequest((now) => now + 1);
    },
    [setDraft],
  );
  const startNew = useCallback(() => {
    chat.startNew();
    attached.restore();
    setPack(null);
    setImage(null);
    setImageError("");
    setFocusRequest((now) => now + 1);
  }, [chat, attached]);
  return useMemo(
    () => ({
      provider,
      ready,
      offline,
      active,
      activate,
      ...levelSettings,
      attached,
      pack,
      setPack,
      dockOpen,
      setDockOpen,
      focusRequest,
      image,
      imageError,
      attachImage,
      removeImage,
      chat,
      receive,
      startNew,
    }),
    [provider, ready, offline, active, activate, levelSettings, attached, pack, dockOpen, focusRequest, image, imageError, attachImage, removeImage, chat, receive, startNew],
  );
}

export function TutorProvider({ children }: { children: ReactNode }) {
  return <Context.Provider value={useTutorSessionState()}>{children}</Context.Provider>;
}

export function useTutor() {
  const session = useContext(Context);
  if (!session) throw new Error("useTutor needs TutorProvider, which the root layout supplies.");
  return session;
}
