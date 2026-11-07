"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";


import VisualSelect from "@/components/ui/VisualSelect";
import PremiumVoiceSettings from "@/components/settings/PremiumVoiceSettings";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AVAILABLE_VOICES,
  AVAILABLE_ASR_MODELS,
  AudioEngine,
  AudioSettings,
  AsrSettings,
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_ASR_SETTINGS,
  SPEED_OPTIONS,
  getAudioSettings,
  getAsrSettings,
  subscribeAudioSettings,
  subscribeAsrSettings,
  playFrenchAudio,
  saveAudioSettings,
  saveAsrSettings,
  VoiceOption,
} from "@/lib/audioSettings";
import {
  Volume2,
  Headphones,
  Mic,
  Sparkles,
  Zap,
  Cloud,
  RotateCcw,
  CheckCircle2,
  Gauge,
  Sliders,
  Play,
  Square,
  HardDrive,
  Trash2,
  RefreshCw,
  Radio,
  Globe,
  Eye,
} from "lucide-react";
import VoiceRecorder from "@/components/speaking/VoiceRecorder";

interface CacheStatsState {
  totalBytes: number;
  totalFiles: number;
  vocabBytes: number;
  vocabFiles: number;
  dynamicBytes: number;
  dynamicFiles: number;
  quotaBytes: number;
  quotaPercent: number;
  byEngine: Record<string, { bytes: number; files: number }>;
}

const SAMPLE_TEST_PHRASES = [
  {
    labelFr: "Présentation TCF/TEF",
    labelEn: "TCF/TEF Overview",
    text: "Bonjour ! Bienvenue sur FrenchPrep. Je vous accompagne dans votre préparation aux épreuves du TCF et du TEF Canada.",
  },
  {
    labelFr: "Connecteurs & Articulation",
    labelEn: "Connectors & Flow",
    text: "Pour réussir l'épreuve d'expression orale, il est primordial d'articuler avec soin et d'employer des connecteurs logiques variés.",
  },
  {
    labelFr: "Conversation Vivante",
    labelEn: "Natural Conversation",
    text: "C'est une excellente idée ! Prenez le temps de bien respirer entre chaque phrase pour soigner votre intonation naturelle.",
  },
  {
    labelFr: "Niveau C1 (Argumentation)",
    labelEn: "Advanced C1 Speech",
    text: "Bien que cette problématique suscite de vives controverses, il conviendrait d'analyser ses retombées socio-économiques avec recul.",
  },
];

const SPEED_LABELS: Record<number, { fr: string; en: string }> = {
  0.75: { fr: "Lent (Débutant)", en: "Slow (Beginner)" },
  0.85: { fr: "Modéré (Compréhension)", en: "Moderate (Listening)" },
  1.0: { fr: "Normal (Natif)", en: "Normal (Native)" },
  1.15: { fr: "Rapide (Fluide)", en: "Fast (Fluent)" },
  1.25: { fr: "Avancé (TCF / DALF)", en: "Advanced (TCF / DALF)" },
};

export default function AudioSettingsPanel() {
  const [uiLang, setUiLang] = useState<"fr" | "en">("fr");
  const [subTab, setSubTab] = useState<"vocal" | "speaking" | "cache">("vocal");

  // TTS Settings
  const [ttsSettings, setTtsSettings] = useState<AudioSettings>(() => getAudioSettings());
  const [isPlaying, setIsPlaying] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [testText, setTestText] = useState(SAMPLE_TEST_PHRASES[0].text);

  // ASR Settings
  const [asrSettings, setAsrSettings] = useState<AsrSettings>(() => getAsrSettings());
  const [asrTestTranscript, setAsrTestTranscript] = useState<string | null>(null);

  // Cache stats
  const [cacheStats, setCacheStats] = useState<CacheStatsState | null>(null);
  const [isPruning, setIsPruning] = useState(false);
  const [pruneMsg, setPruneMsg] = useState<string | null>(null);

  const [saveToast, setSaveToast] = useState(false);

  useEffect(() => {
    // 1. Initial settings sync from localStorage
    setTtsSettings(getAudioSettings());
    setAsrSettings(getAsrSettings());
    fetchCacheStats();

    // 2. Restore active sub-tab if previously saved
    if (typeof window !== "undefined") {
      const savedSubTab = localStorage.getItem("frenchprep_audio_subtab") as
        | "vocal"
        | "speaking"
        | "cache"
        | null;
      if (savedSubTab && ["vocal", "speaking", "cache"].includes(savedSubTab)) {
        setSubTab(savedSubTab);
      }

      // 3. Language preference
      const savedLang = localStorage.getItem("frenchprep:settings-language") === "en" ? "en" : "fr";
      setUiLang(savedLang);
    }

    const handleLangChange = (e: Event) => {
      const customEvt = e as CustomEvent<string>;
      if (customEvt.detail === "en" || customEvt.detail === "fr") {
        setUiLang(customEvt.detail);
      }
    };
    window.addEventListener("frenchprep:settings-language", handleLangChange);

    // 4. Subscribe to external audio & ASR settings updates
    const unsubTts = subscribeAudioSettings((updated) => setTtsSettings(updated));
    const unsubAsr = subscribeAsrSettings((updated) => setAsrSettings(updated));

    return () => {
      window.removeEventListener("frenchprep:settings-language", handleLangChange);
      unsubTts();
      unsubAsr();
    };
  }, []);

  const handleSubTabChange = (tab: "vocal" | "speaking" | "cache") => {
    setSubTab(tab);
    if (typeof window !== "undefined") {
      localStorage.setItem("frenchprep_audio_subtab", tab);
    }
  };

  const isEn = uiLang === "en";
  const t = (frText: string, enText: string) => (isEn ? enText : frText);

  const triggerToast = () => {
    setSaveToast(true);
    setTimeout(() => setSaveToast(false), 2000);
  };

  const fetchCacheStats = async () => {
    try {
      const res = await fetch("/api/audio/cache");
      if (res.ok) {
        const data = await res.json();
        if (data.stats) setCacheStats(data.stats);
      }
    } catch {
      // ignore
    }
  };

  const handlePrune = async (action: "clear_dynamic" | "clear_inactive_engines" | "purge_all") => {
    setIsPruning(true);
    setPruneMsg(null);
    try {
      const res = await fetch("/api/audio/cache", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, activeEngine: ttsSettings.engine }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.stats) setCacheStats(data.stats);
        const mb = (data.result.freedBytes / (1024 * 1024)).toFixed(1);
        setPruneMsg(
          isEn
            ? `Cleaned: ${mb} MB freed (${data.result.removed} files).`
            : `Nettoyé : ${mb} Mo libérés (${data.result.removed} fichiers).`
        );
        setTimeout(() => setPruneMsg(null), 3500);
      }
    } catch {
      setPruneMsg(isEn ? "Error during cleanup." : "Erreur lors du nettoyage.");
    } finally {
      setIsPruning(false);
    }
  };

  // TTS updates
  const updateTtsSetting = <K extends keyof AudioSettings>(key: K, value: AudioSettings[K]) => {
    const updated = saveAudioSettings({ [key]: value });
    setTtsSettings(updated);
    triggerToast();
  };

  // ASR updates
  const updateAsrSetting = <K extends keyof AsrSettings>(key: K, value: AsrSettings[K]) => {
    const updated = saveAsrSettings({ [key]: value });
    setAsrSettings(updated);
    triggerToast();
  };

  const handleAsrModelSelect = (modelId: string) => {
    const found = AVAILABLE_ASR_MODELS.find((m) => m.id === modelId);
    if (found) {
      const updated = saveAsrSettings({
        model: found.id,
        engine: found.engine,
      });
      setAsrSettings(updated);
      triggerToast();
    }
  };

  const testVoice = async () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }

    setPreviewError(null);
    setIsPlaying(true);

    const testPhrase =
      testText.trim() ||
      (ttsSettings.voice.includes("turbo-en")
        ? "Hello! This is Chatterbox Turbo with emotional tags [laugh], ready for live conversational practice!"
        : "Bonjour ! Je suis votre voix pour l'apprentissage du vocabulaire et la préparation aux examens TCF et TEF Canada.");

    try {
      await playFrenchAudio(testPhrase, {
        source: { title: "Essai de la voix" },
        customSettings: ttsSettings,
        onStart: () => setIsPlaying(true),
        onEnded: () => {
          setIsPlaying(false);
          fetchCacheStats();
        },
        onError: (err) => {
          setIsPlaying(false);
          const detail = err instanceof Error ? err.message : "";
          setPreviewError(
            ttsSettings.engine.startsWith("qwen-") && detail
              ? `${isEn ? "Qwen TTS error" : "Erreur Qwen TTS"} : ${detail}`
              : isEn
                ? "Unable to play audio. Please verify your local audio server connection."
                : "Impossible de lire l'extrait audio. Vérifiez la connexion locale."
          );
        },
      });
    } catch (err) {
      setIsPlaying(false);
      if (ttsSettings.engine.startsWith("qwen-") && err instanceof Error) {
        setPreviewError(`${isEn ? "Qwen TTS error" : "Erreur Qwen TTS"} : ${err.message}`);
      }
    }
  };

  const engineVoices = AVAILABLE_VOICES.filter((v) => v.engine === ttsSettings.engine);
  const formatMB = (bytes: number) => (bytes / (1024 * 1024)).toFixed(1);

  const getVoiceDesc = (voice: VoiceOption) => {
    if (!isEn) return voice.description;
    if (voice.id === "chatterbox-fr-celine") {
      return "500M SOTA Neural model • Expressive prosody, zero-shot voice cloning (RTX 5090)";
    }
    if (voice.id === "chatterbox-fr-antoine") {
      return "500M SOTA Neural model • Deep male voice, native Parisian cadence (RTX 5090)";
    }
    if (voice.id === "chatterbox-turbo-en") {
      return "350M 1-Step Distilled Turbo • Fast conversational English with emotion tags [laugh]";
    }
    if (voice.id.startsWith("qwen-")) {
      return "Local French voice cloning. Model weights download on first use.";
    }
    if (voice.id === "kokoro-fr-af_bella") {
      return "82M SOTA Ultra-compact • Studio audio quality with instant latency";
    }
    if (voice.id === "fr_FR-siwis-medium") {
      return "Standard natural French voice, clear articulation and balanced tone";
    }
    if (voice.id === "fr_FR-upmc-pierre-medium") {
      return "Clear Parisian male voice, excellent for listening comprehension";
    }
    if (voice.id === "fr-FR-DeniseNeural") {
      return "Journalistic and formal tone, ideal for B2/C1 exam practice";
    }
    if (voice.id === "fr-FR-HenriNeural") {
      return "Calm and steady tone, perfect for listening comprehension";
    }
    if (voice.id === "google-fr") {
      return "Google's standard online French voice";
    }
    return voice.description;
  };

  const getAsrDesc = (modelId: string, defaultDesc: string) => {
    if (!isEn) return defaultDesc;
    if (modelId.includes("nemotron")) {
      return "FastConformer streaming SOTA • Native French punctuation & contractions (RTX 5090)";
    }
    if (modelId.includes("whisper-large")) {
      return "Encoder-Decoder SOTA • High robustness against accents and background noise";
    }
    if (modelId.includes("whisper-base")) {
      return "Ultra-compact 74M model • Minimal GPU VRAM usage";
    }
    if (modelId.includes("browser")) {
      return "Browser native Web Speech API (Chrome / Edge) • 0 MB VRAM required";
    }
    return defaultDesc;
  };

  return formatQuotedNodes((
    <div className="panel stack audio-settings-panel" style={{ gap: "1.75rem" }}>
      {/* Header */}
      <div className="row between align-center audio-settings-heading" style={{ flexWrap: "wrap", gap: "0.75rem" }}>
        <div>
          <span className="eyebrow">{t("MODULE AUDIO & VOIX AVANCÉ", "ADVANCED AUDIO & VOICE MODULE")}</span>
          <h2>
            <Volume2 size={24} className="accent" />
            {t("Paramètres Audio, Voix & Reconnaissance", "Audio, Voice & Speech Recognition Settings")}
          </h2>
          <p className="muted small">
            {t(
              "Configurez distinctement la Synthèse Vocale (la voix qui vous parle) et la Reconnaissance Vocale (le modèle qui écoute votre français).",
              "Separately configure Text-to-Speech (the AI voice that speaks to you) and Speech Recognition (the model that listens to your French)."
            )}
          </p>
        </div>

        <div className="row gap-sm align-center">
          {saveToast && (
            <span
              className="badge"
              style={{ background: "var(--success-soft, #f4f4f4)", color: "var(--success, #606060)" }}
            >
              <CheckCircle2 size={13} style={{ marginRight: 4 }} />
              {t("Enregistré", "Saved")}
            </span>
          )}

          <button
            type="button"
            onClick={() => {
              setTtsSettings(saveAudioSettings(DEFAULT_AUDIO_SETTINGS));
              setAsrSettings(saveAsrSettings(DEFAULT_ASR_SETTINGS));
              triggerToast();
            }}
            className="button small ghost muted"
            title={t("Rétablir les réglages d'usine", "Reset to factory defaults")}
          >
            <RotateCcw size={14} />
            {t("Par défaut", "Defaults")}
          </button>
        </div>
      </div>

      <Link href="/settings/audio-lab" className="button" style={{ alignSelf: "flex-start" }}>
        <Headphones size={18} />{t("Atelier de comparaison des voix", "Voice comparison lab")}
      </Link>
      <PremiumVoiceSettings />
      {/* Sub-navigation Pills (Vocal vs Speaking vs Cache) */}
      <div className="audio-settings-subnav" role="tablist">
        <button
          type="button"
          onClick={() => handleSubTabChange("vocal")}
          className={`button small ${subTab === "vocal" ? "primary" : "ghost"}`}
          style={{ flex: "1 1 auto", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
        >
          <Volume2 size={15} />
          <span>{t("1. Synthèse Vocale (Vocal / TTS)", "1. Text-to-Speech (Vocal / TTS)")}</span>
        </button>

        <button
          type="button"
          onClick={() => handleSubTabChange("speaking")}
          className={`button small ${subTab === "speaking" ? "primary" : "ghost"}`}
          style={{ flex: "1 1 auto", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
        >
          <Mic size={15} />
          <span>{t("2. Reconnaissance Vocale (Speaking / ASR)", "2. Speech Recognition (Speaking / ASR)")}</span>
        </button>

        <button
          type="button"
          onClick={() => handleSubTabChange("cache")}
          className={`button small ${subTab === "cache" ? "primary" : "ghost"}`}
          style={{ flex: "1 1 auto", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
        >
          <HardDrive size={15} />
          <span>{t("3. Cache & Stockage Audio", "3. Audio Cache & Storage")}</span>
        </button>
      </div>

      {/* ========================================== */}
      {/* 🔊 TAB 1: SYNTHÈSE VOCALE (VOCAL / TTS)   */}
      {/* ========================================== */}
      {subTab === "vocal" && (
        <div className="stack" style={{ gap: "1.75rem" }}>
          {/* Moteur TTS */}
          <section className="stack" style={{ gap: "0.75rem" }}>
            <div className="row between align-center">
              <label className="small muted bold" style={{ textTransform: "uppercase", letterSpacing: "0.05em" }}>
                {t("Moteur de Synthèse (Écoute & Prononciation)", "Voice Synthesis Engine (Listening & Pronunciation)")}
              </label>
              <span className="small muted">
                {t("La voix qui lit vos textes et le vocabulaire", "The AI voice that speaks lesson text and vocabulary")}
              </span>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                gap: "0.85rem",
              }}
            >
              {/* Chatterbox Neural */}
              <div
                onClick={() => updateTtsSetting("engine", "chatterbox")}
                style={{
                  padding: "1rem",
                  borderRadius: "8px",
                  border: `2px solid ${
                    ttsSettings.engine === "chatterbox" ? "var(--accent, #6366f1)" : "var(--border, #e2e8f0)"
                  }`,
                  background:
                    ttsSettings.engine === "chatterbox" ? "var(--accent-soft, #f5f5ff)" : "var(--surface, #fff)",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                }}
              >
                <div className="row between align-center" style={{ marginBottom: "0.5rem" }}>
                  <span style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                    <Sparkles size={16} className="accent" />
                    Chatterbox AI SOTA
                  </span>
                  <span className="badge small" style={{ background: "#fdf2f8", color: "#db2777" }}>
                    RTX 5090 SOTA
                  </span>
                </div>
                <p className="small muted" style={{ margin: 0, lineHeight: 1.4 }}>
                  {t(
                    "Modèle 500M multilingue (FR/EN) et Turbo 350M. Prosodie humaine vivante, clonage zéro-shot et réglages CFG.",
                    "500M Multilingual (FR/EN) & Turbo 350M model. Lifelike human prosody, zero-shot cloning, and CFG tuning."
                  )}
                </p>
              </div>

              {/* Qwen3-TTS 0.6B */}
              <div
                onClick={() => updateTtsSetting("engine", "qwen-0.6b")}
                style={{
                  padding: "1rem", borderRadius: "8px",
                  border: `2px solid ${ttsSettings.engine === "qwen-0.6b" ? "var(--accent, #6366f1)" : "var(--border, #e2e8f0)"}`,
                  background: ttsSettings.engine === "qwen-0.6b" ? "var(--accent-soft, #f5f5ff)" : "var(--surface, #fff)",
                  cursor: "pointer", transition: "all 0.15s ease",
                }}
              >
                <div className="row between align-center" style={{ marginBottom: "0.5rem" }}>
                  <span style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}><Sparkles size={16} className="accent" />Qwen3-TTS 0.6B</span>
                  <span className="badge small">{t("Local", "Local")}</span>
                </div>
                <p className="small muted" style={{ margin: 0, lineHeight: 1.4 }}>
                  {t("Version légère, clonage d'une voix française de référence. Téléchargement au premier usage.", "Lightweight version with a French reference voice. Downloads on first use.")}
                </p>
              </div>

              {/* Qwen3-TTS 1.7B */}
              <div
                onClick={() => updateTtsSetting("engine", "qwen-1.7b")}
                style={{
                  padding: "1rem", borderRadius: "8px",
                  border: `2px solid ${ttsSettings.engine === "qwen-1.7b" ? "var(--accent, #6366f1)" : "var(--border, #e2e8f0)"}`,
                  background: ttsSettings.engine === "qwen-1.7b" ? "var(--accent-soft, #f5f5ff)" : "var(--surface, #fff)",
                  cursor: "pointer", transition: "all 0.15s ease",
                }}
              >
                <div className="row between align-center" style={{ marginBottom: "0.5rem" }}>
                  <span style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}><Sparkles size={16} className="accent" />Qwen3-TTS 1.7B</span>
                  <span className="badge small accent">{t("Haute qualité", "High quality")}</span>
                </div>
                <p className="small muted" style={{ margin: 0, lineHeight: 1.4 }}>
                  {t("Version plus riche, clonage de la même voix française. Téléchargement au premier usage.", "Higher-capacity version using the same French voice. Downloads on first use.")}
                </p>
              </div>

              {/* Kokoro-82M */}
              <div
                onClick={() => updateTtsSetting("engine", "kokoro")}
                style={{
                  padding: "1rem",
                  borderRadius: "8px",
                  border: `2px solid ${
                    ttsSettings.engine === "kokoro" ? "var(--accent, #6366f1)" : "var(--border, #e2e8f0)"
                  }`,
                  background:
                    ttsSettings.engine === "kokoro" ? "var(--accent-soft, #f5f5ff)" : "var(--surface, #fff)",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                }}
              >
                <div className="row between align-center" style={{ marginBottom: "0.5rem" }}>
                  <span style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                    <Sparkles size={16} className="accent" />
                    Kokoro-82M Neural
                  </span>
                  <span className="badge small accent">{t("Recommandé", "Recommended")}</span>
                </div>
                <p className="small muted" style={{ margin: 0, lineHeight: 1.4 }}>
                  {t(
                    "Qualité humaine ultra-naturelle avec respiration et intonation française. Léger et rapide.",
                    "Ultra-natural human audio quality with French pacing and natural breaths. Fast and lightweight."
                  )}
                </p>
              </div>

              {/* Piper Local */}
              <div
                onClick={() => updateTtsSetting("engine", "piper")}
                style={{
                  padding: "1rem",
                  borderRadius: "8px",
                  border: `2px solid ${
                    ttsSettings.engine === "piper" ? "var(--accent, #6366f1)" : "var(--border, #e2e8f0)"
                  }`,
                  background:
                    ttsSettings.engine === "piper" ? "var(--accent-soft, #f5f5ff)" : "var(--surface, #fff)",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                }}
              >
                <div className="row between align-center" style={{ marginBottom: "0.5rem" }}>
                  <span style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                    <Zap size={16} style={{ color: "#d97706" }} />
                    Piper Neural Local
                  </span>
                  <span className="badge small">100% Offline</span>
                </div>
                <p className="small muted" style={{ margin: 0, lineHeight: 1.4 }}>
                  {t(
                    "Moteur ONNX optimisé. Ultra-rapide, articulation pédagogique claire pour le vocabulaire.",
                    "Optimized local ONNX engine. Ultra-fast with crisp pedagogical articulation for vocabulary."
                  )}
                </p>
              </div>

              {/* Edge Studio Cloud */}
              <div
                onClick={() => updateTtsSetting("engine", "edge")}
                style={{
                  padding: "1rem",
                  borderRadius: "8px",
                  border: `2px solid ${
                    ttsSettings.engine === "edge" ? "var(--accent, #6366f1)" : "var(--border, #e2e8f0)"
                  }`,
                  background: ttsSettings.engine === "edge" ? "var(--accent-soft, #f5f5ff)" : "var(--surface, #fff)",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                }}
              >
                <div className="row between align-center" style={{ marginBottom: "0.5rem" }}>
                  <span style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                    <Cloud size={16} style={{ color: "#2563eb" }} />
                    Microsoft Studio Neural
                  </span>
                  <span className="badge small">Studio Cloud</span>
                </div>
                <p className="small muted" style={{ margin: 0, lineHeight: 1.4 }}>
                  {t(
                    "Voix de studio de très haute fidélité (Vivienne, Rémy). Idéal pour les longues écoutes.",
                    "High-fidelity cloud studio voices (Vivienne, Rémy). Perfect for extended listening sessions."
                  )}
                </p>
              </div>

              {/* Google Web TTS */}
              <div
                onClick={() => updateTtsSetting("engine", "google")}
                style={{
                  padding: "1rem",
                  borderRadius: "8px",
                  border: `2px solid ${
                    ttsSettings.engine === "google" ? "var(--accent, #6366f1)" : "var(--border, #e2e8f0)"
                  }`,
                  background: ttsSettings.engine === "google" ? "var(--accent-soft, #f5f5ff)" : "var(--surface, #fff)",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                }}
              >
                <div className="row between align-center" style={{ marginBottom: "0.5rem" }}>
                  <span style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                    <Globe size={16} style={{ color: "#2563eb" }} />
                    Google TTS
                  </span>
                  <span className="badge small">{t("En ligne", "Online")}</span>
                </div>
                <p className="small muted" style={{ margin: 0, lineHeight: 1.4 }}>
                  {t(
                    "Synthèse vocale Google accessible en ligne. Peut aussi prendre le relais si un autre moteur échoue.",
                    "Google’s lightweight online speech synthesis. It can also take over if another engine fails."
                  )}
                </p>
              </div>
            </div>
          </section>

          {/* Choix de la voix */}
          <section className="stack" style={{ gap: "0.75rem" }}>
            <label className="small muted bold" style={{ textTransform: "uppercase", letterSpacing: "0.05em" }}>
              {t("Voix Active", "Active Voice")} ({ttsSettings.engine.toUpperCase()})
            </label>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                gap: "0.75rem",
              }}
            >
              {engineVoices.map((voice) => {
                const isSelected = ttsSettings.voice === voice.id;
                return (
                  <div
                    key={voice.id}
                    onClick={() => updateTtsSetting("voice", voice.id)}
                    style={{
                      padding: "0.85rem 1rem",
                      borderRadius: "8px",
                      border: `1.5px solid ${
                        isSelected ? "var(--accent, #6366f1)" : "var(--border, #e2e8f0)"
                      }`,
                      background: isSelected ? "var(--accent-soft, #f5f5ff)" : "var(--surface, #fff)",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "0.75rem",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <div
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: "50%",
                        border: `2px solid ${isSelected ? "var(--accent, #6366f1)" : "#cbd5e1"}`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        marginTop: 2,
                        flexShrink: 0,
                      }}
                    >
                      {isSelected && (
                        <div
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: "50%",
                            background: "var(--accent, #6366f1)",
                          }}
                        />
                      )}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div className="row between align-center">
                        <span style={{ fontWeight: 600 }}>{voice.name}</span>
                        <div className="row gap-xs">
                          {voice.recommended && (
                            <span className="badge small accent">{t("Recommandé", "Top pick")}</span>
                          )}
                          <span className="badge small">{voice.accent}</span>
                        </div>
                      </div>
                      <p className="small muted" style={{ margin: "2px 0 0 0", fontSize: "0.8rem", lineHeight: 1.3 }}>
                        {getVoiceDesc(voice)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Réglages fins Chatterbox */}
          {ttsSettings.engine === "chatterbox" && (
            <section
              className="stack"
              style={{
                gap: "1rem",
                padding: "1rem",
                borderRadius: "8px",
                background: "var(--surface-sunken, #f8fafc)",
                border: "1px solid var(--border, #e2e8f0)",
              }}
            >
              <div className="row between align-center">
                <span style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                  <Sliders size={16} className="accent" />
                  {t("Réglages Fins Chatterbox (Prosodie & Émotion)", "Chatterbox Fine-Tuning (Prosody & Emotion)")}
                </span>
                <span className="badge small">Neural Conditioning</span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                <div>
                  <div className="row between small muted" style={{ marginBottom: 4 }}>
                    <span>{t("Exagération Émotionnelle", "Emotional Exaggeration")}</span>
                    <b>{(ttsSettings.exaggeration ?? 0.5).toFixed(2)}</b>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="1.0"
                    step="0.05"
                    value={ttsSettings.exaggeration ?? 0.5}
                    onChange={(e) => updateTtsSetting("exaggeration", parseFloat(e.target.value))}
                    style={{ width: "100%", accentColor: "var(--accent, #6366f1)" }}
                  />
                  <span className="small muted" style={{ fontSize: "0.7rem" }}>
                    {t("Plus élevé = ton plus dramatique et expressif", "Higher = more dramatic and expressive tone")}
                  </span>
                </div>

                <div>
                  <div className="row between small muted" style={{ marginBottom: 4 }}>
                    <span>{t("Poids CFG (Classifier-Free Guidance)", "CFG Weight (Classifier-Free Guidance)")}</span>
                    <b>{(ttsSettings.cfgWeight ?? 0.5).toFixed(2)}</b>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="1.0"
                    step="0.05"
                    value={ttsSettings.cfgWeight ?? 0.5}
                    onChange={(e) => updateTtsSetting("cfgWeight", parseFloat(e.target.value))}
                    style={{ width: "100%", accentColor: "var(--accent, #6366f1)" }}
                  />
                  <span className="small muted" style={{ fontSize: "0.7rem" }}>
                    {t(
                      "Plus bas (0.3) = rythme plus posé sans accent résiduel",
                      "Lower (0.3) = calmer rhythm with less residual accent"
                    )}
                  </span>
                </div>
              </div>
            </section>
          )}

          {/* Vitesse & Preview */}
          <section className="stack" style={{ gap: "0.75rem" }}>
            <div className="row between align-center">
              <label className="small muted bold" style={{ textTransform: "uppercase", letterSpacing: "0.05em" }}>
                {t("Vitesse de lecture", "Playback Speed")}
              </label>
              <span className="badge" style={{ fontWeight: 600 }}>
                <Gauge size={13} style={{ marginRight: 4 }} />
                {ttsSettings.speed.toFixed(2)}x
              </span>
            </div>

            <div className="row gap-sm" style={{ flexWrap: "wrap" }}>
              {SPEED_OPTIONS.map((opt) => {
                const isActive = Math.abs(ttsSettings.speed - opt.value) < 0.01;
                const speedInfo = SPEED_LABELS[opt.value] || { fr: opt.description, en: opt.description };
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateTtsSetting("speed", opt.value)}
                    className={`button small ${isActive ? "primary" : "ghost"}`}
                    style={{ flex: "1 1 auto", minWidth: 90 }}
                  >
                    <b>{opt.label}</b>
                    <span style={{ opacity: 0.75, fontSize: "0.75rem", marginLeft: 4 }}>
                      {isEn ? speedInfo.en.split(" ")[0] : speedInfo.fr.split(" ")[0]}
                    </span>
                  </button>
                );
              })}
            </div>

            <input
              type="range"
              min="0.65"
              max="1.5"
              step="0.05"
              value={ttsSettings.speed}
              onChange={(e) => updateTtsSetting("speed", parseFloat(e.target.value))}
              style={{ width: "100%", accentColor: "var(--accent, #6366f1)" }}
            />
          </section>

          {/* Test & Exemple Texte-vers-Audio (TTS Studio) */}
          <section
            className="stack"
            style={{
              padding: "1.25rem",
              borderRadius: "8px",
              background: "var(--surface-sunken, #f8fafc)",
              border: "1px solid var(--border, #e2e8f0)",
              gap: "1rem",
            }}
          >
            <div className="row space-between align-center" style={{ flexWrap: "wrap", gap: "0.5rem" }}>
              <div>
                <span className="eyebrow">
                  {t("TEST EN DIRECT & EXEMPLE TEXTE-VERS-AUDIO", "LIVE TEST & TEXT-TO-SPEECH STUDIO")}
                </span>
                <h4 style={{ margin: "2px 0 0 0", display: "flex", alignItems: "center", gap: 6 }}>
                  <Volume2 size={16} className="accent" />
                  {t("Testez la voix avec votre propre texte", "Test the voice with your own text")}
                </h4>
              </div>
              <span className="badge small">
                {AVAILABLE_VOICES.find((v) => v.id === ttsSettings.voice)?.name || ttsSettings.voice} • {ttsSettings.speed.toFixed(2)}x
              </span>
            </div>

            {/* Quick Sample Presets */}
            <div className="stack" style={{ gap: "0.4rem" }}>
              <span className="small muted" style={{ fontSize: "0.75rem", fontWeight: 600, textTransform: "uppercase" }}>
                {t("Exemples de phrases à tester :", "Sample phrases to test:")}
              </span>
              <div className="row gap-xs" style={{ flexWrap: "wrap" }}>
                {SAMPLE_TEST_PHRASES.map((sample, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setTestText(sample.text)}
                    className="button small ghost"
                    style={{ fontSize: "0.75rem", padding: "4px 10px", borderRadius: 6 }}
                  >
                    💬 {isEn ? sample.labelEn : sample.labelFr}
                  </button>
                ))}
              </div>
            </div>

            {/* Textarea for custom input */}
            <div className="stack" style={{ gap: "0.4rem" }}>
              <div className="row space-between small muted">
                <span>{t("Texte français à prononcer :", "French text to pronounce:")}</span>
                <span>{testText.length} {t("caractères", "characters")}</span>
              </div>
              <textarea
                value={testText}
                onChange={(e) => setTestText(e.target.value)}
                rows={3}
                placeholder={t(
                  "Écrivez ou collez n'importe quel texte en français pour tester la voix...",
                  "Type or paste any text in French to test the voice..."
                )}
                style={{
                  width: "100%",
                  padding: "0.75rem 0.85rem",
                  borderRadius: "6px",
                  border: "1px solid var(--border, #cbd5e1)",
                  fontSize: "0.9rem",
                  lineHeight: 1.45,
                  resize: "vertical",
                  fontFamily: "inherit",
                  background: "var(--surface, #ffffff)",
                }}
              />
            </div>

            {/* Play Button & Status */}
            <div className="row space-between align-center" style={{ flexWrap: "wrap", gap: "0.75rem" }}>
              <p className="small muted" style={{ margin: 0, maxWidth: "60%" }}>
                {t(
                  `Synthétisé via le moteur ${ttsSettings.engine.toUpperCase()} (${ttsSettings.voice}) et mis en cache automatiquement.`,
                  `Synthesized using the ${ttsSettings.engine.toUpperCase()} engine (${ttsSettings.voice}) with automatic caching.`
                )}
              </p>

              <button
                type="button"
                onClick={testVoice}
                disabled={!testText.trim()}
                className={`button ${isPlaying ? "danger" : "primary"}`}
                style={{ display: "flex", alignItems: "center", gap: "0.5rem", minWidth: 180 }}
              >
                {isPlaying ? (
                  <>
                    <Square size={16} fill="currentColor" />
                    {t("Arrêter la lecture", "Stop playback")}
                  </>
                ) : (
                  <>
                    <Play size={16} fill="currentColor" />
                    {t("Écouter ce texte →", "Listen to this text →")}
                  </>
                )}
              </button>
            </div>

            {previewError && (
              <span className="small danger" style={{ marginTop: 2 }}>
                ⚠️ {previewError}
              </span>
            )}
          </section>

          {/* Options d'Affichage & Barre Flottante */}
          <section
            className="stack"
            style={{
              gap: "0.85rem",
              padding: "1rem",
              borderRadius: "8px",
              background: "var(--surface-sunken, #f8fafc)",
              border: "1px solid var(--border, #e2e8f0)",
            }}
          >
            <div className="row space-between align-center">
              <span style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                <Eye size={16} className="accent" />
                {t("Barre de Contrôle Flottante & Badge Modèle", "Floating Control Bar & Model Badge")}
              </span>
              <span className="badge small">{t("Interface", "UI Setting")}</span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0.5rem 0",
                borderBottom: "1px solid var(--border, #e2e8f0)",
              }}
            >
              <div>
                <span style={{ fontWeight: 500, fontSize: "0.9rem", display: "block" }}>
                  {t("Afficher le bouton flottant au bas de l'écran", "Show floating button at the bottom of the screen")}
                </span>
                <span className="small muted">
                  {t(
                    "Affiche la barre de statut pour arrêter l'audio ou suivre la lecture en direct",
                    "Displays status pill to stop playback or monitor audio state in real-time"
                  )}
                </span>
              </div>
              <input
                type="checkbox"
                checked={ttsSettings.showFloatingStatus !== false}
                onChange={(e) => updateTtsSetting("showFloatingStatus", e.target.checked)}
                style={{ width: 18, height: 18, accentColor: "var(--accent, #6366f1)" }}
              />
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0.5rem 0",
              }}
            >
              <div>
                <span style={{ fontWeight: 500, fontSize: "0.9rem", display: "block" }}>
                  {t("Afficher le nom du modèle IA sur le bouton flottant", "Show active AI model name on floating button")}
                </span>
                <span className="small muted">
                  {t(
                    "Affiche le badge du modèle actif (ex. Chatterbox Céline, Piper Siwis)",
                    "Displays badge of the active model (e.g. Chatterbox Céline, Piper Siwis)"
                  )}
                </span>
              </div>
              <input
                type="checkbox"
                checked={ttsSettings.showModelBadge !== false}
                onChange={(e) => updateTtsSetting("showModelBadge", e.target.checked)}
                style={{ width: 18, height: 18, accentColor: "var(--accent, #6366f1)" }}
              />
            </div>
          </section>
        </div>
      )}

      {/* ========================================== */}
      {/* 🎙️ TAB 2: RECONNAISSANCE VOCALE (ASR / STT)*/}
      {/* ========================================== */}
      {subTab === "speaking" && (
        <div className="stack" style={{ gap: "1.75rem" }}>
          {/* ASR Model Selector */}
          <section className="stack" style={{ gap: "0.75rem" }}>
            <div className="row between align-center">
              <label className="small muted bold" style={{ textTransform: "uppercase", letterSpacing: "0.05em" }}>
                {t("Modèle de Reconnaissance Vocale (Speech-to-Text)", "Speech Recognition Model (Speech-to-Text)")}
              </label>
              <span className="small muted">
                {t("Le modèle IA qui transcrit vos réponses orales", "The AI model that transcribes your spoken answers")}
              </span>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
                gap: "0.85rem",
              }}
            >
              {AVAILABLE_ASR_MODELS.map((model) => {
                const isSelected = asrSettings.model === model.id;
                return (
                  <div
                    key={model.id}
                    onClick={() => handleAsrModelSelect(model.id)}
                    style={{
                      padding: "1rem",
                      borderRadius: "8px",
                      border: `2px solid ${
                        isSelected ? "var(--accent, #6366f1)" : "var(--border, #e2e8f0)"
                      }`,
                      background: isSelected ? "var(--accent-soft, #f5f5ff)" : "var(--surface, #fff)",
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <div className="row between align-center" style={{ marginBottom: "0.5rem" }}>
                      <span style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                        <Radio size={16} className={isSelected ? "accent" : "muted"} />
                        {model.name}
                      </span>
                      {model.recommended && (
                        <span className="badge small accent">{t("Recommandé", "Top pick")}</span>
                      )}
                    </div>
                    <p className="small muted" style={{ margin: "0 0 0.5rem 0", lineHeight: 1.4, fontSize: "0.8rem" }}>
                      {getAsrDesc(model.id, model.description)}
                    </p>
                    <div className="row between small" style={{ fontSize: "0.75rem" }}>
                      <span className="badge small ghost">
                        {model.vramMB > 0 ? `${model.vramMB} MB VRAM` : "0 MB VRAM"}
                      </span>
                      <span className="muted">{model.latencyDesc}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Advanced ASR Options */}
          <section
            className="stack"
            style={{
              gap: "1rem",
              padding: "1rem",
              borderRadius: "8px",
              background: "var(--surface-sunken, #f8fafc)",
              border: "1px solid var(--border, #e2e8f0)",
            }}
          >
            <span style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
              <Globe size={16} className="accent" />
              {t("Options Avancées de Reconnaissance Vocale", "Advanced Speech Recognition Options")}
            </span>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "1rem" }}>
              {/* Dialect */}
              <div className="stack" style={{ gap: "0.35rem" }}>
                <label className="small bold">{t("Accent / Dialecte Cible", "Target Dialect / Accent")}</label>
                <VisualSelect
                  value={asrSettings.locale}
                  onChange={(e) => updateAsrSetting("locale", e.target.value as "fr-FR" | "fr-CA" | "auto")}
                  style={{
                    padding: "0.5rem",
                    borderRadius: "6px",
                    border: "1px solid var(--border, #cbd5e1)",
                    background: "var(--surface, #fff)",
                  }} aria-label="Choix"
                >
                  <option value="fr-FR">{t("France métropolitaine (fr-FR)", "Metropolitan France (fr-FR)")}</option>
                  <option value="fr-CA">{t("Canada / Québec (fr-CA)", "Canada / Quebec (fr-CA)")}</option>
                  <option value="auto">{t("Détection automatique", "Auto-detect")}</option>
                </VisualSelect>
              </div>

              {/* Latency Mode */}
              <div className="stack" style={{ gap: "0.35rem" }}>
                <label className="small bold">{t("Mode de Latence Streaming", "Streaming Latency Mode")}</label>
                <VisualSelect
                  value={asrSettings.latencyMode}
                  onChange={(e) =>
                    updateAsrSetting("latencyMode", e.target.value as "realtime" | "balanced" | "accurate")
                  }
                  style={{
                    padding: "0.5rem",
                    borderRadius: "6px",
                    border: "1px solid var(--border, #cbd5e1)",
                    background: "var(--surface, #fff)",
                  }} aria-label="Choix"
                >
                  <option value="realtime">{t("Temps réel (~80 ms - Pratique orale)", "Realtime (~80 ms - Conversational)")}</option>
                  <option value="balanced">{t("Équilibré (~320 ms - Standard)", "Balanced (~320 ms - Standard)")}</option>
                  <option value="accurate">{t("Haute Précision (~1120 ms - DALF/C1)", "High Precision (~1120 ms - DALF/C1)")}</option>
                </VisualSelect>
              </div>
            </div>
          </section>

          {/* Punctuation toggle */}
          <div
            style={{
              padding: "0.85rem 1rem",
              borderRadius: "8px",
              background: "var(--surface-sunken, #f8fafc)",
              border: "1px solid var(--border, #e2e8f0)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div>
              <span style={{ fontWeight: 600, fontSize: "0.9rem", display: "block" }}>
                {t("Ponctuation & Majuscules Françaises Automatiques", "Automatic French Punctuation & Capitalization")}
              </span>
              <span className="small muted">
                {t(
                  "Préserve les apostrophes et contractions (l'apprentissage, c'est, j'ai)",
                  "Preserves native French apostrophes and contractions (l'apprentissage, c'est, j'ai)"
                )}
              </span>
            </div>
            <input
              type="checkbox"
              checked={asrSettings.punctuation}
              onChange={(e) => updateAsrSetting("punctuation", e.target.checked)}
              style={{ width: 18, height: 18, accentColor: "var(--accent, #6366f1)" }}
            />
          </div>

          {/* Test Micro en Direct */}
          <div
            style={{
              padding: "1.25rem",
              borderRadius: "8px",
              background: "var(--surface-sunken, #f8fafc)",
              border: "1px solid var(--border, #e2e8f0)",
              display: "flex",
              flexDirection: "column",
              gap: "0.85rem",
            }}
          >
            <span className="eyebrow">{t("TEST DU MICROPHONE & TRANSCRIPTION EN DIRECT", "LIVE MICROPHONE TEST & TRANSCRIPTION")}</span>
            <p className="small muted" style={{ margin: 0 }}>
              {t(
                `Dites quelques mots en français ci-dessous pour tester votre microphone avec le modèle actif (${asrSettings.model}) :`,
                `Speak a few words in French below to test your microphone with the active model (${asrSettings.model}):`
              )}
            </p>
            <VoiceRecorder
              onTranscriptionComplete={(text) => setAsrTestTranscript(text)}
              language={asrSettings.locale}
              maxDurationSec={60}
              uiLang={uiLang}
            />

            {asrTestTranscript && (
              <div
                style={{
                  marginTop: "0.5rem",
                  padding: "0.75rem",
                  background: "var(--surface, #fff)",
                  borderRadius: 6,
                  border: "1px solid var(--border, #e2e8f0)",
                }}
              >
                <span className="small bold" style={{ display: "block", color: "var(--accent, #6366f1)", marginBottom: 2 }}>
                  {t("Résultat de la transcription :", "Transcription result:")}
                </span>
                <p style={{ margin: 0, fontStyle: "italic", fontSize: "0.95rem" }}>
                  « {asrTestTranscript} »
                </p>
              </div>
            )}
          </div>

          {/* Options d'Affichage & Barre Flottante */}
          <section
            className="stack"
            style={{
              gap: "0.85rem",
              padding: "1rem",
              borderRadius: "8px",
              background: "var(--surface-sunken, #f8fafc)",
              border: "1px solid var(--border, #e2e8f0)",
            }}
          >
            <div className="row space-between align-center">
              <span style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                <Eye size={16} className="accent" />
                {t("Barre de Contrôle Flottante & Badge Modèle", "Floating Control Bar & Model Badge")}
              </span>
              <span className="badge small">{t("Interface", "UI Setting")}</span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0.5rem 0",
                borderBottom: "1px solid var(--border, #e2e8f0)",
              }}
            >
              <div>
                <span style={{ fontWeight: 500, fontSize: "0.9rem", display: "block" }}>
                  {t("Afficher le bouton flottant au bas de l'écran", "Show floating button at the bottom of the screen")}
                </span>
                <span className="small muted">
                  {t(
                    "Affiche l'indicateur d'enregistrement et permet de stopper la capture d'un clic",
                    "Displays recording status pill and allows ending audio capture in 1 click"
                  )}
                </span>
              </div>
              <input
                type="checkbox"
                checked={ttsSettings.showFloatingStatus !== false}
                onChange={(e) => updateTtsSetting("showFloatingStatus", e.target.checked)}
                style={{ width: 18, height: 18, accentColor: "var(--accent, #6366f1)" }}
              />
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0.5rem 0",
              }}
            >
              <div>
                <span style={{ fontWeight: 500, fontSize: "0.9rem", display: "block" }}>
                  {t("Afficher le nom du modèle IA sur le bouton flottant", "Show active AI model name on floating button")}
                </span>
                <span className="small muted">
                  {t(
                    "Affiche le badge du modèle actif (ex. NVIDIA Nemotron 3.5 ASR, Whisper Turbo)",
                    "Displays active model badge (e.g. NVIDIA Nemotron 3.5 ASR, Whisper Turbo)"
                  )}
                </span>
              </div>
              <input
                type="checkbox"
                checked={ttsSettings.showModelBadge !== false}
                onChange={(e) => updateTtsSetting("showModelBadge", e.target.checked)}
                style={{ width: 18, height: 18, accentColor: "var(--accent, #6366f1)" }}
              />
            </div>
          </section>
        </div>
      )}

      {/* ========================================== */}
      {/* 💾 TAB 3: STOCKAGE & CACHE AUDIO           */}
      {/* ========================================== */}
      {subTab === "cache" && (
        <div className="stack" style={{ gap: "1.5rem" }}>
          <div className="row between align-center" style={{ flexWrap: "wrap", gap: "0.5rem" }}>
            <div>
              <h3 style={{ margin: 0 }}>{t("Stockage & Gestionnaire de Cache Audio", "Audio Storage & Cache Manager")}</h3>
              <p className="small muted" style={{ margin: "2px 0 0 0" }}>
                {t(
                  "Architecture à deux niveaux : vocabulaire permanent vs conversations éphémères avec quota LRU.",
                  "Two-tier architecture: permanent vocabulary vs ephemeral conversations with LRU quota."
                )}
              </p>
            </div>

            <button
              type="button"
              onClick={fetchCacheStats}
              className="button small ghost muted"
              title={t("Actualiser les statistiques du cache", "Refresh cache metrics")}
            >
              <RefreshCw size={13} />
              {t("Actualiser", "Refresh")}
            </button>
          </div>

          {cacheStats && (
            <div className="stack" style={{ gap: "1rem" }}>
              {/* Storage breakdown */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                  gap: "0.85rem",
                }}
              >
                <div
                  style={{
                    padding: "1rem",
                    background: "var(--surface, #fff)",
                    borderRadius: "8px",
                    border: "1px solid var(--border, #e2e8f0)",
                  }}
                >
                  <span className="small muted" style={{ display: "block" }}>
                    {t("Vocabulaire Pinned (Permanent)", "Pinned Vocabulary (Permanent)")}
                  </span>
                  <b style={{ fontSize: "1.35rem", color: "var(--accent, #6366f1)" }}>
                    {formatMB(cacheStats.vocabBytes)} {t("Mo", "MB")}
                  </b>
                  <span className="small muted" style={{ display: "block", fontSize: "0.75rem", marginTop: 2 }}>
                    {cacheStats.vocabFiles} {t("mots / cartes (conservés pour toujours)", "words / cards (kept permanently)")}
                  </span>
                </div>

                <div
                  style={{
                    padding: "1rem",
                    background: "var(--surface, #fff)",
                    borderRadius: "8px",
                    border: "1px solid var(--border, #e2e8f0)",
                  }}
                >
                  <span className="small muted" style={{ display: "block" }}>
                    {t("Audio Dynamique (Quota 300 Mo)", "Dynamic Audio (300 MB Quota)")}
                  </span>
                  <b style={{ fontSize: "1.35rem" }}>{formatMB(cacheStats.dynamicBytes)} {t("Mo", "MB")}</b>
                  <span className="small muted" style={{ display: "block", fontSize: "0.75rem", marginTop: 2 }}>
                    {cacheStats.dynamicFiles} {t("phrases", "sentences")} • {cacheStats.quotaPercent}% {t("du quota", "of quota")}
                  </span>
                </div>

                <div
                  style={{
                    padding: "1rem",
                    background: "var(--surface, #fff)",
                    borderRadius: "8px",
                    border: "1px solid var(--border, #e2e8f0)",
                  }}
                >
                  <span className="small muted" style={{ display: "block" }}>
                    {t("Total Disque Utilisé", "Total Disk Space Used")}
                  </span>
                  <b style={{ fontSize: "1.35rem" }}>{formatMB(cacheStats.totalBytes)} {t("Mo", "MB")}</b>
                  <span className="small muted" style={{ display: "block", fontSize: "0.75rem", marginTop: 2 }}>
                    {cacheStats.totalFiles} {t("fichiers totaux", "total files")}
                  </span>
                </div>
              </div>

              {/* Quota Bar */}
              <div>
                <div className="row between small muted" style={{ marginBottom: 4 }}>
                  <span>{t("Utilisation du quota dynamique", "Dynamic quota usage")}</span>
                  <b>{cacheStats.quotaPercent}% (max 300 {t("Mo", "MB")})</b>
                </div>
                <div style={{ width: "100%", height: 8, background: "#e2e8f0", borderRadius: 4, overflow: "hidden" }}>
                  <div
                    style={{
                      width: `${cacheStats.quotaPercent}%`,
                      height: "100%",
                      background: cacheStats.quotaPercent > 85 ? "#ef4444" : "var(--accent, #6366f1)",
                      transition: "width 0.3s ease",
                    }}
                  />
                </div>
              </div>

              {/* Multi-engine distribution */}
              {Object.keys(cacheStats.byEngine).length > 0 && (
                <div
                  style={{
                    padding: "0.85rem 1rem",
                    borderRadius: "8px",
                    background: "var(--surface-sunken, #f8fafc)",
                    border: "1px solid var(--border, #e2e8f0)",
                  }}
                >
                  <span className="small bold" style={{ display: "block", marginBottom: 6 }}>
                    {t("Répartition par moteur de synthèse :", "Breakdown by synthesis engine:")}
                  </span>
                  <div className="row gap-md" style={{ flexWrap: "wrap" }}>
                    {Object.entries(cacheStats.byEngine).map(([engine, data]) => (
                      <div key={engine} className="small">
                        <span style={{ textTransform: "capitalize", fontWeight: 600 }}>{engine}</span> :{" "}
                        <span className="muted">
                          {formatMB(data.bytes)} {t("Mo", "MB")} ({data.files} {t("fichiers", "files")})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Pruning actions */}
              <div className="row gap-sm" style={{ flexWrap: "wrap" }}>
                <button
                  type="button"
                  disabled={isPruning}
                  onClick={() => handlePrune("clear_dynamic")}
                  className="button ghost"
                  style={{ display: "flex", alignItems: "center", gap: 6 }}
                >
                  <Trash2 size={14} />
                  {t("Nettoyer l'audio temporaire", "Clear temporary audio")}
                </button>

                <button
                  type="button"
                  disabled={isPruning}
                  onClick={() => handlePrune("clear_inactive_engines")}
                  className="button ghost"
                  style={{ display: "flex", alignItems: "center", gap: 6 }}
                >
                  <RotateCcw size={14} />
                  {t("Purger moteurs inactifs", "Purge inactive engines")}
                </button>

                <button
                  type="button"
                  disabled={isPruning}
                  onClick={() => handlePrune("purge_all")}
                  className="button ghost danger"
                  style={{ display: "flex", alignItems: "center", gap: 6 }}
                >
                  <Trash2 size={14} />
                  {t("Tout vider", "Purge all")}
                </button>
              </div>

              {pruneMsg && (
                <span className="small" style={{ color: "var(--success, #606060)", fontWeight: 500 }}>
                  {pruneMsg}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  ));
}
