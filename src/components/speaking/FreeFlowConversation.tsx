"use client";

import type { ReactNode } from "react";
import { formatQuotedNodes } from "@/components/ui/QuotedText";
import ControlButton from "@/components/ui/ControlButton";
import Popover from "@/components/ui/Popover";
import Surface from "@/components/ui/Surface";
import {
  AddIcon,
  AiIcon,
  HidePanelIcon,
  HistoryIcon,
  SettingsIcon,
  ShowPanelIcon,
  iconSize,
} from "@/components/ui/icons";
import RailSections, { type RailSection } from "./RailSections";
import {
  CoachRefresh,
  Composer,
  HistoryList,
  NewConversationDialog,
  PartnerHead,
  RoomTools,
  SessionSettings,
  Timeline,
  coachSections,
  startNew,
} from "./conversation/ConversationParts";
import {
  useConversation,
  type Conversation,
  type ConversationProps,
} from "./conversation/useConversation";
import s from "./conversation/Conversation.module.css";

export type {
  ChatMessage,
  ConversationSession,
  GuidedConversationLesson,
  UserCorrection,
} from "./conversation/conversation-model";

/** How the conversation is arranged; the user is comparing three live (12.8). */
export type ConversationArrangement = "columns" | "rail" | "popups";

/**
 * The conversation (12.8, which took 12.7 in at the user's word): talk with a partner by voice or
 * text, with corrections, suggestions and a coach. Inside a dialogue lesson and as Conversation libre.
 * Its behaviour is `useConversation`; this file only arranges the parts.
 */
export default function FreeFlowConversation({
  arrangement = "rail",
  railSections = [],
  ...props
}: ConversationProps & {
  arrangement?: ConversationArrangement;
  /** The lesson's own sections (consigne, preparation…), put first in the rail arrangement. */
  railSections?: RailSection[];
}) {
  const c = useConversation(props);
  return formatQuotedNodes(
    <div className={s.conversation} data-arrangement={arrangement} suppressHydrationWarning>
      {arrangement === "columns" ? (
        <Columns c={c} />
      ) : arrangement === "popups" ? (
        <Popups c={c} />
      ) : (
        <Rail c={c} lessonSections={railSections} />
      )}
      <NewConversationDialog c={c} />
    </div>,
  );
}

/** The room: the partner and tools above, the exchange, your turn below. */
function Room({ c, tools }: { c: Conversation; tools?: ReactNode }) {
  return (
    <Surface as="section" material="panel" padding="none" className={s.room}>
      <header className={s.roomHead}>
        <PartnerHead c={c} />
        <RoomTools c={c} extra={tools} />
      </header>
      <Timeline c={c} />
      <Composer c={c} />
    </Surface>
  );
}

function NewButton({ c }: { c: Conversation }) {
  return (
    <ControlButton
      variant="icon"
      tooltip={c.guidedLesson ? "Nouvel essai de cette leçon" : "Nouvelle conversation"}
      onClick={() => startNew(c)}
    >
      <AddIcon size={iconSize.md} />
    </ControlButton>
  );
}

function SettingsPopover({ c }: { c: Conversation }) {
  return (
    <Popover
      label="Réglages de la séance"
      className={s.settingsPopover}
      trigger={(props) => (
        <ControlButton {...props} variant="icon" tooltip="Réglages de la séance">
          <SettingsIcon size={iconSize.md} />
        </ControlButton>
      )}
    >
      <SessionSettings c={c} />
    </Popover>
  );
}

function setHistory(c: Conversation, next: boolean) {
  c.setShowHistoryPanel(next);
  try {
    localStorage.setItem(c.historyPreferenceKey, String(next));
  } catch {}
}

/** « Keep three columns »: attempts, the room, the coach; each side can be hidden. */
function Columns({ c }: { c: Conversation }) {
  return (
    <div
      className={s.columns}
      data-history={c.showConversationHistory || undefined}
      data-coach={c.showConversationCoach || undefined}
    >
      {c.showConversationHistory && (
        <Surface as="aside" material="panel" padding="none" className={`${s.side} motion-enter`} aria-label="Historique">
          <header className={s.sideHead}>
            <span className={s.sideTitle}>
              <HistoryIcon size={iconSize.md} aria-hidden="true" />
              {c.guidedLesson ? "Essais de la leçon" : "Historique"}
            </span>
            <ControlButton
              variant="icon"
              size="inline"
              tooltip={c.guidedLesson ? "Masquer l’historique de la leçon" : "Masquer l’historique"}
              onClick={() => setHistory(c, false)}
            >
              <HidePanelIcon size={iconSize.sm} />
            </ControlButton>
          </header>
          <HistoryList c={c} />
        </Surface>
      )}
      <Room
        c={c}
        tools={
          <>
            <SettingsPopover c={c} />
            <ControlButton
              variant="icon"
              tooltip={c.showHistoryPanel ? "Masquer l’historique" : "Afficher l’historique"}
              aria-pressed={c.showHistoryPanel}
              onClick={() => setHistory(c, !c.showHistoryPanel)}
            >
              <HistoryIcon size={iconSize.md} />
            </ControlButton>
            <ControlButton
              variant="icon"
              tooltip={c.showCoachPanel ? "Masquer le coach" : "Afficher le coach"}
              aria-pressed={c.showCoachPanel}
              onClick={() => c.setShowCoachPanel((value) => !value)}
            >
              {c.showCoachPanel ? <HidePanelIcon size={iconSize.md} /> : <ShowPanelIcon size={iconSize.md} />}
            </ControlButton>
            <NewButton c={c} />
          </>
        }
      />
      {c.showConversationCoach && (
        <div className={s.coachColumn}>
          <CoachRefresh c={c} />
          <RailSections sections={coachSections(c)} initial={c.correctionMode ? "natural" : "coach-tips"} label="Votre coach" />
        </div>
      )}
    </div>
  );
}

/** « Chat leads + one rail »: the lesson's sections, the coach and the attempts in one rail. */
function Rail({ c, lessonSections }: { c: Conversation; lessonSections: RailSection[] }) {
  const sections: RailSection[] = [
    ...lessonSections,
    ...coachSections(c),
    {
      id: "history",
      title: c.guidedLesson ? "Vos essais" : "Vos conversations",
      icon: HistoryIcon,
      count: c.visibleSessions.length,
      body: <HistoryList c={c} />,
    },
  ];
  return (
    <div className={s.railGrid}>
      <Room
        c={c}
        tools={
          <>
            <SettingsPopover c={c} />
            <NewButton c={c} />
          </>
        }
      />
      <div className={s.coachColumn}>
        <CoachRefresh c={c} />
        <RailSections sections={sections} initial={lessonSections[0]?.id ?? "natural"} label="Consigne, coach et essais" />
      </div>
    </div>
  );
}

/** « Chat only, tools in popups »: the room alone; attempts, coach and settings open from its head. */
function Popups({ c }: { c: Conversation }) {
  return (
    <Room
      c={c}
      tools={
        <>
          <SettingsPopover c={c} />
          <Popover
            label={c.guidedLesson ? "Vos essais" : "Vos conversations"}
            className={s.sidePopover}
            trigger={(props) => (
              <ControlButton {...props} variant="icon" tooltip={c.guidedLesson ? "Vos essais de la leçon" : "Vos conversations"}>
                <HistoryIcon size={iconSize.md} />
              </ControlButton>
            )}
          >
            <HistoryList c={c} />
          </Popover>
          <Popover
            label="Votre coach"
            className={s.sidePopover}
            trigger={(props) => (
              <ControlButton {...props} variant="icon" tooltip="Votre coach">
                <AiIcon size={iconSize.md} />
              </ControlButton>
            )}
          >
            <div className={s.popoverCoach}>
              <CoachRefresh c={c} />
              <RailSections
                sections={coachSections(c)}
                initial={c.correctionMode ? "natural" : "coach-tips"}
                label="Votre coach"
                className={s.flatRail}
              />
            </div>
          </Popover>
          <NewButton c={c} />
        </>
      }
    />
  );
}
