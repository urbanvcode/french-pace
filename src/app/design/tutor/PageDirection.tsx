// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
import {
  BackIcon,
  CloseIcon,
  ContinueIcon,
  ExpandIcon,
  HistoryIcon,
  iconSize,
} from "@/components/ui/icons";
import SurfaceButton from "@/components/ui/SurfaceButton";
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
  useTurn,
} from "./kit";
import LessonBackdrop from "./LessonBackdrop";
import s from "./page.module.css";

type Exchange = { question: string; reply?: Message; at?: string };

function exchangesFor(scene: string, phase: string): Exchange[] {
  const source: Message[] =
    scene === "long"
      ? [longQuestion, longReply]
      : scene === "chat" || scene === "history"
        ? conversation
        : conversation.slice(0, 4);
  const list: Exchange[] = [];
  for (let i = 0; i < source.length; i += 2)
    list.push({ question: source[i].text ?? "", reply: source[i + 1], at: source[i].at });
  if (phase === "wait") list.push({ question: waitQuestion });
  return list;
}

function ExchangePage({
  exchange,
  title = "large",
  after,
}: {
  exchange: Exchange;
  title?: "large" | "small";
  after?: ReactNode;
}) {
  return (
    <article className={s.article} key={exchange.question} data-exchange={exchange.at}>
      <h2 className={title === "large" ? s.question : s.questionSmall}>
        <Rich text={exchange.question} />
      </h2>
      <div className={`${s.parts} motion-enter`}>
        {exchange.reply?.parts?.map((part) => <PartView key={part.id} part={part} />)}
        {exchange.reply && <ReplyTools />}
        {after}
      </div>
    </article>
  );
}

function Pager({
  at,
  count,
  onChange,
}: {
  at: number;
  count: number;
  onChange: (next: number) => void;
}) {
  return (
    <ControlGroup aria-label="Questions de cette conversation" className={s.pager}>
      <ControlButton
        variant="icon"
        tooltip="Question précédente"
        disabled={at === 0}
        onClick={() => onChange(at - 1)}
      >
        <BackIcon size={iconSize.md} />
      </ControlButton>
      <span className={s.pagerCount} data-pager>
        {at + 1} / {count}
      </span>
      <ControlButton
        variant="icon"
        tooltip="Question suivante"
        disabled={at === count - 1}
        onClick={() => onChange(at + 1)}
      >
        <ContinueIcon size={iconSize.md} />
      </ControlButton>
    </ControlGroup>
  );
}

/** C: one question and its answer at a time, set like a page to read. */
export default function PageDirection({ form, scene, at, images }: DirectionProps) {
  const attached = useAttached(form);
  const turn = useTurn(scene);
  const exchanges = exchangesFor(scene, turn.phase);
  const start = exchanges.findIndex((item) => item.at && item.at === at);
  const [index, setIndex] = useState(start >= 0 ? start : at === "end" ? exchanges.length - 1 : 0);
  const [showHistory, setShowHistory] = useState(scene === "history");
  const current = exchanges[Math.min(index, exchanges.length - 1)];
  const empty = scene === "first";
  const mini = form === "mini";
  const historyButton = (
    <ControlButton
      variant="icon"
      tooltip="Historique"
      aria-pressed={showHistory}
      onClick={() => setShowHistory((now) => !now)}
    >
      <HistoryIcon size={iconSize.md} />
    </ControlButton>
  );

  if (mini) {
    return (
      <>
        <LessonBackdrop />
        <div className={s.spot} data-tutor-window>
          <section className={`${s.spotCard} material-surface motion-enter`}>
            <header className={s.spotHead}>
              {!empty && !showHistory ? (
                <Pager at={index} count={exchanges.length} onChange={setIndex} />
              ) : (
                <h2 className={s.spotTitle}>{showHistory ? "Historique" : "Tuteur"}</h2>
              )}
              <div className={s.tools}>
                <LevelControl compact />
                <ControlGroup aria-label="Conversation">
                  {historyButton}
                  <NewChatButton />
                  <ControlButton variant="icon" tooltip="Ouvrir en grand">
                    <ExpandIcon size={iconSize.md} />
                  </ControlButton>
                  <ControlButton variant="icon" tooltip="Fermer">
                    <CloseIcon size={iconSize.md} />
                  </ControlButton>
                </ControlGroup>
              </div>
            </header>
            <div className={showHistory ? s.spotHistory : s.spotBody} data-scroller>
              {showHistory ? (
                <HistoryPanel active="h1" onOpen={() => setShowHistory(false)} />
              ) : empty ? (
                <StarterList starters={lessonStarters} />
              ) : (
                <ExchangePage
                  exchange={current}
                  title="small"
                  after={turn.phase === "wait" && <TurnNotice turn={turn} />}
                />
              )}
            </div>
          </section>
          {turn.phase !== "wait" && <TurnNotice turn={turn} />}
          <Composer
            className={`${s.capsule} material-frost`}
            attached={<AttachedChips state={attached} limit={1} />}
            draft={turn.draft}
            disabled={turn.phase === "offline"}
            images={images}
            placeholder="Demandez à propos de ce texte…"
          />
        </div>
      </>
    );
  }

  const dock = (
    <div className={s.dock}>
      {turn.phase !== "wait" && <TurnNotice turn={turn} />}
      <Composer
        className={`${s.capsule} material-frost`}
        attached={<AttachedChips state={attached} />}
        draft={turn.draft}
        disabled={turn.phase === "offline"}
        images={images}
      />
    </div>
  );

  return (
    <div className={s.page} data-history-open={showHistory || undefined} data-tutor-page>
      <div className={s.topTools}>
        {!empty && !showHistory && (
          <div className={s.phonePager}>
            <Pager at={index} count={exchanges.length} onChange={setIndex} />
          </div>
        )}
        <LevelControl />
        <ControlGroup aria-label="Conversation">
          {historyButton}
          <NewChatButton />
        </ControlGroup>
      </div>
      {showHistory ? (
        <div className={s.historyPage}>
          <h1 className={s.historyTitle}>Historique</h1>
          <HistoryPanel active="h1" onOpen={() => setShowHistory(false)} />
        </div>
      ) : empty ? (
        <div className={s.first}>
          <h1 className={s.firstTitle}>Bonjour ! On travaille sur quoi ?</h1>
          {dock}
          <StarterList starters={planStarters} className={s.firstStarters} />
        </div>
      ) : (
        <>
          <nav className={s.contents} aria-label="Questions de cette conversation">
            <span className={s.contentsTitle}>{conversationTitle}</span>
            {exchanges.map((exchange, position) => (
              <SurfaceButton
                key={exchange.question}
                className={s.contentsRow}
                aria-current={position === index ? "true" : undefined}
                onClick={() => setIndex(position)}
              >
                <span className={s.contentsText}>
                  <Rich text={exchange.question} />
                </span>
              </SurfaceButton>
            ))}
          </nav>
          <div className={s.reader} data-scroller>
            <ExchangePage
              key={index}
              exchange={current}
              after={turn.phase === "wait" && <TurnNotice turn={turn} />}
            />
          </div>
          {dock}
        </>
      )}
    </div>
  );
}
