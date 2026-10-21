"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import type { TutorTask } from "@/lib/ai/generation-policy";


import VisualSelect from "@/components/ui/VisualSelect";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BotMessageSquare,
  Send,
  Volume2,
  VolumeX,
  RotateCcw,
  RotateCw,
  Sparkles,
  CheckCircle2,
  SpellCheck,
  Languages,
  HelpCircle,
  Copy,
  Check,
  Loader2,
  User,
  Briefcase,
  GraduationCap,
  MessageSquare,
  Info,
  History,
  Plus,
  Folder,
  Headphones,
  Search,
  Archive,
  ArchiveRestore,
  ArrowUpDown,
  Trash2,
  X,
  Minus,
  Compass,
  BookOpen,
  PenTool,
  MessageSquarePlus,
  ArrowRight,
  Image as ImageIcon,
  Paperclip,
} from "lucide-react";
import { useAIProvider } from "@/lib/use-ai-provider";
import { withSessionAI } from "@/lib/session-ai-cache";
import { playFrenchAudio } from "@/lib/audioSettings";
import { post } from "@/components/ui";
import FormattedText from "./FormattedText";
import {
  TUTOR_SUGGESTIONS,
  CATEGORY_LABELS,
  getShuffledSuggestions,
  SuggestionCategory,
  TutorSuggestion,
} from "@/lib/tutorSuggestions";

import {
  parseTutorMessage,
  extractFrenchForSpeech,
  ParsedMessage,
} from "@/lib/tutorMessageParser";

export type CefrLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

export interface Message {
  role: "user" | "assistant";
  text: string;
  image?: {
    previewUrl: string;
    mimeType: string;
    base64: string;
  };
}

export type AttachedImage = {
  file?: File;
  previewUrl: string;
  base64: string;
  mimeType: string;
  name: string;
};
interface TutorSession { id:string; title:string; group:string; updatedAt:number; level:CefrLevel; immersion:boolean; messages:Message[]; archived?:boolean; tags?:string[] }
const HISTORY_KEY="frenchprep:tutor-history-v1";
const ACTIVE_KEY="frenchprep:tutor-active-v1";

const CEFR_LEVELS: { id: CefrLevel; label: string; desc: string }[] = [
  { id: "A1", label: "A1", desc: "Débutant" },
  { id: "A2", label: "A2", desc: "Élémentaire" },
  { id: "B1", label: "B1", desc: "Intermédiaire (Recommandé)" },
  { id: "B2", label: "B2", desc: "Avancé (Objectif TCF/TEF)" },
  { id: "C1", label: "C1", desc: "Autonome" },
  { id: "C2", label: "C2", desc: "Maîtrise" },
];

const INITIAL_WELCOME =
  "Bonjour et bienvenue dans votre espace d'entraînement linguistique ! Je suis votre tuteur personnel de français. Que vous souhaitiez approfondir une nuance de grammaire, enrichir votre vocabulaire, corriger vos écrits ou simplement converser, je suis à votre entière disposition. De quel sujet aimeriez-vous discuter aujourd'hui ?";

const CATEGORY_META: { id: SuggestionCategory; label: string; icon: React.ComponentType<{ size?: number; className?: string; style?: React.CSSProperties }> }[] = [
  { id: "all", label: "Toutes", icon: Sparkles },
  { id: "writing", label: "Écriture", icon: PenTool },
  { id: "reading", label: "Lecture", icon: BookOpen },
  { id: "listening", label: "Écoute", icon: Headphones },
  { id: "grammar", label: "Grammaire", icon: SpellCheck },
  { id: "vocabulary", label: "Vocabulaire", icon: Languages },
  { id: "exam", label: "Examens", icon: GraduationCap },
  { id: "career", label: "Carrière", icon: Briefcase },
];
function sessionGroup(text:string){const value=text.toLowerCase();if(/tcf|tef|examen|oral/.test(value))return "Préparation aux examens";if(/grammaire|subjonctif|conjug|accord/.test(value))return "Grammaire";if(/travail|emploi|entretien/.test(value))return "Travail";if(/vocabulaire|mot|expression/.test(value))return "Vocabulaire";return "Conversation générale"}

export default function TutorChatView() {
  const { provider, ready } = useAIProvider();
  const [level, setLevel] = useState<CefrLevel>("B1");
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", text: INITIAL_WELCOME },
  ]);
  const [immersion,setImmersion]=useState(true);
  const [sessions,setSessions]=useState<TutorSession[]>([]);
  const [activeSessionId,setActiveSessionId]=useState(()=>`session-${Date.now()}`);
  const [historyOpen,setHistoryOpen]=useState(false);
  const [historySearch,setHistorySearch]=useState("");
  const [historyGroup,setHistoryGroup]=useState("Tous");
  const [historySort,setHistorySort]=useState<"recent"|"oldest"|"title">("recent");
  const [showArchived,setShowArchived]=useState(false);
  const [textScale,setTextScale]=useState(1);
  const [historyReady,setHistoryReady]=useState(false);
  const [input, setInput] = useState("");
  const [generationTask, setGenerationTask] = useState<TutorTask>("tutor");
  const [busy, setBusy] = useState(false);
  const [audioLoadingIndex, setAudioLoadingIndex] = useState<string | null>(
    null
  );
  const [playingIndex, setPlayingIndex] = useState<string | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const [activeCategory, setActiveCategory] = useState<SuggestionCategory>("all");
  const [suggestions, setSuggestions] = useState<TutorSuggestion[]>(() =>
    getShuffledSuggestions(5, "all")
  );
  const [isGeneratingSuggestions, setIsGeneratingSuggestions] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [showIdeas, setShowIdeas] = useState(false);

  // Vision / Image attachment state
  const [attachedImage, setAttachedImage] = useState<AttachedImage | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);

  const processImageFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      alert("Veuillez sélectionner un fichier image valide (PNG, JPEG, WebP).");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      alert("L'image est trop volumineuse (maximum 8 Mo).");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const commaIndex = dataUrl.indexOf(",");
      if (commaIndex !== -1) {
        setAttachedImage({
          file,
          previewUrl: dataUrl,
          base64: dataUrl.slice(commaIndex + 1),
          mimeType: file.type,
          name: file.name || "capture.png",
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          processImageFile(file);
          break;
        }
      }
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      processImageFile(files[0]);
    }
  };

  const fetchAiSuggestions = async (targetCategory?: SuggestionCategory, force = false) => {
    const cat = targetCategory ?? activeCategory;
    if (provider === "manual") {
      setSuggestions(getShuffledSuggestions(5, cat));
      return;
    }

    setIsGeneratingSuggestions(true);
    try {
      const res = await withSessionAI<{ suggestions: TutorSuggestion[]; source: string }>(
        `tutor-suggestions:${provider}:${level}:${cat}`,
        () => post<{ suggestions: TutorSuggestion[]; source: string }>(
          "/api/tutor/suggestions",
          {
            provider,
            level,
            category: cat,
            count: 5,
            recentMessages: messages
              .filter((m) => m.role === "user" || m.text !== INITIAL_WELCOME)
              .slice(-3),
          }
        ),
        { force },
      );
      if (res?.suggestions?.length) {
        setSuggestions(res.suggestions);
      } else {
        setSuggestions(getShuffledSuggestions(5, cat));
      }
    } catch (err) {
      console.warn("Could not fetch AI suggestions, using curated fallback:", err);
      setSuggestions(getShuffledSuggestions(5, cat));
    } finally {
      setIsGeneratingSuggestions(false);
    }
  };

  const handleCategoryChange = (cat: SuggestionCategory) => {
    setActiveCategory(cat);
    setSuggestions(getShuffledSuggestions(5, cat));
    if (provider !== "manual") {
      void fetchAiSuggestions(cat);
    }
  };

  const handleToggleIdeas = () => {
    const nextState = !showIdeas;
    setShowIdeas(nextState);
    if (nextState && provider !== "manual") {
      void fetchAiSuggestions(activeCategory);
    }
  };

  useEffect(()=>{const receive=(event:Event)=>{const detail=(event as CustomEvent<{prompt:string;task?:TutorTask}>).detail;const prompt=detail?.prompt;if(prompt){setGenerationTask(detail?.task||"tutor");setInput(prompt);setTimeout(()=>textareaRef.current?.focus(),0)}};window.addEventListener("frenchprep:full-tutor-draft",receive);return()=>window.removeEventListener("frenchprep:full-tutor-draft",receive)},[]);

  // Load level preference from localStorage
  useEffect(() => {
    try {
      const savedLevel = localStorage.getItem("frenchprep:tutor-level");
      const savedDraft=localStorage.getItem("frenchprep:tutor-draft");
      if(savedDraft){setInput(savedDraft);localStorage.removeItem("frenchprep:tutor-draft")}
      const immersionPreference=localStorage.getItem("frenchprep:tutor-immersion");
      const savedImmersion=immersionPreference===null?true:immersionPreference==="true";
      setImmersion(savedImmersion);
      const stored=JSON.parse(localStorage.getItem(HISTORY_KEY)||"[]") as TutorSession[];
      const active=localStorage.getItem(ACTIVE_KEY);
      setSessions(stored);
      if(active){const found=stored.find(item=>item.id===active);if(found){setActiveSessionId(found.id);setMessages(found.messages);setLevel(found.level);setImmersion(found.immersion)}}
      if (
        savedLevel &&
        ["A1", "A2", "B1", "B2", "C1", "C2"].includes(savedLevel)
      ) {
        setLevel(savedLevel as CefrLevel);
      }
      setHistoryReady(true);
    } catch {
      // ignore
      setHistoryReady(true);
    }
  }, []);

  useEffect(()=>{if(!historyReady)return;const nonWelcome=messages.some(message=>message.role==="user");if(!nonWelcome)return;const firstUser=messages.find(message=>message.role==="user")?.text||"Nouvelle conversation";setSessions(current=>{const previous=current.find(item=>item.id===activeSessionId);const group=sessionGroup(firstUser);const entry:TutorSession={id:activeSessionId,title:firstUser.slice(0,52),group,updatedAt:Date.now(),level,immersion,messages,archived:previous?.archived||false,tags:previous?.tags||[group,level]};const next=[entry,...current.filter(item=>item.id!==activeSessionId)].slice(0,50);localStorage.setItem(HISTORY_KEY,JSON.stringify(next));localStorage.setItem(ACTIVE_KEY,activeSessionId);return next})},[messages,level,immersion,activeSessionId,historyReady]);

  const changeLevel = (newLevel: CefrLevel) => {
    setLevel(newLevel);
    try {
      localStorage.setItem("frenchprep:tutor-level", newLevel);
    } catch {
      // ignore
    }
    if (provider !== "manual") {
      void fetchAiSuggestions(activeCategory);
    }
  };

  useEffect(() => {
    if (ready && provider !== "manual" && messages.length === 1) {
      void fetchAiSuggestions(activeCategory);
    }
  }, [ready, provider]);

  // Scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, busy]);

  const handleSend = async (overrideText?: string) => {
    const question = (overrideText ?? input).trim();
    if ((!question && !attachedImage) || busy) return;

    const currentAttached = attachedImage;
    const finalQuestion =
      question || "Veuillez analyser cette image / ce document en français.";

    const userMessage: Message = {
      role: "user",
      text: finalQuestion,
      image: currentAttached
        ? {
            previewUrl: currentAttached.previewUrl,
            mimeType: currentAttached.mimeType,
            base64: currentAttached.base64,
          }
        : undefined,
    };

    const next: Message[] = [...messages, userMessage];
    setMessages(next);
    setInput("");
    setAttachedImage(null);
    setBusy(true);

    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    try {
      const result = await post("/api/tutor", {
        provider,
        task: generationTask,
        level,
        immersion,
        messages: next.map((m) => ({ role: m.role, text: m.text })).slice(-8),
        image: currentAttached
          ? {
              mimeType: currentAttached.mimeType,
              base64: currentAttached.base64,
            }
          : undefined,
      });

      const responseText =
        result.answer ||
        "Je n'ai pas pu générer de réponse. Vérifiez la configuration de votre modèle IA dans Réglages.";
      setMessages([...next, { role: "assistant", text: responseText }]);
    } catch (e) {
      setMessages([
        ...next,
        {
          role: "assistant",
          text:
            e instanceof Error
              ? `Erreur : ${e.message}`
              : "Une erreur est survenue lors de la communication avec le Tuteur IA.",
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleReset = () => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current = null;
    }
    setPlayingIndex(null);
    setAudioLoadingIndex(null);
    const id=`session-${Date.now()}`;setActiveSessionId(id);localStorage.setItem(ACTIVE_KEY,id);setMessages([{ role: "assistant", text: INITIAL_WELCOME }]);
  };

  const openSession=(session:TutorSession)=>{setActiveSessionId(session.id);setMessages(session.messages);setLevel(session.level);setImmersion(session.immersion);localStorage.setItem(ACTIVE_KEY,session.id);setHistoryOpen(false)};
  const toggleImmersion=()=>{const next=!immersion;setImmersion(next);localStorage.setItem("frenchprep:tutor-immersion",String(next))};
  const askAboutWord=(word:string,intent:"explain"|"examples"="explain")=>{setInput(intent==="examples"?`Donne-moi trois exemples naturels avec « ${word} », du plus simple au niveau ${level}, avec les nuances d'usage.`:`Explique-moi « ${word} » en contexte, avec son sens, sa grammaire et un piège à éviter.`);setTimeout(()=>textareaRef.current?.focus(),0)};
  const saveTutorWord=async(word:string,context?:string)=>{await post("/api/vocabulary/search",{query:word,level,provider,contextSentence:context})};
  const archiveSession=(id:string)=>setSessions(current=>{const next=current.map(item=>item.id===id?{...item,archived:!item.archived}:item);localStorage.setItem(HISTORY_KEY,JSON.stringify(next));return next});
  const deleteSession=(id:string)=>setSessions(current=>{const next=current.filter(item=>item.id!==id);localStorage.setItem(HISTORY_KEY,JSON.stringify(next));if(id===activeSessionId)handleReset();return next});
  const historyGroups=Array.from(new Set(sessions.map(item=>item.group)));
  const visibleSessions=sessions.filter(item=>(showArchived?item.archived:!item.archived)&&(historyGroup==="Tous"||item.group===historyGroup)&&(`${item.title} ${item.group} ${(item.tags||[]).join(" ")}`.toLowerCase().includes(historySearch.toLowerCase()))).sort((a,b)=>historySort==="oldest"?a.updatedAt-b.updatedAt:historySort==="title"?a.title.localeCompare(b.title,"fr"):b.updatedAt-a.updatedAt);

  const handlePlayAudio = async (text: string, audioKey: string) => {
    if (playingIndex === audioKey) {
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
        activeAudioRef.current = null;
      }
      setPlayingIndex(null);
      return;
    }

    const cleanText = extractFrenchForSpeech(text);
    if (!cleanText) return;

    setAudioLoadingIndex(audioKey);

    try {
      const audio = await playFrenchAudio(cleanText, {
        onStart: () => {
          setAudioLoadingIndex(null);
          setPlayingIndex(audioKey);
        },
        onEnded: () => {
          setPlayingIndex(null);
          activeAudioRef.current = null;
        },
        onError: () => {
          setAudioLoadingIndex(null);
          setPlayingIndex(null);
          activeAudioRef.current = null;
        },
      });
      activeAudioRef.current = audio;
    } catch {
      setAudioLoadingIndex(null);
      setPlayingIndex(null);
    }
  };

  const handleCopy = (text: string, index: number) => {
    void navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => {
      setCopiedIndex(null);
    }, 2000);
  };

  return formatQuotedNodes((
    <div
      className={`tutor-container tutor-text-size-${textScale} ${
        isDragging ? "tutor-dragging" : ""
      }`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Drag & Drop Visual Overlay */}
      {isDragging && (
        <div className="tutor-drag-overlay">
          <div className="tutor-drag-card">
            <ImageIcon size={38} color="var(--green)" />
            <strong>Déposez votre capture d&apos;écran ici</strong>
            <p>Le Tuteur IA analysera le document ou l&apos;image en français</p>
          </div>
        </div>
      )}

      {/* Top Controls Bar */}
      <header className="tutor-header-bar">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontWeight: 700,
              fontSize: 14,
              color: "var(--ink)",
            }}
          >
            <BotMessageSquare size={19} color="var(--green)" />
            <span>Tuteur IA</span>
          </div>
          <span className="small muted" style={{ fontSize: 12 }}>
            · Entraîneur conversationnel
          </span>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          {/* Level Selector */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              fontSize: 12,
            }}
          >
            <span className="small muted">Niveau :</span>
            <div className="tutor-level-badge-group">
              {CEFR_LEVELS.map((item) => (
                <button
                  key={item.id}
                  onClick={() => changeLevel(item.id)}
                  className={`tutor-level-btn ${level === item.id ? "active" : ""}`}
                  title={`${item.label} - ${item.desc}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Text scale */}
          <div className="tutor-text-scale" title="Taille du texte">
            <button onClick={() => setTextScale((value) => Math.max(0, value - 1))} aria-label="Réduire le texte">
              <Minus size={13} />
            </button>
            <span>Aa</span>
            <button onClick={() => setTextScale((value) => Math.min(2, value + 1))} aria-label="Agrandir le texte">
              <Plus size={13} />
            </button>
          </div>

          <button
            onClick={toggleImmersion}
            className={`tutor-action-btn ${immersion ? "active" : ""}`}
            title="Forcer toutes les réponses en français"
          >
            <Languages size={14} />
            <span>Français uniquement</span>
          </button>
          <button
            onClick={handleToggleIdeas}
            className={`tutor-action-btn ${showIdeas ? "active" : ""}`}
            title="Afficher les suggestions d'exercices"
          >
            <Sparkles size={14} />
            <span>Idées</span>
          </button>
          <button
            onClick={() => setCatalogOpen(true)}
            className={`tutor-action-btn ${catalogOpen ? "active" : ""}`}
            title="Explorer toutes les capacités d'entraînement"
          >
            <Compass size={14} />
            <span>Capacités</span>
          </button>
          <button
            onClick={() => setHistoryOpen(!historyOpen)}
            className={`tutor-action-btn ${historyOpen ? "active" : ""}`}
            title="Historique des conversations"
          >
            <History size={14} />
            <span>Historique</span>
          </button>
          <button
            onClick={handleReset}
            className="tutor-action-btn"
            title="Démarrer une nouvelle conversation"
            aria-label="Nouveau chat"
          >
            <Plus size={14} />
            <span>Nouveau chat</span>
          </button>
        </div>
      </header>

      {/* Capabilities Catalog Drawer */}
      {catalogOpen && (
        <aside className="tutor-catalog-drawer">
          <header>
            <div>
              <span className="eyebrow">GUIDE D'APPRENTISSAGE</span>
              <h3>Capacités du Tuteur IA</h3>
            </div>
            <button
              className="icon-button"
              onClick={() => setCatalogOpen(false)}
              aria-label="Fermer"
            >
              <X size={17} />
            </button>
          </header>
          <p className="small muted" style={{ margin: "-6px 0 12px", lineHeight: 1.45 }}>
            Cliquez sur un module pour lancer un entraînement personnalisé avec le tuteur :
          </p>
          <div className="tutor-lesson-launchers">
            <button onClick={() => { setCatalogOpen(false); window.dispatchEvent(new CustomEvent("frenchprep:create-lesson", { detail: { skill: "listening" } })); }}><Headphones size={15}/><span><b>Compréhension orale</b><small>Créer une leçon complète</small></span></button>
            <button onClick={() => { setCatalogOpen(false); window.dispatchEvent(new CustomEvent("frenchprep:create-lesson", { detail: { skill: "reading" } })); }}><BookOpen size={15}/><span><b>Compréhension écrite</b><small>Générer texte et quiz</small></span></button>
            <button onClick={() => { setCatalogOpen(false); window.dispatchEvent(new CustomEvent("frenchprep:create-lesson", { detail: { skill: "writing" } })); }}><PenTool size={15}/><span><b>Expression écrite</b><small>Créer une consigne</small></span></button>
          </div>
          <div className="tutor-catalog-content">
            {(["writing", "reading", "listening", "grammar", "vocabulary", "exam", "career"] as SuggestionCategory[]).map((cat) => {
              const items = TUTOR_SUGGESTIONS.filter((s) => s.category === cat);
              if (!items.length) return null;
              const meta = CATEGORY_META.find((m) => m.id === cat);
              const CatIcon = meta ? meta.icon : Sparkles;
              return (
                <div key={cat} className="tutor-catalog-section">
                  <div className="tutor-catalog-sec-header">
                    <CatIcon size={13} />
                    <span>{CATEGORY_LABELS[cat]}</span>
                  </div>
                  <div className="tutor-catalog-items">
                    {items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="tutor-catalog-card"
                        onClick={() => {
                          setCatalogOpen(false);
                          setShowIdeas(false);
                          void handleSend(item.prompt);
                        }}
                      >
                        <strong>{item.label}</strong>
                        <p>{item.prompt.length > 120 ? item.prompt.slice(0, 120) + "…" : item.prompt}</p>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </aside>
      )}

      {historyOpen&&<aside className="tutor-history-drawer"><header><div><span className="eyebrow">BIBLIOTHÈQUE</span><h3>Conversations</h3></div><button className="icon-button" onClick={()=>setHistoryOpen(false)} aria-label="Fermer"><X size={17}/></button></header><button className="button primary history-new" onClick={()=>{handleReset();setHistoryOpen(false)}}><Plus size={14}/>Nouvelle conversation</button><label className="history-search"><Search size={15}/><input value={historySearch} onChange={event=>setHistorySearch(event.target.value)} placeholder="Rechercher une conversation…"/></label><div className="history-filters"><VisualSelect value={historyGroup} onChange={event=>setHistoryGroup(event.target.value)} aria-label="Choix"><option>Tous</option>{historyGroups.map(group=><option key={group}>{group}</option>)}</VisualSelect><label><ArrowUpDown size={13}/><VisualSelect value={historySort} onChange={event=>setHistorySort(event.target.value as typeof historySort)} aria-label="Choix"><option value="recent">Plus récentes</option><option value="oldest">Plus anciennes</option><option value="title">Titre A–Z</option></VisualSelect></label></div><button className={`history-archive-toggle ${showArchived?"active":""}`} onClick={()=>setShowArchived(!showArchived)}>{showArchived?<ArchiveRestore size={14}/>:<Archive size={14}/>}<span>{showArchived?"Voir les actives":"Voir les archives"}</span></button><div className="history-list">{visibleSessions.length?visibleSessions.map(session=><article key={session.id} className={session.id===activeSessionId?"active":""}><button className="history-open" onClick={()=>openSession(session)}><strong>{session.title}</strong><small>{new Date(session.updatedAt).toLocaleDateString("fr-FR")} · {session.messages.length} messages</small><span>{(session.tags||[session.group,session.level]).map(tag=><i key={tag}>{tag}</i>)}</span></button><div className="history-actions"><button className="icon-button" onClick={()=>archiveSession(session.id)} title={session.archived?"Restaurer":"Archiver"}>{session.archived?<ArchiveRestore size={15}/>:<Archive size={15}/>}</button><button className="icon-button danger" onClick={()=>deleteSession(session.id)} title="Supprimer"><Trash2 size={15}/></button></div></article>):<div className="history-empty"><Folder size={25}/><p>Aucune conversation correspondante.</p></div>}</div></aside>}

      {/* Manual Provider Notice if needed */}
      {provider === "manual" && (
        <div
          className="tutor-manual-notice"
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Info size={15} />
            <span>
              Mode manuel sélectionné. Pour converser en direct, activez une API
              ou un modèle local.
            </span>
          </div>
          <Link
            href="/settings"
            style={{ fontWeight: 600, textDecoration: "underline" }}
          >
            Configurer l'IA
          </Link>
        </div>
      )}

      {/* Conversation Scroll Flow */}
      <div className="tutor-conversation-flow" ref={scrollRef}>
        {messages.map((message, index) => {
          const isAssistant = message.role === "assistant";
          const parsed = isAssistant
            ? parseTutorMessage(message.text)
            : null;

          return (
            <div
              key={index}
              className={`tutor-bubble-wrapper ${message.role}`}
            >
              <div className={`tutor-avatar ${message.role}`}>
                {isAssistant ? (
                  <BotMessageSquare size={19} />
                ) : (
                  <User size={19} />
                )}
              </div>

              <div className={`tutor-bubble ${message.role}`}>
                {isAssistant && parsed ? (
                  <div>
                    {/* Specialized Card: Votre message en français */}
                    {parsed.frenchTranslation && (
                      <div className="tutor-section-card translation">
                        <div className="tutor-section-header">
                          <Languages size={14} />
                          <span>Votre message en français</span>
                        </div>
                        <div
                          style={{
                            fontWeight: 500,
                            fontStyle: "italic",
                            lineHeight: 1.5,
                          }}
                        >
                          <FormattedText content={`« ${parsed.frenchTranslation} »`} onAskWord={askAboutWord} onSaveWord={provider!=="manual"?saveTutorWord:undefined}/>
                        </div>
                      </div>
                    )}

                    {/* Specialized Card: Corrections & Analyse */}
                    {parsed.corrections && (
                      <div
                        className={`tutor-section-card ${
                          parsed.corrections.isFlawless
                            ? "corrections-flawless"
                            : "corrections-feedback"
                        }`}
                      >
                        <div className="tutor-section-header">
                          {parsed.corrections.isFlawless ? (
                            <CheckCircle2 size={15} color="#059669" />
                          ) : (
                            <SpellCheck size={15} color="#d97706" />
                          )}
                          <span>Corrections & Précision</span>
                        </div>
                        <FormattedText content={parsed.corrections.content} onAskWord={askAboutWord} onSaveWord={provider!=="manual"?saveTutorWord:undefined}/>
                      </div>
                    )}

                    {/* Conversational Body */}
                    {parsed.body && (
                      <FormattedText
                        content={parsed.body}
                        messageIndex={index}
                        loadingKey={audioLoadingIndex}
                        playingKey={playingIndex}
                        onPlayAudio={handlePlayAudio}
                        onAskWord={askAboutWord}
                        onSaveWord={provider !== "manual" ? saveTutorWord : undefined}
                        onSelectQuizOption={(optionText) => void handleSend(optionText)}
                      />
                    )}

                    {/* Open-Ended Ending Question */}
                    {parsed.finalQuestion && (
                      <div className="tutor-question-callout">
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            fontSize: 11,
                            fontWeight: 800,
                            textTransform: "uppercase",
                            letterSpacing: 0.5,
                            color: "var(--green)",
                            marginBottom: 4,
                          }}
                        >
                          <HelpCircle size={14} />
                          <span>À vous la parole :</span>
                        </div>
                        <FormattedText content={parsed.finalQuestion} onAskWord={askAboutWord} onSaveWord={provider!=="manual"?saveTutorWord:undefined}/>
                      </div>
                    )}

                    {/* Interactive Follow-up Continuation Options */}
                    {parsed.suggestedReplies && parsed.suggestedReplies.length > 0 && (
                      <div className="tutor-followup-container">
                        <div className="tutor-followup-header">
                          <MessageSquarePlus size={13} color="var(--green)" />
                          <span>Pour continuer l&apos;échange :</span>
                        </div>
                        <div className="tutor-followup-pills">
                          {parsed.suggestedReplies.map((reply, rIdx) => (
                            <button
                              key={rIdx}
                              type="button"
                              className="tutor-followup-pill"
                              disabled={busy}
                              onClick={() => void handleSend(reply)}
                              title={`Envoyer : "${reply}"`}
                            >
                              <ArrowRight size={11} className="tutor-followup-arrow" />
                              <span>{reply}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Action Bar: Audio & Copy */}
                    <div className="tutor-actions-strip">
                      <button
                        onClick={() => handlePlayAudio(message.text, `message-${index}`)}
                        className={`tutor-action-btn ${
                          playingIndex === `message-${index}` ? "active" : ""
                        }`}
                        title="Écouter la réponse avec la voix française neurale"
                      >
                        {audioLoadingIndex === `message-${index}` ? (
                          <Loader2 size={13} className="spin" />
                        ) : playingIndex === `message-${index}` ? (
                          <VolumeX size={13} />
                        ) : (
                          <Volume2 size={13} />
                        )}
                        <span>
                          {playingIndex === `message-${index}`
                            ? "Arrêter la lecture"
                            : "Écouter en français"}
                        </span>
                      </button>

                      <button
                        onClick={() => handleCopy(message.text, index)}
                        className="tutor-action-btn"
                        title="Copier le texte"
                      >
                        {copiedIndex === index ? (
                          <>
                            <Check size={13} color="var(--green)" />
                            <span style={{ color: "var(--green)" }}>
                              Copié !
                            </span>
                          </>
                        ) : (
                          <>
                            <Copy size={13} />
                            <span>Copier</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    {message.image && (
                      <div className="tutor-message-image-wrap">
                        <img
                          src={message.image.previewUrl}
                          alt="Capture d'écran / Document joint"
                          className="tutor-message-image"
                        />
                      </div>
                    )}
                    <div>{message.text}</div>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Loading Spinner Indicator */}
        {busy && (
          <div className="tutor-bubble-wrapper assistant">
            <div className="tutor-avatar assistant">
              <BotMessageSquare size={19} />
            </div>
            <div className="tutor-bubble assistant" style={{ width: "auto" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  color: "var(--muted)",
                  fontSize: 13,
                }}
              >
                <Loader2 size={15} className="spin" color="var(--green)" />
                <span>Le tuteur analyse et rédige sa réponse...</span>
              </div>
            </div>
          </div>
        )}

        {/* Dynamic Suggestions & Capability Explorer */}
        {(messages.length === 1 || showIdeas) && !busy && (
          <div className="tutor-suggestions-panel">
            <div className="tutor-suggestions-topbar">
              <div className="tutor-suggestions-heading">
                <Sparkles size={15} color="var(--green)" />
                <span>Suggestions d&apos;entraînement</span>
                {suggestions.some((s) => s.isAiGenerated) && (
                  <span
                    className="tutor-chip-ai-tag"
                    title="Suggestions générées en direct par le modèle d'intelligence artificielle"
                  >
                    <Sparkles size={9} /> IA Automatique
                  </span>
                )}
                <small className="muted">
                  ({activeCategory === "all" ? "Toutes les compétences" : CATEGORY_LABELS[activeCategory]})
                </small>
              </div>
              <div className="tutor-suggestions-actions">
                <button
                  type="button"
                  className="tutor-shuffle-btn"
                  disabled={isGeneratingSuggestions}
                  onClick={() => void fetchAiSuggestions(activeCategory, true)}
                  title="Générer automatiquement de nouvelles suggestions avec l'IA"
                >
                  <RotateCw size={12} className={isGeneratingSuggestions ? "spin" : ""} />
                  <span>
                    {isGeneratingSuggestions
                      ? "Génération IA en cours..."
                      : "Générer d'autres idées (IA)"}
                  </span>
                </button>
                <button
                  type="button"
                  className="tutor-explore-btn"
                  onClick={() => setCatalogOpen(true)}
                  title="Explorer toutes les capacités du tuteur"
                >
                  <Compass size={12} />
                  <span>Toutes les capacités</span>
                </button>
                {messages.length > 1 && (
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => setShowIdeas(false)}
                    title="Masquer les suggestions"
                    aria-label="Fermer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* Category filter pills */}
            <div className="tutor-category-pills">
              {CATEGORY_META.map((cat) => {
                const Icon = cat.icon;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className={`tutor-cat-pill ${activeCategory === cat.id ? "active" : ""}`}
                    onClick={() => handleCategoryChange(cat.id)}
                  >
                    <Icon size={12} style={{ display: "inline-block", marginRight: 4, verticalAlign: "middle" }} />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Starter chips */}
            <div className="tutor-starter-chips">
              {suggestions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="tutor-starter-chip"
                  onClick={() => {
                    setShowIdeas(false);
                    void handleSend(item.prompt);
                  }}
                  title={item.prompt}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
                    <span className="tutor-chip-badge">{item.badge}</span>
                    {item.isAiGenerated && (
                      <span className="tutor-chip-ai-tag">
                        <Sparkles size={8} /> IA
                      </span>
                    )}
                  </div>
                  <span className="tutor-chip-label">{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Input Box */}
      <footer className="tutor-input-box">
        {/* Attached image preview bar */}
        {attachedImage && (
          <div className="tutor-image-preview-bar">
            <div className="tutor-image-preview-chip">
              <img
                src={attachedImage.previewUrl}
                alt="Aperçu de la capture"
                className="tutor-image-thumb"
              />
              <div className="tutor-image-meta">
                <span className="tutor-image-name">{attachedImage.name}</span>
                <span className="tutor-image-tag">Capture / Image prête</span>
              </div>
              <button
                type="button"
                className="tutor-image-remove-btn"
                onClick={() => setAttachedImage(null)}
                title="Supprimer cette capture"
                aria-label="Supprimer la capture"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        <form
          className="tutor-input-form"
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
        >
          <input
            type="file"
            ref={fileInputRef}
            accept="image/png,image/jpeg,image/webp,image/gif"
            style={{ display: "none" }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                processImageFile(file);
                e.target.value = "";
              }
            }}
          />

          <button
            type="button"
            className="tutor-attach-btn"
            onClick={() => fileInputRef.current?.click()}
            title="Joindre une image ou capture d'écran (Win+Shift+S puis Ctrl+V)"
            aria-label="Joindre une image"
          >
            <Paperclip size={18} />
          </button>

          <textarea
            ref={textareaRef}
            className="tutor-textarea"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={
              attachedImage
                ? "Posez une question sur cette capture ou appuyez sur Entrée pour l'analyser…"
                : "Posez une question, collez une capture (Win+Shift+S puis Ctrl+V), ou glissez une image…"
            }
            rows={2}
          />
          <button
            type="submit"
            className="tutor-send-btn"
            disabled={!ready || busy || (!input.trim() && !attachedImage)}
            title="Envoyer le message"
          >
            {busy ? (
              <Loader2 size={18} className="spin" />
            ) : (
              <Send size={18} />
            )}
          </button>
        </form>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginTop: 6,
            padding: "0 4px",
          }}
        >
          <small className="muted" style={{ fontSize: 11.5 }}>
            {immersion?"Mode français uniquement : le tuteur répondra sans anglais.":"Rédigez en français pour être corrigé, ou en anglais pour obtenir la traduction naturelle."}
          </small>
          <small className="muted" style={{ fontSize: 11.5 }}>
            Synthèse vocale neuronale disponible sur chaque réponse.
          </small>
        </div>
      </footer>
    </div>
  ));
}
