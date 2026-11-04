"use client";


import VisualSelect from "@/components/ui/VisualSelect";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Apple, BookOpen, Check, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Compass, CookingPot, Headphones, Hash, House, Lightbulb, LoaderCircle, MapPin, Palette, Pencil, RefreshCw, Ruler, Search, Shirt, Sparkles, SpellCheck, Utensils, Volume2, X, Image as ImageIcon, Sun, CalendarDays } from "lucide-react";
import Link from "next/link";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { useAIProvider } from "@/lib/use-ai-provider";
import { playFrenchAudio } from "@/lib/audioSettings";
import type { EssentialCategory, EssentialExample, EssentialTerm, EssentialTopic } from "@/lib/vocabulary-essentials";
import type { Provider } from "@/lib/ai/client";

type Answer = { selected: number; responseText: string | null; correct: boolean; revealed: boolean } | null;
type EssentialQuestion = { id: string; kind: "essentials"; responseType: "choice"; questionType?: string; title: string; topicId: string; topicTitle: string; cefrLevel: string; question: string; questionEnglish: string; options: string[]; optionsEnglish?: string[]; correctIndex: number; expectedAnswer: string; explanation: string; answer: Answer };
type EssentialSession = { id: string; kind: "essentials"; status: "in_progress" | "completed" | "abandoned"; createdAt: string; completedAt: string | null; questionCount: number; score: number; durationSeconds: number | null; meta: { topicIds?: string[]; topicTitles?: string[]; practiceSource?: "curated" | "ai" }; questions: EssentialQuestion[] };
type EssentialProgress = { startedAt: string; lastOpenedAt: string; learnedAt: string | null; lastScore: number | null; lastQuestionCount: number | null; lastPracticeAt: string | null };
type EssentialsData = { categories: { id: EssentialCategory; title: string; description: string }[]; topics: (Omit<EssentialTopic, "drills"> & { drillCount: number })[]; progress: Record<string, EssentialProgress>; activeSession: EssentialSession | null; otherRevisionActive: boolean };
type View = "browse" | "quiz" | "review";
type VocabularyImage = { french: string; english: string; imageUrl: string; fileUrl: string; title: string; artist: string; license: string; licenseUrl: string };

const categoryIcons: Record<EssentialCategory, typeof Hash> = { numbers: Hash, dates: Clock3, space: Compass, colors: Palette, amounts: Ruler, alphabet: SpellCheck, clothing: Shirt, kitchen: CookingPot, cooking: Utensils, housing: House, home: House, food: Apple };
const colorValues: Record<string, string> = { rouge: "#cf4f4f", bleu: "#477db8", vert: "#39855d", jaune: "#ecc94b", orange: "#ed913d", marron: "#8a6249", noir: "#272b2a", blanc: "#fff", gris: "#9aa3a1", rose: "#df8ea6", violet: "#8e6ab0", beige: "#d8c5a3", crème: "#f4e8c8", turquoise: "#37a9a0", bordeaux: "#722f37", marine: "#23395b", ciel: "#87ceeb", olive: "#708238", kaki: "#85804a", doré: "#c9a227", argenté: "#a8abad", écarlate: "#d21f3c", vermillon: "#e34234", corail: "#ff7f50", fuchsia: "#d0008f", indigo: "#4b0082", lavande: "#b57edc", lilas: "#c8a2c8", mauve: "#b784a7", prune: "#701c50", aubergine: "#614051", pêche: "#ffcba4", saumon: "#fa8072", rouille: "#b7410e", sable: "#c2b280", ivoire: "#fffff0", écru: "#c8ad7f", moutarde: "#d4a017", jade: "#00a86b", azur: "#007fff", cyan: "#00ffff", magenta: "#ff00ff", bronze: "#cd7f32", cuivré: "#b87333" };
const typeLabels: Record<string, string> = { phrase_completion: "Phrase à compléter", number_recognition: "Reconnaître un nombre", contextual_meaning: "En contexte", form_selection: "Choisir la bonne forme", sentence_order: "Se repérer dans une série", preposition_choice: "Repère de position", paraphrase_choice: "Même sens", best_reply: "Réponse naturelle", error_identification: "Repérer la règle", natural_expression: "Expression naturelle", word_choice: "Choisir le mot juste", dialogue_response: "Dans un dialogue" };
function frenchText(text: string, className?: string) { return <InteractiveText text={text} className={className || ""} />; }
function formatDate(value?: string | null) { return value ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(new Date(value)) : ""; }
function shuffle<T>(items: T[]) { const result = [...items]; for (let i = result.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [result[i], result[j]] = [result[j], result[i]]; } return result; }
function normalizeSearch(value: string) { return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr"); }
function searchable(topic: EssentialsData["topics"][number]) { return normalizeSearch([topic.title, topic.summary, topic.lessonFrench, topic.lessonEnglish, ...(topic.searchTerms || []), ...topic.terms.flatMap((term) => [term.french, term.english]), ...topic.examples.flatMap((example) => [example.french, example.english])].join(" ")); }

export default function EssentialsHub() {
  const { provider, ready } = useAIProvider();
  const [data, setData] = useState<EssentialsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<EssentialCategory | "all">("all");
  const [level, setLevel] = useState("Tous");
  const [topicPage, setTopicPage] = useState(1);
  const [selectedId, setSelectedId] = useState("");
  const [view, setView] = useState<View>("browse");
  const [session, setSession] = useState<EssentialSession | null>(null);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showCloseDialog, setShowCloseDialog] = useState(false);
  const [editingAnswer, setEditingAnswer] = useState(false);
  const [manualPrompt, setManualPrompt] = useState("");
  const [manualResponse, setManualResponse] = useState("");
  const [aiCount, setAiCount] = useState(5);
  const [generatedExamples, setGeneratedExamples] = useState<Record<string, EssentialExample[]>>({});
  const [examplePrompt, setExamplePrompt] = useState("");
  const [exampleResponse, setExampleResponse] = useState("");
  const [examplesBusy, setExamplesBusy] = useState(false);
  const exampleExchangeRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (resume = true) => {
    setLoading(true);
    try {
      const response = await fetch("/api/vocabulary/essentials", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Impossible de charger les repères essentiels.");
      setData(result as EssentialsData);
      if (result.topics?.length) setSelectedId((current) => current || result.topics[0].id);
      if (resume && result.activeSession) {
        setSession(result.activeSession);
        const firstUnanswered = result.activeSession.questions.findIndex((question: EssentialQuestion) => !question.answer);
        setIndex(firstUnanswered >= 0 ? firstUnanswered : Math.max(0, result.activeSession.questions.length - 1));
        setView("quiz");
      } else if (resume) { setSession(null); setView("browse"); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible de charger le catalogue."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const topics = data?.topics || [];
  const selected = topics.find((topic) => topic.id === selectedId) || null;
  const filtered = useMemo(() => topics.filter((topic) => (category === "all" || topic.category === category) && (level === "Tous" || topic.level === level || topic.terms.some((term) => term.level === level)) && (!query.trim() || searchable(topic).includes(normalizeSearch(query.trim())))), [topics, category, level, query]);
  const topicPageSize = 8;
  const pageCount = Math.max(1, Math.ceil(filtered.length / topicPageSize));
  const visibleTopics = filtered.slice((topicPage - 1) * topicPageSize, topicPage * topicPageSize);
  useEffect(() => setTopicPage(1), [query, category, level]);
  useEffect(() => { if (topicPage > pageCount) setTopicPage(pageCount); }, [topicPage, pageCount]);
  const currentQuestion = session?.questions[index] || null;
  const progressFor = (topicId: string) => data?.progress[topicId];

  async function chooseTopic(topicId: string) {
    setSelectedId(topicId); setError(""); setManualPrompt(""); setManualResponse(""); setExamplePrompt(""); setExampleResponse("");
    try {
      const result = await post<{ progress: EssentialProgress }>("/api/vocabulary/essentials", { action: "openTopic", topicId });
      setData((current) => current ? { ...current, progress: { ...current.progress, [topicId]: result.progress } } : current);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible d’ouvrir cette notion."); }
  }

  async function markLearned(topic: EssentialsData["topics"][number], learned: boolean) {
    setError("");
    try {
      const result = await post<{ progress: EssentialProgress }>("/api/vocabulary/essentials", { action: "markLearned", topicId: topic.id, learned });
      setData((current) => current ? { ...current, progress: { ...current.progress, [topic.id]: result.progress } } : current);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible d’enregistrer votre progression."); }
  }

  async function refreshExamples(response?: string) {
    if (!selected || examplesBusy) return;
    setExamplesBusy(true); setError("");
    try {
      const previousExamples = generatedExamples[selected.id] || selected.examples;
      const result = await post<{ prompt?: string; examples?: EssentialExample[] }>("/api/vocabulary/essentials", { action: "generateExamples", topicId: selected.id, provider: provider as Provider, response, avoid: previousExamples.map((example) => example.french) });
      if (result.prompt) {
        setExamplePrompt(result.prompt);
        requestAnimationFrame(() => exampleExchangeRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
        return;
      }
      if (!result.examples?.length) throw new Error("Aucune phrase n’a été générée. Réessayez.");
      setGeneratedExamples((current) => ({ ...current, [selected.id]: result.examples! }));
      setExamplePrompt(""); setExampleResponse("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible de générer de nouvelles phrases."); }
    finally { setExamplesBusy(false); }
  }

  async function startPractice(source: "curated" | "ai", response?: string) {
    if (!selected || busy) return;
    setBusy(true); setError("");
    try {
      const result = await post<{ prompt?: string; session?: EssentialSession }>("/api/vocabulary/essentials", { action: "start", topicId: selected.id, source, count: aiCount, provider: provider as Provider, response });
      if (result.prompt) { setManualPrompt(result.prompt); return; }
      if (!result.session) throw new Error("La séance n’a pas pu être préparée.");
      setSession(result.session); setIndex(0); setManualPrompt(""); setManualResponse(""); setView("quiz");
      setData((current) => current ? { ...current, activeSession: result.session! } : current);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible de préparer les questions."); }
    finally { setBusy(false); }
  }

  async function submitAnswer(selectedAnswer: number) {
    if (!session || !currentQuestion || busy) return;
    setBusy(true); setError("");
    try {
      const result = await post<{ session: EssentialSession }>("/api/vocabulary/essentials", { action: "answer", sessionId: session.id, questionId: currentQuestion.id, answer: selectedAnswer });
      setSession(result.session); setEditingAnswer(false); setData((current) => current ? { ...current, activeSession: result.session } : current);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible d’enregistrer votre réponse."); }
    finally { setBusy(false); }
  }

  async function finishSession() {
    if (!session || busy) return;
    setBusy(true); setError("");
    try {
      const result = await post<{ session: EssentialSession }>("/api/vocabulary/essentials", { action: "finish", sessionId: session.id });
      setSession(result.session); setView("review"); setData((current) => current ? { ...current, activeSession: null } : current); await load(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible de terminer la séance."); }
    finally { setBusy(false); }
  }

  async function closeSession() {
    if (!session || busy) return;
    setBusy(true); setError("");
    try {
      await post("/api/vocabulary/essentials", { action: "close", sessionId: session.id });
      setSession(null); setView("browse"); setShowCloseDialog(false); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible de fermer la séance."); }
    finally { setBusy(false); }
  }

  if (loading && !data) return <section className="essentials-hub panel essentials-loading"><LoaderCircle size={22} className="essentials-spin" /><span>Préparation du catalogue…</span></section>;

  return <section className="essentials-hub" aria-label="Repères essentiels de français">
    {error && <div className="essentials-error" role="alert"><ErrorMessage message={error} /></div>}
    {view === "quiz" && session && currentQuestion ? <section className="essentials-quiz panel">
      <header className="essentials-quiz-header"><button type="button" className="essentials-back" onClick={() => setShowCloseDialog(true)}><ArrowLeft size={15} /> Fermer la séance</button><div className="essentials-quiz-stats"><span><Clock3 size={14} />{session.questions.filter((question) => question.answer).length} / {session.questionCount} traitées</span><span>{session.meta.practiceSource === "ai" ? "Questions IA" : "Pratique guidée"}</span></div></header>
      <div className="essentials-progress-track"><span style={{ width: `${session.questions.filter((question) => question.answer).length / session.questionCount * 100}%` }} /></div>
      <div className="essentials-quiz-layout"><main className="essentials-question-card">
        <div className="essentials-question-meta"><span className="essentials-level">{currentQuestion.cefrLevel}</span><span>{currentQuestion.topicTitle}</span><span>{typeLabels[currentQuestion.questionType || ""] || "Question"}</span><span>Question {index + 1} sur {session.questionCount}</span></div>
        <h2 lang="fr"><InteractiveText text={currentQuestion.question} /></h2>
        {currentQuestion.questionEnglish && <p className="essentials-question-en" lang="en">{currentQuestion.questionEnglish}</p>}
        {currentQuestion.topicId === "espace-positions" && <NeighborhoodMap />}
        {currentQuestion.answer && <div className={`essentials-answer-feedback ${currentQuestion.answer.correct ? "correct" : "incorrect"}`}><b>{currentQuestion.answer.correct ? <><CheckCircle2 size={16} /> Bonne réponse</> : <>À revoir</>}</b><p>Réponse attendue : <InteractiveText text={currentQuestion.expectedAnswer} /></p><p><Lightbulb size={14} /> <InteractiveText text={currentQuestion.explanation} /></p></div>}
        <div className="essentials-options" role="radiogroup" aria-label="Choisir une réponse">{currentQuestion.options.map((option, optionIndex) => <button type="button" key={`${currentQuestion.id}-${optionIndex}`} className={`essentials-option ${currentQuestion.answer?.selected === optionIndex ? currentQuestion.answer.correct ? "correct" : "incorrect" : ""} ${currentQuestion.correctIndex === optionIndex && currentQuestion.answer ? "answer-key" : ""}`} aria-pressed={currentQuestion.answer?.selected === optionIndex} disabled={busy || (!!currentQuestion.answer && !editingAnswer)} onClick={() => void submitAnswer(optionIndex)}><span>{String.fromCharCode(65 + optionIndex)}</span><b lang="fr"><InteractiveText text={option} />{currentQuestion.optionsEnglish?.[optionIndex] && <small lang="en">{currentQuestion.optionsEnglish[optionIndex]}</small>}</b>{currentQuestion.answer && currentQuestion.correctIndex === optionIndex && <Check size={16} />}</button>)}</div>
        {currentQuestion.answer && !editingAnswer && <button type="button" className="essentials-edit-answer" onClick={() => setEditingAnswer(true)}><Pencil size={13} /> Modifier ma réponse</button>}
        <footer className="essentials-question-nav"><button type="button" className="button" disabled={index === 0} onClick={() => setIndex((current) => current - 1)}><ArrowLeft size={14} /> Précédente</button><div>{session.questions.map((question, questionIndex) => <button type="button" key={question.id} className={`${questionIndex === index ? "current" : ""} ${question.answer ? question.answer.correct ? "correct" : "incorrect" : ""}`} aria-label={`Question ${questionIndex + 1}`} onClick={() => setIndex(questionIndex)}>{questionIndex + 1}</button>)}</div>{index < session.questionCount - 1 ? <button type="button" className="button primary" disabled={!currentQuestion.answer} onClick={() => setIndex((current) => current + 1)}>Suivante <ArrowRight size={14} /></button> : <button type="button" className="button primary" disabled={busy || session.questions.some((question) => !question.answer)} onClick={() => void finishSession()}>{busy ? "Enregistrement…" : "Terminer"}<CheckCircle2 size={15} /></button>}</footer>
      </main><aside className="essentials-quiz-aside"><span className="eyebrow">VOTRE AVANCEMENT</span><strong>{session.questions.filter((question) => question.answer?.correct).length}<small> / {session.questionCount}</small></strong><p>bonnes réponses</p><Link href="/flashcards">Voir tout l’historique <ArrowRight size={13} /></Link></aside></div>
      {showCloseDialog && <div className="essentials-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setShowCloseDialog(false); }}><section className="essentials-close-dialog" role="alertdialog" aria-modal="true" aria-labelledby="essentials-close-title"><span className="essentials-dialog-icon"><X size={18} /></span><h2 id="essentials-close-title">Fermer cette séance ?</h2><p>Votre progression actuelle ne sera pas ajoutée à l’historique. Vous pourrez reprendre cette notion plus tard.</p><div><button type="button" className="button" disabled={busy} onClick={() => setShowCloseDialog(false)}>Continuer la séance</button><button type="button" className="button essentials-close-confirm" disabled={busy} onClick={() => void closeSession()}>{busy ? "Fermeture…" : "Fermer sans historique"}</button></div></section></div>}
    </section> : view === "review" && session ? <section className="essentials-review panel">
      <button type="button" className="essentials-back" onClick={() => { setSession(null); setView("browse"); void load(); }}><ArrowLeft size={15} /> Retour aux repères</button><span className="eyebrow">SÉANCE TERMINÉE · {session.meta.topicTitles?.[0]}</span><h2>Votre entraînement</h2><div className="essentials-review-score"><strong>{session.score}<small> / {session.questionCount}</small></strong><span>bonnes réponses · {session.durationSeconds ?? 0} s</span></div>
      <div className="essentials-review-list">{session.questions.map((question, questionIndex) => <article key={question.id} className={question.answer?.correct ? "correct" : "incorrect"}><span>{question.answer?.correct ? <Check size={14} /> : questionIndex + 1}</span><div><small>{typeLabels[question.questionType || ""] || "Question"}</small><h3 lang="fr"><InteractiveText text={question.question} /></h3><p>Votre réponse : <b lang="fr"><InteractiveText text={question.answer ? question.options[question.answer.selected] : "Réponse révélée"} /></b></p><p>Réponse attendue : <b lang="fr"><InteractiveText text={question.expectedAnswer} /></b></p><p className="essentials-explanation"><Lightbulb size={14} /> <InteractiveText text={question.explanation} /></p></div></article>)}</div>
      <div className="essentials-review-actions"><button type="button" className="button" onClick={() => { setSession(null); setView("browse"); void load(); }}>Fermer</button><Link className="button primary" href="/flashcards">Ouvrir l’historique <ArrowRight size={14} /></Link></div>
    </section> : <>
      <div className="essentials-heading"><div><span className="eyebrow">APPRENDRE À SON RYTHME</span><h2>Les repères essentiels</h2><p>Nombres, espace et mots pratiques : explorez, écoutez et apprenez à partir de situations concrètes.</p></div><span className="essentials-heading-mark"><Compass size={22} /></span></div>
      {data?.activeSession && <div className="essentials-resume"><span><Clock3 size={18} /></span><div><b>Une séance est en cours</b><small>{data.activeSession.meta.topicTitles?.[0]} · {data.activeSession.questions.filter((question) => question.answer).length} / {data.activeSession.questionCount} questions traitées</small></div><button type="button" className="button primary" onClick={() => { setSession(data.activeSession); setView("quiz"); }}>Reprendre <ArrowRight size={14} /></button></div>}
      {data?.otherRevisionActive && <div className="essentials-active-notice"><Clock3 size={16} /><span>Une autre séance est en cours. Terminez-la ou fermez-la avant de commencer un nouvel entraînement.</span><Link href="/flashcards">Ouvrir la séance <ArrowRight size={13} /></Link></div>}
      <div className="essentials-workspace">
        <section className="essentials-browser" aria-label="Parcourir les notions"><div className="essentials-search"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un mot, une notion ou une traduction…" aria-label="Rechercher dans les repères essentiels" />{query && <button type="button" onClick={() => setQuery("")} aria-label="Effacer la recherche"><X size={15} /></button>}</div>
          <div className="essentials-category-filters" aria-label="Filtrer par thème"><button type="button" className={category === "all" ? "active" : ""} onClick={() => setCategory("all")}>Tout <small>{topics.length}</small></button>{data?.categories.map((item) => { const Icon = categoryIcons[item.id]; const count = topics.filter((topic) => topic.category === item.id).length; return <button type="button" key={item.id} className={category === item.id ? "active" : ""} onClick={() => setCategory(item.id)}><Icon size={14} />{item.title}<small>{count}</small></button>; })}</div>
          <div className="essentials-browser-toolbar"><span>NIVEAU</span>{["Tous", "A1", "A2", "B1", "B2", "C1", "C2"].map((item) => <button type="button" key={item} className={level === item ? "active" : ""} onClick={() => setLevel(item)}>{item}</button>)}<small>{filtered.length} résultat{filtered.length === 1 ? "" : "s"}</small></div>
          <div className="essentials-topic-list">{filtered.length ? visibleTopics.map((topic) => { const Icon = categoryIcons[topic.category]; const status = progressFor(topic.id); return <button type="button" key={topic.id} className={`essentials-topic-row ${selectedId === topic.id ? "selected" : ""}`} aria-pressed={selectedId === topic.id} onClick={() => void chooseTopic(topic.id)}><span className="essentials-topic-icon"><Icon size={17} /></span><span className="essentials-topic-copy"><span><b>{topic.title}</b><em>{topic.level}</em></span><small>{topic.summary}</small>{status?.lastScore !== null && status?.lastScore !== undefined && <small className="essentials-topic-progress">Dernier résultat : {status.lastScore}/{status.lastQuestionCount ?? 0}</small>}</span><ChevronRight size={16} /></button>; }) : <div className="essentials-empty"><Search size={20} /><b>Aucune notion trouvée</b><p>Essayez un autre mot ou retirez un filtre.</p></div>}</div>
          {pageCount > 1 && <nav className="essentials-topic-pagination" aria-label="Pages des notions"><button type="button" className="button small" disabled={topicPage <= 1} onClick={() => setTopicPage((page) => Math.max(1, page - 1))}><ChevronLeft size={14} /> Précédent</button><span>Page <b>{topicPage}</b> sur {pageCount}</span><button type="button" className="button small" disabled={topicPage >= pageCount} onClick={() => setTopicPage((page) => Math.min(pageCount, page + 1))}>Suivant <ChevronRight size={14} /></button></nav>}
        </section>
        <section className="essentials-study" aria-label="Apprendre la notion sélectionnée">{selected ? <>
          <header className="essentials-study-header"><div><span className="essentials-category-kicker">{selected.categoryLabel} <i>·</i> {selected.level}</span><h2>{selected.title}</h2><p>{selected.summary}</p></div><button type="button" className="essentials-level-badge" aria-label={`Niveau ${selected.level}`}>{selected.level}</button></header>
          <div className="essentials-study-content"><section className="essentials-lesson"><span className="essentials-section-label"><BookOpen size={14} /> À RETENIR</span><p lang="fr">{frenchText(selected.lessonFrench)}</p><small lang="en">{selected.lessonEnglish}</small><div className="essentials-tip"><Lightbulb size={16} /><div><b>Repère utile</b><p lang="fr">{frenchText(selected.tipFrench)}</p><small lang="en">{selected.tipEnglish}</small></div></div></section>
            <ReferenceLayout topic={selected} />
            {selected.id === "espace-positions" && <NeighborhoodMap />}
            <section className="essentials-examples"><div className="essentials-examples-heading"><span className="essentials-section-label">EN SITUATION</span><button type="button" className="button small" disabled={examplesBusy || !ready} aria-label="Générer de nouvelles phrases avec les mots de cette notion" onClick={() => void refreshExamples()}>{examplesBusy ? <LoaderCircle size={14} className="essentials-spin" /> : <RefreshCw size={14} />}{examplesBusy ? "Génération…" : "Nouvelles phrases"}</button></div>{examplePrompt && <div className="essentials-manual" ref={exampleExchangeRef} role="region" aria-label="Générer des phrases avec votre compte IA"><p className="muted">Votre fournisseur IA n’est pas connecté. Copiez la demande, collez sa réponse JSON ici : les nouvelles phrases utiliseront les mots de cette notion.</p><ManualExchange prompt={examplePrompt} response={exampleResponse} setResponse={setExampleResponse} placeholder={'{"examples":[{"french":"…","english":"…"},{"french":"…","english":"…"},{"french":"…","english":"…"}]}'} /><button type="button" className="button primary small" disabled={examplesBusy || !exampleResponse.trim()} onClick={() => void refreshExamples(exampleResponse)}>{examplesBusy ? <LoaderCircle size={13} className="essentials-spin" /> : <Sparkles size={13} />}Utiliser ces phrases</button></div>}{(generatedExamples[selected.id] || selected.examples).map((example, exampleIndex) => <ExampleRow key={`${selected.id}-example-${exampleIndex}`} example={example} terms={selected.terms} highlightNumbers={selected.category === "numbers"} />)}</section>
          </div>
          <footer className="essentials-study-footer"><div className="essentials-learn-state"><span>{progressFor(selected.id)?.learnedAt ? <CheckCircle2 size={16} /> : <BookOpen size={16} />}</span><div><b>{progressFor(selected.id)?.learnedAt ? "Notion marquée comme apprise" : "À votre rythme"}</b><small>{progressFor(selected.id)?.lastPracticeAt ? `Dernier entraînement · ${formatDate(progressFor(selected.id)?.lastPracticeAt)}` : "Apprenez d’abord, puis vérifiez vos acquis."}</small></div><button type="button" className="button small" onClick={() => void markLearned(selected, !progressFor(selected.id)?.learnedAt)}>{progressFor(selected.id)?.learnedAt ? "Retirer le statut" : "Marquer comme appris"}</button></div>
            <div className="essentials-practice-block"><div><span className="essentials-section-label"><Headphones size={14} /> PASSER À LA PRATIQUE</span><p>Des questions contextualisées, avec correction immédiate.</p></div><div className="essentials-practice-actions"><button type="button" className="button" disabled={busy || data?.otherRevisionActive} onClick={() => void startPractice("curated")}><BookOpen size={15} /> Pratique guidée <small>{selected.drillCount} questions</small></button><div className="essentials-ai-controls"><label htmlFor="essentials-ai-count">Questions</label><VisualSelect id="essentials-ai-count" value={aiCount} onChange={(event) => setAiCount(Number(event.target.value))} aria-label="Choix"><option value={5}>5</option><option value={10}>10</option><option value={20}>20</option></VisualSelect><button type="button" className="button primary" disabled={busy || data?.otherRevisionActive || (!ready && provider !== "manual")} onClick={() => void startPractice("ai", manualResponse || undefined)}>{busy ? <LoaderCircle size={15} className="essentials-spin" /> : <Sparkles size={15} />}{manualPrompt ? "Valider et commencer" : "Questions avec l’IA"}</button></div></div></div>
            {manualPrompt && <div className="essentials-manual"><ManualExchange prompt={manualPrompt} response={manualResponse} setResponse={setManualResponse} placeholder={'{"questions":[…]}'} /></div>}
          </footer>
        </> : <div className="essentials-study-empty"><span><Compass size={23} /></span><b>Choisissez une notion à explorer</b><p>Parcourez les thèmes ou recherchez un mot. Chaque fiche propose des explications, des exemples et un entraînement.</p></div>}</section>
      </div>
    </>}
  </section>;
}

function TermRow({ term, category, defaultLevel }: { term: EssentialTerm; category: EssentialCategory; defaultLevel: string }) {
  const colorKey = term.french.toLocaleLowerCase("fr").split(" ")[0];
  const color = category === "colors" ? colorValues[colorKey] : undefined;
  const showImage = !color && ["clothing", "kitchen", "cooking", "housing", "home", "food"].includes(category) && !/^to\s/i.test(term.english) && term.english.length < 55;
  return <article className={`essentials-term-row ${color ? "essentials-color-term" : ""}`}><span className={`essentials-term-mark ${color ? "color-mark" : ""}`} style={color ? { background: color, borderColor: colorKey === "blanc" ? "#dddddd" : color } : undefined}>{color && colorKey === "blanc" ? <span /> : showImage ? <VocabularyTermImage term={term} context={imageContext(category)} /> : !color ? <BookOpen size={14} /> : null}</span><div><b lang="fr">{frenchText(term.french)}</b><small lang="en">{term.english}</small>{term.note && <p>{term.note}</p>}</div>{term.level && term.level !== defaultLevel && <em className="essentials-term-level">{term.level}</em>}<button type="button" aria-label={`Écouter ${term.french}`} title={`Écouter ${term.french}`} onClick={() => void playFrenchAudio(term.french)}><Volume2 size={15} /></button></article>;
}

function imageContext(category: EssentialCategory) {
  return ({ clothing: "clothing apparel fashion", kitchen: "kitchen utensil cookware", cooking: "food preparation cooking", housing: "home apartment housing", home: "household home object", food: "food ingredient produce" } as Partial<Record<EssentialCategory, string>>)[category] || "";
}

function VocabularyTermImage({ term, context }: { term: EssentialTerm; context: string }) {
  const holder = useRef<HTMLSpanElement>(null);
  const [image, setImage] = useState<VocabularyImage | null>(null);
  const [loadedKey, setLoadedKey] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const lookupKey = `essentials-images-v6-20260928|${term.french}|${term.english}|${context}`;
  useEffect(() => {
    if (loadedKey && loadedKey !== lookupKey) {
      setImage(null);
      setLoadedKey("");
      setPreviewOpen(false);
      return;
    }
    if (image && !isAllowedVocabularyImage(image)) {
      setImage(null);
      setLoadedKey("");
      return;
    }
    const node = holder.current;
    if (!node || loadedKey === lookupKey) return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      setLoadedKey(lookupKey); observer.disconnect();
      const params = new URLSearchParams({ v: "6", terms: JSON.stringify([{ french: term.french, english: term.english, context }]) });
      fetch(`/api/vocabulary/essentials/images?${params}`, { cache: "no-store" })
        .then(async (response) => response.ok ? response.json() as Promise<{ images: VocabularyImage[] }> : { images: [] })
        .then((result) => setImage(result.images?.find(isAllowedVocabularyImage) || null)).catch(() => setImage(null));
    }, { rootMargin: "180px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [loadedKey, lookupKey, term.english, term.french, context, image?.imageUrl]);
  const safeImage = image && isAllowedVocabularyImage(image) ? image : null;
  return <span className={`essentials-term-image ${safeImage ? "has-image" : ""}`} ref={holder} onMouseEnter={() => safeImage && setPreviewOpen(true)} onMouseLeave={() => setPreviewOpen(false)}>
    <button type="button" aria-label={safeImage ? `Voir une image de ${term.french}` : `Image de ${term.french} en cours de recherche`} aria-expanded={previewOpen} onClick={(event) => { event.stopPropagation(); if (safeImage) setPreviewOpen((open) => !open); }} onFocus={() => safeImage && setPreviewOpen(true)} onBlur={() => setPreviewOpen(false)} style={{ width: 26, height: 26, minWidth: 26, aspectRatio: "1 / 1" }}>{safeImage ? <img src={safeImage.imageUrl} alt="" loading="lazy" style={{ display: "block", width: 26, height: 26, minWidth: 26, aspectRatio: "1 / 1", objectFit: "cover" }} /> : <ImageIcon size={14} />}</button>
    {safeImage && previewOpen && <span className="essentials-term-image-preview" role="tooltip"><img src={safeImage.imageUrl} alt={`${term.french} — ${term.english}`} /><span><b>{term.french}</b><small>{safeImage.title} · {safeImage.artist}</small><a href={safeImage.fileUrl} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>Source · {safeImage.license}</a></span></span>}
  </span>;
}

function isAllowedVocabularyImage(image: VocabularyImage) {
  // Search results are vetted server-side. Require HTTPS so images from both
  // Openverse providers and Wikimedia Commons render without accepting unsafe URLs.
  return image.imageUrl.startsWith("https://") && image.fileUrl.startsWith("https://");
}

function ReferenceLayout({ topic }: { topic: EssentialsData["topics"][number] }) {
  if (topic.id === "nombres-cardinaux") return <section className="essentials-vocabulary essentials-number-reference"><span className="essentials-section-label"><Hash size={14} /> TOUS LES NOMBRES · 0 À 100 <small>{topic.terms.length}</small></span><div className="essentials-number-grid">{topic.terms.map((term) => <NumberTerm key={term.french} term={term} />)}</div></section>;
  if (topic.id === "calendrier-dates") return <CalendarReference terms={topic.terms} />;
  if (topic.id === "alphabet-accents") return <AlphabetReference terms={topic.terms} />;
  if (topic.category === "colors") return <ColorReference terms={topic.terms} />;
  if (topic.id === "directions-itineraire") return <CompassReference terms={topic.terms} />;
  return <section className="essentials-vocabulary"><span className="essentials-section-label"><BookOpen size={14} /> MOTS ET EXPRESSIONS <small>{topic.terms.length}</small></span><div className="essentials-term-grid">{topic.terms.map((term) => <TermRow key={`${topic.id}-${term.french}`} term={term} category={topic.category} defaultLevel={topic.level} />)}</div></section>;
}

function CalendarReference({ terms }: { terms: EssentialTerm[] }) {
  const days = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
  const months = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  const dayTerms = days.map((name) => terms.find((term) => term.french.toLocaleLowerCase("fr") === name)).filter((term): term is EssentialTerm => !!term);
  const monthTerms = months.map((name) => terms.find((term) => term.french.toLocaleLowerCase("fr") === name)).filter((term): term is EssentialTerm => !!term);
  const known = new Set([...dayTerms, ...monthTerms]);
  const otherTerms = terms.filter((term) => !known.has(term));
  return <section className="essentials-vocabulary essentials-calendar-reference"><span className="essentials-section-label"><CalendarDays size={14} /> LE CALENDRIER EN UN COUP D’ŒIL <small>{terms.length}</small></span>
    <div className="essentials-calendar-section"><h3>Les 7 jours</h3><div className="essentials-days-grid">{dayTerms.map((term, index) => <article key={term.french}><span>{String(index + 1).padStart(2, "0")}</span><div><b lang="fr">{frenchText(term.french)}</b><small lang="en">{term.english}</small></div><button type="button" aria-label={`Écouter ${term.french}`} onClick={() => void playFrenchAudio(term.french)}><Volume2 size={14} /></button></article>)}</div></div>
    <div className="essentials-calendar-section"><h3>Les 12 mois</h3><div className="essentials-months-grid">{monthTerms.map((term, index) => <article key={term.french}><span>{String(index + 1).padStart(2, "0")}</span><div><b lang="fr">{frenchText(term.french)}</b><small lang="en">{term.english}</small></div><button type="button" aria-label={`Écouter ${term.french}`} onClick={() => void playFrenchAudio(term.french)}><Volume2 size={14} /></button></article>)}</div></div>
    {otherTerms.length > 0 && <div className="essentials-calendar-section"><h3>Autres repères de date</h3><div className="essentials-term-grid">{otherTerms.map((term) => <TermRow key={term.french} term={term} category="dates" defaultLevel="A1" />)}</div></div>}
  </section>;
}

function AlphabetReference({ terms }: { terms: EssentialTerm[] }) {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  return <section className="essentials-vocabulary essentials-alphabet-reference"><span className="essentials-section-label"><SpellCheck size={14} /> LES 26 LETTRES <small>26</small></span><div className="essentials-letter-grid">{letters.map((letter, index) => <article key={letter}><b>{letter}</b><small>{index + 1}</small><button type="button" aria-label={`Écouter la lettre ${letter}`} onClick={() => void playFrenchAudio(letter)}><Volume2 size={13} /></button></article>)}</div><div className="essentials-accent-strip"><b>Signes à reconnaître</b><span>é</span><span>è</span><span>ê</span><span>ë</span><span>à</span><span>ù</span><span>î</span><span>ô</span><span>ü</span><span>ç</span></div><div className="essentials-term-grid">{terms.map((term) => <TermRow key={term.french} term={term} category="alphabet" defaultLevel="A1" />)}</div></section>;
}

function ColorReference({ terms }: { terms: EssentialTerm[] }) {
  return <section className="essentials-vocabulary essentials-color-reference"><span className="essentials-section-label"><Palette size={14} /> NUANCIER ET EXPRESSIONS <small>{terms.length}</small></span><div className="essentials-color-grid">{terms.map((term) => { const key = term.french.toLocaleLowerCase("fr").split(" ")[0]; const color = colorValues[key] || "#e5e5e5"; return <article key={term.french}><span className="essentials-color-swatch" style={{ background: color, borderColor: key === "blanc" ? "#dddddd" : color }} /><div><b lang="fr">{frenchText(term.french)}</b><small lang="en">{term.english}</small></div><button type="button" aria-label={`Écouter ${term.french}`} onClick={() => void playFrenchAudio(term.french)}><Volume2 size={14} /></button></article>; })}</div></section>;
}

function CompassReference({ terms }: { terms: EssentialTerm[] }) {
  const points = [{ en: "northwest", fr: "le nord-ouest", pos: "northwest" }, { en: "north", fr: "le nord", pos: "north" }, { en: "northeast", fr: "le nord-est", pos: "northeast" }, { en: "west", fr: "l’ouest", pos: "west" }, { en: "center", fr: "N", pos: "center" }, { en: "east", fr: "l’est", pos: "east" }, { en: "southwest", fr: "le sud-ouest", pos: "southwest" }, { en: "south", fr: "le sud", pos: "south" }, { en: "southeast", fr: "le sud-est", pos: "southeast" }];
  const find = (french: string) => terms.find((term) => term.french.toLocaleLowerCase("fr") === french);
  return <section className="essentials-vocabulary essentials-compass-reference"><span className="essentials-section-label"><Compass size={14} /> BOUSSOLE DES 8 DIRECTIONS <small>8 points</small></span><div className="essentials-compass-grid">{points.map((point) => { const term = find(point.fr); return <article className={`compass-${point.pos}`} key={point.en}>{term ? <><b lang="fr">{frenchText(term.french)}</b><small lang="en">{term.english}</small><button type="button" aria-label={`Écouter ${term.french}`} onClick={() => void playFrenchAudio(term.french)}><Volume2 size={12} /></button></> : <><Compass size={24} /><small>NORD EN HAUT</small></>}</article>; })}</div><div className="essentials-term-grid">{terms.filter((term) => !term.english.match(/^(north|south|east|west)/i)).map((term) => <TermRow key={term.french} term={term} category="space" defaultLevel="A2" />)}</div></section>;
}

function NumberTerm({ term }: { term: EssentialTerm }) {
  return <article className="essentials-number-term"><b className="essentials-number-value">{term.note}</b><div><b lang="fr">{frenchText(term.french)}</b><small lang="en">{term.english}</small></div><button type="button" aria-label={`Écouter ${term.french}`} title={`Écouter ${term.french}`} onClick={() => void playFrenchAudio(term.french)}><Volume2 size={13} /></button></article>;
}

function ExampleRow({ example, terms, highlightNumbers }: { example: EssentialExample; terms: EssentialTerm[]; highlightNumbers?: boolean }) {
  const keyWords = terms.map((term) => ({ french: term.french, english: term.english, cefrLevel: term.level }));
  return <article className="essentials-example-row"><div><p lang="fr"><InteractiveText text={example.french} keyWords={keyWords} highlightKeyWords showKeywordLevelBadge={false} showNumberBadge={false} highlightNumbers={highlightNumbers} /></p><small lang="en">{example.english}</small></div><button type="button" aria-label={`Écouter ${example.french}`} title={`Écouter ${example.french}`} onClick={() => void playFrenchAudio(example.audio || example.french)}><Volume2 size={15} /></button></article>;
}

function NeighborhoodMap() {
  return <section className="essentials-map-panel" aria-label="Plan simplifié du quartier"><div><MapPin size={14} /><b>{frenchText("Repères dans le quartier")}</b><small>{frenchText("Observez la position des lieux.")}</small></div><div className="essentials-map-grid"><span className="map-home">🏠<small>{frenchText("Maison")}</small></span><span className="map-bank">🏦<small>{frenchText("Banque")}</small></span><span className="map-park">🌳<small>{frenchText("Parc")}</small></span><span className="map-cafe">☕<small>{frenchText("Café")}</small></span></div><p>{frenchText("Repérez les lieux et décrivez leur position.")}</p></section>;
}

