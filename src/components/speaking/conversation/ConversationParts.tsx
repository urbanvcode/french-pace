// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { FormEvent, ReactNode } from "react";
import Surface from "@/components/ui/Surface";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import Badge from "@/components/ui/Badge";
import Dialog from "@/components/ui/Dialog";
import Popover, { MenuItem } from "@/components/ui/Popover";
import SoundBars from "@/components/ui/SoundBars";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import TextField from "@/components/ui/TextField";
import Toggle from "@/components/ui/Toggle";
import t from "@/components/ui/Type.module.css";
import {
  AddIcon,
  AiIcon,
  CancelIcon,
  CollapseIcon,
  ConversationIcon,
  DeleteIcon,
  DisclosureIcon,
  EditIcon,
  FinishIcon,
  HintIcon,
  KaraokeIcon,
  ListenIcon,
  LoadingIcon,
  MoreActionsIcon,
  MuteIcon,
  PlaceIcon,
  RefreshIcon,
  SelectedIcon,
  SendIcon,
  SpeedIcon,
  StopIcon,
  ThreadIcon,
  TranslateIcon,
  WarningIcon,
  WritingAidIcon,
  iconSize,
} from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { SPEED_OPTIONS, saveAudioSettings } from "@/lib/audioSettings";
import VoiceRecorder from "../VoiceRecorder";
import SpeakingAudioMenu from "../SpeakingAudioMenu";
import type { RailSection } from "../RailSections";
import {
  CEFR_LEVELS,
  SUGGESTION_TAG_LABELS,
  TOPIC_DETAILS,
  defaultSuggestionTags,
} from "./conversation-model";
import type { Conversation } from "./useConversation";
import s from "./Conversation.module.css";

type C = { c: Conversation };

/** Karaoke for one piece of text: active while its own audio plays. */
function karaoke(c: Conversation, id: string) {
  const mine = !c.isAiThinking && c.activeAudioProgress?.id === id;
  return {
    isKaraokeActive: mine && c.karaokeEnabled,
    activeWordIndex: mine ? c.activeAudioProgress!.wordIndex : null,
  };
}

/** The partner: portrait, name, role, and sound bars while they speak. */
export function PartnerHead({ c }: C) {
  const speaking = Boolean(c.isPlayingAudioId);
  return (
    <span className={s.partner}>
      <span className={s.portrait} aria-hidden="true">
        {c.mounted ? c.persona.name.charAt(0) : "C"}
      </span>
      <span className={s.partnerText}>
        <span className={s.partnerName}>
          {c.persona.name}
          {speaking && <SoundBars />}
        </span>
        <span className={t.meta}>
          {c.persona.gender === "female" ? "Amie francophone" : "Partenaire de conversation"}
        </span>
      </span>
    </span>
  );
}

/** The room's utilities in one capsule: voice, translations, correction, speed, audio, more. */
export function RoomTools({ c, extra }: C & { extra?: ReactNode }) {
  const speed = SPEED_OPTIONS.find((option) => option.value === c.audioSpeed);
  return (
    <span className={s.tools}>
      <ControlGroup aria-label="Réglages de l’échange" className={s.toolGroup}>
        <ControlButton
          variant="icon"
          tooltip={c.autoPlayReply ? "Désactiver la réponse vocale automatique" : "Activer la réponse vocale automatique"}
          aria-pressed={c.autoPlayReply}
          onClick={() => c.setAutoPlayReply((value) => !value)}
        >
          {c.autoPlayReply ? <ListenIcon size={iconSize.md} /> : <MuteIcon size={iconSize.md} />}
        </ControlButton>
        <ControlButton
          variant="icon"
          tooltip={c.showEnglishTranslations ? "Masquer les traductions anglaises" : "Afficher les traductions anglaises"}
          aria-pressed={c.showEnglishTranslations}
          onClick={() => c.setShowEnglishTranslations((value) => !value)}
        >
          <TranslateIcon size={iconSize.md} />
        </ControlButton>
        <ControlButton
          variant="icon"
          tooltip={c.correctionMode ? "Désactiver la correction" : "Activer la correction"}
          aria-pressed={c.correctionMode}
          onClick={() => c.setCorrectionMode((value) => !value)}
        >
          <EditIcon size={iconSize.md} />
        </ControlButton>
        <ControlButton
          variant="icon"
          aria-label="Karaoké et synchronisation vocale"
          tooltip={c.karaokeEnabled ? "Karaoké activé · cliquer pour le désactiver" : "Karaoké désactivé · cliquer pour l’activer"}
          aria-pressed={c.karaokeEnabled}
          onClick={c.toggleKaraoke}
        >
          <KaraokeIcon size={iconSize.md} />
        </ControlButton>
        <Popover
          label="Vitesse audio"
          kind="menu"
          trigger={(props) => (
            <ControlButton {...props} variant="icon" tooltip={`Vitesse audio · ${speed?.label ?? `${c.audioSpeed}x`}`}>
              <SpeedIcon size={iconSize.md} />
            </ControlButton>
          )}
        >
          {(close) =>
            SPEED_OPTIONS.map((option) => (
              <MenuItem
                key={option.value}
                icon={option.value === c.audioSpeed ? <SelectedIcon size={iconSize.md} /> : <SpeedIcon size={iconSize.md} />}
                aria-checked={option.value === c.audioSpeed}
                onClick={() => {
                  c.setAudioSpeed(option.value);
                  saveAudioSettings({ speed: option.value });
                  close();
                }}
              >
                {option.label}
              </MenuItem>
            ))
          }
        </Popover>
        <SpeakingAudioMenu iconOnly />
        {extra}
        {c.guidedLesson && c.onConversationEnded && (
          <Popover
            label="Options de l’échange"
            kind="menu"
            trigger={(props) => (
              <ControlButton {...props} variant="icon" tooltip="Options de l’échange">
                <MoreActionsIcon size={iconSize.md} />
              </ControlButton>
            )}
          >
            {(close) => (
              <MenuItem
                icon={<FinishIcon size={iconSize.md} />}
                disabled={c.isAiThinking}
                onClick={() => {
                  close();
                  c.stopActiveAudioAndKaraoke();
                  c.onConversationEnded?.();
                }}
              >
                Terminer l’échange
              </MenuItem>
            )}
          </Popover>
        )}
      </ControlGroup>
    </span>
  );
}

/** A new conversation, or a new attempt of the lesson. */
export function startNew(c: Conversation) {
  if (c.guidedLesson) {
    c.createNewSession(c.level, c.topic);
    return;
  }
  c.setNewConversationLevel(c.level);
  c.setNewConversationTopic(c.topic);
  c.setShowNewConversationDialog(true);
}

/** Level, topic and (free talk only) whether answers count as activities. */
export function SessionSettings({ c }: C) {
  return (
    <div className={s.settings}>
      <Tabs
        label="Votre niveau"
        size="row"
        value={c.level}
        onChange={(value) => c.setLevel(value)}
        items={CEFR_LEVELS.map((item) => ({ id: item, label: item }))}
      />
      <Popover
        label="Choisir un thème de conversation"
        align="start"
        className={s.topicPopover}
        trigger={(props) => (
          <ControlButton {...props} size="row" icon={<PlaceIcon size={iconSize.md} />} aria-label={`Thème : ${c.topic}`}>
            <span className={s.ellipsis}>{c.topic}</span>
          </ControlButton>
        )}
      >
        {(close) => (
          <TopicChoices
            c={c}
            value={c.topic}
            onSelect={(selected) => {
              c.stopActiveAudioAndKaraoke();
              c.setTopic(selected);
              close();
            }}
          />
        )}
      </Popover>
      {!c.guidedLesson && (
        <Toggle
          label="Ajouter mes réponses aux activités enregistrées"
          hint="Désactivé par défaut pour garder la conversation libre."
          checked={c.recordConversationActivity}
          onChange={(event) => c.setRecordConversationActivity(event.target.checked)}
        />
      )}
    </div>
  );
}

/** The topics, the generated ideas and the button that asks for more. */
export function TopicChoices({
  c,
  value,
  onSelect,
}: C & { value: string; onSelect: (topic: string) => void }) {
  return (
    <div className={s.topics}>
      {TOPIC_DETAILS.map(({ title, description, icon: Icon }) => (
        <SurfaceButton key={title} className={s.topic} aria-pressed={value === title} onClick={() => onSelect(title)}>
          <span className={s.topicMark} aria-hidden="true">
            <Icon size={iconSize.md} />
          </span>
          <span className={s.topicText}>
            <span className={s.topicTitle}>{title}</span>
            <span className={t.meta}>{description}</span>
          </span>
          {value === title && <SelectedIcon size={iconSize.md} className={s.topicTick} aria-hidden="true" />}
        </SurfaceButton>
      ))}
      {c.generatedTopics.length > 0 && <span className={t.label}>Idées personnalisées</span>}
      {c.generatedTopics.map((item) => (
        <SurfaceButton key={item.title} className={s.topic} aria-pressed={value === item.title} onClick={() => onSelect(item.title)}>
          <span className={s.topicMark} aria-hidden="true">
            <AiIcon size={iconSize.md} />
          </span>
          <span className={s.topicText}>
            <span className={s.topicTitle}>{item.title}</span>
            <span className={t.meta}>{item.description}</span>
          </span>
          {value === item.title && <SelectedIcon size={iconSize.md} className={s.topicTick} aria-hidden="true" />}
        </SurfaceButton>
      ))}
      <ControlButton
        size="row"
        icon={c.isGeneratingTopics ? <LoadingIcon size={iconSize.md} className="motion-turn" /> : <AiIcon size={iconSize.md} />}
        onClick={() => void c.generateTopicIdeas()}
        disabled={c.isGeneratingTopics}
      >
        {c.isGeneratingTopics ? "Recherche d’idées…" : "Générer d’autres idées"}
      </ControlButton>
    </div>
  );
}

/** The exchange itself: the partner's and your turns, with their audio, karaoke and corrections. */
export function Timeline({ c }: C) {
  const syncing = Boolean(c.isPlayingAudioId && c.isUserScrolledAway);
  return (
    <div className={s.timelineWrap}>
      <div
        className={s.timeline}
        role="log"
        aria-label="Conversation"
        aria-live="polite"
        ref={c.chatTimelineRef}
        onScroll={c.handleTimelineScroll}
      >
        <div className={s.marker}>À vous de prendre la parole</div>
        {c.messages.map((msg) => {
          const isUser = msg.role === "user";
          const isPlaying = c.isPlayingAudioId === msg.id;
          return (
            <div key={msg.id} className={`${s.turn} motion-enter`} data-role={isUser ? "user" : "partner"}>
              <div className={s.bubble}>
                {!isUser && (
                  <span className={s.bubbleHead}>
                    <span className={s.bubbleName}>{c.persona.name}</span>
                    <ControlButton
                      variant="icon"
                      size="inline"
                      tooltip={isPlaying ? "Arrêter la voix" : "Écouter la prononciation"}
                      aria-pressed={isPlaying}
                      onClick={() => c.handleToggleAudio(msg.id, msg.content)}
                    >
                      {isPlaying ? <StopIcon size={iconSize.sm} /> : <ListenIcon size={iconSize.sm} />}
                    </ControlButton>
                  </span>
                )}
                <InteractiveText text={msg.content} className="speaking-interactive-message" {...karaoke(c, msg.id)} />
                {c.showEnglishTranslations && msg.translation && (
                  <span className={s.translation} lang="en">
                    {msg.translation}
                  </span>
                )}
              </div>

              {isUser && c.correctionMode && msg.correction?.betterWay && (
                <div className={s.correction}>
                  <span className={s.correctionHead}>
                    <span className={t.label}>Vous pourriez aussi dire</span>
                    <span className={s.inlineTools}>
                      <ControlButton
                        variant="icon"
                        size="inline"
                        tooltip="Écouter la prononciation de l’alternative"
                        onClick={() => c.handleToggleAudio(`correction-${msg.id}`, msg.correction!.betterWay)}
                      >
                        <ListenIcon size={iconSize.sm} />
                      </ControlButton>
                      <ControlButton
                        variant="icon"
                        size="inline"
                        tooltip="Insérer cette reformulation dans la zone de texte"
                        onClick={() => {
                          c.stopActiveAudioAndKaraoke();
                          c.setTextInput(msg.correction!.betterWay);
                        }}
                      >
                        <WritingAidIcon size={iconSize.sm} />
                      </ControlButton>
                    </span>
                  </span>
                  <span className={s.correctionPhrase}>
                    <InteractiveText text={msg.correction.betterWay} {...karaoke(c, `correction-${msg.id}`)} />
                  </span>
                  {msg.correction.explanation && (
                    <span className={s.explanation}>
                      <HintIcon size={iconSize.sm} aria-hidden="true" />
                      <span>{msg.correction.explanation}</span>
                    </span>
                  )}
                </div>
              )}

              <span className={s.meta}>
                {new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                {isUser && msg.durationSec ? ` · ${msg.durationSec}s de parole` : ""}
                {isUser && msg.durationSec && typeof msg.wpm === "number" && msg.wpm > 0 ? ` · ${msg.wpm} mots/min` : ""}
              </span>
            </div>
          );
        })}

        {c.isAiThinking && (
          <div className={`${s.turn} motion-fade-in`} data-role="partner">
            <div className={`${s.bubble} ${s.thinking}`}>
              <LoadingIcon size={iconSize.sm} className="motion-turn" aria-hidden="true" />
              <span className={t.meta}>{c.persona.name} réfléchit à sa réponse…</span>
            </div>
          </div>
        )}
        <div ref={c.messagesEndRef} />
      </div>

      {/* Back to the word being read: only while a voice plays and you've scrolled away, so it never
          sits over the text otherwise. The karaoke switch itself is in the room's tools. */}
      {syncing && (
        <ControlButton
          variant="icon"
          className={`${s.sync} motion-enter`}
          tooltip="Synchroniser avec la voix (revenir au mot en cours de lecture)"
          onClick={c.handleSyncWithAudio}
        >
          <KaraokeIcon size={iconSize.md} />
        </ControlButton>
      )}
    </div>
  );
}

/** Three things you could say next, from the coach. */
export function Suggestions({ c }: C) {
  if (!c.activeSuggestions.length) return null;
  const setShown = (next: boolean) => {
    c.setShowChatboxGuide(next);
    try {
      localStorage.setItem("frenchprep:speaking:show-suggestions", String(next));
    } catch {}
  };
  return (
    <div className={s.suggestions}>
      <span className={s.suggestionsHead}>
        <span className={t.label}>Un peu d’inspiration</span>
        <span className={s.inlineTools}>
          <ControlButton
            variant="icon"
            size="inline"
            tooltip="Générer trois autres suggestions"
            disabled={c.isRefreshingSuggestions}
            onClick={() => c.refreshSuggestions()}
          >
            <RefreshIcon size={iconSize.sm} className={c.isRefreshingSuggestions ? "motion-turn" : undefined} />
          </ControlButton>
          <ControlButton
            variant="icon"
            size="inline"
            tooltip={c.showChatboxGuide ? "Réduire les suggestions" : "Afficher les suggestions"}
            aria-expanded={c.showChatboxGuide}
            onClick={() => setShown(!c.showChatboxGuide)}
          >
            {c.showChatboxGuide ? <CollapseIcon size={iconSize.sm} /> : <DisclosureIcon size={iconSize.sm} />}
          </ControlButton>
        </span>
      </span>
      {c.showChatboxGuide && (
        <ol className={`${s.suggestionList} motion-unfold`}>
          {c.activeSuggestions.map((sug, idx) => (
            <li
              key={`${sug.french}-${idx}`}
              className={s.suggestion}
              data-part="suggestion"
              data-chosen={c.textInput.trim() === sug.french.trim() || undefined}
              onClick={(event) => {
                // The whole row puts the phrase in your message; its buttons and words keep their own.
                if ((event.target as HTMLElement).closest("button, a, [role='button']")) return;
                c.stopActiveAudioAndKaraoke();
                c.setTextInput(sug.french);
              }}
            >
              <span className={s.suggestionNumber}>
                {c.textInput.trim() === sug.french.trim() ? <SelectedIcon size={iconSize.sm} aria-label="choisie" /> : idx + 1}
              </span>
              <span className={s.suggestionText} data-part="suggestion-text">
                <span className={s.tags} aria-label="Type de suggestion">
                  {(sug.tags?.length ? sug.tags : defaultSuggestionTags(c.taskMode)[idx]).map((tag) => (
                    <Badge key={tag}>{SUGGESTION_TAG_LABELS[tag] || tag.replaceAll("_", " ")}</Badge>
                  ))}
                </span>
                <InteractiveText text={sug.french} {...karaoke(c, `suggestion-${idx}`)} />
                {c.showEnglishTranslations && sug.english && (
                  <span className={s.translation} lang="en">
                    {sug.english}
                  </span>
                )}
              </span>
              <span className={s.inlineTools}>
                <ControlButton
                  variant="icon"
                  size="inline"
                  tooltip="Écouter la prononciation"
                  onClick={() => c.handleToggleAudio(`suggestion-${idx}`, sug.french)}
                >
                  <ListenIcon size={iconSize.sm} />
                </ControlButton>
                <ControlButton
                  variant="icon"
                  size="inline"
                  tooltip="Insérer dans le message"
                  aria-label="Insérer cette suggestion dans le message"
                  onClick={() => {
                    c.stopActiveAudioAndKaraoke();
                    c.setTextInput(sug.french);
                  }}
                >
                  <WritingAidIcon size={iconSize.sm} />
                </ControlButton>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** Under the room, apart from it: an error if there is one, and the suggestions, on their own glass. */
export function RoomFoot({ c }: C) {
  if (!c.errorMessage && !c.activeSuggestions.length) return null;
  return (
    <Surface as="section" material="panel" padding="none" className={`${s.composer} ${s.ideas}`} aria-label="Un peu d’inspiration">
      {c.errorMessage && (
        <p role="alert" className={s.error}>
          <WarningIcon size={iconSize.md} aria-hidden="true" />
          {c.errorMessage}
        </p>
      )}
      <Suggestions c={c} />
    </Surface>
  );
}

/** Your turn, as one floating glass capsule under the room: the message, the microphone, send. */
export function MessageBar({ c }: C) {
  return (
    <Surface
      as="form"
      material="panel"
      padding="none"
      className={s.bar}
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        if (c.textInput.trim() && !c.isAiThinking) c.processTurn(c.textInput, 0);
      }}
    >
      <TextField
        bare
        className={s.message}
        label={<span className={s.srOnly}>Votre message en français</span>}
        value={c.textInput}
        onFocus={() => {
          if (c.isPlayingAudioId || c.activeAudioProgress) c.stopActiveAudioAndKaraoke();
        }}
        onChange={(event) => {
          if (c.isPlayingAudioId || c.activeAudioProgress) c.stopActiveAudioAndKaraoke();
          c.setTextInput(event.target.value);
        }}
        placeholder="Parlez au micro ou écrivez en français…"
        disabled={c.isAiThinking}
      />
      <VoiceRecorder
        compact
        detailsOpen={c.showVoiceDock}
        onDetailsOpenChange={c.setShowVoiceDock}
        detailsExtra={
          <Toggle
            label="Envoi automatique"
            hint="Sinon, relisez votre transcription avant l’envoi."
            checked={c.autoSendVoice}
            onChange={(event) => c.setAutoSendVoice(event.target.checked)}
          />
        }
        onTranscriptionProgress={c.setTextInput}
        onTranscriptionComplete={(text, sec) => {
          c.stopActiveAudioAndKaraoke();
          if (c.autoSendVoice) c.processTurn(text, sec);
          else c.setTextInput(text);
        }}
        language="fr-FR"
        maxDurationSec={c.guidedLesson ? 3600 : 180}
      />
      <ControlButton
        type="submit"
        variant="primary"
        size="row"
        icon={<SendIcon size={iconSize.md} />}
        disabled={!c.textInput.trim() || c.isAiThinking}
      >
        Envoyer
      </ControlButton>
    </Surface>
  );
}

/** Your conversations, or this lesson's attempts. */
export function HistoryList({ c }: C) {
  return (
    <div className={s.history}>
      <ControlButton size="row" icon={<AddIcon size={iconSize.md} />} onClick={() => startNew(c)}>
        {c.guidedLesson ? "Nouvel essai" : "Nouvelle conversation"}
      </ControlButton>
      {c.visibleSessions.length === 0 ? (
        <span className={t.meta}>
          {c.guidedLesson ? "Vos essais de cette leçon apparaîtront ici." : "Vos conversations apparaîtront ici."}
        </span>
      ) : (
        <ul className={s.sessions}>
          {c.visibleSessions.map((session) => (
            <li key={session.id} className={s.sessionRow}>
              <SurfaceButton
                className={s.session}
                aria-current={session.id === c.activeSessionId ? "true" : undefined}
                onClick={() => c.switchSession(session)}
              >
                <span className={s.sessionTitle}>{session.title}</span>
                <span className={t.meta}>
                  {new Date(session.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} · {session.level}
                </span>
              </SurfaceButton>
              <ControlButton
                variant="icon"
                size="inline"
                danger
                tooltip="Supprimer la conversation"
                onClick={(event) => c.deleteSession(session.id, event)}
              >
                <DeleteIcon size={iconSize.sm} />
              </ControlButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The coach's parts as rail sections: a more natural way, the tips, the plan, ways on, reply ideas. */
export function coachSections(c: Conversation): RailSection[] {
  const sections: RailSection[] = [];
  if (c.correctionMode)
    sections.push({
      id: "natural",
      title: "Une façon plus naturelle",
      icon: WritingAidIcon,
      body: c.latestCorrection?.betterWay ? (
        <>
          <span className={s.correctionPhrase}>
            <InteractiveText text={c.latestCorrection.betterWay} {...karaoke(c, "coach-correction")} />
          </span>
          {c.latestCorrection.explanation && (
            <span className={s.explanation}>
              <HintIcon size={iconSize.sm} aria-hidden="true" />
              <span>{c.latestCorrection.explanation}</span>
            </span>
          )}
          <span className={s.row}>
            <ControlButton
              size="row"
              icon={<ListenIcon size={iconSize.md} />}
              onClick={() => c.handleToggleAudio("coach-correction", c.latestCorrection!.betterWay)}
            >
              Écouter
            </ControlButton>
            <ControlButton
              size="row"
              icon={<WritingAidIcon size={iconSize.md} />}
              onClick={() => {
                c.stopActiveAudioAndKaraoke();
                c.setTextInput(c.latestCorrection!.betterWay);
              }}
            >
              Réemployer cette phrase
            </ControlButton>
          </span>
        </>
      ) : (
        <span className={t.meta}>
          Exprimez-vous à l’oral ou à l’écrit : vos tournures seront analysées avec des suggestions plus naturelles.
        </span>
      ),
    });
  if (c.coachTips.length)
    sections.push({
      id: "coach-tips",
      title: c.guidedLesson ? "Conseils pour cette épreuve" : "Conseil pour cet échange",
      icon: HintIcon,
      count: c.coachTips.length,
      body: (
        <ol className={s.numbered}>
          {c.coachTips.map((tip, index) => (
            <li key={`${index}-${tip}`}>
              <span className={s.number}>{index + 1}</span>
              <span className={t.body}>{tip}</span>
            </li>
          ))}
        </ol>
      ),
    });
  if (c.responseStructure.length)
    sections.push({
      id: "structure",
      title: "Construire une réponse développée",
      icon: ThreadIcon,
      count: c.responseStructure.length,
      body: (
        <ol className={s.numbered}>
          {c.responseStructure.map((item, index) => (
            <li key={`${item.step}-${index}`}>
              <span className={s.number}>{index + 1}</span>
              <span className={s.stepText}>
                <span className={s.stepName}>{item.step}</span>
                <span className={t.meta}>{item.purpose}</span>
              </span>
            </li>
          ))}
        </ol>
      ),
    });
  sections.push({
    id: "ways-on",
    title: "Pistes pour continuer",
    icon: PlaceIcon,
    count: c.continuationTopics.length,
    body: (
      <>
        <span className={t.meta}>
          {c.continuationTopics.length
            ? "Choisissez un angle lié à votre sujet et développez-le avec vos mots."
            : "Les pistes apparaîtront à partir de votre premier échange, ou actualisez le coach pour en créer."}
        </span>
        <ul className={s.plain}>
          {c.continuationTopics.map((item, index) => (
            <li key={index} className={t.body}>
              {item}
            </li>
          ))}
        </ul>
      </>
    ),
  });
  sections.push({
    id: "reply",
    title: "Construire votre réponse",
    icon: AiIcon,
    body: (
      <>
        <span className={s.intents}>
          {c.coachActions.map((action, index) => (
            <ControlButton
              key={`${index}-${action.label}`}
              size="row"
              variant={c.activeIntentLabel === action.label ? "primary" : "secondary"}
              icon={<AiIcon size={iconSize.md} />}
              disabled={c.isRefreshingSuggestions}
              onClick={() => c.refreshSuggestions(action.intent, action.label)}
            >
              {action.label}
            </ControlButton>
          ))}
          {!c.coachActions.length && (
            <span className={t.meta}>
              Les approches adaptées à cet échange apparaîtront après la première réponse ou en actualisant le coach.
            </span>
          )}
        </span>
        <form
          className={s.form}
          onSubmit={(event) => {
            event.preventDefault();
            const idea = c.customIntentInput.trim();
            if (idea && !c.isRefreshingSuggestions) {
              c.refreshSuggestions(idea, idea);
              c.setCustomIntentInput("");
            }
          }}
        >
          <TextField
            className={s.message}
            label={<span className={s.srOnly}>Idée personnalisée</span>}
            value={c.customIntentInput}
            onChange={(event) => c.setCustomIntentInput(event.target.value)}
            placeholder="Idée personnalisée (ex : refuser poliment)…"
            disabled={c.isRefreshingSuggestions}
            end={
              <ControlButton
                type="submit"
                variant="icon"
                size="inline"
                tooltip="Générer des réponses avec cette idée"
                disabled={!c.customIntentInput.trim() || c.isRefreshingSuggestions}
              >
                <AiIcon size={iconSize.sm} />
              </ControlButton>
            }
          />
        </form>
      </>
    ),
  });
  return sections;
}

/** The coach's head line: what it's based on, and refresh. */
export function CoachRefresh({ c }: C) {
  return (
    <span className={s.coachHead}>
      <span className={t.meta}>{c.guidedLesson ? "Pour cette épreuve" : "Selon votre échange"}</span>
      <ControlButton
        variant="icon"
        size="inline"
        tooltip="Actualiser le coach"
        disabled={c.isRefreshingCoachTips}
        onClick={() => void c.refreshCoachTips()}
      >
        <RefreshIcon size={iconSize.sm} className={c.isRefreshingCoachTips ? "motion-turn" : undefined} />
      </ControlButton>
      {c.coachTipsError && (
        <span role="alert" className={s.error}>
          {c.coachTipsError}
        </span>
      )}
    </span>
  );
}

/** « On parle de quoi ? »: a level and a topic for a new free conversation. */
export function NewConversationDialog({ c }: C) {
  return (
    <Dialog
      open={c.showNewConversationDialog}
      onClose={() => c.setShowNewConversationDialog(false)}
      title="On parle de quoi ?"
      description="Choisissez un niveau et un sujet pour lancer l’échange."
      icon={<ConversationIcon size={iconSize.lg} />}
      size="wide"
      scrollBody
      actions={
        <>
          <ControlButton size="row" icon={<CancelIcon size={iconSize.md} />} onClick={() => c.setShowNewConversationDialog(false)}>
            Annuler
          </ControlButton>
          <ControlButton
            variant="primary"
            size="row"
            icon={<ConversationIcon size={iconSize.md} />}
            onClick={() => {
              c.createNewSession(c.newConversationLevel, c.newConversationTopic);
              c.setShowNewConversationDialog(false);
            }}
          >
            Commencer l’échange
          </ControlButton>
        </>
      }
    >
      <div className={s.dialogBody}>
        <span className={t.label}>Votre niveau</span>
        <Tabs
          label="Votre niveau"
          size="row"
          value={c.newConversationLevel}
          onChange={(value) => c.setNewConversationLevel(value)}
          items={CEFR_LEVELS.map((item) => ({ id: item, label: item }))}
        />
        <span className={t.meta}>Le partenaire adapte son vocabulaire et son rythme à votre niveau.</span>
        <span className={t.label}>Choisissez un sujet</span>
        <TopicChoices c={c} value={c.newConversationTopic} onSelect={c.setNewConversationTopic} />
      </div>
    </Dialog>
  );
}

