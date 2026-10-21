"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";

import Link from "next/link";
import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, CheckSquare, Clock3, Grid2X2, Headphones, List, MessageCircle, Plus, Search, Sparkles, Trash2, WandSparkles, X } from "lucide-react";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useAIProvider } from "@/lib/use-ai-provider";
import { getLearningPreferences } from "@/components/settings/LearningPreferences";

export type DailyHistoryRow = {
  id: string; topic: string; category: string; level: string; titleFrench: string; settingFrench: string;
  version: number; createdAt: string; attemptCount: number;
  latestAttempt: { id: string; currentTurn: number; answered: number; turnCount: number; completed: boolean; updatedAt: string } | null;
};
type Situation = { category: string; label: string; icon: string };

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const TOPICS: Situation[] = [
  { category: "Logement", label: "Chercher un appartement", icon: "🏠" },
  { category: "Logement", label: "Visiter un logement", icon: "🔑" },
  { category: "Logement", label: "Parler au propriétaire", icon: "🧑‍💼" },
  { category: "Logement", label: "Préparer un déménagement", icon: "📦" },
  { category: "Vie quotidienne", label: "S’installer dans une nouvelle ville", icon: "🏙️" },
  { category: "Vie quotidienne", label: "Arriver dans un nouveau pays", icon: "🧳" },
  { category: "Vie quotidienne", label: "Découvrir son quartier", icon: "🗺️" },
  { category: "Vie quotidienne", label: "Faire des démarches administratives", icon: "📝" },
  { category: "Vie personnelle", label: "Se présenter lors d’une première rencontre", icon: "👋" },
  { category: "Vie personnelle", label: "Parler de sa famille et de ses proches", icon: "👨‍👩‍👧‍👦" },
  { category: "Vie personnelle", label: "Présenter un membre de sa famille", icon: "🧑‍🤝‍🧑" },
  { category: "Vie personnelle", label: "Parler de son pays et de sa ville d’origine", icon: "🌍" },
  { category: "Vie personnelle", label: "Décrire son caractère et ses goûts", icon: "🙂" },
  { category: "Vie personnelle", label: "Présenter son métier ou ses études", icon: "🎓" },
  { category: "Vie personnelle", label: "Raconter sa routine quotidienne", icon: "⏰" },
  { category: "Vie personnelle", label: "Parler de ses loisirs et de ses activités", icon: "⚽" },
  { category: "Rencontres", label: "Parler du déménagement récent d’un ami", icon: "🪴" },
  { category: "Rencontres", label: "Retrouver un ami après longtemps", icon: "👋" },
  { category: "Rencontres", label: "Faire connaissance avec un voisin", icon: "💬" },
  { category: "Rencontres", label: "Proposer une sortie à un ami", icon: "🌆" },
  { category: "Rencontres", label: "Parler de ses projets et de ses envies", icon: "✨" },
  { category: "Travail", label: "Rencontrer un nouveau collègue", icon: "🤝" },
  { category: "Travail", label: "Discuter d’un projet avec un collègue", icon: "🗂️" },
  { category: "Travail", label: "Demander un délai supplémentaire", icon: "⏳" },
  { category: "Travail", label: "Organiser une réunion", icon: "🗓️" },
  { category: "Travail", label: "Déjeuner avec son équipe", icon: "🥗" },
  { category: "Études", label: "Parler avec un professeur", icon: "📚" },
  { category: "Études", label: "Rencontrer ses camarades de classe", icon: "🎓" },
  { category: "Déplacements", label: "Acheter un billet à la gare", icon: "🎫" },
  { category: "Déplacements", label: "Demander son chemin", icon: "🚶" },
  { category: "Déplacements", label: "Rater son train et trouver une solution", icon: "🚉" },
  { category: "Voyages", label: "Arriver à l’hôtel", icon: "🧳" },
  { category: "Voyages", label: "Passer la douane à l’aéroport", icon: "🛂" },
  { category: "Voyages", label: "Louer une voiture", icon: "🚗" },
  { category: "Sorties", label: "Commander au café", icon: "☕" },
  { category: "Sorties", label: "Commander un café à emporter", icon: "🥡" },
  { category: "Sorties", label: "Commander dans une boulangerie", icon: "🥐" },
  { category: "Sorties", label: "Commander au restaurant", icon: "🍽️" },
  { category: "Sorties", label: "Demander un plat végétarien ou sans allergène", icon: "🥗" },
  { category: "Sorties", label: "Modifier une commande au restaurant", icon: "📝" },
  { category: "Sorties", label: "Signaler une erreur dans l’addition", icon: "🧾" },
  { category: "Sorties", label: "Commander une boisson au bar", icon: "🥤" },
  { category: "Sorties", label: "Réserver une table pour un groupe", icon: "📅" },
  { category: "Sorties", label: "Choisir un restaurant entre amis", icon: "🍽️" },
  { category: "Sorties", label: "Parler à une fête", icon: "🎉" },
  { category: "Sorties", label: "Réserver des places pour un concert", icon: "🎟️" },
  { category: "Vie quotidienne", label: "Faire des courses au marché", icon: "🛒" },
  { category: "Vie quotidienne", label: "Prendre rendez-vous chez le médecin", icon: "🩺" },
  { category: "Vie quotidienne", label: "Appeler le service client", icon: "📞" },
  { category: "Achats", label: "Acheter des vêtements et demander une autre taille", icon: "👕" },
  { category: "Achats", label: "Essayer et retourner un vêtement", icon: "🛍️" },
  { category: "Achats", label: "Acheter un téléphone et comparer les modèles", icon: "📱" },
  { category: "Achats", label: "Demander un échange ou un remboursement", icon: "↩️" },
  { category: "Achats", label: "Commander un repas par téléphone", icon: "📲" },
  { category: "Vie quotidienne", label: "Acheter des médicaments à la pharmacie", icon: "💊" },
  { category: "Vie quotidienne", label: "Prendre un café et discuter avec un voisin", icon: "☕" },
  { category: "Travail", label: "Demander de l’aide à un collègue", icon: "🧑‍💻" },
  { category: "Voyages", label: "Demander une chambre plus calme à l’hôtel", icon: "🛎️" },
];
const TOPIC_CATEGORIES = Array.from(new Set(TOPICS.map(topic => topic.category)));

function situationTag(topic: string) {
  const value = topic.toLocaleLowerCase("fr");
  const tags: Array<[string[], string]> = [
    [["rencontre fortuite", "café et discuter", "se croisent par hasard"], "Relations"],
    [["famille", "proches", "membre"], "Famille"], [["métier", "études", "professeur", "camarades", "collègue", "délai", "réunion", "équipe", "aide à un collègue"], "Travail & études"],
    [["présenter", "première rencontre"], "Présentation"], [["pays", "ville d’origine"], "Origines"], [["caractère", "goûts"], "Goûts"],
    [["routine", "quotidienne"], "Routine"], [["loisirs", "activités"], "Loisirs"],
    [["appartement", "logement", "propriétaire"], "Logement"], [["déménagement", "déménager", "s’installer"], "Installation"],
    [["billet", "train", "chemin"], "Transport"], [["hôtel", "aéroport", "douane", "voiture"], "Voyage"],
    [["appartement", "logement", "propriétaire"], "Logement"], [["déménagement", "déménager", "s’installer"], "Installation"],
    [["billet", "train", "chemin"], "Transport"], [["hôtel", "aéroport", "douane", "voiture"], "Voyage"],
    [["café", "boulangerie", "restaurant", "commande", "commander", "plat", "addition", "boisson", "table", "repas", "concert", "fête", "marché", "courses"], "Sortie & repas"],
    [["vêtement", "taille", "téléphone", "remboursement", "échange"], "Achats"],
    [["médecin", "médicaments", "pharmacie"], "Santé"], [["démarches administratives", "service client"], "Services"],
    [["ami", "voisin", "connaissance", "rencontre", "sortie", "projets", "quartier", "se croisent"], "Relations"],
  ];
  return tags.find(([matches]) => matches.some(match => value.includes(match)))?.[1] ?? "Scène personnalisée";
}

export default function DailyFrenchHome({ history, page, pageCount, totalCount, search: initialSearch, historyCategory, historyCategories, historyLevel }: {
  history: DailyHistoryRow[]; page: number; pageCount: number; totalCount: number; search: string; historyCategory: string; historyCategories: string[]; historyLevel: string;
}) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const router = useRouter();
  const { provider, ready } = useAIProvider();
  const [level, setLevel] = useState(() => getLearningPreferences().defaultLevel);
  const [category, setCategory] = useState("Tous");
  const [selectedTopic, setSelectedTopic] = useState<Situation | null>(null);
  const [customTopic, setCustomTopic] = useState("");
  const [historySearch, setHistorySearch] = useState(initialSearch);
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [historyView, setHistoryView] = useState<"cards" | "list">("cards");
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [error, setError] = useState("");
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  const [manualRequest, setManualRequest] = useState<{ topic: string; category: string; daily: boolean; level: string } | null>(null);
  const visibleTopics = useMemo(() => TOPICS.filter(item => (category === "Tous" || item.category === category) && (!customTopic.trim() || item.label.toLocaleLowerCase("fr").includes(customTopic.trim().toLocaleLowerCase("fr")))), [category, customTopic]);
  const historyCategoryOptions = Array.from(new Set([...TOPIC_CATEGORIES, ...historyCategories])).sort((a, b) => a.localeCompare(b, "fr"));

  async function createConversation(topic: string, topicCategory: string, daily = false, aiResponse?: string, requestedLevel = level) {
    setBusy(true); setError("");
    try {
      const result = await post<{ prompt?: string; id?: string }>("/api/daily-french/generate", { topic, category: topicCategory, level: requestedLevel, provider, daily, response: aiResponse || undefined });
      if (result.prompt) {
        setManualRequest({ topic, category: topicCategory, daily, level: requestedLevel }); setPrompt(result.prompt); return;
      }
      if (!result.id) throw new Error("La conversation générée est incomplète. Réessayez.");
      router.push(`/daily-french/${result.id}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de générer cette conversation.");
    } finally { setBusy(false); }
  }

  function historyUrl(updates: { q?: string; category?: string; page?: number; level?: string } = {}) {
    const params = new URLSearchParams();
    const q = updates.q ?? initialSearch;
    const selectedCategory = updates.category ?? historyCategory;
    const selectedLevel = updates.level ?? historyLevel;
    const nextPage = updates.page ?? page;
    if (q.trim()) params.set("q", q.trim());
    if (selectedCategory !== "Tous") params.set("category", selectedCategory);
    if (selectedLevel !== "Tous") params.set("level", selectedLevel);
    if (nextPage > 1) params.set("page", String(nextPage));
    const query = params.toString();
    return `/daily-french${query ? `?${query}` : ""}#historique`;
  }

  function searchHistory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    router.push(historyUrl({ q: historySearch, page: 1 }));
  }

  async function deleteConversation(item: DailyHistoryRow) {
    if (!await confirm({ title: `Supprimer « ${item.titleFrench} » ?`, message: "Cette conversation et ses essais enregistrés seront supprimés définitivement.", confirmLabel: "Supprimer la conversation", destructive: true })) return;
    setDeletingId(item.id); setError("");
    try {
      const result = await fetch(`/api/daily-french/${encodeURIComponent(item.id)}`, { method: "DELETE" });
      if (!result.ok) {
        const body = await result.json().catch(() => ({}));
        throw new Error(body.error || "Impossible de supprimer cette conversation.");
      }
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de supprimer cette conversation.");
    } finally { setDeletingId(null); }
  }

  async function deleteSelectedConversations() {
    const selected = history.filter(item => selectedIds.includes(item.id));
    if (!selected.length || !await confirm({ title: `Supprimer ${selected.length} conversation${selected.length === 1 ? "" : "s"} ?`, message: "Les conversations sélectionnées et leurs essais enregistrés seront supprimés définitivement.", confirmLabel: `Supprimer ${selected.length} élément${selected.length === 1 ? "" : "s"}`, destructive: true })) return;
    setBulkDeleting(true); setError("");
    try {
      let failed = 0;
      for (const item of selected) {
        try {
          const result = await fetch(`/api/daily-french/${encodeURIComponent(item.id)}`, { method: "DELETE" });
          if (!result.ok) failed++;
        } catch { failed++; }
      }
      setSelectedIds([]);
      setSelectionMode(false);
      router.refresh();
      if (failed) setError(`${failed} conversation${failed === 1 ? " n’a pas" : "s n’ont pas"} pu être supprimée${failed === 1 ? "" : "s"}.`);
    } catch {
      setError("Impossible de supprimer la sélection. Réessayez.");
    } finally { setBulkDeleting(false); }
  }

  return formatQuotedNodes(<div className="daily-french-page">
    <header className="daily-french-hero">
      <div className="daily-french-hero-copy"><span className="daily-french-kicker"><Sparkles size={14} /> FRANÇAIS EN SITUATION</span><h1>Daily French</h1><p>Entrez dans une conversation, faites vos choix et découvrez les mots et les tournures au moment où ils servent.</p></div>
      <div className="daily-french-hero-art" aria-hidden="true"><span className="daily-french-art-bubble bubble-one">Bonjour !</span><span className="daily-french-art-bubble bubble-two">Ça te dit ?</span><MessageCircle size={46} strokeWidth={1.4} /></div>
    </header>

    <section className="daily-french-topics" aria-labelledby="daily-topics-title">
      <div className="daily-french-section-heading"><div><span className="daily-french-eyebrow">CHOISIR SA SITUATION</span><h2 id="daily-topics-title">De quoi voulez-vous parler ?</h2><p>Chaque scène et chaque dialogue sont générés pour votre niveau.</p></div></div>
      <div className="daily-french-custom-row"><div className="daily-french-custom-copy"><span className="daily-french-ai-icon"><Sparkles size={15} /></span><div><b>Trouvez ou créez une scène</b><p>Choisissez une situation ou commencez à taper : les idées correspondantes apparaissent juste en dessous.</p></div></div><div className="daily-french-level-picker daily-french-scene-levels" role="group" aria-label="Niveau de la scène"><span>Niveau de pratique</span>{LEVELS.map(value => <button type="button" key={value} className={level === value ? "active" : ""} aria-pressed={level === value} onClick={() => setLevel(value)}>{value}</button>)}</div><div className="daily-french-custom-form"><label htmlFor="daily-french-scene-input"><span>Situation ou idée</span><div className="daily-french-scene-input-wrap"><Search size={16} aria-hidden="true" /><input id="daily-french-scene-input" list="daily-french-scene-suggestions" value={customTopic} onChange={event => { const value = event.target.value; const match = TOPICS.find(topic => topic.label.toLocaleLowerCase("fr") === value.trim().toLocaleLowerCase("fr")); setCustomTopic(value); setSelectedTopic(match || null); }} maxLength={120} placeholder="Ex. commander un plat sans gluten…" autoComplete="off" /><datalist id="daily-french-scene-suggestions">{TOPICS.map(topic => <option key={`${topic.category}-${topic.label}`} value={topic.label} />)}</datalist>{customTopic && <button type="button" className="daily-french-scene-clear" onClick={() => { setCustomTopic(""); setSelectedTopic(null); }} aria-label="Effacer la situation"><X size={15} /></button>}</div></label><button type="button" className="daily-french-ai-button" disabled={busy || !ready || customTopic.trim().length < 2} onClick={() => void createConversation(customTopic.trim(), selectedTopic?.category || "Sujet personnalisé")}><span className="daily-french-ai-icon"><Sparkles size={15} /></span>{busy ? "Génération…" : `Créer cette scène · ${level}`}</button><small className="daily-french-smart-hint">Suggestions intelligentes · la liste se filtre pendant la saisie</small></div></div>
      <div className="daily-french-category-list" role="group" aria-label="Filtrer les situations"><button type="button" className={category === "Tous" ? "active" : ""} onClick={() => setCategory("Tous")}>Tous</button>{TOPIC_CATEGORIES.map(value => <button type="button" key={value} className={category === value ? "active" : ""} onClick={() => setCategory(value)}>{value}</button>)}</div>
      <div className="daily-french-topic-grid">{visibleTopics.map(topic => <button type="button" key={topic.label} className={`daily-french-topic ${selectedTopic?.label === topic.label ? "selected" : ""}`} onClick={() => { setSelectedTopic(topic); setCustomTopic(topic.label); }}><span className="daily-french-topic-emoji">{topic.icon}</span><span><small>{topic.category}</small><em className="daily-french-topic-subcategory">{situationTag(topic.label)}</em><b>{topic.label}</b></span>{selectedTopic?.label === topic.label ? <Check size={15} /> : <ArrowRight size={15} />}</button>)}{visibleTopics.length === 0 && <p className="daily-french-empty-topics">Aucun sujet exact. Vous pouvez quand même créer votre propre scène avec cette description.</p>}</div>
      {prompt && manualRequest && <div className="daily-french-manual"><ManualExchange prompt={prompt} response={response} setResponse={setResponse} placeholder={'{"titleFrench":"…","turns":[…]}'} /><button type="button" className="daily-french-ai-button" disabled={busy || !response.trim()} onClick={() => void createConversation(manualRequest.topic, manualRequest.category, manualRequest.daily, response, manualRequest.level)}><Sparkles size={15} />{busy ? "Création…" : "Créer la conversation"}</button></div>}
      <ErrorMessage message={error} />
    </section>

    <section className="daily-french-history" id="historique" aria-labelledby="daily-history-title">
      <div className="daily-french-section-heading"><div><span className="daily-french-eyebrow"><BookOpen size={14} /> À REPRENDRE OU À REJOUER</span><h2 id="daily-history-title">Vos conversations</h2><p>Reprenez, rejouez à l’identique ou créez une nouvelle version. Filtrez votre bibliothèque à mesure qu’elle grandit.</p></div><span className="daily-french-history-count">{totalCount} {totalCount === 1 ? "conversation" : "conversations"}</span></div>
      <div className="daily-french-library-tools">
        <form className="daily-french-history-search" onSubmit={searchHistory}><div className="daily-french-history-search-main"><Search size={16} /><input value={historySearch} onChange={event => setHistorySearch(event.target.value)} placeholder="Rechercher un thème, un titre ou une situation…" aria-label="Rechercher dans l’historique" /><button type="submit" aria-label="Rechercher dans l’historique">Rechercher</button></div><div className="daily-french-history-levels" role="group" aria-label="Filtrer l’historique par niveau"><span>Niveau</span><Link href={historyUrl({ level: "Tous", page: 1 })} className={historyLevel === "Tous" ? "active" : ""}>Tous</Link>{LEVELS.map(value => <Link href={historyUrl({ level: value, page: 1 })} key={value} className={historyLevel === value ? "active" : ""}>{value}</Link>)}</div></form>
        <div className="daily-french-history-categories" role="group" aria-label="Filtrer l’historique par catégorie"><Link href={historyUrl({ category: "Tous", page: 1 })} className={historyCategory === "Tous" ? "active" : ""}>Toutes</Link>{historyCategoryOptions.map(value => <Link href={historyUrl({ category: value, page: 1 })} className={historyCategory === value ? "active" : ""} key={value}>{value}</Link>)}</div>
      </div>
      {history.length > 0 && <div className="daily-french-history-controls"><div className="daily-french-history-view-switch" role="group" aria-label="Affichage de l’historique"><button type="button" className={historyView === "cards" ? "active" : ""} aria-pressed={historyView === "cards"} onClick={() => setHistoryView("cards")}><Grid2X2 size={14} /> Cartes</button><button type="button" className={historyView === "list" ? "active" : ""} aria-pressed={historyView === "list"} onClick={() => setHistoryView("list")}><List size={14} /> Liste</button></div><div className="daily-french-history-selection">{selectionMode && <><button type="button" className="daily-french-history-select-all" onClick={() => setSelectedIds(selectedIds.length === history.length ? [] : history.map(item => item.id))}>{selectedIds.length === history.length ? "Tout désélectionner" : "Tout sélectionner"}</button><span>{selectedIds.length} sélectionnée{selectedIds.length === 1 ? "" : "s"}</span><button type="button" className="daily-french-history-bulk-delete" disabled={!selectedIds.length || bulkDeleting} onClick={() => void deleteSelectedConversations()}><Trash2 size={14} />{bulkDeleting ? "Suppression…" : "Supprimer"}</button></>}<button type="button" className={`daily-french-history-select-toggle ${selectionMode ? "active" : ""}`} onClick={() => { setSelectionMode(value => !value); setSelectedIds([]); }} aria-label={selectionMode ? "Annuler la sélection" : "Sélectionner des conversations"} title={selectionMode ? "Annuler la sélection" : "Sélectionner des conversations"}>{selectionMode ? <X size={16} /> : <CheckSquare size={16} />}</button></div>{(history.length > 3 || pageCount > 1) && <small className="daily-french-history-scroll-hint">Défilez pour parcourir les plus anciennes</small>}</div>}
      {history.length ? <div role="region" aria-label="Historique des conversations" tabIndex={0} className={`daily-french-history-list ${historyView === "list" ? "list-view" : "card-view"}`}>{history.map(item => <article className={`daily-french-history-card ${selectionMode ? "selecting" : ""} ${selectedIds.includes(item.id) ? "selected" : ""}`} key={item.id}>
        {selectionMode && <label className="daily-french-history-select"><input type="checkbox" checked={selectedIds.includes(item.id)} onChange={event => setSelectedIds(current => event.target.checked ? [...current, item.id] : current.filter(id => id !== item.id))} aria-label={`Sélectionner ${item.titleFrench}`} /></label>}
        <div className="daily-french-history-icon"><MessageCircle size={18} /></div>
        <div className="daily-french-history-main"><div className="daily-french-history-tags"><span>{item.level}</span><span>{item.category}</span><span>{situationTag(`${item.topic} ${item.titleFrench} ${item.settingFrench}`)}</span><span>Version {item.version}</span></div><h3>{item.titleFrench}</h3><p>{item.settingFrench}</p><small><Clock3 size={12} /> {new Date(item.createdAt).toLocaleDateString("fr-FR", { dateStyle: "medium" })} · {item.attemptCount} {item.attemptCount === 1 ? "essai" : "essais"}{item.latestAttempt ? ` · ${item.latestAttempt.completed ? "Terminée" : `Tour ${item.latestAttempt.currentTurn + 1}/${item.latestAttempt.turnCount}`}` : " · Pas encore commencée"}</small></div>
        <div className="daily-french-history-actions"><Link href={`/daily-french/${item.id}${item.latestAttempt && !item.latestAttempt.completed ? `?attemptId=${item.latestAttempt.id}` : ""}`} className="daily-french-history-open" title={item.latestAttempt && !item.latestAttempt.completed ? "Reprendre la conversation" : "Ouvrir la conversation"}>{item.latestAttempt && !item.latestAttempt.completed ? "Reprendre" : "Ouvrir"}<ArrowRight size={14} /></Link><Link href={`/daily-french/${item.id}?restart=1`} className="daily-french-history-replay" title="Rejouer avec les mêmes lignes"><Plus size={13} /> Mêmes lignes</Link><button type="button" className="daily-french-history-new" disabled={busy} title="Créer un nouveau dialogue sur ce même sujet" onClick={() => void createConversation(item.topic, item.category, false, undefined, item.level)}><span className="daily-french-ai-icon"><WandSparkles size={14} /></span>Nouvelle version</button><button type="button" className="daily-french-history-delete" disabled={deletingId === item.id} aria-label={`Supprimer ${item.titleFrench}`} title="Supprimer cette conversation" onClick={() => void deleteConversation(item)}>{deletingId === item.id ? <span className="daily-french-delete-spinner" /> : <Trash2 size={15} />}<span>{deletingId === item.id ? "Suppression…" : "Supprimer"}</span></button></div>
      </article>)}</div> : <div className="daily-french-history-empty"><span><Headphones size={22} /></span><div><b>{totalCount ? "Aucune conversation ne correspond à ces filtres." : "Votre histoire commence ici."}</b><p>{totalCount ? "Modifiez la recherche ou choisissez une autre catégorie." : "Choisissez une situation ou démarrez la conversation du jour. Vos dialogues et vos progrès seront gardés ici."}</p></div></div>}
      {pageCount > 1 && <nav className="daily-french-pagination" aria-label="Pages de conversations">{page > 1 ? <Link href={historyUrl({ page: page - 1 })}><ArrowLeft size={14} /> Plus récent</Link> : <span />}{<span>Page {page} sur {pageCount}</span>}{page < pageCount ? <Link href={historyUrl({ page: page + 1 })}>Plus ancien <ArrowRight size={14} /></Link> : <span />}</nav>}
    </section>
    {confirmDialog}
  </div>);
}
