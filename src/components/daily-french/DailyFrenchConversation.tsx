"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, ChevronLeft, ChevronRight, Languages, Lightbulb, MessageCircle, RotateCcw, Sparkles, Volume2, WandSparkles } from "lucide-react";
import type { DailyFrenchContent } from "@/lib/daily-french";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { ErrorMessage, ManualExchange, patch, post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import { playFrenchAudio } from "@/lib/audioSettings";
import { getLearningPreferences } from "@/components/settings/LearningPreferences";

type Annotation = DailyFrenchContent["turns"][number]["coach"][number];
type Conversation = { id: string; topic: string; category: string; level: string; version: number; titleFrench: string; settingFrench: string; objectiveFrench: string; createdAt: string; content: DailyFrenchContent };
type Attempt = { id: string; answers: Record<string, number>; currentTurn: number; completed: boolean };

type AddWord = (word: string, contextFrench: string, contextEnglish?: string) => Promise<void>;

function DailyFrenchText({ text, onAddWord }: { text: string; onAddWord: AddWord }) {
  return <InteractiveText text={text} showVocabularyLink={false} onAddToVocabulary={word => onAddWord(word, text)} />;
}

function HighlightedText({ text, annotations, selected, onSelect, onAddWord }: { text: string; annotations: Annotation[]; selected: number; onSelect: (index: number) => void; onAddWord: AddWord }) {
  const matches = annotations.map((annotation, index) => ({ index, target: annotation.target })).filter(match => match.target && text.toLocaleLowerCase("fr").includes(match.target.toLocaleLowerCase("fr"))).sort((a, b) => text.toLocaleLowerCase("fr").indexOf(a.target.toLocaleLowerCase("fr")) - text.toLocaleLowerCase("fr").indexOf(b.target.toLocaleLowerCase("fr")));
  if (!matches.length) return <DailyFrenchText text={text} onAddWord={onAddWord} />;
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  for (const match of matches) {
    const start = text.toLocaleLowerCase("fr").indexOf(match.target.toLocaleLowerCase("fr"), cursor);
    if (start < cursor) continue;
    if (start > cursor) parts.push(<DailyFrenchText key={`plain-${cursor}`} text={text.slice(cursor, start)} onAddWord={onAddWord} />);
    const end = start + match.target.length;
    parts.push(<button type="button" key={`target-${match.index}`} className={`daily-french-highlight ${selected === match.index ? "active" : ""}`} onClick={() => onSelect(match.index)}>{text.slice(start, end)}</button>);
    cursor = end;
  }
  if (cursor < text.length) parts.push(<DailyFrenchText key={`plain-${cursor}`} text={text.slice(cursor)} onAddWord={onAddWord} />);
  return <>{parts}</>;
}

function FullConversationReview({ content, answers, showEnglish, onAddWord }: { content: DailyFrenchContent; answers: Record<string, number>; showEnglish: boolean; onAddWord: AddWord }) {
  return <section className="daily-french-transcript" aria-label="Conversation complète">
    <header><span className="daily-french-eyebrow">RELIRE LA SCÈNE</span><h3>La conversation complète</h3><p>Relisez l’échange comme une conversation.</p></header>
    <div className="daily-french-transcript-list">{content.turns.map((item, turnIndex) => {
      const answerIndex = answers[String(turnIndex)];
      const answer = typeof answerIndex === "number" ? item.options[answerIndex] : null;
      const correct = item.options[item.correctIndex];
      return <article className="daily-french-transcript-turn" key={turnIndex}>
        <div className="daily-french-chat-row partner">
          <div className="daily-french-chat-bubble"><small>{item.speaker}</small><p><DailyFrenchText text={item.partnerFrench} onAddWord={onAddWord} /></p>{showEnglish && <p className="daily-french-transcript-english" lang="en">{item.partnerEnglish}</p>}</div>
        </div>
        <div className="daily-french-chat-row learner">
          <div className={`daily-french-chat-bubble ${answerIndex === item.correctIndex ? "correct" : answer ? "incorrect" : "unanswered"}`}>
            <small>Vous</small><p>{answer ? <DailyFrenchText text={answer.french} onAddWord={onAddWord} /> : "Réponse non enregistrée"}</p>
            {showEnglish && answer && <p className="daily-french-transcript-english" lang="en">{answer.english}</p>}
            {answer && answerIndex !== item.correctIndex && <div className="daily-french-transcript-correction"><small>La réponse la plus naturelle</small><p><DailyFrenchText text={correct.french} onAddWord={onAddWord} /></p>{showEnglish && <p className="daily-french-transcript-english" lang="en">{correct.english}</p>}<span>{correct.feedbackFrench}</span></div>}
          </div>
        </div>
      </article>;
    })}</div>
  </section>;
}

export default function DailyFrenchConversation({ conversation, initialAttempt, restartOnOpen }: { conversation: Conversation; initialAttempt: Attempt | null; restartOnOpen: boolean }) {
  const router = useRouter();
  const { provider } = useAIProvider();
  const [attempt, setAttempt] = useState<Attempt | null>(initialAttempt);
  const [index, setIndex] = useState(initialAttempt?.currentTurn || 0);
  const [selectedCoach, setSelectedCoach] = useState(0);
  const [showEnglish, setShowEnglish] = useState(() => getLearningPreferences().translationHints);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [savedWordId, setSavedWordId] = useState<string | null>(null);
  const [manualPrompt, setManualPrompt] = useState("");
  const [manualResponse, setManualResponse] = useState("");
  const [showNewVersion, setShowNewVersion] = useState(false);
  const startedForRestart = useRef(false);
  const autoPlayedTurn = useRef<string | null>(null);
  const turn = conversation.content.turns[index];
  const activeNote = turn?.coach[Math.min(selectedCoach, (turn?.coach.length || 1) - 1)];
  const selectedAnswer = attempt?.answers[String(index)];
  const answeredCount = Object.keys(attempt?.answers || {}).length;
  const score = Object.entries(attempt?.answers || {}).filter(([turnIndex, choice]) => conversation.content.turns[Number(turnIndex)]?.correctIndex === choice).length;

  useEffect(() => {
    const key = attempt && `${attempt.id}:${index}`;
    if (!key || attempt?.completed || !turn || document.documentElement.dataset.audioAutoplay !== "true" || autoPlayedTurn.current === key) return;
    autoPlayedTurn.current = key;
    void playFrenchAudio(turn.partnerFrench).catch(() => {});
  }, [attempt?.id, attempt?.completed, index, turn]);

  async function startFresh() {
    setBusy(true); setError("");
    try {
      const result = await post<Attempt>(`/api/daily-french/${encodeURIComponent(conversation.id)}/attempts`, {});
      setAttempt(result); setIndex(0); setSelectedCoach(0); setSavedWordId(null);
      router.replace(`/daily-french/${conversation.id}?attemptId=${result.id}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible de démarrer cette conversation."); }
    finally { setBusy(false); }
  }

  useEffect(() => { if (restartOnOpen && !initialAttempt && !startedForRestart.current) { startedForRestart.current = true; void startFresh(); } }, [restartOnOpen, initialAttempt]);

  async function saveProgress(nextAnswers: Record<string, number>, nextTurn: number, completed = false) {
    if (!attempt) return;
    const result = await patch<{ id: string; currentTurn: number; completedAt: string | null }>(`/api/daily-french/attempts/${encodeURIComponent(attempt.id)}`, { answers: nextAnswers, currentTurn: nextTurn, completed });
    setAttempt({ id: result.id, answers: nextAnswers, currentTurn: result.currentTurn, completed: !!result.completedAt });
  }

  async function chooseOption(optionIndex: number) {
    if (!attempt || !turn || busy) return;
    const answers = { ...attempt.answers, [String(index)]: optionIndex };
    setAttempt({ ...attempt, answers }); setBusy(true); setError("");
    try { await saveProgress(answers, index); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Votre réponse n’a pas pu être enregistrée."); }
    finally { setBusy(false); }
  }

  async function moveTo(next: number) {
    if (!attempt || next < 0 || next >= conversation.content.turns.length || busy) return;
    if (next > index && selectedAnswer === undefined) return;
    const completed = index === conversation.content.turns.length - 1 && next === index && selectedAnswer !== undefined;
    setBusy(true); setError("");
    try { await saveProgress(attempt.answers, next, completed); setIndex(next); setSelectedCoach(0); setSavedWordId(null); if (completed) router.refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible d’enregistrer votre progression."); }
    finally { setBusy(false); }
  }

  async function saveDictionaryWord(word: string, contextFrench: string, contextEnglish?: string) {
    const providerForLookup = provider === "manual" ? "gemini" : provider;
    const result = await post<{ word: { id: string } }>("/api/vocabulary/search", {
      query: word,
      level: conversation.level,
      provider: providerForLookup,
      requireFullDetails: true,
      contextSentence: contextFrench,
      contextSentenceEnglish: contextEnglish || (contextFrench === turn?.partnerFrench ? turn.partnerEnglish : undefined),
      tags: ["Daily French", conversation.category, conversation.topic],
    });
    setSavedWordId(result.word.id);
  }

  async function addToVocabulary() {
    if (!activeNote || !["word", "expression"].includes(activeNote.type) || !turn) return;
    setBusy(true); setError("");
    try { await saveDictionaryWord(activeNote.target, turn.partnerFrench, turn.partnerEnglish); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible d’enregistrer ce mot."); }
    finally { setBusy(false); }
  }

  async function addClickedWord(word: string, contextFrench: string, contextEnglish?: string) {
    setBusy(true); setError("");
    try { await saveDictionaryWord(word, contextFrench, contextEnglish); }
    catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible d’ajouter ce mot au vocabulaire.");
      throw cause;
    } finally { setBusy(false); }
  }

  async function makeNewVersion(response?: string) {
    setBusy(true); setError("");
    try {
      const result = await post<{ prompt?: string; id?: string }>("/api/daily-french/generate", { topic: conversation.topic, category: conversation.category, level: conversation.level, provider, response: response || undefined });
      if (result.prompt) { setManualPrompt(result.prompt); setShowNewVersion(true); }
      else if (result.id) router.push(`/daily-french/${result.id}`);
      else throw new Error("La nouvelle version n’a pas été créée.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible de générer une variante."); }
    finally { setBusy(false); }
  }

  return formatQuotedNodes(<div className="daily-french-conversation-page">
    <Link href="/daily-french" className="daily-french-back"><ArrowLeft size={15} /> Toutes les conversations</Link>
    <header className="daily-french-conversation-header"><div><div className="daily-french-history-tags"><span>{conversation.level}</span><span>{conversation.category}</span><span>Version {conversation.version}</span></div><h1>{conversation.titleFrench}</h1><p>{conversation.settingFrench}</p></div><div className="daily-french-conversation-controls"><button type="button" onClick={() => void startFresh()} disabled={busy}><RotateCcw size={14} /> Mêmes lignes</button><button type="button" onClick={() => void makeNewVersion()} disabled={busy}><WandSparkles size={14} /> Nouvelle version</button></div></header>
    {showNewVersion && manualPrompt && <div className="daily-french-version-manual"><ManualExchange prompt={manualPrompt} response={manualResponse} setResponse={setManualResponse} placeholder={'{"titleFrench":"…","turns":[…]}'} /><button type="button" className="daily-french-primary-cta" disabled={busy || !manualResponse.trim()} onClick={() => void makeNewVersion(manualResponse)}>{busy ? "Création…" : "Créer cette variante"}</button></div>}
    <ErrorMessage message={error} />
    <div className="daily-french-workspace">
      <main className="daily-french-chat-card">
        <div className="daily-french-chat-topline"><div><span className="daily-french-eyebrow">VOTRE OBJECTIF</span><p>{conversation.objectiveFrench}</p></div><button type="button" className={`daily-french-language-toggle ${showEnglish ? "active" : ""}`} onClick={() => setShowEnglish(!showEnglish)} aria-pressed={showEnglish}><Languages size={15} />{showEnglish ? "Masquer l’anglais" : "Traduire"}</button></div>
        {attempt ? <div className="daily-french-progress"><span><MessageCircle size={14} /> Tour {index + 1} sur {conversation.content.turns.length}</span><div><i style={{ width: `${Math.round((index + 1) / conversation.content.turns.length * 100)}%` }} /></div><span>{answeredCount} réponses · {score} naturelles</span></div> : null}
        {!attempt ? <div className="daily-french-start-state"><span className="daily-french-start-icon"><MessageCircle size={24} /></span><h2>Vous êtes dans la scène.</h2><p>{conversation.content.turns[0].speaker} : {conversation.content.turns[0].partnerFrench}</p>{showEnglish && <p lang="en">{conversation.content.turns[0].partnerEnglish}</p>}<button type="button" className="daily-french-primary-cta" disabled={busy} onClick={() => void startFresh()}><Sparkles size={16} />{busy ? "Préparation…" : "Commencer cette conversation"}</button></div> : attempt.completed ? <div className="daily-french-completed"><div className="daily-french-completed-heading"><span><CheckCircle2 size={24} /></span><div><span className="daily-french-eyebrow">CONVERSATION TERMINÉE</span><h2>{score} réponses naturelles sur {conversation.content.turns.length}</h2></div></div><p>Relisez l’échange complet, puis recommencez avec les mêmes lignes pour essayer autrement.</p><button type="button" className="daily-french-primary-cta" disabled={busy} onClick={() => void startFresh()}><RotateCcw size={15} /> Recommencer la conversation</button><FullConversationReview content={conversation.content} answers={attempt.answers} showEnglish={showEnglish} onAddWord={addClickedWord} /></div> : turn && <>
          <div className="daily-french-dialogue"><div className="daily-french-speaker-row"><span className="daily-french-avatar">{turn.speaker.slice(0, 1).toLocaleUpperCase("fr")}</span><span>{turn.speaker}</span><button type="button" title="Écouter la phrase" aria-label="Écouter la phrase" onClick={() => void playFrenchAudio(turn.partnerFrench).catch(cause => setError(cause instanceof Error ? cause.message : "Lecture audio impossible."))}><Volume2 size={14} /></button></div><div className="daily-french-speech-bubble"><HighlightedText text={turn.partnerFrench} annotations={turn.coach} selected={selectedCoach} onSelect={setSelectedCoach} onAddWord={addClickedWord} />{showEnglish && <span className="daily-french-english" lang="en">{turn.partnerEnglish}</span>}</div></div>
          <section className="daily-french-reply-section"><span className="daily-french-eyebrow">À VOUS DE RÉPONDRE</span><h2>{turn.promptFrench}</h2>{showEnglish && <p className="daily-french-prompt-english" lang="en">{turn.promptEnglish}</p>}<div className="daily-french-options">{turn.options.map((option, optionIndex) => <button type="button" key={`${index}-${optionIndex}`} className={`daily-french-answer ${selectedAnswer === optionIndex ? optionIndex === turn.correctIndex ? "correct" : "incorrect" : ""} ${selectedAnswer !== undefined && optionIndex === turn.correctIndex ? "best" : ""}`} onClick={() => void chooseOption(optionIndex)} disabled={busy}><span>{String.fromCharCode(65 + optionIndex)}</span><span><b>{option.french}{showEnglish && <small lang="en">{option.english}</small>}</b>{selectedAnswer === optionIndex && <small className="daily-french-feedback">{option.feedbackFrench}</small>}</span>{selectedAnswer !== undefined && optionIndex === turn.correctIndex && <Check size={16} />}</button>)}</div></section>
          <div className="daily-french-turn-nav"><button type="button" onClick={() => void moveTo(index - 1)} disabled={busy || index === 0}><ChevronLeft size={16} /> Précédent</button><span>{String(index + 1).padStart(2, "0")} / {String(conversation.content.turns.length).padStart(2, "0")}</span><button type="button" onClick={() => void moveTo(index === conversation.content.turns.length - 1 ? index : index + 1)} disabled={busy || selectedAnswer === undefined}>{index === conversation.content.turns.length - 1 ? "Terminer" : "Continuer"}<ChevronRight size={16} /></button></div>
        </>}
      </main>

      <aside className="daily-french-coach-card" aria-live="polite"><div className="daily-french-coach-top"><span className="daily-french-coach-ai"><Sparkles size={15} /></span><div><span className="daily-french-eyebrow">LE COACH DE LA SCÈNE</span><h2>À remarquer</h2></div></div>{attempt && !attempt.completed && turn ? <><p className="daily-french-coach-intro">Une idée utile pour ce moment de la conversation.</p><div className="daily-french-coach-tabs" role="group" aria-label="Notions de cette réplique">{turn.coach.map((note, noteIndex) => <button type="button" key={`${note.type}-${note.target}`} className={selectedCoach === noteIndex ? "active" : ""} onClick={() => { setSelectedCoach(noteIndex); setSavedWordId(null); }}>{note.type === "word" ? "Mot" : note.type === "expression" ? "Expression" : note.type === "connector" ? "Connecteur" : "Grammaire"}</button>)}</div>{activeNote && <article className="daily-french-coach-note"><span className={`daily-french-note-type ${activeNote.type}`}>{activeNote.type === "word" ? "MOT UTILE" : activeNote.type === "expression" ? "EXPRESSION" : activeNote.type === "connector" ? "CONNECTEUR" : "GRAMMAIRE"}</span><h3>{activeNote.title}</h3><p className="daily-french-coach-target">« {activeNote.target} »{activeNote.english && <span> · {activeNote.english}</span>}</p>{activeNote.simplifiedPronunciation && <p className="daily-french-pronunciation">Prononciation simple : <b>{activeNote.simplifiedPronunciation}</b></p>}<p className="daily-french-coach-explanation">{activeNote.explanationFrench}</p>{showEnglish && activeNote.explanationEnglish && <p className="daily-french-coach-translation" lang="en">{activeNote.explanationEnglish}</p>}{["word", "expression"].includes(activeNote.type) && <>{savedWordId ? <Link className="daily-french-vocab-saved" href={`/vocabulary?mode=dictionary&open=${encodeURIComponent(savedWordId)}`}><CheckCircle2 size={15} /> Enregistré · voir la fiche</Link> : <button type="button" className="daily-french-save-word" onClick={() => void addToVocabulary()} disabled={busy}><BookOpen size={14} /> Ajouter au vocabulaire</button>}</>}</article>}</> : attempt?.completed ? <div className="daily-french-coach-idle"><CheckCircle2 size={21} /><p>Votre essai est dans l’historique. Vous pouvez le rejouer avec les mêmes lignes.</p></div> : <div className="daily-french-coach-idle"><Lightbulb size={21} /><p>À chaque tour, un mot, une règle ou un connecteur utile apparaîtra ici — juste au bon moment.</p></div>}
        <div className="daily-french-coach-foot"><span>Notes générées avec le dialogue</span><span>{index + 1}/{conversation.content.turns.length}</span></div>
      </aside>
    </div>
    <footer className="daily-french-conversation-footer"><Link href="/daily-french#historique"><ArrowLeft size={14} /> Enregistrer et quitter</Link><span>Votre progression est enregistrée automatiquement.</span></footer>
  </div>);
}
