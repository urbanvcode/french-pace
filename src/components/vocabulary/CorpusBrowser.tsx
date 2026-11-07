"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";


import VisualSelect from "@/components/ui/VisualSelect";
import { useState } from "react";
import {
  FRENCH_CORPUS,
  CorpusItem,
  CorpusPartOfSpeech,
  filterCorpus,
} from "@/lib/corpus";
import {
  BookOpen,
  Volume2,
  Plus,
  Check,
  Search,
  Tag,
  ArrowRight,
  Sparkles,
  Layers,
  CheckCircle2,
  Compass,
} from "lucide-react";
import { playFrenchAudio } from "@/lib/audioSettings";
import { post } from "@/components/ui";
import WordCard, { CollectionWord } from "./WordCard";
import { useAIProvider } from "@/lib/use-ai-provider";

interface CorpusBrowserProps {
  savedFrenchWords: string[];
  onWordAdded?: (word: CorpusItem) => void;
}

export default function CorpusBrowser({
  savedFrenchWords = [],
  onWordAdded,
}: CorpusBrowserProps) {
  const { provider, ready } = useAIProvider();
  const [selectedCategory, setSelectedCategory] = useState<string>("tous");
  const [selectedLevel, setSelectedLevel] = useState<string>("tous");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [addingId, setAddingId] = useState<string | null>(null);
  const [localSaved, setLocalSaved] = useState<Set<string>>(
    () => new Set(savedFrenchWords.map((w) => w.toLowerCase().trim()))
  );
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [previewWord,setPreviewWord]=useState<CollectionWord|null>(null);

  const filteredItems = filterCorpus(FRENCH_CORPUS, {
    partOfSpeech: selectedCategory === "tous" ? undefined : selectedCategory,
    cefrLevel: selectedLevel === "tous" ? undefined : selectedLevel,
    query: searchQuery,
  });

  const handlePlayAudio = async (e: React.MouseEvent, item: CorpusItem) => {
    e.stopPropagation();
    setPlayingId(item.id);
    try {
      await playFrenchAudio(item.french, {
        source: { title: "Corpus de vocabulaire" },
        onEnded: () => setPlayingId(null),
        onError: () => setPlayingId(null),
      });
    } catch {
      setPlayingId(null);
    }
  };

  const handleQuickAdd = async (item: CorpusItem) => {
    const alreadySaved=localSaved.has(item.french.toLowerCase().trim());
    setAddingId(item.id);
    try {
      const result=await post("/api/vocabulary/quick-add", {
        french: item.french,
        english: item.english,
        definitionFrench: item.definitionFrench,
        partOfSpeech: item.partOfSpeech,
        cefrLevel: item.cefrLevel,
        contextSentence: item.contextSentence,
        contextSentenceEnglish: item.contextSentenceEnglish,
        tags: item.tags,
        collocations: item.collocations,
        commonMistake: item.commonMistake,
      });
      let details=result.details;
      if(!alreadySaved&&ready&&provider!=="manual"){
        const enriched=await post("/api/vocabulary/enrich",{id:result.item.id,provider});
        if(enriched.details)details=enriched.details;
      }
      setPreviewWord({id:result.item.id,french:item.french,english:details?.english||item.english,definitionFrench:details?.definitionFrench||item.definitionFrench,grammarFrench:details?.grammarFrench||`${item.partOfSpeech} (${item.cefrLevel})`,partOfSpeech:details?.partOfSpeech||item.partOfSpeech,cefrLevel:item.cefrLevel,notes:details?.notes||"Mot fréquent du répertoire essentiel.",contextSentence:details?.examples?.[0]?.french||item.contextSentence,learned:false,status:result.item.status,difficulty:"medium",favorite:false,repetitions:0,details});

      setLocalSaved((prev) => {
        const next = new Set(prev);
        next.add(item.french.toLowerCase().trim());
        return next;
      });

      onWordAdded?.(item);
    } catch (err) {
      console.error("Failed to add corpus word", err);
    } finally {
      setAddingId(null);
    }
  };

  const categories: { id: string; label: string; count: number }[] = [
    { id: "tous", label: "Tous", count: FRENCH_CORPUS.length },
    {
      id: "verbe",
      label: "Verbes",
      count: FRENCH_CORPUS.filter((i) => i.partOfSpeech === "verbe").length,
    },
    {
      id: "adjectif",
      label: "Adjectifs",
      count: FRENCH_CORPUS.filter((i) => i.partOfSpeech === "adjectif").length,
    },
    {
      id: "adverbe",
      label: "Adverbes",
      count: FRENCH_CORPUS.filter((i) => i.partOfSpeech === "adverbe").length,
    },
    {
      id: "connecteur",
      label: "Connecteurs logiques",
      count: FRENCH_CORPUS.filter((i) => i.partOfSpeech === "connecteur").length,
    },
    {
      id: "nom",
      label: "Noms",
      count: FRENCH_CORPUS.filter((i) => i.partOfSpeech === "nom").length,
    },
  ];

  return formatQuotedNodes((
    <div className="panel stack" style={{ gap: "1.25rem" }}>
      <div className="row between align-center" style={{ flexWrap: "wrap", gap: "0.75rem" }}>
        <div>
          <span className="eyebrow" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Compass size={14} className="accent" />
            RÉPERTOIRE DE FRANÇAIS ESSENTIEL
          </span>
          <h2 style={{ margin: "0.25rem 0 0" }}>Mots et expressions fréquents</h2>
          <p className="small muted" style={{ margin: "0.25rem 0 0" }}>
            Explorez les verbes, adjectifs, adverbes et connecteurs logiques indispensables. Ajoutez-les à votre collection d&apos;apprentissage en un clic.
          </p>
        </div>

        <span className="badge" style={{ fontSize: "0.8rem", padding: "4px 10px" }}>
          {filteredItems.length} mot{filteredItems.length > 1 ? "s" : ""} disponible{filteredItems.length > 1 ? "s" : ""}
        </span>
      </div>

      {/* Part of Speech Filter Pills */}
      <div className="row gap-xs" style={{ flexWrap: "wrap" }}>
        {categories.map((cat) => {
          const isActive = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`button small ${isActive ? "primary" : "ghost"}`}
              style={{ padding: "0.35rem 0.75rem", fontSize: "0.85rem" }}
            >
              <span>{cat.label}</span>
              <span
                style={{
                  fontSize: "0.7rem",
                  opacity: 0.75,
                  marginLeft: 4,
                  background: isActive ? "rgba(255,255,255,0.2)" : "var(--surface-sunken, #f1f5f9)",
                  padding: "1px 5px",
                  borderRadius: 10,
                }}
              >
                {cat.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search & Level Filters */}
      <div className="row gap-sm align-center" style={{ flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 240px", position: "relative" }}>
          <Search
            size={16}
            style={{
              position: "absolute",
              left: "0.75rem",
              top: "50%",
              transform: "translateY(-50%)",
              color: "var(--muted, #64748b)",
            }}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher par mot, traduction ou mot-clé..."
            style={{
              paddingLeft: "2.25rem",
              width: "100%",
            }}
          />
        </div>

        <VisualSelect
          value={selectedLevel}
          onChange={(e) => setSelectedLevel(e.target.value)}
          style={{ width: "auto", minWidth: 140 }} aria-label="Choix"
        >
          <option value="tous">Tous niveaux (A1–C1)</option>
          <option value="A1">Niveau A1</option>
          <option value="A2">Niveau A2</option>
          <option value="B1">Niveau B1</option>
          <option value="B2">Niveau B2</option>
          <option value="C1">Niveau C1</option>
        </VisualSelect>
      </div>

      {/* Items Grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
          gap: "1rem",
        }}
      >
        {filteredItems.map((item) => {
          const isSaved = localSaved.has(item.french.toLowerCase().trim());
          const isAdding = addingId === item.id;
          const isPlaying = playingId === item.id;

          return (
            <div
              key={item.id}
              className="panel corpus-word-card"
              style={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                padding: "1rem 1.15rem",
                borderRadius: "8px",
                border: "1px solid var(--border, #e2e8f0)",
                background: "var(--surface, #fff)",
                gap: "0.75rem",
              }}
              role="button"
              tabIndex={0}
              onClick={()=>void handleQuickAdd(item)}
              onKeyDown={event=>{if(event.key==="Enter")void handleQuickAdd(item)}}
            >
              {/* Header */}
              <div>
                <div className="row between align-start" style={{ marginBottom: "0.25rem" }}>
                  <div className="row gap-xs align-center">
                    <h3
                      lang="fr"
                      style={{
                        margin: 0,
                        fontSize: "1.15rem",
                        fontWeight: 700,
                        color: "var(--foreground, #0f172a)",
                      }}
                    >
                      {item.french}
                    </h3>
                    <button
                      type="button"
                      onClick={(e) => handlePlayAudio(e, item)}
                      className="word-audio-btn"
                      title="Écouter la prononciation authentique"
                      style={{
                        padding: 4,
                        borderRadius: "50%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        background: isPlaying ? "var(--accent-soft, #ede9fe)" : "var(--surface-sunken, #f8fafc)",
                        color: isPlaying ? "var(--accent, #6366f1)" : "var(--foreground, #334155)",
                      }}
                    >
                      <Volume2 size={13} />
                    </button>
                  </div>

                  <div className="row gap-xs align-center">
                    <span className="badge small">{item.cefrLevel}</span>
                    <span
                      className="badge small"
                      style={{
                        textTransform: "capitalize",
                        background: "var(--surface-sunken, #f1f5f9)",
                      }}
                    >
                      {item.partOfSpeech}
                    </span>
                  </div>
                </div>

                <p
                  lang="en"
                  style={{
                    margin: "0 0 0.5rem 0",
                    fontWeight: 500,
                    fontSize: "0.9rem",
                    color: "var(--muted, #64748b)",
                  }}
                >
                  {item.english}
                </p>

                {item.category && (
                  <span
                    className="badge small"
                    style={{
                      fontSize: "0.7rem",
                      padding: "1px 6px",
                      marginBottom: "0.5rem",
                      display: "inline-block",
                      background: "#e0f2fe",
                      color: "#0369a1",
                    }}
                  >
                    Rôle : {item.category}
                  </span>
                )}

                <p
                  style={{
                    margin: "0.25rem 0",
                    fontSize: "0.85rem",
                    lineHeight: 1.45,
                    color: "var(--foreground, #334155)",
                  }}
                >
                  {item.definitionFrench}
                </p>

                {item.contextSentence && (
                  <blockquote
                    lang="fr"
                    style={{
                      margin: "0.6rem 0 0 0",
                      padding: "0.5rem 0.75rem",
                      fontSize: "0.82rem",
                      borderLeft: "3px solid var(--accent, #6366f1)",
                      background: "var(--surface-sunken, #f8fafc)",
                      borderRadius: "0 4px 4px 0",
                      fontStyle: "italic",
                    }}
                  >
                    « {item.contextSentence} »
                  </blockquote>
                )}
              </div>

              {/* Action Button */}
              <div style={{ marginTop: "0.5rem" }}>
                {isSaved ? (
                  <div
                    className="row align-center gap-xs small muted"
                    style={{
                      color: "var(--success, #606060)",
                      fontWeight: 600,
                      padding: "0.4rem 0",
                    }}
                  >
                    <CheckCircle2 size={16} />
                    <span>Dans votre collection d&apos;étude</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={(event) => {event.stopPropagation();void handleQuickAdd(item)}}
                    disabled={isAdding}
                    className="button small primary"
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "0.4rem",
                    }}
                  >
                    {isAdding ? (
                      <span>Ajout en cours...</span>
                    ) : (
                      <>
                        <Plus size={14} />
                        <span>Ajouter et ouvrir la fiche</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {previewWord&&<WordCard key={previewWord.id} word={previewWord} initialOpen onClose={()=>setPreviewWord(null)}/>}
    </div>
  ));
}
