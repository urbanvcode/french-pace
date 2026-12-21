// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useSavedText } from "@/lib/use-saved-text";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  cancelTutorTurn,
  renameConversation,
  fetchConversation,
  fetchTurnStage,
  importLegacyHistoryOnce,
  sendTutorTurn,
  type ReplyDraft,
  type TurnStage,
  type TutorFailure,
} from "@/lib/tutor/client";
import type { ContextPack } from "@/lib/tutor/context";
import type { TutorForm } from "@/lib/tutor/prompt";
import type { StoredMessage } from "@/lib/tutor/request";

const ACTIVE_KEY = "frenchprep:tutor-active-v2";
const STAGE_POLL_MS = 1500;

export type TurnPhase = "idle" | "sending" | "cancelled" | "failed";

type Settings = {
  /** Nothing is read until a form of the tutor first appears. */
  active: boolean;
  provider: string;
  level: string;
  depth: "fast" | "normal" | "detailed";
  frenchOnly: boolean;
  exclude: readonly string[];
  context: ContextPack | null;
  image: { mimeType: string; base64: string } | null;
};

const newTurnId = () => (crypto.randomUUID ? crypto.randomUUID() : `turn-${Date.now()}-${Math.random().toString(36).slice(2)}`);

function remember(id: string | null) {
  try {
    if (id) localStorage.setItem(ACTIVE_KEY, id);
    else localStorage.removeItem(ACTIVE_KEY);
  } catch {
    // Only a convenience: the conversation itself is on the server.
  }
}

/**
 * One conversation and its one turn in flight. A question shows while it is on its way; if it fails or
 * is cancelled it goes back in the writing area and was never part of the conversation.
 */
export function useTutorChat(settings: Settings) {
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [messages, setMessages] = useState<StoredMessage[]>([]);
  const [pending, setPending] = useState("");
  const [phase, setPhase] = useState<TurnPhase>("idle");
  const [stage, setStage] = useState<TurnStage | null>(null);
  /** The reply as it is written, where the connection streams. Never saved: the finished reply replaces it. */
  const [replyDraft, setReplyDraft] = useState<ReplyDraft>(null);
  /** A streamed reply's cards already on screen, which don't arrive a second time when it is finished. */
  const [shownParts, setShownParts] = useState<{ id: string; count: number } | null>(null);
  const [failure, setFailure] = useState<TutorFailure | null>(null);
  const [draft, setDraft] = useSavedText("tutor");
  const [loaded, setLoaded] = useState(false);
  const [openFailed, setOpenFailed] = useState(false);
  const inFlight = useRef<{ turnId: string; controller: AbortController } | null>(null);
  /** Kept so that « Réessayer » is the same turn: if it did save, no second call is spent. */
  const failedTurn = useRef<{ turnId: string; text: string; form: TutorForm } | null>(null);

  const open = useCallback(async (id: string) => {
    setOpenFailed(false);
    try {
      const conversation = await fetchConversation(id);
      if (!conversation) {
        remember(null);
        return false;
      }
      if (inFlight.current) return false;
      setConversationId(conversation.id);
      setTitle(conversation.title);
      setMessages(conversation.messages);
      setPhase("idle");
      setFailure(null);
      setPending("");
      remember(conversation.id);
      return true;
    } catch {
      setOpenFailed(true);
      return false;
    }
  }, []);

  useEffect(() => {
    if (!settings.active) return;
    let live = true;
    void (async () => {
      let active: string | null = null;
      try {
        await importLegacyHistoryOnce(localStorage);
        active = localStorage.getItem(ACTIVE_KEY);
      } catch {
        // No storage, or the import failed: it tries again next time.
      }
      if (active && live) await open(active);
      if (live) setLoaded(true);
    })();
    return () => {
      live = false;
    };
  }, [open, settings.active]);

  const startNew = useCallback(() => {
    // Leaving a turn behind stops it too: its reply would be saved into a conversation left behind.
    const leaving = inFlight.current;
    if (leaving) {
      leaving.controller.abort();
      void cancelTutorTurn(leaving.turnId);
    }
    inFlight.current = null;
    failedTurn.current = null;
    setConversationId(null);
    setTitle("");
    setMessages([]);
    setPending("");
    setReplyDraft(null);
    setPhase("idle");
    setFailure(null);
    setDraft("");
    remember(null);
  }, []);

  const run = useCallback(
    async (text: string, turnId: string, form: TutorForm) => {
      const controller = new AbortController();
      inFlight.current = { turnId, controller };
      setPending(text);
      setDraft("");
      setPhase("sending");
      setFailure(null);
      setStage(null);
      setReplyDraft(null);
      let drafted = 0;
      const asking = setInterval(() => {
        void fetchTurnStage(turnId).then((now) => {
          if (inFlight.current?.turnId === turnId) setStage(now);
        });
      }, STAGE_POLL_MS);
      const result = await sendTutorTurn(
        {
          provider: settings.provider,
          form,
          level: settings.level,
          depth: settings.depth,
          frenchOnly: settings.frenchOnly,
          conversationId: conversationId ?? undefined,
          turnId,
          text,
          exclude: settings.exclude,
          context: settings.context ?? undefined,
          image: settings.image ?? undefined,
        },
        controller.signal,
        (next) => {
          if (inFlight.current?.turnId !== turnId) return;
          // The text being written becomes the last part, which shouldn't arrive a second time either.
          drafted = next ? next.parts.length + (next.writing ? 1 : 0) : 0;
          setReplyDraft(next);
        },
      ).finally(() => clearInterval(asking));
      setStage(null);
      // Cancelled here, or moved on to another conversation: this answer is no longer wanted.
      if (inFlight.current?.turnId !== turnId) return;
      inFlight.current = null;
      setPending("");
      setReplyDraft(null);
      if (result.ok) {
        failedTurn.current = null;
        const { reply } = result;
        setConversationId(reply.conversationId);
        setTitle(reply.title);
        setShownParts(drafted ? { id: reply.tutor.id, count: drafted } : null);
        setMessages((now) => [...now, reply.learner, reply.tutor]);
        setPhase("idle");
        remember(reply.conversationId);
        return;
      }
      setDraft(text);
      if (result.failure.code === "stopped") {
        // Stopped from the job list, not from this screen. It reads the same.
        failedTurn.current = null;
        setPhase("cancelled");
        return;
      }
      failedTurn.current = { turnId, text, form };
      setFailure(result.failure);
      setPhase("failed");
      if (result.failure.code === "not_found") {
        setConversationId(null);
        setMessages([]);
        setTitle("");
        remember(null);
      }
    },
    [conversationId, settings],
  );

  const send = useCallback(
    (raw: string, form: TutorForm = "full") => {
      const text = raw.trim();
      if (!text || inFlight.current) return;
      // Same words after a failure: the same turn. Different words: a new one.
      const turnId = failedTurn.current?.text === text ? failedTurn.current.turnId : newTurnId();
      void run(text, turnId, form);
    },
    [run],
  );

  const retry = useCallback(() => {
    const failed = failedTurn.current;
    if (failed && !inFlight.current) void run(failed.text, failed.turnId, failed.form);
  }, [run]);

  const cancel = useCallback(() => {
    const current = inFlight.current;
    if (!current) return;
    inFlight.current = null;
    current.controller.abort();
    setDraft(pending);
    setPending("");
    setReplyDraft(null);
    setPhase("cancelled");
    void cancelTutorTurn(current.turnId);
  }, [pending]);

  /** The learner's own name for this conversation. */
  const rename = useCallback(
    async (next: string) => {
      if (!conversationId) return false;
      const done = await renameConversation(conversationId, next);
      if (done) setTitle(next);
      return done;
    },
    [conversationId],
  );

  const clearNotice = useCallback(() => {
    setPhase((now) => (now === "sending" ? now : "idle"));
    setFailure(null);
  }, []);

  return {
    conversationId,
    title,
    messages,
    pending,
    replyDraft,
    shownParts,
    phase,
    stage,
    failure,
    draft,
    setDraft,
    loaded,
    openFailed,
    open,
    startNew,
    send,
    retry,
    cancel,
    rename,
    /** Renamed elsewhere (the history): only the header follows. */
    renamed: (id: string, next: string) => {
      if (id === conversationId) setTitle(next);
    },
    clearNotice,
  };
}
