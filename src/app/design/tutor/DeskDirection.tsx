// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import {
  BackIcon,
  CloseIcon,
  ExpandIcon,
  HistoryIcon,
  MoreIcon,
  iconSize,
} from "@/components/ui/icons";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import Toggle from "@/components/ui/Toggle";
import {
  conversation,
  conversationTitle,
  lessonStarters,
  longQuestion,
  longReply,
  partName,
  planStarters,
  waitQuestion,
  type DirectionProps,
  type Message,
  type Part,
} from "./content";
import {
  AttachedChips,
  AttachedIcon,
  Composer,
  ControlGroup,
  HistoryPanel,
  LevelControl,
  NewChatButton,
  PartMark,
  PartView,
  ReplyTools,
  Rich,
  StarterList,
  TurnNotice,
  useAttached,
  useScrollTo,
  useTurn,
  type AttachedState,
} from "./kit";
import LessonBackdrop from "./LessonBackdrop";
import s from "./desk.module.css";

const inline = new Set<Part["kind"]>(["text", "correction", "actions"]);
const anchors: Record<string, string> = { word: "p-word", rule: "p-rule", quiz: "p-quiz" };

function messagesFor(scene: string): Message[] {
  if (scene === "long") return [longQuestion, longReply];
  if (scene === "first") return [];
  if (scene === "chat" || scene === "history") return conversation;
  return conversation.slice(0, 4);
}

function sheetParts(messages: Message[]) {
  return messages.flatMap((message) => message.parts ?? []).filter((part) => !inline.has(part.kind));
}

/** In the conversation, a card is one calm row; the card itself opens beside it. */
function Token({
  part,
  selected,
  onOpen,
}: {
  part: Part;
  selected: boolean;
  onOpen: () => void;
}) {
  const name = partName(part);
  return (
    <SurfaceButton
      className={s.token}
      data-token={part.kind}
      aria-pressed={selected}
      onClick={onOpen}
    >
      <PartMark kind={part.kind as "word"} />
      <span className={s.tokenText}>
        <span className={s.tokenKind}>{name.kind}</span>
        <span className={s.tokenTitle}>
          <Rich text={name.title} />
        </span>
      </span>
      <MoreIcon size={iconSize.md} className={s.tokenArrow} />
    </SurfaceButton>
  );
}

function Talk({
  messages,
  question,
  selected,
  onOpen,
}: {
  messages: Message[];
  question: boolean;
  selected: string;
  onOpen: (id: string) => void;
}) {
  return (
    <div className={s.talk}>
      {messages.map((message) =>
        message.from === "learner" ? (
          <div key={message.id} className={s.me} data-at={message.at}>
            <Rich text={message.text ?? ""} />
          </div>
        ) : (
          <div key={message.id} className={s.reply}>
            {message.parts?.map((part) =>
              inline.has(part.kind) ? (
                <PartView key={part.id} part={part} />
              ) : (
                <Token
                  key={part.id}
                  part={part}
                  selected={selected === part.id}
                  onOpen={() => onOpen(part.id)}
                />
              ),
            )}
            <ReplyTools />
          </div>
        ),
      )}
      {question && <div className={`${s.me} motion-enter`}><Rich text={waitQuestion} /></div>}
    </div>
  );
}

function ContextToggles({ state }: { state: AttachedState }) {
  return (
    <div className={s.context} data-context>
      <p className={s.contextIntro}>
        Le tuteur s’en sert pour vous répondre. Retirez ce que vous préférez garder pour vous.
      </p>
      {state.all.map((item) => (
        <div key={item.id} className={s.contextRow}>
          <span className={s.contextIcon}>
            <AttachedIcon item={item} />
          </span>
          <Toggle
            className={s.contextToggle}
            label={item.label}
            hint={item.detail}
            checked={state.has(item.id)}
            onChange={() => state.toggle(item.id)}
          />
        </div>
      ))}
    </div>
  );
}

function Sheet({
  parts,
  selected,
  attached,
  firstTab,
}: {
  parts: Part[];
  selected: string;
  attached: AttachedState;
  firstTab: "sheet" | "sees";
}) {
  const [tab, setTab] = useState(firstTab);
  return (
    <div className={s.sheetInner}>
      <Tabs
        label="À côté de la conversation"
        value={tab}
        onChange={setTab}
        items={[
          { id: "sheet", label: "Cartes" },
          { id: "sees", label: `Ce qu’il voit (${attached.items.length})` },
        ]}
      />
      <div className={s.sheetScroll} data-sheet>
        {tab === "sees" ? (
          <ContextToggles state={attached} />
        ) : parts.length ? (
          parts.map((part) => (
            <div
              key={part.id}
              id={`sheet-${part.id}`}
              className={s.sheetPart}
              data-selected={selected === part.id || undefined}
            >
              <PartView part={part} />
            </div>
          ))
        ) : (
          <p className={s.contextIntro}>
            Les mots, règles et quiz de la conversation se rangent ici, pour les retrouver.
          </p>
        )}
      </div>
    </div>
  );
}

/** B: a workspace. History, conversation and a study sheet stay side by side, as in Mail or Notes. */
export default function DeskDirection({ form, scene, at, images }: DirectionProps) {
  const attached = useAttached(form);
  const turn = useTurn(scene);
  const messages = messagesFor(scene);
  const parts = sheetParts(messages);
  const [selected, setSelected] = useState(anchors[at] ?? "");
  const [pane, setPane] = useState<"talk" | "sheet" | "history">(
    scene === "history" ? "history" : anchors[at] ? "sheet" : "talk",
  );
  const [showHistory, setShowHistory] = useState(scene === "history");
  const scroller = useScrollTo(at, [selected]);
  const sheetScroll = useScrollToPart(selected);
  const empty = scene === "first";
  const mini = form === "mini";
  const open = (id: string) => {
    setSelected(id);
    setPane("sheet");
  };

  if (mini) {
    const part = parts.find((item) => item.id === selected);
    const showing = showHistory ? "history" : part ? "part" : "talk";
    return (
      <>
        <div className={s.lessonBeside}>
          <LessonBackdrop docked />
        </div>
        <aside className={`${s.panel} material-surface motion-enter`} data-tutor-window>
          <header className={s.panelHead}>
            {showing !== "talk" ? (
              <ControlButton
                variant="icon"
                tooltip="Revenir à la conversation"
                onClick={() => {
                  setSelected("");
                  setShowHistory(false);
                }}
              >
                <BackIcon size={iconSize.md} />
              </ControlButton>
            ) : (
              <h2 className={s.title}>Tuteur</h2>
            )}
            <div className={s.tools}>
              <LevelControl compact />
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
                <ControlButton variant="icon" tooltip="Ouvrir en grand">
                  <ExpandIcon size={iconSize.md} />
                </ControlButton>
                <ControlButton variant="icon" tooltip="Fermer">
                  <CloseIcon size={iconSize.md} />
                </ControlButton>
              </ControlGroup>
            </div>
          </header>
          {showing === "history" ? (
            <div className={s.panelBody}>
              <HistoryPanel active="h1" onOpen={() => setShowHistory(false)} />
            </div>
          ) : showing === "part" && part ? (
            <div className={`${s.panelScroll} motion-step-forward`} data-part-view>
              <PartView part={part} />
            </div>
          ) : (
            <div className={s.panelScroll} ref={scroller} data-scroller>
              {empty ? (
                <div className={s.first}>
                  <h2 className={s.firstTitleSmall}>Une question sur ce texte ?</h2>
                  <StarterList starters={lessonStarters} />
                </div>
              ) : (
                <Talk
                  messages={messages}
                  question={turn.questionShown}
                  selected={selected}
                  onOpen={setSelected}
                />
              )}
            </div>
          )}
          <div className={s.dock}>
            <TurnNotice turn={turn} />
            <Composer
              className={s.composer}
              attached={<AttachedChips state={attached} limit={1} />}
              draft={turn.draft}
              disabled={turn.phase === "offline"}
              images={images}
            />
          </div>
        </aside>
      </>
    );
  }

  return (
    <div className={s.desk} data-pane={pane} data-tutor-page>
      <div className={s.phoneTabs}>
        <Tabs
          label="Vues du tuteur"
          value={pane}
          onChange={setPane}
          items={[
            { id: "talk", label: "Discussion" },
            { id: "sheet", label: "Fiche" },
            { id: "history", label: "Historique" },
          ]}
        />
      </div>
      <aside className={s.historyColumn}>
        <HistoryPanel
          active="h1"
          initialQuery={scene === "history" ? "subjonctif" : ""}
          onOpen={() => setPane("talk")}
        />
      </aside>
      <section className={s.talkColumn}>
        <header className={s.head}>
          <h2 className={s.title}>{empty ? "Nouvelle conversation" : conversationTitle}</h2>
          <div className={s.tools}>
            <LevelControl />
            <ControlGroup aria-label="Conversation">
              <NewChatButton />
            </ControlGroup>
          </div>
        </header>
        <div className={s.scroller} ref={scroller} data-scroller>
          {empty ? (
            <div className={s.first}>
              <h2 className={s.firstTitle}>Bonjour ! On travaille sur quoi ?</h2>
              <StarterList starters={planStarters} />
            </div>
          ) : (
            <Talk
              messages={messages}
              question={turn.questionShown}
              selected={selected}
              onOpen={open}
            />
          )}
        </div>
        <div className={s.dock}>
          <TurnNotice turn={turn} />
          <Composer
            className={s.composer}
            attached={<AttachedChips state={attached} limit={2} />}
            draft={turn.draft}
            disabled={turn.phase === "offline"}
            images={images}
          />
        </div>
      </section>
      <aside className={s.sheet} ref={sheetScroll}>
        <Sheet
          parts={parts}
          selected={selected}
          attached={attached}
          firstTab={empty ? "sees" : "sheet"}
        />
      </aside>
    </div>
  );
}

/** Brings the chosen card into view in the sheet. */
function useScrollToPart(id: string) {
  return (element: HTMLElement | null) => {
    if (!element || !id) return;
    const part = element.querySelector<HTMLElement>(`#sheet-${id}`);
    const box = element.querySelector<HTMLElement>("[data-sheet]");
    if (part && box)
      box.scrollTop +=
        part.getBoundingClientRect().top - box.getBoundingClientRect().top - 4;
  };
}
