// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import { CloseIcon, ExpandIcon, HistoryIcon, iconSize } from "@/components/ui/icons";
import {
  conversation,
  conversationTitle,
  lessonStarters,
  longQuestion,
  longReply,
  planStarters,
  waitQuestion,
  type DirectionProps,
  type Message,
} from "./content";
import {
  AttachedChips,
  Composer,
  ControlGroup,
  HistoryPanel,
  LevelControl,
  NewChatButton,
  PartView,
  ReplyTools,
  Rich,
  StarterList,
  TurnNotice,
  useAttached,
  useScrollTo,
  useTurn,
} from "./kit";
import LessonBackdrop from "./LessonBackdrop";
import s from "./thread.module.css";

function messagesFor(scene: string): Message[] {
  if (scene === "long") return [longQuestion, longReply];
  if (scene === "first") return [];
  if (scene === "chat" || scene === "history") return conversation;
  return conversation.slice(0, 4);
}

function Thread({ messages, question }: { messages: Message[]; question: boolean }) {
  return (
    <div className={s.thread}>
      {messages.map((message) =>
        message.from === "learner" ? (
          <div key={message.id} className={s.me} data-at={message.at}>
            <Rich text={message.text ?? ""} />
          </div>
        ) : (
          <div key={message.id} className={s.reply}>
            {message.parts?.map((part) => <PartView key={part.id} part={part} />)}
            <ReplyTools />
          </div>
        ),
      )}
      {question && (
        <div className={`${s.me} motion-enter`}>
          <Rich text={waitQuestion} />
        </div>
      )}
    </div>
  );
}

/** A: one conversation column. Replies are text on the page, with cards where they earn it. */
export default function ThreadDirection({ form, scene, at, images }: DirectionProps) {
  const attached = useAttached(form);
  const turn = useTurn(scene);
  const [showHistory, setShowHistory] = useState(scene === "history");
  const scroller = useScrollTo(at, [showHistory, turn.phase]);
  const mini = form === "mini";
  const empty = scene === "first";
  const talk = (
    <>
      <div className={s.scroller} ref={scroller} data-scroller>
        {empty ? (
          <div className={s.first}>
            <h2 className={s.firstTitle}>
              {mini ? "Une question sur ce texte ?" : "Bonjour ! On travaille sur quoi ?"}
            </h2>
            <StarterList starters={mini ? lessonStarters : planStarters} />
          </div>
        ) : (
          <Thread messages={messagesFor(scene)} question={turn.questionShown} />
        )}
      </div>
      <div className={s.dock}>
        <TurnNotice turn={turn} />
        <Composer
          className={s.composer}
          attached={<AttachedChips state={attached} limit={mini ? 1 : 99} />}
          draft={turn.draft}
          disabled={turn.phase === "offline"}
          images={images}
        />
      </div>
    </>
  );
  const head = (
    <header className={s.head}>
      <h2 className={s.title}>{empty ? "Tuteur" : conversationTitle}</h2>
      <div className={s.headTools}>
        <LevelControl compact={mini} />
        <ControlGroup aria-label="Conversation">
          <ControlButton
            variant="icon"
            tooltip="Historique"
            aria-pressed={showHistory}
            onClick={() => setShowHistory((now) => !now)}
          >
            <HistoryIcon size={iconSize.md} />
          </ControlButton>
          <NewChatButton />
          {mini && (
            <>
              <ControlButton variant="icon" tooltip="Ouvrir en grand">
                <ExpandIcon size={iconSize.md} />
              </ControlButton>
              <ControlButton variant="icon" tooltip="Fermer">
                <CloseIcon size={iconSize.md} />
              </ControlButton>
            </>
          )}
        </ControlGroup>
      </div>
    </header>
  );
  if (mini)
    return (
      <>
        <LessonBackdrop />
        <section className={`${s.window} material-surface motion-enter`} data-tutor-window>
          {head}
          {showHistory ? (
            <div className={s.windowHistory}>
              <HistoryPanel active="h1" onOpen={() => setShowHistory(false)} />
            </div>
          ) : (
            talk
          )}
        </section>
      </>
    );
  return (
    <div className={s.full} data-history-open={showHistory || undefined} data-tutor-page>
      {showHistory && (
        <aside className={s.aside}>
          <HistoryPanel active="h1" onOpen={() => setShowHistory(false)} />
        </aside>
      )}
      <section className={s.main}>
        {head}
        {talk}
      </section>
    </div>
  );
}
