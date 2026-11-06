"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import { HistoryIcon, AddIcon, iconSize } from "@/components/ui/icons";
import { replyToText, type TutorAction } from "@/lib/tutor/parts";
import { useAIProvider } from "@/lib/use-ai-provider";
import AttachedControl, { useAttachedContext } from "./AttachedControl";
import Composer from "./Composer";
import { EmptyState, fixedStarters } from "./EmptyState";
import HistoryPanel from "./HistoryPanel";
import LevelControl, { useLevelSettings } from "./LevelControl";
import MessageList from "./MessageList";
import { TurnNotice } from "./TurnNotice";
import { useTutorChat } from "./useTutorChat";
import s from "./TutorPage.module.css";

/**
 * Only the two actions that need nothing new are wired here. T.3c owns the buttons and adds the rest.
 */
async function runAction(action: TutorAction, conversationId: string | null) {
  if (action.type === "open-lesson" && action.href) window.location.assign(action.href);
  if (action.type === "save-note")
    await fetch("/api/tutor/notes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: action.text, conversationId: conversationId ?? undefined }),
    });
}

/** The tutor as a full page, in direction A · Le fil: one conversation column. */
export default function TutorPage() {
  const { provider, ready, error: providerError } = useAIProvider();
  const offline = !!providerError || (ready && provider === "manual");
  const { level, setLevel, frenchOnly, setFrenchOnly } = useLevelSettings();
  const attached = useAttachedContext(provider, ready && !offline);
  const chat = useTutorChat({ provider, level, frenchOnly, exclude: attached.excluded });
  const [showHistory, setShowHistory] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  const composer = useRef<HTMLTextAreaElement>(null);

  const empty = !chat.messages.length && !chat.pending;
  const sending = chat.phase === "sending";
  const noConnection = offline || chat.failure?.code === "no_connection";

  // The list behind the history changes with every saved turn.
  const saved = chat.messages.length;
  useEffect(() => setHistoryVersion((now) => now + 1), [saved]);

  const startNew = useCallback(() => {
    chat.startNew();
    attached.restore();
    setShowHistory(false);
    composer.current?.focus();
  }, [chat, attached]);

  return (
    <div
      className={s.root}
      data-tutor-page
      data-ready={(chat.loaded && (ready || !!providerError)) || undefined}
      data-sending={sending || undefined}
      data-history-open={showHistory || undefined}
    >
      {showHistory && (
        <aside className={s.aside}>
          <HistoryPanel
            activeId={chat.conversationId}
            version={historyVersion}
            onOpen={async (id) => {
              // Opening another conversation is the same as cancelling this turn.
              if (sending) chat.cancel();
              if (await chat.open(id)) setShowHistory(false);
              else setHistoryVersion((now) => now + 1);
            }}
            onDeleted={(id) => {
              if (id === chat.conversationId) chat.startNew();
            }}
          />
        </aside>
      )}
      <section className={s.main} aria-label="Conversation avec le tuteur">
        <header className={s.head}>
          <h1 className={s.title}>{chat.title || "Tuteur"}</h1>
          <div className={s.headTools}>
            <LevelControl level={level} onLevel={setLevel} frenchOnly={frenchOnly} onFrenchOnly={setFrenchOnly} />
            <ControlGroup aria-label="Conversation" data-head-capsule>
              <ControlButton
                variant="icon"
                tooltip="Historique"
                aria-pressed={showHistory}
                onClick={() => setShowHistory((now) => !now)}
              >
                <HistoryIcon size={iconSize.md} />
              </ControlButton>
              <ControlButton variant="icon" tooltip="Nouvelle conversation" onClick={startNew}>
                <AddIcon size={iconSize.md} />
              </ControlButton>
            </ControlGroup>
          </div>
        </header>
        {empty ? (
          <div className={s.scroller} data-tutor-scroller>
            {chat.loaded && (
              <EmptyState starters={fixedStarters} disabled={noConnection} onStarter={chat.send} />
            )}
          </div>
        ) : (
          <MessageList
            messages={chat.messages}
            pending={chat.pending}
            onAction={(action) => runAction(action, chat.conversationId)}
            copyText={(message) => replyToText(message.parts)}
          />
        )}
        <div className={s.dock}>
          <TurnNotice
            phase={chat.phase}
            failure={chat.failure}
            offline={noConnection}
            openFailed={chat.openFailed}
            onCancel={chat.cancel}
            onRetry={chat.retry}
          />
          <Composer
            ref={composer}
            value={chat.draft}
            onChange={chat.setDraft}
            onSend={chat.send}
            sending={sending}
            disabled={noConnection}
            waitingForConnection={!ready || !chat.loaded}
            attached={<AttachedControl state={attached} />}
          />
        </div>
      </section>
    </div>
  );
}
