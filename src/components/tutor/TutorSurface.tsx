"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import Surface from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import { AddIcon, CloseIcon, ExpandIcon, HistoryIcon, iconSize } from "@/components/ui/icons";
import { runTutorAction, type TutorActionContext } from "@/lib/tutor/actions";
import { useTutorLook, type TutorLook } from "@/lib/tutor/look";
import { replyToText } from "@/lib/tutor/parts";
import type { TutorForm } from "@/lib/tutor/prompt";
import { composeStarters } from "@/lib/tutor/starters";
import AttachedControl from "./AttachedControl";
import Composer from "./Composer";
import { EmptyState } from "./EmptyState";
import HistoryPanel from "./HistoryPanel";
import LevelControl from "./LevelControl";
import MessageList from "./MessageList";
import { NextChoices, NextSteps } from "./NextOptions";
import { TurnNotice } from "./TurnNotice";
import { useTutor } from "./TutorProvider";
import s from "./TutorPage.module.css";

/** TEMPORARY: the review's switch between the two looks. Goes once the user picks. */
function LookSwitch({ look, onLook }: { look: TutorLook; onLook: (look: TutorLook) => void }) {
  return (
    <Tabs
      label="Aperçu du tuteur"
      size="row"
      value={look}
      onChange={onLook}
      items={[
        { id: "restyle", label: "Restyle" },
        { id: "rethink", label: "Repensé" },
      ]}
      className={s.lookSwitch}
    />
  );
}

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
  const [look, setLook] = useTutorLook();
  const [showHistory, setShowHistory] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  const composer = useRef<HTMLTextAreaElement>(null);
  const mini = form === "mini";
  const rethink = look === "rethink";

  useEffect(activate, [activate]);
  useEffect(() => {
    if (focusRequest) composer.current?.focus();
  }, [focusRequest]);

  const empty = !chat.messages.length && !chat.pending;
  const sending = chat.phase === "sending";
  const noConnection = session.offline || chat.failure?.code === "no_connection";
  const send = (text: string) => chat.send(text, form);
  const onAction = (action: Parameters<typeof runTutorAction>[0]) =>
    runTutorAction(action, {
      conversationId: chat.conversationId ?? undefined,
      level: session.level as TutorActionContext["level"],
    });

  // The latest reply's options, live until the learner sends something else.
  const lastReply = chat.messages.at(-1)?.role === "tutor" ? chat.messages.at(-1) : undefined;
  const liveNext = !sending && !noConnection ? (lastReply?.next ?? null) : null;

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

  const attachedControl = (
    <AttachedControl
      image={session.image}
      onRemoveImage={session.removeImage}
      state={attached}
      pack={session.pack}
      onRemovePack={() => session.setPack(null)}
      limit={mini ? 1 : undefined}
    />
  );

  const composerBox = (
    <Composer
      ref={composer}
      value={chat.draft}
      onChange={chat.setDraft}
      onSend={send}
      sending={sending}
      disabled={noConnection}
      waitingForConnection={!session.ready || !chat.loaded}
      onImage={attached.imagesAccepted ? session.attachImage : undefined}
      placeholder={rethink && liveNext ? "Ou écrivez votre réponse…" : undefined}
      flat={rethink}
      attached={attachedControl}
    />
  );

  const notices = (
    <>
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
    </>
  );

  // Restyle: the conversation sits in one glass panel. Rethink: each turn is its own panel on the wash.
  const stage = (children: ReactNode) =>
    rethink ? (
      <div className={s.stage} data-stage>
        {children}
      </div>
    ) : (
      <Surface as="div" material="panel" padding="none" className={s.stage} data-stage>
        {children}
      </Surface>
    );

  return (
    <div
      className={s.surface}
      data-tutor-surface={form}
      data-look={look}
      data-ready={(chat.loaded && (session.ready || session.offline)) || undefined}
      data-history-open={showHistory || undefined}
    >
      {showHistory && !mini && (
        <Surface as="aside" material="panel" padding="none" className={s.aside}>
          {history}
        </Surface>
      )}
      <section className={s.main} aria-label="Conversation avec le tuteur">
        <header className={s.head}>
          <h1 className={s.title}>{chat.title || "Tuteur"}</h1>
          <div className={s.headTools}>
            <LookSwitch look={look} onLook={setLook} />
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
            {stage(
              empty ? (
                <div className={s.scroller} data-tutor-scroller>
                  {chat.loaded && (
                    <EmptyState
                      look={look}
                      starters={composeStarters(
                        session.pack,
                        attached.items.filter((item) => !attached.excluded.includes(item.key)).flatMap((item) => item.starter ?? []),
                        mini ? 3 : 4,
                      )}
                      disabled={noConnection}
                      onStarter={send}
                    />
                  )}
                </div>
              ) : (
                <MessageList
                  look={look}
                  live={!rethink && !sending && !noConnection}
                  messages={chat.messages}
                  pending={chat.pending}
                  onAction={onAction}
                  onSend={send}
                  copyText={(message) => replyToText(message.parts)}
                />
              ),
            )}
            {rethink ? (
              // « À vous » : the learner's turn, in one place: the tutor's options, then the writing area.
              <div className={s.dock}>
                {notices}
                <Surface as="div" material="panel" padding="none" className={s.yourTurn} data-your-turn>
                  {liveNext && (liveNext.choices.length > 0 || liveNext.steps.length > 0) && (
                    <div className={s.yourTurnOptions} key={lastReply?.id}>
                      {liveNext.choices.length > 0 && (
                        <NextChoices choices={liveNext.choices} onSend={send} layout={mini ? "row" : "grid"} />
                      )}
                      <NextSteps
                        next={liveNext}
                        onSend={send}
                        onAction={onAction}
                        layout={mini ? "pills" : "cards"}
                        order={liveNext.choices.length}
                      />
                    </div>
                  )}
                  {composerBox}
                </Surface>
              </div>
            ) : (
              <div className={s.dock}>
                {notices}
                {composerBox}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
