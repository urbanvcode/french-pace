"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookPlus, MessageCircle, Quote } from "lucide-react";
import {
  AiIcon,
  BackIcon,
  ConstructionIcon,
  CorrectIcon,
  FlagIcon,
  HintIcon,
  LinkIcon,
  LoadingIcon,
  RestartIcon,
  WordIcon,
} from "@/components/ui/icons";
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
import s from "./DailyFrench.module.css";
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
          ? Quote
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
        <div
          className={`${s.studio} ${c.scene}`}
          style={categoryStyle(conversation.category)}
        >
          <nav className={c.nav} aria-label="Navigation de la scène">
            <ControlLink
              href="/daily-french#historique"
              size="row"
              icon={<BackIcon size={14} />}
            >
              Toutes les conversations
            </ControlLink>
            <ControlGroup aria-label="Réglages de la conversation">
              <ControlButton
                variant="icon"
                tooltip="Rejouer avec les mêmes lignes"
                disabled={busy}
                onClick={() => void startFresh()}
              >
                <RestartIcon size={17} />
              </ControlButton>
              <ControlButton
                variant="icon"
                tooltip="Créer une nouvelle version"
                disabled={busy}
                onClick={() => void makeNewVersion()}
              >
                <AiIcon size={17} />
              </ControlButton>
            </ControlGroup>
          </nav>
          <header className={c.sceneHeader}>
            <div className={c.sceneCategory}>
              <SceneGlyph size={16} />
              <span>Daily French / {conversation.category}</span>
              <span className={c.level}>{conversation.level}</span>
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
            <div className={s.manual}>
              <ManualExchange
                prompt={manualPrompt}
                response={manualResponse}
                setResponse={setManualResponse}
                placeholder={'{"titleFrench":"…","turns":[…]}'}
              />
              <ControlButton
                variant="primary"
                disabled={busy || !manualResponse.trim()}
                onClick={() => void makeNewVersion(manualResponse)}
              >
                <AiIcon size={15} /> Créer cette variante
              </ControlButton>
            </div>
          )}
          <ErrorMessage message={error} />
          <div className={c.workspace}>
            <main className={c.chat} aria-label="Conversation en cours">
              <header className={c.chatHeader}>
                <span>
                  <MessageCircle size={17} />{" "}
                  {attempt?.completed
                    ? "Votre conversation"
                    : "En conversation"}
                </span>
              </header>
              {!attempt ? (
                <div className={c.welcome}>
                  <div className={c.welcomePortrait}>
                    <ListeningAvatar
                      seed={person.seed}
                      gender={person.gender}
                      emotion="calm"
                    />
                  </div>
                  <span className={c.eyebrow}>{person.name} vous attend</span>
                  <h2>Une rencontre. À vous de jouer.</h2>
                  <ConversationText
                    text={conversation.content.turns[0].partnerFrench}
                    english={conversation.content.turns[0].partnerEnglish}
                    label="première réplique"
                    speaker={person.name}
                  />
                  <ControlButton
                    variant="primary"
                    size="comfortable"
                    disabled={busy}
                    icon={
                      busy ? (
                        <LoadingIcon size={16} className="motion-turn" />
                      ) : (
                        <MessageCircle size={16} />
                      )
                    }
                    onClick={() => void startFresh()}
                  >
                    Commencer cette conversation
                  </ControlButton>
                </div>
              ) : (
                <ConversationQuiz
                  key={attempt.id}
                  conversation={conversation}
                  attempt={attempt}
                  people={people}
                  speakingName={
                    playback.audio?.playing ? playback.audio.speaker : undefined
                  }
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
                    setAttempt((current) =>
                      current ? { ...current, completed: true } : current,
                    );
                    router.refresh();
                  }}
                  restart={
                    <ControlButton
                      size="row"
                      disabled={busy}
                      icon={<RestartIcon size={16} />}
                      onClick={() => void startFresh()}
                    >
                      Recommencer la conversation
                    </ControlButton>
                  }
                />
              )}
            </main>
            <aside className={c.sidebar}>
              <section
                className={c.persona}
                aria-label={`Personnage : ${person.name}`}
              >
                <div className={c.personaBackdrop}>
                  <SceneGlyph size={140} strokeWidth={0.7} />
                  <span className={c.stageLabel}>Dans la scène</span>
                  <div className={c.portrait}>
                    <ListeningAvatar
                      seed={person.seed}
                      gender={person.gender}
                      speaking={!!speaking}
                      emotion={turnEmotion({ text: turn?.partnerFrench ?? "" })}
                    />
                  </div>
                  <span
                    className={`${c.presence} ${speaking ? c.speaking : ""}`}
                  >
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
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
              </section>
              <section className={c.mission} aria-label="Votre défi">
                <span className={c.eyebrow}>
                  <FlagIcon size={13} /> Votre défi
                </span>
                <ConversationText
                  text={conversation.objectiveFrench}
                  label="objectif"
                  controls={false}
                />
              </section>
              <section className={c.coach} aria-label="Le coach de la scène">
                <header>
                  <HintIcon size={17} />
                  <h2>Un coup de pouce</h2>
                </header>
                {attempt && !attempt.completed && turn && activeNote ? (
                  <>
                    <div
                      className={c.coachTabs}
                      role="group"
                      aria-label="Notions de cette réplique"
                    >
                      {turn.coach.map((note, noteIndex) => (
                        <ControlButton
                          key={`${note.type}-${note.target}`}
                          aria-pressed={selectedCoach === noteIndex}
                          onClick={() => {
                            setSelectedCoach(noteIndex);
                            setSavedWordId(null);
                          }}
                        >
                          {note.type === "word"
                            ? "Mot"
                            : note.type === "expression"
                              ? "Expression"
                              : note.type === "connector"
                                ? "Connecteur"
                                : "Grammaire"}
                        </ControlButton>
                      ))}
                    </div>
                    <div
                      className={c.coachNote}
                      key={`${index}-${selectedCoach}`}
                    >
                      <span className={c.noteCategory}>
                        <NoteGlyph size={14} /> À retenir
                      </span>
                      <ConversationText
                        text={activeNote.title}
                        label="notion du coach"
                        controls={false}
                        heading="h3"
                      />
                      <ConversationText
                        text={activeNote.target}
                        english={activeNote.english}
                        label="expression à retenir"
                        controls={false}
                        className={c.coachTarget}
                      />
                      {activeNote.simplifiedPronunciation && (
                        <p className={c.pronunciation}>
                          Prononciation{" "}
                          <b>{activeNote.simplifiedPronunciation}</b>
                        </p>
                      )}
                      <ConversationText
                        text={activeNote.explanationFrench}
                        english={activeNote.explanationEnglish}
                        label="explication du coach"
                        controls={false}
                      />
                      {activeNote.definitionFrench && (
                        <ConversationText
                          text={activeNote.definitionFrench}
                          label="définition"
                          controls={false}
                        />
                      )}
                      {["word", "expression"].includes(activeNote.type) && (
                        <div className={c.saveWord}>
                          {savedWordId ? (
                            <Link
                              className={s.pillLink}
                              href={`/vocabulary?mode=dictionary&open=${encodeURIComponent(savedWordId)}`}
                            >
                              <CorrectIcon size={14} /> Enregistré · voir la
                              fiche
                            </Link>
                          ) : (
                            <ControlButton
                              disabled={busy}
                              onClick={() => void addToVocabulary()}
                            >
                              <BookPlus size={14} /> Ajouter au vocabulaire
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
              </section>
            </aside>
          </div>
          <footer className={c.foot}>
            <Link className={s.pillLink} href="/daily-french#historique">
              <BackIcon size={14} /> Enregistrer et quitter
            </Link>
            <span>
              Version {conversation.version} · Reprenez à votre rythme.
            </span>
          </footer>
        </div>,
      )}
    </ConversationContext.Provider>
  );
}
