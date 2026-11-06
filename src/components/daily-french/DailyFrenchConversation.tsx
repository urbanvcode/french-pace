"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  BookPlus,
  CheckCircle2,
  ChevronLeft,
  Flag,
  Link2,
  MessageCircle,
  Quote,
  Send,
  SpellCheck,
  WandSparkles,
} from "lucide-react";
import { AiIcon, BackIcon, ContinueIcon, CorrectIcon, HintIcon, LoadingIcon, RestartIcon } from "@/components/ui/icons";
import { formatQuotedNodes } from "@/components/ui/QuotedText";
import ControlButton, {
  ControlGroup,
  ControlLink,
} from "@/components/ui/ControlButton";
import { ErrorMessage, ManualExchange, patch, post } from "@/components/ui";
import ListeningAvatar from "@/components/flashcards/ListeningAvatar";
import { useAIProvider } from "@/lib/use-ai-provider";
import { dailyFrenchPersonas } from "@/lib/daily-french-personas";
import { turnEmotion } from "@/lib/listening-scene";
import type { DailyFrenchContent } from "@/lib/daily-french";
import ConversationText, {
  ConversationContext,
  FrenchWords,
  useConversationAudio,
} from "./ConversationText";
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
type Attempt = {
  id: string;
  answers: Record<string, number>;
  currentTurn: number;
  completed: boolean;
};

function HighlightedText({
  text,
  notes,
  selected,
  onSelect,
}: {
  text: string;
  notes: DailyFrenchContent["turns"][number]["coach"];
  selected: number;
  onSelect: (index: number) => void;
}) {
  const matches = notes
    .map((note, index) => ({
      index,
      target: note.target,
      start: text
        .toLocaleLowerCase("fr")
        .indexOf(note.target.toLocaleLowerCase("fr")),
    }))
    .filter((item) => item.start >= 0)
    .sort((a, b) => a.start - b.start);
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  for (const match of matches) {
    if (match.start < cursor) continue;
    if (match.start > cursor)
      parts.push(
        <FrenchWords
          key={`p${cursor}`}
          text={text.slice(cursor, match.start)}
          context={text}
        />,
      );
    parts.push(
      <span
        key={`n${match.index}`}
        className={`${c.highlight} ${selected === match.index ? c.highlightSelected : ""}`}
        onMouseEnter={() => onSelect(match.index)}
        onFocus={() => onSelect(match.index)}
      >
        <FrenchWords
          text={text.slice(match.start, match.start + match.target.length)}
          context={text}
        />
      </span>,
    );
    cursor = match.start + match.target.length;
  }
  if (cursor < text.length)
    parts.push(
      <FrenchWords
        key={`p${cursor}`}
        text={text.slice(cursor)}
        context={text}
      />,
    );
  return <>{parts}</>;
}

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
  const [index, setIndex] = useState(initialAttempt?.currentTurn || 0);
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
  const selectedAnswer = attempt?.answers[String(index)];
  const answeredCount = Object.keys(attempt?.answers || {}).length;
  const score = Object.entries(attempt?.answers || {}).filter(
    ([turnIndex, choice]) =>
      conversation.content.turns[Number(turnIndex)]?.correctIndex === choice,
  ).length;

  const people = useMemo(
    () => dailyFrenchPersonas(conversation.content, conversation.id),
    [conversation.content, conversation.id],
  );
  const playback = useConversationAudio(people);
  const translations = useRef(new Map<string, string>());
  const [typing, setTyping] = useState(false);
  const thread = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [typing, selectedAnswer, index]);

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
      setIndex(0);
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

  async function saveProgress(
    nextAnswers: Record<string, number>,
    nextTurn: number,
    completed = false,
  ) {
    if (!attempt) return;
    const result = await patch<{
      id: string;
      currentTurn: number;
      completedAt: string | null;
    }>(`/api/daily-french/attempts/${encodeURIComponent(attempt.id)}`, {
      answers: nextAnswers,
      currentTurn: nextTurn,
      completed,
    });
    setAttempt({
      id: result.id,
      answers: nextAnswers,
      currentTurn: result.currentTurn,
      completed: !!result.completedAt,
    });
  }

  async function chooseOption(optionIndex: number) {
    if (!attempt || !turn || busy) return;
    const previous = attempt;
    const answers = { ...attempt.answers, [String(index)]: optionIndex };
    setAttempt({ ...attempt, answers });
    setBusy(true);
    setError("");
    try {
      await saveProgress(answers, index);
    } catch (cause) {
      setAttempt(previous);
      setError(
        cause instanceof Error
          ? cause.message
          : "Votre réponse n’a pas pu être enregistrée.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function moveTo(next: number) {
    if (
      !attempt ||
      next < 0 ||
      next >= conversation.content.turns.length ||
      busy
    )
      return;
    if (next > index && selectedAnswer === undefined) return;
    const completed =
      index === conversation.content.turns.length - 1 &&
      next === index &&
      selectedAnswer !== undefined;
    setBusy(true);
    setError("");
    try {
      await saveProgress(attempt.answers, next, completed);
      playback.stop();
      setIndex(next);
      setSelectedCoach(0);
      setSavedWordId(null);
      if (completed) router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible d’enregistrer votre progression.",
      );
    } finally {
      setBusy(false);
    }
  }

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
      ? SpellCheck
      : activeNote?.type === "connector"
        ? Link2
        : activeNote?.type === "expression"
          ? Quote
          : BookOpen;
  const visibleTurns = conversation.content.turns.slice(
    0,
    attempt?.completed ? undefined : index + 1,
  );
  const currentAnswer =
    selectedAnswer === undefined ? undefined : turn?.options[selectedAnswer];
  const speaking =
    playback.audio?.playing && playback.audio.speaker === person?.name;

  function replies() {
    return (
      <div className={c.suggestions}>
        {turn.options.map((option, optionIndex) => (
          <article
            className={c.suggestion}
            key={`${index}-${optionIndex}`}
            aria-label={`Suggestion ${optionIndex + 1}`}
          >
            <ConversationText
              text={option.french}
              english={option.english}
              label={`réponse ${optionIndex + 1}`}
            />
            <ControlButton
              variant={selectedAnswer === optionIndex ? "primary" : "secondary"}
              disabled={busy}
              aria-label={`Répondre : ${option.french}`}
              onClick={() => void chooseOption(optionIndex)}
            >
              {selectedAnswer === optionIndex ? (
                <CorrectIcon size={14} />
              ) : (
                <Send size={14} />
              )}{" "}
              Répondre
            </ControlButton>
          </article>
        ))}
      </div>
    );
  }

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
                <WandSparkles size={17} />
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
                <span className={c.saved}>
                  <CorrectIcon size={12} />{" "}
                  {busy ? "Enregistrement…" : "Progression enregistrée"}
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
                    disabled={busy}
                    onClick={() => void startFresh()}
                  >
                    {busy ? (
                      <LoadingIcon size={16} className="spin" />
                    ) : (
                      <MessageCircle size={16} />
                    )}{" "}
                    Commencer cette conversation
                  </ControlButton>
                </div>
              ) : (
                <>
                  {attempt.completed && (
                    <header className={c.completion}>
                      <CheckCircle2 size={27} />
                      <div>
                        <h2>Conversation terminée.</h2>
                        <p>
                          {score} réponses naturelles sur{" "}
                          {conversation.content.turns.length}. Retrouvez votre
                          échange ci-dessous.
                        </p>
                      </div>
                      <ControlButton
                        disabled={busy}
                        onClick={() => void startFresh()}
                      >
                        <RestartIcon size={15} /> Recommencer la conversation
                      </ControlButton>
                    </header>
                  )}
                  <div className={c.progress}>
                    <span>
                      {attempt.completed
                        ? "Échange complet"
                        : `Tour ${String(index + 1).padStart(2, "0")} / ${String(conversation.content.turns.length).padStart(2, "0")}`}
                    </span>
                    <progress
                      aria-label="Progression de la scène"
                      value={answeredCount}
                      max={conversation.content.turns.length}
                    />
                    <span>
                      {answeredCount} / {conversation.content.turns.length}
                    </span>
                  </div>
                  <section
                    aria-label={
                      attempt.completed
                        ? "Conversation complète"
                        : "Fil de la conversation"
                    }
                    className={c.thread}
                    ref={thread}
                    tabIndex={0}
                  >
                    {visibleTurns.map((item, turnIndex) => {
                      const cast = people.find(
                        (entry) => entry.name === item.speaker,
                      )!;
                      const answerIndex = attempt.answers[String(turnIndex)];
                      const answer =
                        answerIndex === undefined
                          ? undefined
                          : item.options[answerIndex];
                      const isCurrent =
                        turnIndex === index && !attempt.completed;
                      return (
                        <article
                          className={c.exchange}
                          key={`${attempt.id}-${turnIndex}`}
                          aria-label={`Échange ${turnIndex + 1}`}
                        >
                          <div className={c.partnerRow}>
                            <div className={c.smallPortrait}>
                              <ListeningAvatar
                                seed={cast.seed}
                                gender={cast.gender}
                                small
                                emotion={turnEmotion({
                                  text: item.partnerFrench,
                                })}
                                speaking={
                                  !!(
                                    playback.audio?.playing &&
                                    playback.audio.speaker === cast.name &&
                                    isCurrent
                                  )
                                }
                              />
                            </div>
                            <div className={c.partnerMessage}>
                              <span className={c.sender}>{item.speaker}</span>
                              {isCurrent && typing ? (
                                <div
                                  className={c.typing}
                                  role="status"
                                  aria-label={`${item.speaker} prépare sa réplique`}
                                >
                                  <i />
                                  <i />
                                  <i />
                                </div>
                              ) : (
                                <ConversationText
                                  text={item.partnerFrench}
                                  english={item.partnerEnglish}
                                  label={`réplique ${turnIndex + 1}`}
                                  speaker={item.speaker}
                                >
                                  {isCurrent ? (
                                    <HighlightedText
                                      text={item.partnerFrench}
                                      notes={item.coach}
                                      selected={selectedCoach}
                                      onSelect={(note) => {
                                        setSelectedCoach(note);
                                        setSavedWordId(null);
                                      }}
                                    />
                                  ) : undefined}
                                </ConversationText>
                              )}
                            </div>
                          </div>
                          {answer && (
                            <div className={c.learnerRow}>
                              <div className={c.learnerMessage}>
                                <span className={c.sender}>
                                  Vous <CorrectIcon size={12} />
                                </span>
                                <ConversationText
                                  key={answer.french}
                                  text={answer.french}
                                  english={answer.english}
                                  label={`votre message ${turnIndex + 1}`}
                                />
                              </div>
                            </div>
                          )}
                          {attempt.completed &&
                            answer &&
                            answerIndex !== item.correctIndex && (
                              <div className={c.reviewCorrection}>
                                <span className={c.eyebrow}>
                                  Une formulation plus naturelle
                                </span>
                                <ConversationText
                                  text={item.options[item.correctIndex].french}
                                  english={
                                    item.options[item.correctIndex].english
                                  }
                                  label={`suggestion du coach ${turnIndex + 1}`}
                                />
                              </div>
                            )}
                        </article>
                      );
                    })}
                  </section>
                  {!attempt.completed && turn && !typing && (
                    <section
                      className={c.replyArea}
                      aria-label="Choisir votre réponse"
                      key={`${attempt.id}-${index}`}
                    >
                      {currentAnswer ? (
                        <>
                          <div className={c.feedback} key={selectedAnswer}>
                            <span className={c.feedbackIcon}>
                              {selectedAnswer === turn.correctIndex ? (
                                <CheckCircle2 size={18} />
                              ) : (
                                <HintIcon size={18} />
                              )}
                            </span>
                            <div>
                              <span className={c.eyebrow}>
                                {selectedAnswer === turn.correctIndex
                                  ? "Bien dans la conversation"
                                  : "Le conseil du coach"}
                              </span>
                              <ConversationText
                                text={currentAnswer.feedbackFrench}
                                label={`conseil du tour ${index + 1}`}
                              />
                              {selectedAnswer !== turn.correctIndex && (
                                <ConversationText
                                  text={turn.options[turn.correctIndex].french}
                                  english={
                                    turn.options[turn.correctIndex].english
                                  }
                                  label="formulation plus naturelle"
                                />
                              )}
                            </div>
                          </div>
                          <details className={c.retry}>
                            <summary>Essayer une autre réponse</summary>
                            {replies()}
                          </details>
                        </>
                      ) : (
                        <>
                          <span className={c.eyebrow}>
                            <Send size={12} /> À vous de répondre
                          </span>
                          <ConversationText
                            text={turn.promptFrench}
                            english={turn.promptEnglish}
                            label="votre intention"
                            heading="h2"
                            className={c.prompt}
                          />
                          <p className={c.replyHint}>
                            Explorez les mots, écoutez, puis envoyez votre
                            réponse.
                          </p>
                          {replies()}
                        </>
                      )}
                      <footer className={c.turnNav}>
                        <ControlButton
                          variant="icon"
                          tooltip="Précédent"
                          disabled={busy || index === 0}
                          onClick={() => void moveTo(index - 1)}
                        >
                          <ChevronLeft size={17} />
                        </ControlButton>
                        <span>
                          {index + 1} / {conversation.content.turns.length}
                        </span>
                        <ControlButton
                          variant="primary"
                          disabled={busy || selectedAnswer === undefined}
                          onClick={() =>
                            void moveTo(
                              index === conversation.content.turns.length - 1
                                ? index
                                : index + 1,
                            )
                          }
                        >
                          {index === conversation.content.turns.length - 1 ? (
                            <CorrectIcon size={16} />
                          ) : (
                            <ContinueIcon size={16} />
                          )}
                          {index === conversation.content.turns.length - 1
                            ? "Terminer"
                            : "Continuer"}
                        </ControlButton>
                      </footer>
                    </section>
                  )}
                </>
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
                  <Flag size={13} /> Votre défi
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
                              <CheckCircle2 size={14} /> Enregistré · voir la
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
