// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import PageWash from "@/components/ui/PageWash";
import { AddIcon, BackIcon, CloseIcon, ContinueIcon, EditIcon, GoIcon as ActionsIcon, ExpandIcon, HistoryIcon, ReplyChoiceIcon as AnswerIcon, iconSize } from "@/components/ui/icons";
import { runTutorAction, type TutorActionContext } from "@/lib/tutor/actions";
import { motionMs } from "@/lib/motion";
import { usePlaceGlide } from "@/lib/use-glide";
import { replyToText } from "@/lib/tutor/parts";
import type { TutorForm } from "@/lib/tutor/prompt";
import { composeStarters } from "@/lib/tutor/starters";
import AttachedControl from "./AttachedControl";
import Composer from "./Composer";
import RenameField from "./RenameField";
import DepthControl from "./DepthControl";
import { Greeting, MiniStart, Starters } from "./EmptyState";
import HistoryPanel from "./HistoryPanel";
import LevelControl from "./LevelControl";
import MessageList from "./MessageList";
import { NextChoices, NextSteps } from "./NextOptions";
import { TurnNotice } from "./TurnNotice";
import { useTutor } from "./TutorProvider";
import s from "./TutorPage.module.css";

/**
 * The full page is plain, except the start of a new chat, which sits on the flag colours. The first
 * message sends them drifting apart (PageWash `dispersing`); they come back with a new conversation.
 */
function StartWash({ shown }: { shown: boolean }) {
  const [present, setPresent] = useState(shown);
  const [dispersing, setDispersing] = useState(false);
  useEffect(() => {
    if (shown) {
      setPresent(true);
      setDispersing(false);
      return;
    }
    if (!present) return;
    setDispersing(true);
    const timer = setTimeout(() => {
      setPresent(false);
      setDispersing(false);
    }, motionMs("--motion-disperse"));
    return () => clearTimeout(timer);
    // Only the change of `shown` starts or stops it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);
  return present ? <PageWash dispersing={dispersing} /> : null;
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
  const [showHistory, setShowHistory] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  const composer = useRef<HTMLTextAreaElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const mini = form === "mini";

  useEffect(activate, [activate]);
  // Another conversation, or a new one: the name being edited was the old one's.
  useEffect(() => setRenaming(false), [chat.conversationId]);
  useEffect(() => {
    if (focusRequest) composer.current?.focus();
  }, [focusRequest]);

  const empty = !chat.messages.length && !chat.pending;
  usePlaceGlide([dock], empty && !mini);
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

  /** In the window, the conversations are a page behind the chat. */
  const behind = mini && showHistory;
  const startNew = () => {
    session.startNew();
    setShowHistory(false);
  };
  const starters = composeStarters(
    session.pack,
    attached.items.filter((item) => !attached.excluded.includes(item.key)).flatMap((item) => item.starter ?? []),
    mini ? 3 : 4,
  );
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
      onRenamed={chat.renamed}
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
      placeholder={liveNext?.choices.length ? "Ou écrivez votre réponse…" : undefined}
      attached={attachedControl}
      tools={
        <>
          <LevelControl level={session.level} onLevel={session.setLevel} frenchOnly={session.frenchOnly} onFrenchOnly={session.setFrenchOnly} />
          <DepthControl depth={session.depth} onDepth={session.setDepth} />
        </>
      }
    />
  );

  const notices = (
    <>
      <TurnNotice
        phase={chat.phase}
        stage={chat.stage}
        writing={!!chat.replyDraft}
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

  return (
    <div
      className={s.surface}
      data-tutor-surface={form}
      data-ready={(chat.loaded && (session.ready || session.offline)) || undefined}
      data-history-open={showHistory || undefined}
    >
      {!mini && <StartWash shown={empty && chat.loaded} />}
      {showHistory && !mini && (
        <aside className={s.aside}>{history}</aside>
      )}
      <section className={s.main} aria-label="Conversation avec le tuteur">
        <header className={s.head}>
          {renaming && chat.conversationId ? (
            <RenameField
              title={chat.title}
              onSave={async (next) => {
                const done = await chat.rename(next);
                if (done) setHistoryVersion((now) => now + 1);
                return done;
              }}
              onClose={() => setRenaming(false)}
            />
          ) : (
            <div className={s.titleRow}>
              {behind && (
                <ControlButton variant="icon" tooltip="Retour" onClick={() => setShowHistory(false)}>
                  <BackIcon size={iconSize.md} />
                </ControlButton>
              )}
              <h1 className={s.title} data-named={(!behind && chat.title) ? "" : undefined}>{behind ? "Vos conversations" : chat.title || "Tuteur"}</h1>
              {chat.conversationId && !behind && (
                <ControlButton
                  variant="icon"
                  size="inline"
                  tooltip="Renommer la conversation"
                  className={s.toolButton}
                  data-rename-open
                  onClick={() => setRenaming(true)}
                >
                  <EditIcon size={iconSize.sm} />
                </ControlButton>
              )}
            </div>
          )}
          <div className={s.headTools}>
            {!mini && (
              <>
                <ControlButton variant="icon" tooltip="Historique" aria-pressed={showHistory} onClick={() => setShowHistory((now) => !now)}>
                  <HistoryIcon size={iconSize.md} />
                </ControlButton>
                <ControlButton variant="icon" tooltip="Nouvelle conversation" onClick={startNew}>
                  <AddIcon size={iconSize.md} />
                </ControlButton>
              </>
            )}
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
          </div>
        </header>
        {mini && showHistory ? (
          <div className={s.panelHistory}>
            {history}
            <div className={s.foot}>
              <ControlButton variant="primary" size="row" icon={<AddIcon size={iconSize.md} aria-hidden="true" />} onClick={startNew}>
                Nouvelle conversation
              </ControlButton>
            </div>
          </div>
        ) : (
          // Empty, the greeting and the writing box sit in the middle with ways to start beneath; the
          // first message sends the box gliding down to the foot, as in any chat.
          <div className={s.body} data-empty-chat={(empty && !mini) || undefined}>
            <div className={s.stage} data-stage>
              {empty ? (
                chat.loaded && (mini ? <MiniStart starters={noConnection ? [] : starters} onStarter={send} /> : <Greeting />)
              ) : (
                <MessageList
                  messages={chat.messages}
                  pending={chat.pending}
                  replyDraft={chat.replyDraft}
                  shownParts={chat.shownParts}
                  onAction={onAction}
                  onSend={send}
                  copyText={(message) => replyToText(message.parts)}
                />
              )}
            </div>
            {/* Beneath the conversation, as in any chat: the options just above the writing box. */}
            <div className={s.dock} ref={dock}>
              {notices}
              {liveNext && (liveNext.choices.length > 0 || liveNext.steps.length > 0) && (
                // Three kinds, kept apart: the tutor's question waits for an answer first; ideas to go on
                // are quieter; actions sit on their own.
                <div className={s.options} key={lastReply?.id} data-live-options>
                  {liveNext.choices.length > 0 && (
                    <section className={s.optionGroup} data-group="answer" aria-label="Votre réponse">
                      <span className={s.optionLabel}>
                        <AnswerIcon size={iconSize.sm} /> Votre réponse
                      </span>
                      <NextChoices choices={liveNext.choices} onSend={send} layout={mini ? "row" : "grid"} />
                    </section>
                  )}
                  {liveNext.steps.some((step) => step.kind === "reply") && (
                    <section className={s.optionGroup} data-group="ideas" aria-label="Pour continuer">
                      <span className={s.optionLabel}>
                        <ContinueIcon size={iconSize.sm} /> {liveNext.choices.length ? "Ou bien" : "Pour continuer"}
                      </span>
                      <NextSteps next={liveNext} only="reply" layout="chips" onSend={send} onAction={onAction} order={liveNext.choices.length} />
                    </section>
                  )}
                  {liveNext.steps.some((step) => step.kind === "action") && (
                    <section className={s.optionGroup} data-group="actions" aria-label="Actions">
                      <span className={s.optionLabel}>
                        <ActionsIcon size={iconSize.sm} /> Actions
                      </span>
                      <NextSteps next={liveNext} only="action" label="Actions" onSend={send} onAction={onAction} order={liveNext.choices.length + 3} />
                    </section>
                  )}
                </div>
              )}
              {composerBox}
              {mini && (
                <div className={s.foot}>
                  <ControlButton size="row" icon={<HistoryIcon size={iconSize.md} aria-hidden="true" />} onClick={() => setShowHistory(true)}>
                    Conversations
                  </ControlButton>
                  {!empty && (
                    <ControlButton size="row" icon={<AddIcon size={iconSize.md} aria-hidden="true" />} onClick={startNew}>
                      Nouvelle
                    </ControlButton>
                  )}
                </div>
              )}
              {empty && !mini && chat.loaded && !noConnection && <Starters starters={starters} onStarter={send} />}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
