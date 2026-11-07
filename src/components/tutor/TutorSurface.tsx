"use client";

import { useEffect, useRef, useState } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import { AddIcon, CloseIcon, ExpandIcon, HistoryIcon, iconSize } from "@/components/ui/icons";
import { runTutorAction, type TutorActionContext } from "@/lib/tutor/actions";
import { replyToText } from "@/lib/tutor/parts";
import type { TutorForm } from "@/lib/tutor/prompt";
import { composeStarters } from "@/lib/tutor/starters";
import AttachedControl from "./AttachedControl";
import Composer from "./Composer";
import { EmptyState } from "./EmptyState";
import HistoryPanel from "./HistoryPanel";
import LevelControl from "./LevelControl";
import MessageList from "./MessageList";
import { TurnNotice } from "./TurnNotice";
import { useTutor } from "./TutorProvider";
import s from "./TutorPage.module.css";

/** The tutor itself, in either form. The form sets the width and how much sits in the header. */
export default function TutorSurface({
  form,
  onExpand,
  onClose,
}: {
  form: TutorForm;
  onExpand?: () => void;
  onClose?: () => void;
}) {
  const session = useTutor();
  const { chat, attached, activate, focusRequest } = session;
  const [showHistory, setShowHistory] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  const composer = useRef<HTMLTextAreaElement>(null);
  const mini = form === "mini";

  useEffect(activate, [activate]);
  useEffect(() => {
    if (focusRequest) composer.current?.focus();
  }, [focusRequest]);

  const empty = !chat.messages.length && !chat.pending;
  const sending = chat.phase === "sending";
  const noConnection = session.offline || chat.failure?.code === "no_connection";

  // The list behind the history changes with every saved turn.
  const saved = chat.messages.length;
  useEffect(() => setHistoryVersion((now) => now + 1), [saved]);

  const history = (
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
  );

  return (
    <div
      className={s.surface}
      data-tutor-surface={form}
      data-ready={(chat.loaded && (session.ready || session.offline)) || undefined}
      data-history-open={showHistory || undefined}
    >
      {showHistory && !mini && <aside className={s.aside}>{history}</aside>}
      <section className={s.main} aria-label="Conversation avec le tuteur">
        <header className={s.head}>
          <h1 className={s.title}>{chat.title || "Tuteur"}</h1>
          <div className={s.headTools}>
            <LevelControl
              compact={mini}
              level={session.level}
              onLevel={session.setLevel}
              frenchOnly={session.frenchOnly}
              onFrenchOnly={session.setFrenchOnly}
            />
            <ControlGroup aria-label="Conversation" data-head-capsule>
              <ControlButton
                variant="icon"
                tooltip="Historique"
                aria-pressed={showHistory}
                onClick={() => setShowHistory((now) => !now)}
              >
                <HistoryIcon size={iconSize.md} />
              </ControlButton>
              <ControlButton
                variant="icon"
                tooltip="Nouvelle conversation"
                onClick={() => {
                  session.startNew();
                  setShowHistory(false);
                }}
              >
                <AddIcon size={iconSize.md} />
              </ControlButton>
              {onExpand && (
                <ControlButton variant="icon" tooltip="Ouvrir en grand" onClick={onExpand}>
                  <ExpandIcon size={iconSize.md} />
                </ControlButton>
              )}
              {onClose && (
                <ControlButton variant="icon" tooltip="Fermer" onClick={onClose}>
                  <CloseIcon size={iconSize.md} />
                </ControlButton>
              )}
            </ControlGroup>
          </div>
        </header>
        {mini && showHistory ? (
          <div className={s.panelHistory}>{history}</div>
        ) : (
          <>
            {empty ? (
              <div className={s.scroller} data-tutor-scroller>
                {chat.loaded && (
                  <EmptyState
                    starters={composeStarters(
                      session.pack,
                      attached.items.filter((item) => !attached.excluded.includes(item.key)).flatMap((item) => item.starter ?? []),
                      mini ? 3 : 4,
                    )}
                    disabled={noConnection}
                    onStarter={(text) => chat.send(text, form)}
                  />
                )}
              </div>
            ) : (
              <MessageList
                messages={chat.messages}
                pending={chat.pending}
                onAction={(action) =>
                  runTutorAction(action, {
                    conversationId: chat.conversationId ?? undefined,
                    level: session.level as TutorActionContext["level"],
                  })
                }
                copyText={(message) => replyToText(message.parts)}
              />
            )}
            <div className={s.dock}>
              <TurnNotice
                phase={chat.phase}
                stage={chat.stage}
                failure={chat.failure}
                offline={noConnection}
                openFailed={chat.openFailed}
                onCancel={chat.cancel}
                onRetry={chat.retry}
              />
              {session.imageError && (
                <p className={s.quietNotice} role="alert" data-image-error>
                  {session.imageError}
                </p>
              )}
              <Composer
                ref={composer}
                value={chat.draft}
                onChange={chat.setDraft}
                onSend={(text) => chat.send(text, form)}
                sending={sending}
                disabled={noConnection}
                waitingForConnection={!session.ready || !chat.loaded}
                onImage={attached.imagesAccepted ? session.attachImage : undefined}
                attached={
                  <AttachedControl
                    image={session.image}
                    onRemoveImage={session.removeImage}
                    state={attached}
                    pack={session.pack}
                    onRemovePack={() => session.setPack(null)}
                    limit={mini ? 1 : undefined}
                  />
                }
              />
            </div>
          </>
        )}
      </section>
    </div>
  );
}
