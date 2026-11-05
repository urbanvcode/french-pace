"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpenCheck,
  BookOpenText,
  ArrowDownAZ,
  ChevronRight,
  Compass,
  CircleHelp,
  GitBranch,
  ListChecks,
  MessageSquareText,
  Minus,
  Search,
  UsersRound,
  WandSparkles,
} from "lucide-react";
import { AddIcon, AiIcon, CloseIcon, DurationIcon } from "@/components/ui/icons";
import type { LucideIcon } from "lucide-react";
import { ErrorMessage, ManualExchange, post } from "../ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import {
  CEFRLevel,
  GRAMMAR_CATEGORIES,
  GRAMMAR_TOPICS,
  GrammarCategory,
  GrammarTopic,
  GrammarType,
  getCategoryFromLessonType,
  inferGrammarClassification,
  normalizeTopicText,
} from "@/lib/grammar-topics";
import type { AnalyzedTopic } from "@/app/api/grammar/analyze-topic/route";

const LEVELS: CEFRLevel[] = ["A1", "A2", "B1", "B2", "C1", "C2"];
const LEVEL_ORDER = new Map(LEVELS.map((level, index) => [level, index]));
const CATEGORY_ICONS: Record<GrammarCategory, LucideIcon> = {
  temps: DurationIcon,
  modes: Compass,
  verbes: GitBranch,
  pronoms: UsersRound,
  accords: ListChecks,
  phrases: MessageSquareText,
};

type SavedGrammarLesson = { id: string; concept: string; titleFrench: string; level: string };

function topicMatchKey(value: string) {
  return normalizeTopicText(value).replace(/[’'`]/g, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export default function GrammarGenerator({ initialTopicId, initialQuery, initialPracticeFocus, initialStage, savedLessons }: { initialTopicId?: string; initialQuery?: string; initialPracticeFocus?: string; initialStage?: string; savedLessons: SavedGrammarLesson[] }) {
  const router = useRouter();
  const { provider, ready } = useAIProvider();
  const initialTopic = GRAMMAR_TOPICS.find((topic) => topic.id === initialTopicId);

  const [query, setQuery] = useState(initialTopic?.title || initialQuery || "");
  const [selectedTopicId, setSelectedTopicId] = useState(initialTopic?.id || "");
  const [selectedCategory, setSelectedCategory] = useState<GrammarCategory | "all">(
    initialTopic?.category || "all"
  );
  const [selectedLevel, setSelectedLevel] = useState<CEFRLevel | "all">("all");
  const [sortMode, setSortMode] = useState<"progression" | "alphabetical">("progression");
  const [context, setContext] = useState(initialPracticeFocus || "");
  const [showContext, setShowContext] = useState(!!initialPracticeFocus);
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // AI "Did you mean this?" analysis modal state
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<AnalyzedTopic | null>(null);

  function practiceHref(id: string) {
    return initialPracticeFocus ? `/grammar/${encodeURIComponent(id)}?${new URLSearchParams({practiceFocus: initialPracticeFocus, stage: initialStage || "application"})}#exercices` : `/grammar/${encodeURIComponent(id)}`;
  }
  const selectedTopic = GRAMMAR_TOPICS.find((topic) => topic.id === selectedTopicId);
  function savedLessonFor(topic: GrammarTopic) {
    const topicKeys = new Set([topic.title, topic.concept].map(topicMatchKey));
    return savedLessons.find((lesson) => [lesson.concept, lesson.titleFrench].some((value) => topicKeys.has(topicMatchKey(value))));
  }
  const queryKey = normalizeTopicText(query.trim());

  // Filter topics using the same field learners can use to describe a custom lesson.
  const filteredTopics = useMemo(() => {
    let list: GrammarTopic[] = GRAMMAR_TOPICS;

    if (selectedCategory !== "all") {
      list = list.filter((topic) => topic.category === selectedCategory);
    }

    if (selectedLevel !== "all") {
      list = list.filter((topic) => topic.level === selectedLevel);
    }

    if (queryKey && !selectedTopicId) {
      list = list.filter((topic) =>
        normalizeTopicText(`${topic.title} ${topic.concept} ${topic.description}`).includes(
          queryKey
        )
      );
    }

    return [...list].sort((a, b) => {
      if (selectedTopicId) {
        if (a.id === selectedTopicId) return -1;
        if (b.id === selectedTopicId) return 1;
      }
      if (queryKey) {
        const aExact = normalizeTopicText(a.title) === queryKey ? -1 : 0;
        const bExact = normalizeTopicText(b.title) === queryKey ? -1 : 0;
        if (aExact !== bExact) return aExact - bExact;
      }

      if (sortMode === "alphabetical") return a.title.localeCompare(b.title, "fr");
      const levelDiff = (LEVEL_ORDER.get(a.level) || 0) - (LEVEL_ORDER.get(b.level) || 0);
      return levelDiff !== 0 ? levelDiff : a.title.localeCompare(b.title, "fr");
    });
  }, [selectedCategory, selectedLevel, sortMode, queryKey, selectedTopicId]);

  const exactTopic = filteredTopics.find((topic) => {
    const title = normalizeTopicText(topic.title).replace(/^(le|la|les|l'|l’)\s*/, "");
    return (
      normalizeTopicText(topic.title) === queryKey ||
      title === queryKey.replace(/^(le|la|les|l'|l’)\s*/, "")
    );
  });

  const activeTopic = selectedTopic || exactTopic;
  const displayedTopics = filteredTopics;
  const isCustomTopic = query.trim().length >= 2 && filteredTopics.length === 0 && !activeTopic;
  const selectedCategoryInfo = selectedCategory === "all"
    ? null
    : GRAMMAR_CATEGORIES.find((category) => category.id === selectedCategory) || null;
  const groupedTopics = useMemo(() => LEVELS.map((level) => ({
    level,
    topics: displayedTopics.filter((topic) => topic.level === level),
  })).filter((group) => group.topics.length > 0), [displayedTopics]);

  function chooseTopic(id: string) {
    const topic = GRAMMAR_TOPICS.find((item) => item.id === id);
    if (!topic) return;
    setSelectedTopicId(id);
    setQuery(topic.title);
    setContext("");
    setShowContext(false);
    setPrompt("");
    setResponse("");
    setError("");
  }

  function resetSelection() {
    setSelectedTopicId("");
    setQuery("");
    setContext("");
    setShowContext(false);
    setPrompt("");
    setResponse("");
    setError("");
  }

  async function regenerateSavedLesson(lesson: SavedGrammarLesson) {
    setBusy(true);
    setError("");
    try {
      const result = await post(`/api/grammar/${lesson.id}/regenerate`, {
        provider,
        response: response || undefined,
      });
      if (result.prompt) {
        setPrompt(result.prompt);
        setResponse("");
      } else {
        setPrompt("");
        setResponse("");
        router.push(`/grammar?focus=${encodeURIComponent(lesson.id)}#grammar-lesson-${encodeURIComponent(lesson.id)}`);
        router.refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "La régénération a échoué.");
    } finally {
      setBusy(false);
    }
  }

  // Trigger AI topic analysis popup ("Did you mean this?")
  async function triggerAiTopicAnalysis(targetQuery: string) {
    const text = targetQuery.trim();
    if (text.length < 2) return;

    setAiModalOpen(true);
    setAiAnalyzing(true);
    setAiAnalysis(null);
    setError("");

    try {
      const result = await post("/api/grammar/analyze-topic", {
        query: text,
        context: context || undefined,
        provider,
      });

      setAiAnalysis(result);
    } catch {
      // Heuristic fallback if provider is offline or error
      const fallback = inferGrammarClassification(text);
      setAiAnalysis(fallback);
    } finally {
      setAiAnalyzing(false);
    }
  }

  // Primary generator invocation
  async function generateLesson(customParams?: {
    title: string;
    concept: string;
    category: string;
    lessonType: GrammarType;
    level: CEFRLevel;
  }) {
    const alreadySaved = !customParams && activeTopic ? savedLessonFor(activeTopic) : undefined;
    if (alreadySaved) {
      router.push(practiceHref(alreadySaved.id));
      return;
    }
    const targetTitle = customParams?.title || activeTopic?.title || query.trim();
    const targetConcept = customParams?.concept || activeTopic?.concept || query.trim();
    const targetCategory =
      customParams?.category ||
      (activeTopic ? GRAMMAR_CATEGORIES.find((c) => c.id === activeTopic.category)?.title : undefined) ||
      (selectedCategory !== "all" ? GRAMMAR_CATEGORIES.find((c) => c.id === selectedCategory)?.title : "Grammaire générale");
    const targetType =
      customParams?.lessonType ||
      activeTopic?.type ||
      (selectedCategory !== "all" ? (selectedCategory === "temps" ? "tense" : selectedCategory === "modes" ? "mood" : selectedCategory === "verbes" ? "verb" : selectedCategory === "pronoms" ? "pronoun" : selectedCategory === "accords" ? "agreement" : "structure") : "general");
    const targetLevel =
      customParams?.level ||
      activeTopic?.level ||
      "B1";

    if (targetConcept.length < 2) return;

    setBusy(true);
    setError("");
    setAiModalOpen(false);

    try {
      const result = await post("/api/grammar/generate", {
        concept: targetConcept,
        title: targetTitle,
        category: targetCategory,
        lessonType: targetType,
        level: targetLevel,
        context: context || undefined,
        provider,
        response: response || undefined,
      });

      if (result.prompt) {
        setPrompt(result.prompt);
      } else {
        setPrompt("");
        setResponse("");
        router.push(
          initialPracticeFocus ? practiceHref(result.id) : `/grammar?new=${encodeURIComponent(result.id)}#grammar-lesson-${encodeURIComponent(result.id)}`
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "La génération a échoué.");
    } finally {
      setBusy(false);
    }
  }

  function renderTopicComposer(topic: GrammarTopic) {
    const TopicIcon = CATEGORY_ICONS[topic.category];
    const existingLesson = savedLessonFor(topic);
    return <section className={`grammar-inline-lesson${existingLesson ? " has-existing-lesson" : ""}`} aria-label={`${existingLesson ? "Leçon déjà créée" : "Créer une leçon"} sur ${topic.title}`}>
      <div className="grammar-inline-lesson-overview">
        <span className="grammar-inline-lesson-icon" aria-hidden="true"><TopicIcon size={17} /></span>
        <div className="grammar-inline-lesson-copy">
          <div className="grammar-focus-meta"><span className="grammar-focus-level">{topic.level}</span><span>{GRAMMAR_CATEGORIES.find((cat) => cat.id === topic.category)?.title}</span></div>
          <h3>{topic.title}</h3>
          <p>{topic.description}</p>
        </div>
      </div>
      {existingLesson && <div className="grammar-existing-topic-indicator" role="status"><BookOpenCheck size={16} /><span><b>Leçon déjà créée</b><small>Retrouvez-la dans votre progression ou régénérez son contenu.</small></span></div>}
      <div className="grammar-inline-lesson-options">
        <div className="grammar-focus-context">
          <button type="button" className="grammar-context-toggle" aria-expanded={showContext} onClick={() => setShowContext((visible) => !visible)}>
            {showContext ? <Minus size={15} /> : <AddIcon size={15} />}
            <span>{showContext ? "Masquer la précision" : "Cibler une difficulté"}</span>
            {!showContext && <small>Facultatif</small>}
          </button>
          {showContext && <label className="field grammar-context-field"><span>Qu’est-ce qui vous pose problème ?</span><textarea value={context} onChange={(e) => setContext(e.target.value)} placeholder="Ex. Je confonds le subjonctif et l’indicatif après « penser que »." rows={3} /></label>}
        </div>
        <div className="grammar-inline-lesson-action">
          {existingLesson ? <div className="grammar-existing-lesson">
            <div className="grammar-existing-lesson-actions">
              <a className="grammar-existing-lesson-open" href={practiceHref(existingLesson.id)}>Ouvrir la leçon <ChevronRight size={14} /></a>
              <a className="grammar-existing-lesson-list" href={`/grammar?focus=${encodeURIComponent(existingLesson.id)}#grammar-lesson-${encodeURIComponent(existingLesson.id)}`}>Voir dans la liste</a>
              <button type="button" className="grammar-existing-lesson-regenerate" disabled={busy || !ready} onClick={() => void regenerateSavedLesson(existingLesson)}><AiIcon size={14} />{busy ? "Régénération…" : "Régénérer"}</button>
            </div>
          </div> : null}
          {prompt && <ManualExchange prompt={prompt} response={response} setResponse={setResponse} />}
          <ErrorMessage message={error} />
          {!existingLesson && <button type="button" className="button grammar-generate-button" disabled={busy || !ready} onClick={() => void generateLesson()}>
            <AiIcon size={16} />{busy ? "Préparation de la leçon…" : response ? "Valider et enregistrer" : provider === "manual" ? "Préparer la demande IA" : "Générer cette leçon"}
          </button>}
          {existingLesson && prompt && <button type="button" className="button grammar-generate-button" disabled={busy || response.trim().length < 2} onClick={() => void regenerateSavedLesson(existingLesson)}><AiIcon size={15} />{busy ? "Mise à jour…" : "Valider la nouvelle version"}</button>}
          <p className="grammar-draft-footnote">{existingLesson ? "Votre leçon reste disponible dans vos leçons enregistrées." : "Vous pourrez la retrouver et la pratiquer depuis vos leçons enregistrées."}</p>
        </div>
      </div>
    </section>;
  }

  return formatQuotedNodes((
    <section className="panel grammar-generator grammar-explorer">
      <header className="grammar-generator-heading">
        <span className="grammar-ai-icon"><BookOpenText size={19} /></span>
        <div>
          <span className="eyebrow">VOTRE ATELIER DE GRAMMAIRE</span>
          <h2>Qu’aimeriez-vous éclaircir&nbsp;?</h2>
          <p>Partez d’une notion précise ou explorez les grands thèmes de grammaire.</p>
        </div>
      </header>

      <div className="grammar-topic-explorer">
        <aside className="grammar-topic-compose">
          <div className="grammar-compose-heading"><span className="eyebrow">VOTRE SUJET</span><h3>Préparez votre leçon</h3><p>Choisissez un sujet dans la liste ou décrivez votre difficulté.</p></div>
          <label className="grammar-topic-search">
            <Search size={19} aria-hidden="true" />
            <span className="sr-only">Rechercher ou proposer une notion</span>
            <input value={query} onChange={(e) => { setQuery(e.target.value); setSelectedTopicId(""); setSelectedCategory("all"); setSelectedLevel("all"); setPrompt(""); setResponse(""); setError(""); }} placeholder="Chercher ou décrire un sujet…" />
            {query && <button type="button" className="grammar-search-clear" onClick={resetSelection} aria-label="Effacer le sujet"><CloseIcon size={15} /></button>}
          </label>

          {activeTopic ? renderTopicComposer(activeTopic) : query.trim().length >= 2 ? <div className="grammar-smart-prompt">
            <span className="grammar-smart-prompt-icon"><AiIcon size={17} /></span>
            <div><b>{isCustomTopic ? `Créer une leçon sur « ${query.trim()} »` : "Choisissez une notion correspondante"}</b><p>{isCustomTopic ? "L’IA clarifiera le sujet et lui attribuera un niveau adapté." : "Les notions correspondantes apparaissent dans la liste à droite."}</p></div>
            {isCustomTopic && <>
              <button type="button" className="grammar-context-toggle" aria-expanded={showContext} onClick={() => setShowContext((visible) => !visible)}><AddIcon size={15} /><span>{showContext ? "Masquer la difficulté" : "Ajouter une difficulté"}</span><small>Facultatif</small></button>
              {showContext && <label className="field grammar-context-field"><span>Qu’est-ce qui vous pose problème ?</span><textarea value={context} onChange={(e) => setContext(e.target.value)} placeholder="Ajoutez un exemple ou une confusion précise…" rows={3} /></label>}
              <button type="button" className="button grammar-ai-cta" onClick={() => void triggerAiTopicAnalysis(query)}><AiIcon size={15} /> Cadrer avec l’IA</button>
            </>}
          </div> : <div className="grammar-compose-empty"><BookOpenText size={22} /><b>Aucun sujet sélectionné</b><p>Sélectionnez une notion à droite ou saisissez votre propre sujet ci-dessus.</p></div>}
        </aside>

        <section className="grammar-topic-browser" aria-label="Parcourir les notions de grammaire">
          <nav className="grammar-category-nav" aria-label="Thèmes de grammaire">
            <span className="grammar-control-label">THÈME</span>
            <div className="grammar-category-options">
              <button type="button" aria-pressed={selectedCategory === "all"} className={selectedCategory === "all" ? "active" : ""} onClick={() => { setSelectedCategory("all"); setSelectedLevel("all"); }}>Tout</button>
              {GRAMMAR_CATEGORIES.map((category) => <button type="button" key={category.id} aria-pressed={selectedCategory === category.id} className={selectedCategory === category.id ? "active" : ""} onClick={() => { setSelectedCategory(category.id); setSelectedLevel("all"); }}><span>{category.shortTitle}</span><small>{GRAMMAR_TOPICS.filter((topic) => topic.category === category.id).length}</small></button>)}
            </div>
          </nav>

          <div className="grammar-browse-toolbar">
            <div className="grammar-level-nav" aria-label="Filtrer par niveau">
              <span className="grammar-control-label">NIVEAU</span>
              <div className="grammar-level-options">
                <button type="button" aria-pressed={selectedLevel === "all"} className={selectedLevel === "all" ? "active" : ""} onClick={() => setSelectedLevel("all")}>Tous</button>
                {LEVELS.map((level) => <button type="button" key={level} aria-pressed={selectedLevel === level} className={selectedLevel === level ? "active" : ""} onClick={() => setSelectedLevel(level)}>{level}</button>)}
              </div>
            </div>
            <div className="grammar-sort-control" aria-label="Trier les notions">
              <span className="grammar-control-label"><ArrowDownAZ size={14} aria-hidden="true" /> ORDRE</span>
              <div className="grammar-sort-options"><button type="button" aria-pressed={sortMode === "progression"} className={sortMode === "progression" ? "active" : ""} onClick={() => setSortMode("progression")}>Par niveau</button><button type="button" aria-pressed={sortMode === "alphabetical"} className={sortMode === "alphabetical" ? "active" : ""} onClick={() => setSortMode("alphabetical")}>A–Z</button></div>
            </div>
          </div>

          <div className="grammar-results-heading"><div><span className="eyebrow">{query.trim() && !selectedTopicId ? "RÉSULTATS" : "NOTIONS DE GRAMMAIRE"}</span><h3>{query.trim() && !selectedTopicId ? `Résultats pour « ${query.trim()} »` : selectedCategoryInfo?.title || "Toutes les notions"}</h3><p>{selectedCategoryInfo && !(query.trim() && !selectedTopicId) ? selectedCategoryInfo.description : "Parcourez les notions par niveau ou par thème."}</p></div><span className="grammar-results-count">{`${filteredTopics.length} notion${filteredTopics.length === 1 ? "" : "s"}`}</span></div>

          <div className="grammar-topic-scroll" aria-live="polite">
            <div className={`grammar-topic-groups ${sortMode === "alphabetical" ? "is-alphabetical" : ""}`}>
              {sortMode === "progression" ? groupedTopics.map(({ level, topics }) => <section className="grammar-topic-level-section" key={level}>
                <div className="grammar-level-heading"><span className="grammar-level-chip">{level}</span><span className="grammar-level-count"><b>{topics.length}</b><small>notions</small></span></div>
                <div className="grammar-topic-list">{topics.map((topic) => {
                  const TopicIcon = CATEGORY_ICONS[topic.category];
                  return <button type="button" className={`grammar-topic-row${activeTopic?.id === topic.id ? " is-selected" : ""}${savedLessonFor(topic) ? " has-saved-lesson" : ""}`} aria-pressed={activeTopic?.id === topic.id} key={topic.id} onClick={() => chooseTopic(topic.id)}><span className="grammar-topic-icon" aria-hidden="true"><TopicIcon size={15} /></span><span className="grammar-topic-row-copy"><b>{topic.title}</b><small>{topic.description}</small></span><span className="grammar-topic-card-meta"><span className="grammar-topic-category-tag">{GRAMMAR_CATEGORIES.find((cat) => cat.id === topic.category)?.shortTitle}</span>{savedLessonFor(topic) && <span className="grammar-topic-saved-tag"><BookOpenCheck size={11} />Leçon créée</span>}</span><ChevronRight size={17} /></button>;
                })}</div>
              </section>) : <div className="grammar-topic-list grammar-alpha-list">{displayedTopics.map((topic) => {
                const TopicIcon = CATEGORY_ICONS[topic.category];
                return <button type="button" className={`grammar-topic-row${activeTopic?.id === topic.id ? " is-selected" : ""}${savedLessonFor(topic) ? " has-saved-lesson" : ""}`} aria-pressed={activeTopic?.id === topic.id} key={topic.id} onClick={() => chooseTopic(topic.id)}><span className="grammar-topic-icon" aria-hidden="true"><TopicIcon size={15} /></span><span className="grammar-topic-row-copy"><b>{topic.title}</b><small>{topic.description}</small></span><span className="grammar-topic-card-meta"><span className="grammar-topic-level-tag">{topic.level}</span>{selectedCategory === "all" && <span className="grammar-topic-category-tag">{GRAMMAR_CATEGORIES.find((cat) => cat.id === topic.category)?.shortTitle}</span>}{savedLessonFor(topic) && <span className="grammar-topic-saved-tag"><BookOpenCheck size={11} />Leçon créée</span>}</span><ChevronRight size={17} /></button>;
              })}</div>}
              {!filteredTopics.length && <div className="grammar-empty-feedback"><CircleHelp size={20} /><b>Aucune notion ne correspond</b><span>Essayez un autre mot ou ajustez les filtres.</span></div>}
            </div>
          </div>
        </section>
      </div>

      {/* "Did you mean this?" AI Topic Confirmation Modal */}
      {aiModalOpen && (
        <div className="grammar-ai-modal-backdrop" role="dialog" aria-modal="true">
          <div className="grammar-ai-modal-card">
            <header className="grammar-ai-modal-header">
              <div className="grammar-ai-modal-title">
                <span className="grammar-ai-icon">
                  <AiIcon size={18} />
                </span>
                <div>
                  <span className="eyebrow">ANALYSE PÉDAGOGIQUE IA</span>
                  <h3>Vouliez-vous dire ceci ?</h3>
                </div>
              </div>
              <button
                type="button"
                className="grammar-ai-modal-close"
                onClick={() => setAiModalOpen(false)}
                aria-label="Fermer la modal"
              >
                <CloseIcon size={17} />
              </button>
            </header>

            {aiAnalyzing ? (
              <div className="grammar-ai-modal-loading">
                <AiIcon className="animate-spin" size={24} />
                <p>L’IA analyse votre sujet, détermine le niveau CECR et cadre la leçon…</p>
              </div>
            ) : aiAnalysis ? (
              <div className="grammar-ai-modal-body">
                <div className="grammar-ai-modal-didyoumean">
                  <CircleHelp size={18} />
                  <p>{aiAnalysis.didYouMean}</p>
                </div>

                <div className="grammar-ai-modal-preview">
                  <div className="grammar-ai-preview-row">
                    <span className="grammar-preview-label">Titre proposé :</span>
                    <strong className="grammar-preview-value">{aiAnalysis.cleanTitle}</strong>
                  </div>

                  <div className="grammar-ai-preview-row">
                    <span className="grammar-preview-label">Concept :</span>
                    <span className="grammar-preview-value">{aiAnalysis.concept}</span>
                  </div>

                  <div className="grammar-ai-preview-row">
                    <span className="grammar-preview-label">Niveau attribué :</span>
                    <div className="grammar-auto-level"><b>{aiAnalysis.level}</b><span>{aiAnalysis.levelRationale}</span></div>
                  </div>

                  <div className="grammar-ai-preview-row">
                    <span className="grammar-preview-label">Thème :</span>
                    <span className="grammar-preview-value">{aiAnalysis.categoryTitle}</span>
                  </div>

                  <div className="grammar-ai-preview-row">
                    <span className="grammar-preview-label">Programme :</span>
                    <span className="grammar-preview-value muted">{aiAnalysis.scopeSummary}</span>
                  </div>
                </div>

                <footer className="grammar-ai-modal-footer">
                  <button
                    type="button"
                    className="button button-ghost"
                    onClick={() => setAiModalOpen(false)}
                  >
                    Modifier la recherche
                  </button>
                  <button
                    type="button"
                    className="button grammar-generate-button"
                    onClick={() =>
                      void generateLesson({
                        title: aiAnalysis.cleanTitle,
                        concept: aiAnalysis.concept,
                        category: aiAnalysis.categoryTitle,
                        lessonType: aiAnalysis.lessonType,
                        level: aiAnalysis.level,
                      })
                    }
                  >
                    <WandSparkles size={16} />
                    <span>Confirmer et générer la leçon</span>
                  </button>
                </footer>
              </div>
            ) : (
              <div className="grammar-ai-modal-empty">
                <p>Impossible d'analyser le sujet. Vous pouvez générer directement la leçon.</p>
                <button
                  type="button"
                  className="button"
                  onClick={() => void generateLesson()}
                >
                  Générer la leçon
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  ));
}
