// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { ReactNode } from "react";
import { formatQuotedNodes } from "@/components/ui/QuotedText";
import ControlButton from "@/components/ui/ControlButton";
import Popover from "@/components/ui/Popover";
import Surface from "@/components/ui/Surface";
import {
  AddIcon,
  HidePanelIcon,
  HistoryIcon,
  SettingsIcon,
  ShowPanelIcon,
  iconSize,
} from "@/components/ui/icons";
import RailSections from "./RailSections";
import {
  CoachRefresh,
  HistoryList,
  MessageBar,
  NewConversationDialog,
  PartnerHead,
  RoomFoot,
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

/**
 * The conversation (12.8, which took 12.7 in at the user's word): talk with a partner by voice or
 * text, with corrections, suggestions and a coach. Inside a dialogue lesson and as Conversation libre.
 * The user compared three arrangements live and kept « Three columns »: attempts, the room, the
 * coach. Its behaviour is `useConversation`; this file only arranges the parts.
 */
export default function FreeFlowConversation(props: ConversationProps) {
  const c = useConversation(props);
  return formatQuotedNodes(
    <div className={s.conversation} data-part="conversation" suppressHydrationWarning>
      <Columns c={c} />
      <NewConversationDialog c={c} />
    </div>,
  );
}

/** The room (the partner and tools, the exchange); below it, apart, the suggestions and your turn. */
function Room({ c, tools }: { c: Conversation; tools?: ReactNode }) {
  return (
    <div className={s.roomStack}>
      <Surface as="section" material="panel" padding="none" className={s.room}>
        <header className={s.roomHead}>
          <PartnerHead c={c} />
          <RoomTools c={c} extra={tools} />
        </header>
        <Timeline c={c} />
      </Surface>
      <RoomFoot c={c} />
      <MessageBar c={c} />
    </div>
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

/** Attempts, the room, the coach; each side can be hidden. */
function Columns({ c }: { c: Conversation }) {
  // A lesson's attempts column waits for its first attempt; « + » in the room starts one.
  const history = c.showConversationHistory && (!c.guidedLesson || c.visibleSessions.length > 0);
  return (
    <div
      className={s.columns}
      data-history={history || undefined}
      data-coach={c.showConversationCoach || undefined}
    >
      {history && (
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
        <div className={s.coachColumn} data-part="coach">
          <CoachRefresh c={c} />
          <RailSections sections={coachSections(c)} initial={c.correctionMode ? "natural" : "coach-tips"} label="Votre coach" />
        </div>
      )}
    </div>
  );
}
