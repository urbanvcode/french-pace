"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";


import VisualSelect from "@/components/ui/VisualSelect";
import { useState } from "react";
import {
  Volume2,
  Mic,
  Sparkles,
  Play,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  WandSparkles,
  Info,
  HelpCircle,
  Flame,
  VolumeX,
  FastForward,
} from "lucide-react";
import VoiceRecorder from "./VoiceRecorder";
import { playFrenchAudio, stopFrenchAudio } from "@/lib/audioSettings";
import { useAIProvider } from "@/lib/use-ai-provider";

export interface PronunciationExercise {
  id: string;
  category: "shadowing" | "virelangues" | "liaisons" | "minimal_pairs";
  title: string;
  targetSound: string;
  ipa?: string;
  frenchText: string;
  englishTranslation: string;
  difficulty: "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
  articulatoryTip: string;
}

const PRESET_EXERCISES: PronunciationExercise[] = [
  // Shadowing
  {
    id: "shadowing-1",
    category: "shadowing",
    title: "Le rythme de l'accent d'insistance",
    targetSound: "Prosodie & Débit",
    ipa: "/sɛt‿yn eksɛlɑ̃t nuvɛl puʁ lə pʁɔʒɛ/",
    frenchText: "C'est une excellente nouvelle pour l'avancement du projet.",
    englishTranslation: "That is excellent news for the project's progress.",
    difficulty: "B2",
    articulatoryTip: "Marquez l'accent sur la dernière syllabe de chaque groupe de sens : 'nou-VELLE', 'du pro-JET'.",
  },
  {
    id: "shadowing-2",
    category: "shadowing",
    title: "Enchaînement vocalique fluide",
    targetSound: "Enchaînement vocalique",
    ipa: "/il‿a ete aɡʁeabləmɑ̃ syʁpʁi/",
    frenchText: "Il a été agréablement surpris par l'accueil chaleureux.",
    englishTranslation: "He was pleasantly surprised by the warm welcome.",
    difficulty: "B2",
    articulatoryTip: "Liez sans rupture les voyelles consécutives : 'Il a_été_agréablement'. Ne faites pas de coup de glotte.",
  },

  // Virelangues
  {
    id: "virelangue-1",
    category: "virelangues",
    title: "Les chaussettes de l'archiduchesse",
    targetSound: "[s] vs [ʃ]",
    ipa: "/le ʃosɛt də laʁʃidyʃɛs sɔ̃t‿ɛl sɛʃ/",
    frenchText: "Les chaussettes de l'archiduchesse sont-elles sèches ou archi-sèches ?",
    englishTranslation: "Are the archduchess's socks dry or very dry?",
    difficulty: "B2",
    articulatoryTip: "Alternez la langue plate contre les incisives pour [s] et les lèvres arrondies vers l'avant pour [ʃ].",
  },
  {
    id: "virelangue-2",
    category: "virelangues",
    title: "Un chasseur sachant chasser",
    targetSound: "[s] vs [ʃ]",
    ipa: "/œ̃ ʃasœʁ saʃɑ̃ ʃase sɑ̃ sɔ̃ ʃjɛ̃/",
    frenchText: "Un chasseur sachant chasser doit savoir chasser sans son chien.",
    englishTranslation: "A hunter who knows how to hunt must know how to hunt without his dog.",
    difficulty: "C1",
    articulatoryTip: "Gardez une mâchoire détendue et articulez bien les voyelles nasales 'sachant', 'sans'.",
  },
  {
    id: "virelangue-3",
    category: "virelangues",
    title: "Panier piano",
    targetSound: "[p] / [j] / [n]",
    ipa: "/pa.nje pja.no/",
    frenchText: "Panier piano, piano panier, panier piano.",
    englishTranslation: "Basket piano, piano basket, basket piano.",
    difficulty: "A2",
    articulatoryTip: "Répétez trois fois en accélérant progressivement la transition labiale.",
  },

  // Liaisons
  {
    id: "liaison-1",
    category: "liaisons",
    title: "Liaisons obligatoires avec déterminants",
    targetSound: "Liaison en [z] et [n]",
    ipa: "/lez‿ami z‿ɔ̃t‿œ̃ bɛl‿apɑʁtəmɑ̃/",
    frenchText: "Les amis ont un bel appartement dans cet ancien immeuble.",
    englishTranslation: "The friends have a lovely apartment in this old building.",
    difficulty: "B1",
    articulatoryTip: "Prononcez le 's' de liaison comme un [z] sonore : 'Les-z-amis ont-un'. Ne séparez jamais le mot.",
  },
  {
    id: "liaison-2",
    category: "liaisons",
    title: "Liaisons interdites (piège classique : 'et')",
    targetSound: "Interdiction absolue après 'ET'",
    ipa: "/œ̃ ɡaʁsɔ̃ e yna fij/",
    frenchText: "Un garçon et une fille sont arrivés avec un grand sac.",
    englishTranslation: "A boy and a girl arrived with a large bag.",
    difficulty: "B2",
    articulatoryTip: "NE JAMAIS faire de liaison après la conjonction 'ET' : dites 'et | une fille', jamais 'et-t-une'.",
  },

  // Minimal Pairs
  {
    id: "minimal-pair-1",
    category: "minimal_pairs",
    title: "Contraste [u] (ou) vs [y] (u)",
    targetSound: "[u] vs [y]",
    ipa: "/ty a vy la ʁu syʁ la ʁy/",
    frenchText: "Tu as vu la roue sur la rue au-dessus du pont ?",
    englishTranslation: "Did you see the wheel on the street above the bridge?",
    difficulty: "B1",
    articulatoryTip: "Pour [y] ('vu', 'rue'), dites [i] avec les lèvres très arrondies vers l'avant. Pour [u] ('roue'), la langue recule.",
  },
  {
    id: "minimal-pair-2",
    category: "minimal_pairs",
    title: "Contraste [s] (poisson) vs [z] (poison)",
    targetSound: "[s] vs [z]",
    ipa: "/lə pwasɔ̃ n‿ɛ pa dy pwazɔ̃/",
    frenchText: "Le poisson frais ne contient aucun poison dangereux.",
    englishTranslation: "Fresh fish does not contain any dangerous poison.",
    difficulty: "A2",
    articulatoryTip: "[s] est sourd (les cordes vocales ne vibrent pas). Pour [z], posez vos doigts sur la gorge pour sentir la vibration.",
  },
  {
    id: "minimal-pair-3",
    category: "minimal_pairs",
    title: "Voyelles nasales : [ɑ̃] (an) vs [ɔ̃] (on) vs [ɛ̃] (in)",
    targetSound: "Nasales [ɑ̃] / [ɔ̃] / [ɛ̃]",
    ipa: "/sɔ̃ bɔ̃ vɛ̃ blɑ̃/",
    frenchText: "Son bon vin blanc convient au grand banquet de printemps.",
    englishTranslation: "His good white wine is suitable for the big spring banquet.",
    difficulty: "B2",
    articulatoryTip: "Laissez passer l'air à la fois par la bouche et par le nez sans fermer avec la langue.",
  },
];

interface WordAlignment {
  word: string;
  status: "correct" | "approximate" | "missed";
  spokenWord?: string;
  similarity: number;
}

interface PronunciationResult {
  score: number;
  accuracyScore: number;
  completionScore: number;
  alignments: WordAlignment[];
  feedback: string;
  wordsCorrect: number;
  wordsApproximate: number;
  wordsTotal: number;
}

export default function PronunciationLab() {
  const { provider } = useAIProvider();
  const [activeCategory, setActiveCategory] = useState<
    "all" | "shadowing" | "virelangues" | "liaisons" | "minimal_pairs"
  >("all");
  const [exercises, setExercises] = useState<PronunciationExercise[]>(PRESET_EXERCISES);
  const [selectedExercise, setSelectedExercise] = useState<PronunciationExercise>(PRESET_EXERCISES[0]);
  const [isPlayingReference, setIsPlayingReference] = useState(false);
  const [referenceSpeed, setReferenceSpeed] = useState<0.8 | 1.0>(1.0);

  // Recording & Evaluation State
  const [userTranscript, setUserTranscript] = useState("");
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [result, setResult] = useState<PronunciationResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // AI Test Generator state
  const [isGeneratingTest, setIsGeneratingTest] = useState(false);
  const [genType, setGenType] = useState<"shadowing" | "virelangue" | "liaison" | "minimal_pair">("minimal_pair");
  const [genLevel, setGenLevel] = useState("B2");
  const [genSound, setGenSound] = useState("[u] vs [y]");

  const filteredExercises = exercises.filter(
    (ex) => activeCategory === "all" || ex.category === activeCategory
  );

  const handleSelectExercise = (ex: PronunciationExercise) => {
    setSelectedExercise(ex);
    setUserTranscript("");
    setResult(null);
    setErrorMessage(null);
    stopFrenchAudio();
    setIsPlayingReference(false);
  };

  const playReference = async () => {
    if (isPlayingReference) {
      stopFrenchAudio();
      setIsPlayingReference(false);
      return;
    }
    setIsPlayingReference(true);
    try {
      await playFrenchAudio(selectedExercise.frenchText, {
        source: { title: "Laboratoire de prononciation" },
        speed: referenceSpeed,
        onEnded: () => setIsPlayingReference(false),
        onError: () => setIsPlayingReference(false),
      });
    } catch {
      setIsPlayingReference(false);
    }
  };

  const playWord = async (word: string) => {
    try {
      await playFrenchAudio(word, { source: { title: "Laboratoire de prononciation" }, speed: 0.85 });
    } catch {}
  };

  const handleTranscriptionComplete = async (transcript: string, durationSec: number) => {
    setUserTranscript(transcript);
    setErrorMessage(null);
    setIsEvaluating(true);

    try {
      const res = await fetch("/api/speaking/pronounce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          referenceText: selectedExercise.frenchText,
          transcript,
          durationSec,
          soundTarget: selectedExercise.targetSound,
        }),
      });

      if (!res.ok) throw new Error(`Erreur serveur (${res.status})`);
      const data = await res.json();
      if (!data.success) throw new Error("Analyse phonétique échouée");

      setResult(data);
    } catch (err) {
      console.error("[Pronounce Eval Error]", err);
      setErrorMessage(err instanceof Error ? err.message : "Erreur de notation");
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleGenerateCustomTest = async () => {
    setIsGeneratingTest(true);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/speaking/pronunciation-test/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: genType,
          level: genLevel,
          targetSound: genSound,
          provider: provider !== "manual" ? provider : "gemini",
        }),
      });

      if (!res.ok) throw new Error(`Erreur serveur (${res.status})`);
      const data = await res.json();
      if (!data.success || !data.test) throw new Error("Génération impossible");

      const newEx: PronunciationExercise = {
        id: data.test.id,
        category:
          genType === "virelangue"
            ? "virelangues"
            : genType === "liaison"
            ? "liaisons"
            : genType === "minimal_pair"
            ? "minimal_pairs"
            : "shadowing",
        title: data.test.title,
        targetSound: data.test.targetSound,
        ipa: data.test.ipa,
        frenchText: data.test.frenchText,
        englishTranslation: data.test.englishTranslation,
        difficulty: data.test.difficultyLevel,
        articulatoryTip: data.test.articulatoryTip,
      };

      setExercises((prev) => [newEx, ...prev]);
      handleSelectExercise(newEx);
    } catch (err) {
      console.error("[Generate Test Error]", err);
      setErrorMessage(err instanceof Error ? err.message : "Échec de génération du test");
    } finally {
      setIsGeneratingTest(false);
    }
  };

  return formatQuotedNodes((
    <div className="speaking-pronunciation-lab" style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      {/* Category Pills Bar */}
      <div
        className="panel row between align-center"
        style={{ padding: "0.75rem 1.25rem", flexWrap: "wrap", gap: "0.75rem" }}
      >
        <div className="row gap-xs" style={{ flexWrap: "wrap" }}>
          {[
            { id: "all", label: "Tous les exercices" },
            { id: "shadowing", label: "Shadowing (Écouter & Répéter)" },
            { id: "virelangues", label: "Virelangues (Agilité)" },
            { id: "liaisons", label: "Liaisons (Obligatoires vs Interdites)" },
            { id: "minimal_pairs", label: "Paires Minimales ([u]/[y], [s]/[z])" },
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`button small ${activeCategory === cat.id ? "primary" : "ghost"}`}
              onClick={() => setActiveCategory(cat.id as any)}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Grid: Exercise Selector & Generator on left; Practice Lab on right */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: "1.25rem", alignItems: "start" }}>
        {/* Left Column: Exercises List & AI Generator */}
        <div className="stack" style={{ gap: "1rem" }}>
          {/* AI Generator Box */}
          <div
            className="panel stack"
            style={{
              gap: "0.85rem",
              background: "var(--accent-soft, #f5f5ff)",
              border: "1.5px solid var(--accent, #6366f1)",
            }}
          >
            <div className="row between align-center">
              <span
                style={{
                  fontWeight: 700,
                  fontSize: "0.85rem",
                  color: "var(--accent, #6366f1)",
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                }}
              >
                <WandSparkles size={15} /> GÉNÉRATEUR DE TEST AVEC L&apos;IA
              </span>
              <span className="badge small">Nouveau</span>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
              <div>
                <label className="small muted" style={{ display: "block", fontSize: "0.75rem", marginBottom: 2 }}>
                  Type d&apos;exercice
                </label>
                <VisualSelect
                  value={genType}
                  onChange={(e) => setGenType(e.target.value as any)}
                  style={{
                    width: "100%",
                    padding: "0.35rem 0.5rem",
                    borderRadius: "6px",
                    border: "1px solid var(--border)",
                    fontSize: "0.8rem",
                    background: "var(--surface)",
                  }} aria-label="Choix"
                >
                  <option value="minimal_pair">Paires Minimales</option>
                  <option value="virelangue">Virelangue</option>
                  <option value="liaison">Liaisons</option>
                  <option value="shadowing">Shadowing / Répétition</option>
                </VisualSelect>
              </div>

              <div>
                <label className="small muted" style={{ display: "block", fontSize: "0.75rem", marginBottom: 2 }}>
                  Niveau visé
                </label>
                <VisualSelect
                  value={genLevel}
                  onChange={(e) => setGenLevel(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "0.35rem 0.5rem",
                    borderRadius: "6px",
                    border: "1px solid var(--border)",
                    fontSize: "0.8rem",
                    background: "var(--surface)",
                  }} aria-label="Choix"
                >
                  <option value="A2">A2 - Débutant solide</option>
                  <option value="B1">B1 - Intermédiaire</option>
                  <option value="B2">B2 - Autonome</option>
                  <option value="C1">C1 - Avancé</option>
                </VisualSelect>
              </div>
            </div>

            <div>
              <label className="small muted" style={{ display: "block", fontSize: "0.75rem", marginBottom: 2 }}>
                Son ou phonème cible (ex: [u]/[y], [s]/[z], [ʁ] uvulaire, nasales)
              </label>
              <input
                type="text"
                value={genSound}
                onChange={(e) => setGenSound(e.target.value)}
                placeholder="Ex: [u] vs [y], voyelles nasales..."
                style={{
                  width: "100%",
                  padding: "0.35rem 0.6rem",
                  borderRadius: "6px",
                  border: "1px solid var(--border)",
                  fontSize: "0.8rem",
                }}
              />
            </div>

            <button
              type="button"
              disabled={isGeneratingTest}
              onClick={handleGenerateCustomTest}
              className="button small primary"
              style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
            >
              <Sparkles size={14} className={isGeneratingTest ? "spin" : ""} />
              {isGeneratingTest ? "Génération par l'IA..." : "Générer un nouvel exercice sur mesure"}
            </button>
          </div>

          {/* Exercise List */}
          <div className="panel stack" style={{ gap: "0.75rem", maxHeight: "460px", overflowY: "auto" }}>
            <span className="eyebrow">EXERCICES ({filteredExercises.length})</span>
            <div className="stack" style={{ gap: "0.5rem" }}>
              {filteredExercises.map((ex) => {
                const isSelected = selectedExercise.id === ex.id;
                return (
                  <div
                    key={ex.id}
                    onClick={() => handleSelectExercise(ex)}
                    style={{
                      padding: "0.75rem 0.9rem",
                      borderRadius: "8px",
                      border: `1.5px solid ${isSelected ? "var(--accent, #6366f1)" : "var(--border, #e2e8f0)"}`,
                      background: isSelected ? "var(--accent-soft, #f5f5ff)" : "var(--surface, #fff)",
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <div className="row between align-center" style={{ marginBottom: 4 }}>
                      <span className="badge small">{ex.targetSound}</span>
                      <span className="badge small accent">{ex.difficulty}</span>
                    </div>
                    <span style={{ fontWeight: 600, fontSize: "0.9rem", display: "block" }}>
                      {ex.title}
                    </span>
                    <small className="muted" style={{ fontSize: "0.75rem", display: "block", marginTop: 2 }}>
                      « {ex.frenchText.slice(0, 48)}... »
                    </small>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Practice Studio (Listen -> Repeat -> Word Alignment) */}
        <div className="stack" style={{ gap: "1rem" }}>
          {/* Reference sentence card */}
          <div
            className="panel stack"
            style={{
              gap: "1rem",
              background: "var(--surface, #fff)",
              border: "2px solid var(--border, #e2e8f0)",
            }}
          >
            <div className="row between align-center" style={{ flexWrap: "wrap", gap: "0.5rem" }}>
              <div>
                <span className="badge small accent" style={{ marginRight: 6 }}>
                  {selectedExercise.difficulty}
                </span>
                <span className="eyebrow">ÉCOUTER & RÉPÉTER (SHADOWING)</span>
                <h3 style={{ margin: "4px 0 0 0" }}>{selectedExercise.title}</h3>
              </div>

              <div className="row align-center gap-xs">
                <button
                  type="button"
                  className={`button small ${referenceSpeed === 0.8 ? "active" : "ghost"}`}
                  onClick={() => setReferenceSpeed(0.8)}
                  title="Vitesse ralentie (0.8x)"
                >
                  0.8x
                </button>
                <button
                  type="button"
                  className={`button small ${referenceSpeed === 1.0 ? "active" : "ghost"}`}
                  onClick={() => setReferenceSpeed(1.0)}
                  title="Vitesse normale (1.0x)"
                >
                  1.0x
                </button>
              </div>
            </div>

            {/* Target phrase highlight */}
            <div
              style={{
                padding: "1rem 1.25rem",
                borderRadius: "8px",
                background: "var(--surface-sunken, #f8fafc)",
                border: "1px solid var(--border, #e2e8f0)",
              }}
            >
              <p
                style={{
                  fontSize: "1.25rem",
                  fontWeight: 600,
                  margin: 0,
                  lineHeight: 1.5,
                  color: "var(--text, #1e293b)",
                }}
              >
                « {selectedExercise.frenchText} »
              </p>

              {selectedExercise.ipa && (
                <p
                  style={{
                    fontFamily: "monospace",
                    fontSize: "0.9rem",
                    color: "var(--accent, #6366f1)",
                    margin: "4px 0 0 0",
                  }}
                >
                  {selectedExercise.ipa}
                </p>
              )}

              <p style={{ margin: "6px 0 0 0", fontSize: "0.85rem", color: "var(--text-muted, #64748b)" }}>
                {selectedExercise.englishTranslation}
              </p>
            </div>

            {/* Listen Button */}
            <div className="row align-center gap-sm">
              <button
                type="button"
                onClick={playReference}
                className="button primary"
                style={{ display: "flex", alignItems: "center", gap: 6 }}
              >
                {isPlayingReference ? <VolumeX size={16} /> : <Volume2 size={16} />}
                {isPlayingReference ? "Arrêter la lecture" : "1. Écouter le modèle natif"}
              </button>
              <span className="small muted">Chatterbox Neural RTX 5090</span>
            </div>

            {/* Articulatory advice */}
            <div
              style={{
                padding: "0.75rem 1rem",
                borderRadius: "6px",
                background: "#eff6ff",
                border: "1px solid #bfdbfe",
              }}
            >
              <span
                style={{
                  fontSize: "0.8rem",
                  fontWeight: 600,
                  color: "#1d4ed8",
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                  marginBottom: 2,
                }}
              >
                <Info size={14} /> Astuce d&apos;articulation :
              </span>
              <p style={{ margin: 0, fontSize: "0.8rem", color: "#1e40af", lineHeight: 1.4 }}>
                {selectedExercise.articulatoryTip}
              </p>
            </div>
          </div>

          {/* User Record Box */}
          <div className="panel stack" style={{ gap: "0.85rem" }}>
            <div className="row between align-center">
              <span className="eyebrow" style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <Mic size={15} className="accent" />
                2. ENREGISTREZ VOTRE RÉPÉTITION
              </span>
              <span className="small muted">Répétez la phrase exacte</span>
            </div>

            <VoiceRecorder
              onTranscriptionComplete={handleTranscriptionComplete}
              language="fr-FR"
              maxDurationSec={30}
            />

            {isEvaluating && (
              <div className="row align-center gap-xs small muted">
                <Sparkles size={15} className="spin accent" />
                <span>Analyse de l&apos;alignement mot par mot...</span>
              </div>
            )}

            {errorMessage && <p className="small error">{errorMessage}</p>}
          </div>

          {/* Results & Word-by-word highlight */}
          {result && (
            <div
              className="panel stack"
              style={{
                gap: "1rem",
                border: "2px solid var(--accent, #6366f1)",
                background: "var(--surface, #fff)",
              }}
            >
              <div className="row between align-center" style={{ flexWrap: "wrap", gap: "0.5rem" }}>
                <div>
                  <span className="eyebrow">RÉSULTAT DU TEST DE PRONONCIATION</span>
                  <h3 style={{ margin: "2px 0 0 0" }}>Bilan de précision acoustique</h3>
                </div>

                <div className="row gap-sm align-center">
                  <div
                    style={{
                      padding: "0.4rem 0.8rem",
                      borderRadius: "6px",
                      background: result.score >= 80 ? "#f0fdf4" : result.score >= 60 ? "#fffbeb" : "#fef2f2",
                      border: `1px solid ${result.score >= 80 ? "#16a34a" : result.score >= 60 ? "#eab308" : "#dc2626"}`,
                      textAlign: "center",
                    }}
                  >
                    <span className="small muted" style={{ display: "block", fontSize: "0.7rem" }}>
                      Score Global
                    </span>
                    <b
                      style={{
                        fontSize: "1.25rem",
                        color: result.score >= 80 ? "#16a34a" : result.score >= 60 ? "#ca8a04" : "#dc2626",
                      }}
                    >
                      {result.score}%
                    </b>
                  </div>
                </div>
              </div>

              {/* Word-by-word interactive highlights */}
              <div>
                <span className="small muted" style={{ display: "block", marginBottom: 6, fontWeight: 600 }}>
                  Alignement mot à mot (cliquez sur un mot pour l&apos;isoler) :
                </span>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "0.4rem",
                    padding: "0.85rem",
                    borderRadius: "8px",
                    background: "var(--surface-sunken, #f8fafc)",
                    border: "1px solid var(--border, #e2e8f0)",
                    alignItems: "center",
                  }}
                >
                  {result.alignments.map((al, idx) => {
                    const isCorrect = al.status === "correct";
                    const isApprox = al.status === "approximate";

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => playWord(al.word)}
                        title={`Cliquez pour écouter « ${al.word} » (${al.status}${al.spokenWord ? `, reconnu: "${al.spokenWord}"` : ""})`}
                        style={{
                          padding: "0.3rem 0.6rem",
                          borderRadius: "6px",
                          border: isCorrect
                            ? "1px solid #86efac"
                            : isApprox
                            ? "1px solid #fde047"
                            : "1px solid #fca5a5",
                          background: isCorrect
                            ? "#dcfce7"
                            : isApprox
                            ? "#fef9c3"
                            : "#fee2e2",
                          color: isCorrect
                            ? "#15803d"
                            : isApprox
                            ? "#a16207"
                            : "#b91c1c",
                          fontWeight: 600,
                          fontSize: "0.95rem",
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                        }}
                      >
                        <span>{al.word}</span>
                        {isCorrect && <CheckCircle2 size={12} />}
                        {isApprox && <AlertCircle size={12} />}
                      </button>
                    );
                  })}
                </div>

                <div className="row gap-md small muted" style={{ marginTop: 6, fontSize: "0.75rem" }}>
                  <span className="row align-center gap-xs">
                    <i style={{ width: 10, height: 10, borderRadius: 2, background: "#dcfce7", display: "inline-block" }} /> Correct ({result.wordsCorrect})
                  </span>
                  <span className="row align-center gap-xs">
                    <i style={{ width: 10, height: 10, borderRadius: 2, background: "#fef9c3", display: "inline-block" }} /> Approximatif ({result.wordsApproximate})
                  </span>
                  <span className="row align-center gap-xs">
                    <i style={{ width: 10, height: 10, borderRadius: 2, background: "#fee2e2", display: "inline-block" }} /> Manqué / Incompris ({result.wordsTotal - result.wordsCorrect - result.wordsApproximate})
                  </span>
                </div>
              </div>

              {/* Feedback text */}
              <div
                style={{
                  padding: "0.75rem 1rem",
                  borderRadius: "6px",
                  background: "var(--surface-sunken, #f8fafc)",
                  border: "1px solid var(--border, #e2e8f0)",
                }}
              >
                <p style={{ margin: 0, fontSize: "0.85rem", lineHeight: 1.4 }}>
                  {result.feedback}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  ));
}
