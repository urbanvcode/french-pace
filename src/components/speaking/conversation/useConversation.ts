// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, useRef, useEffect } from "react";
import {
  playFrenchAudio,
  stopFrenchAudio,
  getPersonaFromVoice,
  subscribeAudioSettings,
  getAudioSettings,
  saveAudioSettings,
  computeWordIndexAtTime,
  estimateFrenchSpeechDuration,
  RECORDING_STATE_EVENT,
} from "@/lib/audioSettings";
import { useAIProvider } from "@/lib/use-ai-provider";
import {
  getSpeakingTaskMode,
  defaultSuggestionTags,
  defaultResponseStructure,
  buildLessonOpeningLine,
  buildLessonOpeningSuggestions,
  STORAGE_KEY,
  DEFAULT_PERSONA_VOICE,
  CONVERSATION_TOPICS,
  type UserCorrection,
  type ChatMessage,
  type ConversationSession,
  type PracticeSuggestion,
  type GuidedConversationLesson,
} from "./conversation-model";

export type ConversationProps = {
  targetLevel?: string;
  guidedLesson?: GuidedConversationLesson;
  onConversationStarted?: () => void;
  onConversationEnded?: () => void;
};

/**
 * Everything the conversation does (12.8 split it from FreeFlowConversation's view, unchanged): the
 * sessions kept in this browser, the partner's turns, audio and karaoke, corrections, suggestions,
 * the coach and the topics. The views only read and call what this returns.
 */
export function useConversation({
  targetLevel = "B2",
  guidedLesson,
  onConversationStarted,
  onConversationEnded,
}: ConversationProps) {
  const { provider, setProvider } = useAIProvider();
  const taskMode = getSpeakingTaskMode(guidedLesson?.taskType);
  const sessionStorageKey = guidedLesson
    ? `${STORAGE_KEY}:lesson:${guidedLesson.promptId}`
    : STORAGE_KEY;
  const [mounted, setMounted] = useState(false);

  // Sessions state
  const [sessions, setSessions] = useState<ConversationSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>("");

  // Current session parameters
  const [level, setLevel] = useState<string>(
    guidedLesson?.level || targetLevel,
  );
  const [topic, setTopic] = useState<string>(
    guidedLesson?.title || CONVERSATION_TOPICS[0],
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  // Runtime states
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [isPlayingAudioId, setIsPlayingAudioId] = useState<string | null>(null);
  const [autoPlayReply, setAutoPlayReply] = useState(true);
  const [showEnglishTranslations, setShowEnglishTranslations] = useState(false);
  const [textInput, setTextInputState] = useState("");
  function setTextInput(value: string) {
    setTextInputState(value);
    if (activeSessionId) try {
      localStorage.setItem(`${sessionStorageKey}:input:${activeSessionId}`, value);
    } catch {}
  }
  const sessionWasStarted = useRef(false);
  useEffect(() => {
    if (!activeSessionId) return;
    // The first session starts after the page loads. Text typed before then stays: the saved
    // draft must not wipe it. Switching to another session shows that session's own draft.
    const firstSession = !sessionWasStarted.current;
    sessionWasStarted.current = true;
    try {
      localStorage.setItem(`${sessionStorageKey}:active`, activeSessionId);
      const saved = localStorage.getItem(`${sessionStorageKey}:input:${activeSessionId}`) || "";
      setTextInputState((typed) => (firstSession && typed ? typed : saved));
    } catch {}
  }, [activeSessionId, sessionStorageKey]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [practiceSuggestions, setPracticeSuggestions] = useState<
    PracticeSuggestion[]
  >([]);
  const [openPracticePrompt, setOpenPracticePrompt] = useState(
    "Parlez librement d’un souvenir, d’une opinion ou d’un exemple personnel lié à la question.",
  );
  const [isRefreshingSuggestions, setIsRefreshingSuggestions] = useState(false);
  const [autoSendVoice, setAutoSendVoice] = useState(false);
  const [audioSpeed, setAudioSpeed] = useState<number>(
    () => getAudioSettings().speed || 1.0,
  );
  const [correctionMode, setCorrectionMode] = useState(true);
  const [recordConversationActivity, setRecordConversationActivity] =
    useState(!!guidedLesson);
  const [showCoachPanel, setShowCoachPanel] = useState(!!guidedLesson);
  const [coachTips, setCoachTips] = useState<string[]>(
    () => guidedLesson?.tips ?? [],
  );
  const [responseStructure, setResponseStructure] = useState(() =>
    guidedLesson?.responseStructure?.length
      ? guidedLesson.responseStructure
      : defaultResponseStructure(taskMode),
  );
  const [coachActions, setCoachActions] = useState(
    () => guidedLesson?.coachActions ?? [],
  );
  const [showConversationOptions, setShowConversationOptions] = useState(false);
  const [conversationOptionsPosition, setConversationOptionsPosition] =
    useState<{ top: number; left: number } | null>(null);
  const conversationOptionsTriggerRef = useRef<HTMLButtonElement>(null);
  const [isRefreshingCoachTips, setIsRefreshingCoachTips] = useState(false);
  const [coachTipsError, setCoachTipsError] = useState<string | null>(null);
  const [latestCorrection, setLatestCorrection] =
    useState<UserCorrection | null>(null);
  const [continuationTopics, setContinuationTopics] = useState<string[]>(
    () => guidedLesson?.continuationTopics ?? [],
  );
  const [customIntentInput, setCustomIntentInput] = useState("");
  const [activeIntentLabel, setActiveIntentLabel] = useState<string | null>(
    null,
  );
  const [showChatboxGuide, setShowChatboxGuide] = useState(true);
  const [showVoiceDock, setShowVoiceDock] = useState(false);
  const [showHistoryPanel, setShowHistoryPanel] =
    useState<boolean>(!!guidedLesson);
  const [showTopicPicker, setShowTopicPicker] = useState(false);
  const [showNewConversationDialog, setShowNewConversationDialog] =
    useState(false);
  const [newConversationLevel, setNewConversationLevel] = useState(targetLevel);
  const [newConversationTopic, setNewConversationTopic] = useState(
    CONVERSATION_TOPICS[0],
  );
  const [generatedTopics, setGeneratedTopics] = useState<
    Array<{ title: string; description: string }>
  >([]);
  const [isGeneratingTopics, setIsGeneratingTopics] = useState(false);

  // Audio Karaoke Spotlight & Voice Synchronizer state
  const [activeAudioProgress, setActiveAudioProgress] = useState<{
    id: string;
    text: string;
    wordIndex: number;
    currentTime: number;
    duration: number;
  } | null>(null);
  const [isUserScrolledAway, setIsUserScrolledAway] = useState(false);
  const [karaokeEnabled, setKaraokeEnabled] = useState<boolean>(true);
  const [audioEngine, setAudioEngine] = useState<string>("piper");
  const isChatterbox = audioEngine === "chatterbox";
  const chatTimelineRef = useRef<HTMLDivElement>(null);
  const playbackTokenRef = useRef(0);

  const stopActiveAudioAndKaraoke = () => {
    playbackTokenRef.current++;
    stopFrenchAudio();
    setIsPlayingAudioId(null);
    setActiveAudioProgress(null);
    setIsUserScrolledAway(false);
  };

  // Resizable pane widths (persisted in localStorage)
  const [leftPaneWidth, setLeftPaneWidth] = useState<number>(240);
  const [rightPaneWidth, setRightPaneWidth] = useState<number>(340);
  const [isDraggingLeft, setIsDraggingLeft] = useState(false);
  const [isDraggingRight, setIsDraggingRight] = useState(false);
  const showConversationHistory = showHistoryPanel;
  const showConversationCoach = showCoachPanel;
  const historyPreferenceKey = guidedLesson
    ? "frenchprep:speaking:lesson-show-history"
    : "frenchprep:speaking:show-history";
  const coachPackStorageKey = guidedLesson
    ? `frenchprep:speaking:lesson-coach-tips:${guidedLesson.promptId}`
    : activeSessionId
      ? `${sessionStorageKey}:coach:${activeSessionId}`
      : null;
  const visibleSessions = guidedLesson
    ? sessions.filter((session) =>
        session.messages.some((message) => message.role === "user"),
      )
    : sessions;

  const toggleConversationOptions = () => {
    if (showConversationOptions) {
      setShowConversationOptions(false);
      return;
    }
    const rect = conversationOptionsTriggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const menuWidth = 210;
    const menuHeight = 48;
    setConversationOptionsPosition({
      left: Math.max(
        8,
        Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8),
      ),
      top:
        rect.bottom + menuHeight + 8 <= window.innerHeight
          ? rect.bottom + 8
          : Math.max(8, rect.top - menuHeight - 8),
    });
    setShowConversationOptions(true);
  };

  useEffect(() => {
    setMounted(true);
    try {
      const savedGuide = localStorage.getItem(
        "frenchprep:speaking:show-suggestions",
      );
      if (savedGuide !== null) setShowChatboxGuide(savedGuide === "true");
      const savedHistory = localStorage.getItem(historyPreferenceKey);
      if (savedHistory !== null) setShowHistoryPanel(savedHistory === "true");

      if (guidedLesson) {
        const savedCoachPack = localStorage.getItem(coachPackStorageKey!);
        if (savedCoachPack) {
          const parsedCoachPack: unknown = JSON.parse(savedCoachPack);
          if (Array.isArray(parsedCoachPack)) {
            if (parsedCoachPack.every((tip) => typeof tip === "string"))
              setCoachTips(parsedCoachPack);
          } else if (parsedCoachPack && typeof parsedCoachPack === "object") {
            const pack = parsedCoachPack as {
              tips?: unknown;
              continuationTopics?: unknown;
              coachActions?: unknown;
              responseStructure?: unknown;
            };
            if (Array.isArray(pack.tips))
              setCoachTips(
                pack.tips.filter(
                  (tip): tip is string => typeof tip === "string",
                ),
              );
            if (Array.isArray(pack.continuationTopics))
              setContinuationTopics(
                pack.continuationTopics.filter(
                  (tip): tip is string => typeof tip === "string",
                ),
              );
            if (Array.isArray(pack.coachActions))
              setCoachActions(
                pack.coachActions.filter(
                  (action): action is { label: string; intent: string } =>
                    !!action &&
                    typeof action === "object" &&
                    "label" in action &&
                    typeof action.label === "string" &&
                    "intent" in action &&
                    typeof action.intent === "string",
                ),
              );
            if (Array.isArray(pack.responseStructure))
              setResponseStructure(
                pack.responseStructure.filter(
                  (item): item is { step: string; purpose: string } =>
                    !!item &&
                    typeof item === "object" &&
                    "step" in item &&
                    typeof item.step === "string" &&
                    "purpose" in item &&
                    typeof item.purpose === "string",
                ),
              );
          }
        }
      }

      const savedLeft = localStorage.getItem("frenchprep:speaking:left-w");
      if (savedLeft) {
        const parsed = parseInt(savedLeft, 10);
        if (!isNaN(parsed))
          setLeftPaneWidth(Math.max(180, Math.min(380, parsed)));
      }

      const savedRight = localStorage.getItem("frenchprep:speaking:right-w");
      if (savedRight) {
        const parsed = parseInt(savedRight, 10);
        if (!isNaN(parsed))
          setRightPaneWidth(Math.max(300, Math.min(650, parsed)));
      }

      const audioSet = getAudioSettings();
      if (typeof audioSet.speed === "number") setAudioSpeed(audioSet.speed);
      if (typeof audioSet.karaokeEnabled === "boolean")
        setKaraokeEnabled(audioSet.karaokeEnabled);
      if (audioSet.engine) setAudioEngine(audioSet.engine);
    } catch {}

    const unsub = subscribeAudioSettings((s) => {
      if (typeof s.speed === "number") setAudioSpeed(s.speed);
      if (typeof s.karaokeEnabled === "boolean")
        setKaraokeEnabled(s.karaokeEnabled);
      if (s.engine) setAudioEngine(s.engine);
    });

    const onRecordingState = (e: Event) => {
      const detail = (e as CustomEvent<{ recording?: boolean }>).detail;
      if (detail?.recording) {
        stopActiveAudioAndKaraoke();
      }
    };
    window.addEventListener(RECORDING_STATE_EVENT, onRecordingState);

    return () => {
      unsub();
      window.removeEventListener(RECORDING_STATE_EVENT, onRecordingState);
      stopActiveAudioAndKaraoke();
    };
  }, []);

  useEffect(() => {
    if (!activeSessionId || guidedLesson) return;
    let restored = false;
    try {
      const storedCoachPack = localStorage.getItem(coachPackStorageKey || "");
      if (storedCoachPack) {
        const pack = JSON.parse(storedCoachPack) as {
          tips?: unknown;
          continuationTopics?: unknown;
          coachActions?: unknown;
          responseStructure?: unknown;
        };
        if (Array.isArray(pack.tips))
          setCoachTips(
            pack.tips.filter((tip): tip is string => typeof tip === "string"),
          );
        if (Array.isArray(pack.continuationTopics))
          setContinuationTopics(
            pack.continuationTopics.filter(
              (tip): tip is string => typeof tip === "string",
            ),
          );
        if (Array.isArray(pack.coachActions)) {
          setCoachActions(
            pack.coachActions.filter(
              (action): action is { label: string; intent: string } =>
                !!action &&
                typeof action === "object" &&
                "label" in action &&
                typeof action.label === "string" &&
                "intent" in action &&
                typeof action.intent === "string",
            ),
          );
        }
        if (Array.isArray(pack.responseStructure))
          setResponseStructure(
            pack.responseStructure.filter(
              (item): item is { step: string; purpose: string } =>
                !!item &&
                typeof item === "object" &&
                "step" in item &&
                typeof item.step === "string" &&
                "purpose" in item &&
                typeof item.purpose === "string",
            ),
          );
        restored = true;
      }
    } catch {}

    if (!restored) {
      const lastAssistant = messages.findLast(
        (message) => message.role === "assistant",
      );
      setCoachTips(lastAssistant?.tip ? [lastAssistant.tip] : []);
      setResponseStructure([]);
      setContinuationTopics(lastAssistant?.continuationTopics ?? []);
      setCoachActions(lastAssistant?.coachActions ?? []);
    }
  }, [activeSessionId]);

  const toggleKaraoke = () => {
    const next = !karaokeEnabled;
    setKaraokeEnabled(next);
    saveAudioSettings({ karaokeEnabled: next });
  };

  const handleStartDragLeft = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDraggingLeft(true);
    const startX = e.clientX;
    const startW = leftPaneWidth;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const delta = moveEvent.clientX - startX;
      const newW = Math.max(180, Math.min(380, startW + delta));
      setLeftPaneWidth(newW);
      try {
        localStorage.setItem("frenchprep:speaking:left-w", String(newW));
      } catch {}
    };

    const onMouseUp = () => {
      setIsDraggingLeft(false);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  const handleStartDragRight = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDraggingRight(true);
    const startX = e.clientX;
    const startW = rightPaneWidth;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const delta = startX - moveEvent.clientX;
      const newW = Math.max(300, Math.min(650, startW + delta));
      setRightPaneWidth(newW);
      try {
        localStorage.setItem("frenchprep:speaking:right-w", String(newW));
      } catch {}
    };

    const onMouseUp = () => {
      setIsDraggingRight(false);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  // Dynamic Persona (synced with selected audio voice: Céline, Vivienne, etc.)
  const [persona, setPersona] = useState(() =>
    getPersonaFromVoice(DEFAULT_PERSONA_VOICE),
  );

  useEffect(() => {
    setMounted(true);
    setPersona(getPersonaFromVoice());
    setAudioSpeed(getAudioSettings().speed || 1.0);
    const unsub = subscribeAudioSettings((s) => {
      setPersona(getPersonaFromVoice());
      setAudioSpeed(s.speed || 1.0);
    });
    return () => unsub();
  }, []);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load sessions from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(sessionStorageKey);
      if (stored) {
        const parsed: ConversationSession[] = JSON.parse(stored);
        let unique = parsed.filter(
          (session, index, list) =>
            list.findIndex((item) => item.id === session.id) === index,
        );
        // Older guided lessons stored a generic greeting and generic replies.
        // Refresh only untouched sessions so existing practice history remains intact.
        if (guidedLesson) {
          const openingLine =
            guidedLesson.openingLine ||
            buildLessonOpeningLine(guidedLesson, taskMode);
          const openingSuggestions = buildLessonOpeningSuggestions(
            guidedLesson,
            taskMode,
          );
          unique = unique.map((session) => {
            if (session.messages.some((message) => message.role === "user"))
              return session;
            const openingIndex = session.messages.findIndex(
              (message) => message.role === "assistant",
            );
            if (openingIndex < 0) return session;

            const messages = [...session.messages];
            messages[openingIndex] = {
              ...messages[openingIndex],
              content: openingLine,
              suggestedReplies: openingSuggestions.map(
                (suggestion) => suggestion.french,
              ),
              suggestedReplyTranslations: openingSuggestions.map(
                (suggestion) => suggestion.english || "",
              ),
              suggestedReplyTags: openingSuggestions.map(
                (suggestion) => suggestion.tags || [],
              ),
            };
            return { ...session, messages };
          });
        }
        if (unique.length > 0) {
          setSessions(unique);
          localStorage.setItem(sessionStorageKey, JSON.stringify(unique));
          const selectedId = localStorage.getItem(`${sessionStorageKey}:active`);
          const first = unique.find((session) => session.id === selectedId) || unique[0];
          setActiveSessionId(first.id);
          setLevel(first.level || targetLevel);
          setTopic(first.topic || CONVERSATION_TOPICS[0]);
          setMessages(first.messages || []);
          return;
        }
      }
    } catch (e) {
      console.warn("Failed to load conversation sessions", e);
    }
    // Default initial session
    createNewSession(
      guidedLesson?.level || targetLevel,
      guidedLesson?.title || CONVERSATION_TOPICS[0],
    );
  }, []);

  // Save sessions to localStorage whenever messages change
  const saveSessionState = (
    updatedMessages: ChatMessage[],
    sessionTitle?: string,
  ) => {
    if (!activeSessionId) return;

    setSessions((prev) => {
      const updated = prev.map((s) => {
        if (s.id === activeSessionId) {
          const title =
            sessionTitle ||
            s.title ||
            updatedMessages
              .find((m) => m.role === "user")
              ?.content.slice(0, 32) + "..." ||
            `Conversation du ${new Date().toLocaleDateString("fr-FR")}`;

          return {
            ...s,
            title,
            level,
            topic,
            messages: updatedMessages,
          };
        }
        return s;
      });

      try {
        localStorage.setItem(sessionStorageKey, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const createNewSession = (initialLevel = level, initialTopic = topic) => {
    stopActiveAudioAndKaraoke();
    const newId = `session-${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
    const lessonSuggestions = guidedLesson
      ? buildLessonOpeningSuggestions(guidedLesson, taskMode)
      : [];
    const guidedOpening = guidedLesson
      ? guidedLesson.openingLine ||
        buildLessonOpeningLine(guidedLesson, taskMode)
      : null;
    const initialMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: "assistant",
      content:
        guidedOpening ||
        (persona.gender === "female"
          ? initialTopic === CONVERSATION_TOPICS[0]
            ? `Bonjour ! Je m'appelle ${persona.name}. Ravie de discuter avec toi ! On peut parler de tout et de rien en toute liberté. Raconte-moi un peu : qu'as-tu fait de beau aujourd'hui ?`
            : `Bonjour ! Je m'appelle ${persona.name}. Parlons de « ${initialTopic} ». Qu'est-ce que ce sujet t'inspire particulièrement ?`
          : initialTopic === CONVERSATION_TOPICS[0]
            ? `Bonjour ! Je m'appelle ${persona.name}. Ravi de discuter avec toi ! On peut parler de tout et de rien en toute liberté. Raconte-moi un peu : qu'as-tu fait de beau aujourd'hui ?`
            : `Bonjour ! Je m'appelle ${persona.name}. Parlons de « ${initialTopic} ». Qu'est-ce que ce sujet t'inspire particulièrement ?`),
      translation: guidedLesson
        ? "Hello, you are starting a guided oral exam role-play."
        : initialTopic === CONVERSATION_TOPICS[0]
          ? `Hello! My name is ${persona.name}. Glad to chat with you! We can talk about anything freely. Tell me: what did you do today?`
          : `Hello! My name is ${persona.name}. Let's talk about "${initialTopic}". What comes to mind on this topic?`,
      suggestedReplies: guidedLesson
        ? lessonSuggestions.map((suggestion) => suggestion.french)
        : initialTopic === CONVERSATION_TOPICS[0]
          ? [
              "Bonjour ! J'ai passé une bonne journée, j'ai surtout travaillé et pris le temps de pratiquer mon français.",
              "Salut ! Rien de particulier aujourd'hui, je me repose et j'en profite pour discuter un peu.",
              "Bonjour ! C'était une journée bien remplie, mais je suis ravi d'échanger avec toi.",
            ]
          : [
              `Bonjour ! C'est un sujet très pertinent qui me tient particulièrement à cœur.`,
              `Salut ! J'ai pas mal d'idées sur ce thème, surtout par rapport à mon expérience récente.`,
              `Bonjour ! C'est une excellente question, j'ai plusieurs réflexions à partager là-dessus.`,
            ],
      suggestedReplyTranslations: guidedLesson
        ? lessonSuggestions.map((suggestion) => suggestion.english || "")
        : undefined,
      suggestedReplyTags: guidedLesson
        ? lessonSuggestions.map((suggestion) => suggestion.tags || [])
        : undefined,
      createdAt: Date.now(),
    };

    const newSession: ConversationSession = {
      id: newId,
      title: guidedLesson?.title || "Nouvelle conversation",
      level: initialLevel,
      topic: initialTopic,
      messages: [initialMsg],
      createdAt: Date.now(),
    };

    setSessions((prev) => {
      const next = [newSession, ...prev];
      try {
        localStorage.setItem(sessionStorageKey, JSON.stringify(next));
      } catch {}
      return next;
    });

    setActiveSessionId(newId);
    setLevel(initialLevel);
    setTopic(initialTopic);
    setMessages([initialMsg]);
    setCoachTips(guidedLesson?.tips ?? []);
    setCoachActions(guidedLesson?.coachActions ?? []);
    setContinuationTopics(guidedLesson?.continuationTopics ?? []);
    setCoachTipsError(null);
    setErrorMessage(null);
  };

  const switchSession = (session: ConversationSession) => {
    stopActiveAudioAndKaraoke();
    setActiveSessionId(session.id);
    setLevel(session.level || "B2");
    setTopic(session.topic || CONVERSATION_TOPICS[0]);
    setMessages(session.messages || []);
    setErrorMessage(null);
  };

  const deleteSession = (idToDelete: string, e: React.MouseEvent) => {
    e.stopPropagation();
    stopActiveAudioAndKaraoke();
    const remaining = sessions.filter((s) => s.id !== idToDelete);
    setSessions(remaining);
    try {
      localStorage.setItem(sessionStorageKey, JSON.stringify(remaining));
    } catch {}

    if (activeSessionId === idToDelete) {
      if (remaining.length > 0) {
        const nextActive = remaining[0];
        setActiveSessionId(nextActive.id);
        setLevel(nextActive.level || "B2");
        setTopic(nextActive.topic || CONVERSATION_TOPICS[0]);
        setMessages(nextActive.messages || []);
      } else {
        createNewSession();
      }
    }
  };

  useEffect(() => {
    const timeline = chatTimelineRef.current;
    timeline?.scrollTo({
      top: timeline.scrollHeight,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, [messages, isAiThinking]);

  // Audio Playback with Real-Time Karaoke & Scroll Synchronization
  const handleToggleAudio = async (msgId: string, text: string) => {
    // 1. If clicking the currently playing audio, stop it completely
    if (isPlayingAudioId === msgId) {
      stopActiveAudioAndKaraoke();
      return;
    }

    // 2. Cleanly stop any existing playback before setting state for the new one
    stopActiveAudioAndKaraoke();
    const currentToken = playbackTokenRef.current;

    const currentSpeed = getAudioSettings().speed || audioSpeed || 1.0;
    const estDur = estimateFrenchSpeechDuration(text, currentSpeed);

    setIsPlayingAudioId(msgId);
    setIsUserScrolledAway(false);
    // Instant spotlight initialization: highlight word 0 immediately with estimated duration so karaoke never lags
    setActiveAudioProgress({
      id: msgId,
      text,
      wordIndex: 0,
      currentTime: 0,
      duration: estDur,
    });

    try {
      await playFrenchAudio(text, {
        source: { title: "Conversation libre" },
        speed: currentSpeed,
        onTimeUpdate: (currentTime, duration) => {
          if (currentToken !== playbackTokenRef.current) return;
          if (!karaokeEnabled) return;
          const wIdx = computeWordIndexAtTime(
            text,
            currentTime,
            duration,
            currentSpeed,
          );
          setActiveAudioProgress((prev) => {
            if (currentToken !== playbackTokenRef.current) return null;
            if (prev?.id === msgId && prev.wordIndex === wIdx) return prev;
            return {
              id: msgId,
              text,
              wordIndex: wIdx,
              currentTime,
              duration,
            };
          });
        },
        onEnded: () => {
          if (currentToken !== playbackTokenRef.current) return;
          stopActiveAudioAndKaraoke();
        },
        onError: () => {
          if (currentToken !== playbackTokenRef.current) return;
          stopActiveAudioAndKaraoke();
        },
      });
    } catch {
      if (currentToken === playbackTokenRef.current) {
        stopActiveAudioAndKaraoke();
      }
    }
  };

  // Auto-follow active spoken word during playback
  useEffect(() => {
    if (!activeAudioProgress || isUserScrolledAway || !karaokeEnabled) return;
    const container = chatTimelineRef.current;
    if (!container) return;

    const activeEl = container.querySelector('[data-active-karaoke="true"]');
    if (activeEl) {
      const elRect = activeEl.getBoundingClientRect();
      const contRect = container.getBoundingClientRect();
      if (
        elRect.top < contRect.top + 45 ||
        elRect.bottom > contRect.bottom - 45
      ) {
        activeEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }, [activeAudioProgress?.wordIndex, isUserScrolledAway, karaokeEnabled]);

  // Detect when user manually scrolls away from the currently spoken word
  const handleTimelineScroll = () => {
    if (!activeAudioProgress) return;
    const container = chatTimelineRef.current;
    if (!container) return;

    const activeEl = container.querySelector('[data-active-karaoke="true"]');
    if (!activeEl) return;

    const elRect = activeEl.getBoundingClientRect();
    const contRect = container.getBoundingClientRect();
    const isOutOfView =
      elRect.bottom < contRect.top - 50 || elRect.top > contRect.bottom + 50;

    if (isOutOfView && !isUserScrolledAway) {
      setIsUserScrolledAway(true);
    } else if (!isOutOfView && isUserScrolledAway) {
      setIsUserScrolledAway(false);
    }
  };

  // Re-synchronize chat view with active speech
  const handleSyncWithAudio = () => {
    setIsUserScrolledAway(false);
    const container = chatTimelineRef.current;
    const activeEl = container?.querySelector('[data-active-karaoke="true"]');
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const refreshCoachTips = async () => {
    if (isRefreshingCoachTips) return;
    setIsRefreshingCoachTips(true);
    setCoachTipsError(null);
    try {
      const recentExchange = messages
        .slice(-8)
        .map(
          (message) =>
            `${message.role === "user" ? "APPRENANT" : persona.name}: ${message.content}`,
        )
        .join("\n");
      const response = await fetch("/api/speaking/coach-tips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: guidedLesson?.title || topic || "Conversation libre",
          scenario:
            guidedLesson?.scenario ||
            `Sujet de conversation : ${topic}. Échange récent : ${recentExchange || "La conversation n’a pas encore commencé."}`,
          taskType: guidedLesson?.taskType || "Conversation libre",
          level: guidedLesson?.level || level,
          topic,
          conversation: recentExchange,
          taskMode,
          provider,
        }),
      });
      const data = await response.json();
      if (
        !response.ok ||
        !Array.isArray(data.tips) ||
        !Array.isArray(data.continuationTopics) ||
        !Array.isArray(data.coachActions)
      ) {
        throw new Error(data.error || "Impossible d’actualiser les conseils.");
      }
      const nextTips = data.tips.filter(
        (tip: unknown): tip is string => typeof tip === "string",
      );
      if (nextTips.length !== 3) {
        throw new Error("Les conseils reçus sont incomplets. Réessayez.");
      }
      setCoachTips(nextTips);
      setContinuationTopics(data.continuationTopics);
      setCoachActions(data.coachActions);
      const nextResponseStructure = Array.isArray(data.responseStructure)
        ? data.responseStructure.filter(
            (item: unknown): item is { step: string; purpose: string } =>
              !!item &&
              typeof item === "object" &&
              "step" in item &&
              typeof item.step === "string" &&
              "purpose" in item &&
              typeof item.purpose === "string",
          )
        : [];
      setResponseStructure(nextResponseStructure);
      try {
        if (coachPackStorageKey) {
          localStorage.setItem(
            coachPackStorageKey,
            JSON.stringify({
              tips: nextTips,
              continuationTopics: data.continuationTopics,
              coachActions: data.coachActions,
              responseStructure: nextResponseStructure,
            }),
          );
        }
      } catch {}
    } catch (error) {
      setCoachTipsError(
        error instanceof Error
          ? error.message
          : "Impossible d’actualiser les conseils.",
      );
    } finally {
      setIsRefreshingCoachTips(false);
    }
  };

  const refreshSuggestions = async (
    customIntent?: string,
    intentLabel?: string,
  ) => {
    setIsRefreshingSuggestions(true);
    setErrorMessage(null);
    if (intentLabel) setActiveIntentLabel(intentLabel);
    try {
      const recentMessages = messages
        .slice(-8)
        .map(
          (message) =>
            `${message.role === "user" ? "APPRENANT" : persona.name}: ${message.content}`,
        )
        .join("\n");
      const taskBrief = guidedLesson
        ? `Épreuve : ${guidedLesson.taskType}\nSujet : ${guidedLesson.title}\nConsigne : ${guidedLesson.scenario}`
        : `Sujet de conversation : ${topic}`;
      const context = `${taskBrief}\n\nÉchange récent :\n${recentMessages || "Aucun tour n'a encore été échangé."}`;
      const response = await fetch("/api/speaking/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          context: context || "Conversation générale en français.",
          level,
          taskMode,
          intent: customIntent,
          provider,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success)
        throw new Error(
          data.error || "Impossible de renouveler les suggestions.",
        );
      setPracticeSuggestions(
        data.suggestions.map(
          (suggestion: PracticeSuggestion, index: number) => ({
            ...suggestion,
            tags:
              Array.isArray(suggestion.tags) && suggestion.tags.length
                ? suggestion.tags
                : defaultSuggestionTags(taskMode)[index],
          }),
        ),
      );
      if (data.openPrompt) setOpenPracticePrompt(data.openPrompt);
      if (data.continuationTopics && data.continuationTopics.length > 0) {
        setContinuationTopics(data.continuationTopics);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Impossible de renouveler les suggestions.",
      );
    } finally {
      setIsRefreshingSuggestions(false);
    }
  };

  const generateTopicIdeas = async () => {
    setIsGeneratingTopics(true);
    setErrorMessage(null);
    try {
      const response = await fetch("/api/speaking/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "topics",
          context: `Sujets déjà proposés : ${[...CONVERSATION_TOPICS, ...generatedTopics.map((item) => item.title)].join(" ; ")}`,
          level: showNewConversationDialog ? newConversationLevel : level,
          provider,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success || !Array.isArray(data.topicIdeas)) {
        throw new Error(
          data.error || "Impossible de proposer de nouveaux thèmes.",
        );
      }
      setGeneratedTopics((current) =>
        [...data.topicIdeas, ...current].slice(0, 12),
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Impossible de proposer de nouveaux thèmes.",
      );
    } finally {
      setIsGeneratingTopics(false);
    }
  };

  // Turn submission handler (either from VoiceRecorder or text input)
  const processTurn = async (userText: string, audioSec = 0) => {
    const cleanText = userText.trim();
    if (!cleanText) return;
    setErrorMessage(null);

    // Stop previous audio and karaoke immediately when user sends a message / waiting for reply
    stopActiveAudioAndKaraoke();

    const userMsgId = `user-${Date.now()}`;
    const wordCount = cleanText.split(/\s+/).filter(Boolean).length;
    const computedWpm =
      audioSec > 0 ? Math.round((wordCount / audioSec) * 60) : 0;

    const userMessage: ChatMessage = {
      id: userMsgId,
      role: "user",
      content: cleanText,
      durationSec: audioSec,
      wpm: computedWpm,
      createdAt: Date.now(),
    };

    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setTextInput("");
    setIsAiThinking(true);
    onConversationStarted?.();

    try {
      const historyPayload = messages.map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const res = await fetch("/api/speaking/conversation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: historyPayload,
          userMessage: cleanText,
          targetLevel: level,
          audioDurationSec: audioSec,
          topic,
          examContext: guidedLesson
            ? `${guidedLesson.taskType}\nSujet : ${guidedLesson.title}\nConsigne complète : ${guidedLesson.scenario}\nJoue exactement le rôle de l’interlocuteur ou de l’examinateur décrit dans cette consigne. Reste dans ce rôle pendant l’échange.`
            : undefined,
          taskMode,
          promptId: guidedLesson?.promptId,
          personaName: persona.name,
          personaGender: persona.gender,
          provider,
          correctionMode,
          // Lesson turns belong to that lesson's local attempt history, not
          // the dashboard's general speaking-activity feed.
          saveToProgress: !guidedLesson && recordConversationActivity,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success || !data.turn) {
        throw new Error(data.error || "Votre partenaire n’a pas pu répondre. Réessayez dans un instant.");
      }

      const turn = data.turn;
      const receivedResponseStructure = Array.isArray(turn.responseStructure)
        ? turn.responseStructure.filter(
            (item: unknown): item is { step: string; purpose: string } =>
              !!item &&
              typeof item === "object" &&
              "step" in item &&
              typeof item.step === "string" &&
              "purpose" in item &&
              typeof item.purpose === "string",
          )
        : null;
      const nextResponseStructure =
        receivedResponseStructure === null ||
        (guidedLesson && receivedResponseStructure.length === 0)
          ? responseStructure
          : receivedResponseStructure;
      setResponseStructure(nextResponseStructure);

      if (turn.userCorrection?.betterWay) {
        setLatestCorrection(turn.userCorrection);
      }
      if (turn.continuationTopics && turn.continuationTopics.length > 0) {
        setContinuationTopics(turn.continuationTopics);
      }
      setCoachActions(
        Array.isArray(turn.coachActions) ? turn.coachActions : [],
      );
      if (!guidedLesson && turn.conversationalTip)
        setCoachTips([turn.conversationalTip]);
      if (coachPackStorageKey) {
        try {
          localStorage.setItem(
            coachPackStorageKey,
            JSON.stringify({
              tips: coachTips,
              continuationTopics: turn.continuationTopics || continuationTopics,
              coachActions: turn.coachActions || [],
              responseStructure: nextResponseStructure,
            }),
          );
        } catch {}
      }

      const assistantMsgId = `assistant-${Date.now()}`;
      const assistantMessage: ChatMessage = {
        id: assistantMsgId,
        role: "assistant",
        content: turn.reply,
        translation: turn.replyEnglishTranslation,
        fillerWords: turn.fillerWordsFound,
        connectors: turn.connectorsFound,
        tip: turn.conversationalTip,
        correction: turn.userCorrection,
        suggestedReplies: turn.suggestedReplies || [],
        suggestedReplyTranslations: turn.suggestedReplyTranslations || [],
        suggestedReplyTags: turn.suggestedReplyTags || [],
        continuationTopics: turn.continuationTopics || [],
        coachActions: turn.coachActions || [],
        createdAt: Date.now(),
      };

      // Also attach correction directly to the user message in history
      const updatedMessagesWithCorrection = nextMessages.map((m) =>
        m.id === userMsgId && turn.userCorrection
          ? { ...m, correction: turn.userCorrection }
          : m,
      );

      const finalMessages = [
        ...updatedMessagesWithCorrection,
        assistantMessage,
      ];
      setMessages(finalMessages);
      setPracticeSuggestions(
        (turn.suggestedReplies || [])
          .slice(0, 3)
          .map((french: string, index: number) => ({
            french,
            english: turn.suggestedReplyTranslations?.[index],
            tags: turn.suggestedReplyTags?.[index]?.length
              ? turn.suggestedReplyTags[index]
              : defaultSuggestionTags(taskMode)[index],
          })),
      );

      // Auto update session title if it was first user message
      const firstUserMsg = nextMessages.find((m) => m.role === "user");
      const titleCandidate =
        firstUserMsg && firstUserMsg.content.length > 3
          ? firstUserMsg.content.slice(0, 32) +
            (firstUserMsg.content.length > 32 ? "…" : "")
          : undefined;

      saveSessionState(finalMessages, titleCandidate);

      if (autoPlayReply) {
        handleToggleAudio(assistantMsgId, turn.reply);
      }
    } catch (err) {
      console.error("[Conversation Error]", err);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Erreur de communication avec l'assistant.",
      );
    } finally {
      setIsAiThinking(false);
    }
  };

  const activeSuggestions = practiceSuggestions.length
    ? practiceSuggestions
    : (messages.findLast((m) => m.role === "assistant")?.suggestedReplies || [])
        .slice(0, 3)
        .map((french, index) => ({
          french,
          english: messages.findLast((m) => m.role === "assistant")
            ?.suggestedReplyTranslations?.[index],
          tags: messages.findLast((m) => m.role === "assistant")
            ?.suggestedReplyTags?.[index]?.length
            ? messages.findLast((m) => m.role === "assistant")
                ?.suggestedReplyTags?.[index]
            : defaultSuggestionTags(taskMode)[index],
        }));

  return {
    targetLevel,
    guidedLesson,
    onConversationStarted,
    onConversationEnded,
    taskMode,
    sessionStorageKey,
    mounted,
    setMounted,
    sessions,
    setSessions,
    activeSessionId,
    setActiveSessionId,
    level,
    setLevel,
    topic,
    setTopic,
    messages,
    setMessages,
    isAiThinking,
    setIsAiThinking,
    isPlayingAudioId,
    setIsPlayingAudioId,
    autoPlayReply,
    setAutoPlayReply,
    showEnglishTranslations,
    setShowEnglishTranslations,
    textInput,
    setTextInputState,
    setTextInput,
    sessionWasStarted,
    errorMessage,
    setErrorMessage,
    practiceSuggestions,
    setPracticeSuggestions,
    openPracticePrompt,
    setOpenPracticePrompt,
    isRefreshingSuggestions,
    setIsRefreshingSuggestions,
    autoSendVoice,
    setAutoSendVoice,
    audioSpeed,
    setAudioSpeed,
    correctionMode,
    setCorrectionMode,
    recordConversationActivity,
    setRecordConversationActivity,
    showCoachPanel,
    setShowCoachPanel,
    coachTips,
    setCoachTips,
    responseStructure,
    setResponseStructure,
    coachActions,
    setCoachActions,
    showConversationOptions,
    setShowConversationOptions,
    conversationOptionsPosition,
    setConversationOptionsPosition,
    conversationOptionsTriggerRef,
    isRefreshingCoachTips,
    setIsRefreshingCoachTips,
    coachTipsError,
    setCoachTipsError,
    latestCorrection,
    setLatestCorrection,
    continuationTopics,
    setContinuationTopics,
    customIntentInput,
    setCustomIntentInput,
    activeIntentLabel,
    setActiveIntentLabel,
    showChatboxGuide,
    setShowChatboxGuide,
    showVoiceDock,
    setShowVoiceDock,
    showHistoryPanel,
    setShowHistoryPanel,
    showTopicPicker,
    setShowTopicPicker,
    showNewConversationDialog,
    setShowNewConversationDialog,
    newConversationLevel,
    setNewConversationLevel,
    newConversationTopic,
    setNewConversationTopic,
    generatedTopics,
    setGeneratedTopics,
    isGeneratingTopics,
    setIsGeneratingTopics,
    activeAudioProgress,
    setActiveAudioProgress,
    isUserScrolledAway,
    setIsUserScrolledAway,
    karaokeEnabled,
    setKaraokeEnabled,
    audioEngine,
    setAudioEngine,
    isChatterbox,
    chatTimelineRef,
    playbackTokenRef,
    stopActiveAudioAndKaraoke,
    leftPaneWidth,
    setLeftPaneWidth,
    rightPaneWidth,
    setRightPaneWidth,
    isDraggingLeft,
    setIsDraggingLeft,
    isDraggingRight,
    setIsDraggingRight,
    showConversationHistory,
    showConversationCoach,
    historyPreferenceKey,
    coachPackStorageKey,
    visibleSessions,
    toggleConversationOptions,
    toggleKaraoke,
    handleStartDragLeft,
    handleStartDragRight,
    persona,
    setPersona,
    messagesEndRef,
    saveSessionState,
    createNewSession,
    switchSession,
    deleteSession,
    handleToggleAudio,
    handleTimelineScroll,
    handleSyncWithAudio,
    refreshCoachTips,
    refreshSuggestions,
    generateTopicIdeas,
    processTurn,
    activeSuggestions,
    provider,
    setProvider,
  };
}

export type Conversation = ReturnType<typeof useConversation>;
