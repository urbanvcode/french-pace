// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AiIcon,
  BackIcon,
  ConstructionIcon,
  ConversationIcon,
  ExpressionIcon,
  FlagIcon,
  HintIcon,
  LinkIcon,
  LoadingIcon,
  RestartIcon,
  SaveWordIcon,
  SavedWordIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
import PageWash from "@/components/ui/PageWash";
import Surface from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import Badge from "@/components/ui/Badge";
import DemoBadge from "@/components/ui/DemoBadge";
import SoundBars from "@/components/ui/SoundBars";
import { formatQuotedNodes } from "@/components/ui/QuotedText";
import ControlButton, {
  ControlGroup,
  ControlLink,
} from "@/components/ui/ControlButton";
import { ErrorMessage, ManualExchange, patch, post } from "@/components/ui";
import ListeningAvatar from "@/components/flashcards/ListeningAvatar";
import { useAIProvider } from "@/lib/use-ai-provider";
import { dailyFrenchPersonas } from "@/lib/daily-french-personas";
import type { DailyFrenchContent } from "@/lib/daily-french";
import type { QuizViewChange } from "@/components/quiz-system";
import { turnEmotion } from "@/lib/listening-scene";
import ConversationText, {
  ConversationContext,
  useConversationAudio,
} from "./ConversationText";
import ConversationQuiz, { type ConversationAttempt } from "./ConversationQuiz";
import { categoryStyle, sceneIcon } from "./scenes";
import c from "./ConversationScene.module.css";

type Conversation = {
  id: string;
  topic: string;
  category: string;
  level: string;
  version: number;
  titleFrench: string;
  settingFrench: string;
  objectiveFrench: string;
  createdAt: string;
  content: DailyFrenchContent;
};
type Attempt = ConversationAttempt;

export default function DailyFrenchConversation({
  conversation,
  initialAttempt,
  restartOnOpen,
}: {
  conversation: Conversation;
  initialAttempt: Attempt | null;
  restartOnOpen: boolean;
}) {
  const router = useRouter();
  const { provider } = useAIProvider();
  const [attempt, setAttempt] = useState<Attempt | null>(initialAttempt);
  const [view, setView] = useState<QuizViewChange>({ phase: "loading", index: initialAttempt?.currentTurn || 0 });
  const [answers, setAnswers] = useState<Record<string, number>>(initialAttempt?.answers ?? {});
  const index = view.index;
  const [selectedCoach, setSelectedCoach] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [savedWordId, setSavedWordId] = useState<string | null>(null);
  const [manualPrompt, setManualPrompt] = useState("");
  const [manualResponse, setManualResponse] = useState("");
  const [showNewVersion, setShowNewVersion] = useState(false);
  const startedForRestart = useRef(false);
  const autoPlayedTurn = useRef<string | null>(null);
  const turn = conversation.content.turns[index];
  const activeNote =
    turn?.coach[Math.min(selectedCoach, (turn?.coach.length || 1) - 1)];
  const selectedAnswer = answers[String(index)];

  const people = useMemo(
    () => dailyFrenchPersonas(conversation.content, conversation.id),
    [conversation.content, conversation.id],
  );
  const playback = useConversationAudio(people);
  const translations = useRef(new Map<string, string>());
  const [typing, setTyping] = useState(false);
  const person =
    people.find((item) => item.name === turn?.speaker) ?? people[0];

  useEffect(() => {
    if (!attempt || attempt.completed) return;
    const reduced =
      document.documentElement.dataset.reducedMotion === "true" ||
      matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTyping(!reduced);
    const timer = window.setTimeout(() => setTyping(false), reduced ? 0 : 420);
    return () => window.clearTimeout(timer);
  }, [attempt?.id, attempt?.completed, index]);

  // Moving to another turn stops the sound and starts its notes from the first.
  useEffect(() => {
    playback.stop();
    setSelectedCoach(0);
    setSavedWordId(null);
  }, [index]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const key = attempt && `${attempt.id}:${index}`;
    if (
      !key ||
      attempt?.completed ||
      !turn ||
      typing ||
      document.documentElement.dataset.audioAutoplay !== "true" ||
      autoPlayedTurn.current === key
    )
      return;
    autoPlayedTurn.current = key;
    void playback
      .play(`autoplay:${key}`, turn.partnerFrench, turn.speaker)
      .catch(() => {});
  }, [attempt?.id, attempt?.completed, index, turn, typing]);

  async function startFresh() {
    playback.stop();
    setBusy(true);
    setError("");
    try {
      const result = await post<Attempt>(
        `/api/daily-french/${encodeURIComponent(conversation.id)}/attempts`,
        {},
      );
      setAttempt({ ...result, completed: false });
      setAnswers({});
      setView({ phase: "loading", index: 0 });
      setSelectedCoach(0);
      setSavedWordId(null);
      router.replace(`/daily-french/${conversation.id}?attemptId=${result.id}`);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de démarrer cette conversation.",
      );
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (restartOnOpen && !initialAttempt && !startedForRestart.current) {
      startedForRestart.current = true;
      void startFresh();
    }
  }, [restartOnOpen, initialAttempt]);

  async function saveDictionaryWord(
    word: string,
    contextFrench: string,
    contextEnglish?: string,
  ) {
    const providerForLookup = provider === "manual" ? "gemini" : provider;
    const result = await post<{ word: { id: string } }>(
      "/api/vocabulary/search",
      {
        query: word,
        level: conversation.level,
        provider: providerForLookup,
        requireFullDetails: true,
        contextSentence: contextFrench,
        contextSentenceEnglish:
          contextEnglish ||
          (contextFrench === turn?.partnerFrench
            ? turn.partnerEnglish
            : undefined),
        tags: ["Daily French", conversation.category, conversation.topic],
      },
    );
    setSavedWordId(result.word.id);
  }

  async function addToVocabulary() {
    if (
      !activeNote ||
      !["word", "expression"].includes(activeNote.type) ||
      !turn
    )
      return;
    setBusy(true);
    setError("");
    try {
      await saveDictionaryWord(
        activeNote.target,
        turn.partnerFrench,
        turn.partnerEnglish,
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible d’enregistrer ce mot.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function addClickedWord(
    word: string,
    contextFrench: string,
    contextEnglish?: string,
  ) {
    setBusy(true);
    setError("");
    try {
      await saveDictionaryWord(word, contextFrench, contextEnglish);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible d’ajouter ce mot au vocabulaire.",
      );
      throw cause;
    } finally {
      setBusy(false);
    }
  }

  async function makeNewVersion(response?: string) {
    setBusy(true);
    setError("");
    try {
      const result = await post<{ prompt?: string; id?: string }>(
        "/api/daily-french/generate",
        {
          topic: conversation.topic,
          category: conversation.category,
          level: conversation.level,
          provider,
          response: response || undefined,
        },
      );
      if (result.prompt) {
        setManualPrompt(result.prompt);
        setShowNewVersion(true);
      } else if (result.id) router.push(`/daily-french/${result.id}`);
      else throw new Error("La nouvelle version n’a pas été créée.");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de générer une variante.",
      );
    } finally {
      setBusy(false);
    }
  }

  const SceneGlyph = sceneIcon(conversation.topic, conversation.category);
  const NoteGlyph =
    activeNote?.type === "grammar"
      ? ConstructionIcon
      : activeNote?.type === "connector"
        ? LinkIcon
        : activeNote?.type === "expression"
          ? ExpressionIcon
          : WordIcon;
  const speaking =
    playback.audio?.playing && playback.audio.speaker === person?.name;

  return (
    <ConversationContext.Provider
      value={{
        provider,
        onAddWord: addClickedWord,
        playback,
        translations: translations.current,
      }}
    >
      {formatQuotedNodes(
        <div className={c.scene} style={categoryStyle(conversation.category)} data-screen="daily-french">
          <PageWash />
          <nav className={c.nav} aria-label="Navigation de la scène">
            <ControlLink href="/daily-french#historique" size="row" icon={<BackIcon size={iconSize.sm} />}>
              Toutes les conversations
            </ControlLink>
            <ControlGroup aria-label="Réglages de la conversation">
              <ControlButton
                variant="icon"
                tooltip="Rejouer avec les mêmes lignes"
                disabled={busy}
                onClick={() => void startFresh()}
              >
                <RestartIcon size={iconSize.md} />
              </ControlButton>
              <ControlButton
                variant="icon"
                tooltip="Créer une nouvelle version"
                disabled={busy}
                onClick={() => void makeNewVersion()}
              >
                <AiIcon size={iconSize.md} />
              </ControlButton>
            </ControlGroup>
          </nav>
          <header className={`${c.sceneHeader} motion-enter`}>
            <div className={c.sceneCategory}>
              <span className={c.sceneMark}>
                <SceneGlyph size={iconSize.md} aria-hidden="true" />
              </span>
              <span className={c.sceneKind}>{conversation.category}</span>
              <Badge>{conversation.level}</Badge>
              <DemoBadge kind="dailyConversations" id={conversation.id} />
              <span className={c.version}>Version {conversation.version}</span>
            </div>
            <ConversationText
              text={conversation.titleFrench}
              label="titre de la scène"
              controls={false}
              heading="h1"
              className={c.title}
            />
            <ConversationText
              text={conversation.settingFrench}
              label="mise en situation"
              controls={false}
              className={c.setting}
            />
          </header>
          {showNewVersion && manualPrompt && (
            <Surface material="panel" padding="none" className={c.manual}>
              <ManualExchange
                prompt={manualPrompt}
                response={manualResponse}
                setResponse={setManualResponse}
                placeholder={'{"titleFrench":"…","turns":[…]}'}
              />
              <ControlButton
                variant="primary"
                size="row"
                icon={<AiIcon size={iconSize.md} />}
                disabled={busy || !manualResponse.trim()}
                onClick={() => void makeNewVersion(manualResponse)}
              >
                Créer cette variante
              </ControlButton>
            </Surface>
          )}
          <ErrorMessage message={error} report="Daily French: conversation" />
          <div className={c.workspace}>
            <Surface
              as="main"
              material="panel"
              padding="none"
              className={`${c.chat} motion-enter`}
              aria-label="Conversation en cours"
            >
              <header className={c.chatHeader}>
                <span>
                  <ConversationIcon size={iconSize.md} aria-hidden="true" />
                  {attempt?.completed ? "Votre conversation" : "En conversation"}
                </span>
                <span className={c.chatWith}>avec {person.name}</span>
              </header>
              {!attempt ? (
                <div className={c.welcome}>
                  <div className={c.welcomePortrait}>
                    <ListeningAvatar seed={person.seed} gender={person.gender} emotion="calm" />
                  </div>
                  <span className={c.welcomeLead}>{person.name} vous attend</span>
                  <h2>Une rencontre. À vous de jouer.</h2>
                  <ConversationText
                    text={conversation.content.turns[0].partnerFrench}
                    english={conversation.content.turns[0].partnerEnglish}
                    label="première réplique"
                    speaker={person.name}
                    className={c.welcomeLine}
                  />
                  <ControlButton
                    variant="primary"
                    size="comfortable"
                    disabled={busy}
                    icon={
                      busy ? (
                        <LoadingIcon size={iconSize.md} className="motion-turn" />
                      ) : (
                        <ConversationIcon size={iconSize.md} />
                      )
                    }
                    onClick={() => void startFresh()}
                  >
                    Commencer cette conversation
                  </ControlButton>
                </div>
              ) : (
                <div className={c.quizBody}>
                <ConversationQuiz
                  key={attempt.id}
                  conversation={conversation}
                  attempt={attempt}
                  people={people}
                  speakingName={playback.audio?.playing ? playback.audio.speaker : undefined}
                  typing={typing}
                  selectedCoach={selectedCoach}
                  answers={answers}
                  onSelectCoach={(note) => {
                    setSelectedCoach(note);
                    setSavedWordId(null);
                  }}
                  onView={setView}
                  onAnswers={setAnswers}
                  onFinished={() => {
                    setAttempt((current) => (current ? { ...current, completed: true } : current));
                    router.refresh();
                  }}
                  restart={
                    <ControlButton
                      size="row"
                      disabled={busy}
                      icon={<RestartIcon size={iconSize.md} />}
                      onClick={() => void startFresh()}
                    >
                      Recommencer la conversation
                    </ControlButton>
                  }
                />
                </div>
              )}
            </Surface>
            <aside className={c.sidebar}>
              <Surface
                as="section"
                material="panel"
                padding="none"
                tint="own"
                className={`${c.persona} motion-enter`}
                aria-label={`Personnage : ${person.name}`}
              >
                <div className={c.personaBackdrop}>
                  <SceneGlyph className={c.motif} aria-hidden="true" />
                  <div className={c.portrait}>
                    <ListeningAvatar
                      seed={person.seed}
                      gender={person.gender}
                      speaking={!!speaking}
                      emotion={turnEmotion({ text: turn?.partnerFrench ?? "" })}
                    />
                  </div>
                  {speaking && (
                    <span className={`${c.presence} motion-fade-in`}>
                      <SoundBars />
                    </span>
                  )}
                </div>
                <div className={c.personaIdentity}>
                  <h2>{person.name}</h2>
                  <ConversationText
                    text={person.roleFrench}
                    label="rôle du personnage"
                    controls={false}
                    speaker={person.name}
                  />
                  <span className={c.status} role="status">
                    {speaking
                      ? "En train de parler…"
                      : attempt?.completed
                        ? "À la prochaine rencontre"
                        : selectedAnswer !== undefined
                          ? "Prêt pour la suite"
                          : attempt
                            ? "À vous de répondre"
                            : "Prêt à commencer"}
                  </span>
                </div>
              </Surface>
              <Surface
                as="section"
                material="panel"
                padding="none"
                className={`${c.mission} motion-enter`}
                aria-label="Votre défi"
              >
                <h2 className={c.panelHead}>
                  <FlagIcon size={iconSize.md} aria-hidden="true" /> Votre défi
                </h2>
                <ConversationText text={conversation.objectiveFrench} label="objectif" controls={false} />
              </Surface>
              <Surface
                as="section"
                material="panel"
                padding="none"
                className={`${c.coach} motion-enter`}
                aria-label="Le coach de la scène"
              >
                <h2 className={c.panelHead}>
                  <HintIcon size={iconSize.md} aria-hidden="true" /> Un coup de pouce
                </h2>
                {attempt && !attempt.completed && turn && activeNote ? (
                  <>
                    {turn.coach.length > 1 && (
                      <Tabs
                        label="Notions de cette réplique"
                        fill
                        value={String(Math.min(selectedCoach, turn.coach.length - 1))}
                        onChange={(next) => {
                          setSelectedCoach(Number(next));
                          setSavedWordId(null);
                        }}
                        items={turn.coach.map((note, noteIndex) => ({
                          id: String(noteIndex),
                          label:
                            note.type === "word"
                              ? "Mot"
                              : note.type === "expression"
                                ? "Expression"
                                : note.type === "connector"
                                  ? "Connecteur"
                                  : "Grammaire",
                        }))}
                      />
                    )}
                    <div className={`${c.coachNote} motion-step-forward`} key={`${index}-${selectedCoach}`}>
                      <span className={c.noteCategory}>
                        <NoteGlyph size={iconSize.sm} aria-hidden="true" />
                        {activeNote.type === "word"
                          ? "Un mot à retenir"
                          : activeNote.type === "expression"
                            ? "Une expression à retenir"
                            : activeNote.type === "connector"
                              ? "Un connecteur à retenir"
                              : "Un point de grammaire"}
                      </span>
                      <ConversationText text={activeNote.title} label="notion du coach" controls={false} heading="h3" />
                      <ConversationText
                        text={activeNote.target}
                        english={activeNote.english}
                        label="expression à retenir"
                        controls={false}
                        className={c.coachTarget}
                      />
                      {activeNote.simplifiedPronunciation && (
                        <span className={c.pronunciation}>
                          Prononciation <strong>{activeNote.simplifiedPronunciation}</strong>
                        </span>
                      )}
                      <ConversationText
                        text={activeNote.explanationFrench}
                        english={activeNote.explanationEnglish}
                        label="explication du coach"
                        controls={false}
                      />
                      {activeNote.definitionFrench && (
                        <ConversationText text={activeNote.definitionFrench} label="définition" controls={false} />
                      )}
                      {["word", "expression"].includes(activeNote.type) && (
                        <div className={c.saveWord}>
                          {savedWordId ? (
                            <ControlLink
                              href={`/vocabulary?mode=dictionary&open=${encodeURIComponent(savedWordId)}`}
                              icon={<SavedWordIcon size={iconSize.md} />}
                            >
                              Enregistré · voir la fiche
                            </ControlLink>
                          ) : (
                            <ControlButton
                              size="row"
                              disabled={busy}
                              icon={<SaveWordIcon size={iconSize.md} />}
                              onClick={() => void addToVocabulary()}
                            >
                              Ajouter au vocabulaire
                            </ControlButton>
                          )}
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <p className={c.coachIdle}>
                    {attempt?.completed
                      ? "Votre échange est conservé. Rejouez la scène pour essayer ses expressions autrement."
                      : "Survolez les mots pour les explorer. Les repères du coach suivront votre échange."}
                  </p>
                )}
              </Surface>
            </aside>
          </div>
          <footer className={c.foot}>
            <ControlLink href="/daily-french#historique" icon={<BackIcon size={iconSize.sm} />}>
              Enregistrer et quitter
            </ControlLink>
            <span>Reprenez à votre rythme.</span>
          </footer>
        </div>,
      )}
    </ConversationContext.Provider>
  );
}
