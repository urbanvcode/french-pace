// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import PremiumVoiceSettings from "@/components/settings/PremiumVoiceSettings";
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
import VoiceRecorder from "@/components/speaking/VoiceRecorder";
import Chip from "@/components/ui/Chip";
import ChoiceCards from "@/components/ui/ChoiceCards";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import { ProgressBar } from "@/components/ui/Progress";
import SettingsPanel, { SettingNote, SettingRow } from "@/components/ui/SettingsPanel";
import Slider from "@/components/ui/Slider";
import Tabs from "@/components/ui/Tabs";
import TextArea from "@/components/ui/TextArea";
import Toggle from "@/components/ui/Toggle";
import {
  DeleteIcon,
  ListenIcon,
  OpenIcon,
  PlayIcon,
  RecordIcon,
  RefreshIcon,
  RestartIcon,
  StopIcon,
  StorageIcon,
  VoiceIcon,
  iconSize,
  NoticeIcon,
} from "@/components/ui/icons";
import SoundEffectsSettings from "@/components/settings/SoundEffectsSettings";
import stats from "./DataSectionStats.module.css";
import s from "./AudioSettingsPanel.module.css";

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
    text: "Bonjour ! Bienvenue sur FrenchPace. Je vous accompagne dans votre préparation aux épreuves du TCF et du TEF Canada.",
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
  const [subTab, setSubTab] = useState<"vocal" | "speaking" | "sounds" | "cache">("vocal");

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
  const [micTest, setMicTest] = useState(false);
  const { confirm, confirmDialog } = useConfirmDialog();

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
        | "sounds"
        | "cache"
        | null;
      if (savedSubTab && ["vocal", "speaking", "sounds", "cache"].includes(savedSubTab)) {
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

  const handleSubTabChange = (tab: "vocal" | "speaking" | "sounds" | "cache") => {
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

  const engines: { id: AudioEngine; name: string; fr: string; en: string }[] = [
    { id: "chatterbox", name: "Chatterbox", fr: "Local, modèle 500M (FR/EN) et Turbo 350M · prosodie vivante, clonage et réglages fins", en: "Local, 500M (FR/EN) and Turbo 350M · lifelike prosody, cloning and fine tuning" },
    { id: "qwen-0.6b", name: "Qwen3-TTS 0.6B", fr: "Local, version légère · une voix française de référence, téléchargée au premier usage", en: "Local, light · a French reference voice, downloaded on first use" },
    { id: "qwen-1.7b", name: "Qwen3-TTS 1.7B", fr: "Local, haute qualité · la même voix, plus riche, téléchargée au premier usage", en: "Local, high quality · the same voice, richer, downloaded on first use" },
    { id: "kokoro", name: "Kokoro-82M", fr: "Recommandé · très naturel, respiration et intonation françaises, léger et rapide", en: "Recommended · very natural French pacing and breaths, light and fast" },
    { id: "piper", name: "Piper", fr: "Hors ligne · très rapide, articulation nette pour le vocabulaire", en: "Offline · very fast, crisp articulation for vocabulary" },
    { id: "edge", name: "Microsoft Studio", fr: "En ligne · voix de studio (Vivienne, Rémy), idéales pour les longues écoutes", en: "Online · studio voices (Vivienne, Rémy), for long listening" },
    { id: "google", name: "Google TTS", fr: "En ligne · léger, et prend le relais si un autre moteur échoue", en: "Online · light, and takes over if another engine fails" },
  ];
  const confirmPurge = async () => {
    const yes = await confirm({
      title: t("Vider tout le cache audio ?", "Empty the whole audio cache?"),
      message: t(
        "Tous les fichiers audio en cache sont supprimés, vocabulaire compris. Ils seront recréés à la prochaine écoute.",
        "Every cached audio file is removed, vocabulary included. They are made again the next time you listen.",
      ),
      confirmLabel: t("Tout vider", "Purge all"),
      cancelLabel: t("Annuler", "Cancel"),
      destructive: true,
      choiceLabel: t("Confirmer votre choix", "Confirm your choice"),
    });
    if (yes) void handlePrune("purge_all");
  };
  const floating = (
    <SettingsPanel
      icon={<OpenIcon size={iconSize.md} />}
      title={t("Bouton flottant", "Floating button")}
      meta={t(
        "La barre en bas de l’écran pendant une lecture ou un enregistrement.",
        "The bar at the bottom of the screen while audio plays or records.",
      )}
    >
      <Toggle
        layout="row"
        label={t("Afficher le bouton flottant", "Show the floating button")}
        hint={t(
          "Pour arrêter l’audio ou l’enregistrement, et suivre la lecture en direct.",
          "To stop playback or recording, and follow what plays.",
        )}
        checked={ttsSettings.showFloatingStatus !== false}
        onChange={(event) => updateTtsSetting("showFloatingStatus", event.target.checked)}
      />
      <Toggle
        layout="row"
        label={t("Afficher le nom du modèle", "Show the model’s name")}
        hint={t("Par exemple Kokoro, Piper Siwis ou Nemotron.", "For example Kokoro, Piper Siwis or Nemotron.")}
        checked={ttsSettings.showModelBadge !== false}
        onChange={(event) => updateTtsSetting("showModelBadge", event.target.checked)}
      />
    </SettingsPanel>
  );
  const speedLabel = t("Vitesse de lecture", "Playback speed");
  return formatQuotedNodes(
    <>
      <SettingsPanel
      icon={<ListenIcon size={iconSize.md} />}
        title={t("Audio et voix", "Audio and speech")}
        meta={t(
          "La voix qui vous parle, le modèle qui écoute votre français, et l’audio gardé sur cet appareil.",
          "The voice that speaks to you, the model that listens to your French, and the audio kept on this device.",
        )}
        actions={
          <ControlButton
            variant="icon"
            tooltip={t("Rétablir les réglages d’usine", "Reset to factory defaults")}
            onClick={() => {
              setTtsSettings(saveAudioSettings(DEFAULT_AUDIO_SETTINGS));
              setAsrSettings(saveAsrSettings(DEFAULT_ASR_SETTINGS));
              triggerToast();
            }}
          >
            <RestartIcon size={iconSize.md} />
          </ControlButton>
        }
      >
        <SettingRow
          icon={<VoiceIcon size={iconSize.md} />}
          label={t("Atelier de comparaison des voix", "Voice comparison lab")}
          meta={t("Écoutez les voix côte à côte avant de choisir.", "Listen to the voices side by side before you choose.")}
          control={
            <ControlLink href="/settings/audio-lab" icon={<VoiceIcon size={iconSize.md} />}>
              {t("Ouvrir l’atelier", "Open the lab")}
            </ControlLink>
          }
        />
        <div className={s.subnav}>
          <Tabs
            label={t("Parties de l’audio", "Audio parts")}
            idPrefix="audio"
            value={subTab}
            onChange={handleSubTabChange}
            items={[
              { id: "vocal", label: t("Synthèse vocale", "Text to speech"), icon: <ListenIcon size={iconSize.md} aria-hidden="true" /> },
              { id: "speaking", label: t("Reconnaissance vocale", "Speech recognition"), icon: <RecordIcon size={iconSize.md} aria-hidden="true" /> },
              { id: "sounds", label: t("Sons", "Sounds"), icon: <NoticeIcon size={iconSize.md} aria-hidden="true" /> },
              { id: "cache", label: t("Stockage", "Storage"), icon: <StorageIcon size={iconSize.md} aria-hidden="true" /> },
            ]}
          />
        </div>
        {saveToast && <SettingNote role="status">{t("Enregistré.", "Saved.")}</SettingNote>}
      </SettingsPanel>

      {subTab === "vocal" && (
        <>
          <PremiumVoiceSettings />
          <SettingsPanel
      icon={<VoiceIcon size={iconSize.md} />}
            title={t("Synthèse vocale", "Text to speech")}
            meta={t("La voix qui lit vos textes et le vocabulaire.", "The voice that reads your texts and vocabulary.")}
          >
            <ChoiceCards<AudioEngine>
              label={t("Moteur", "Engine")}
              value={ttsSettings.engine}
              onChange={(engine) => updateTtsSetting("engine", engine)}
              options={engines.map((engine) => ({ value: engine.id, label: engine.name, detail: isEn ? engine.en : engine.fr }))}
            />
            <ChoiceCards<string>
              label={`${t("Voix", "Voice")} · ${engines.find((engine) => engine.id === ttsSettings.engine)?.name ?? ttsSettings.engine}`}
              value={ttsSettings.voice}
              onChange={(voice) => updateTtsSetting("voice", voice)}
              options={engineVoices.map((voice) => ({
                value: voice.id,
                label: voice.recommended ? `${voice.name} · ${t("recommandée", "top pick")}` : voice.name,
                detail: `${getVoiceDesc(voice)} · ${voice.accent}`,
              }))}
            />
            {ttsSettings.engine === "chatterbox" && (
              <>
                <Slider
                  className={s.slider}
                  label={t("Expressivité", "Expressiveness")}
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={ttsSettings.exaggeration ?? 0.5}
                  valueLabel={(ttsSettings.exaggeration ?? 0.5).toFixed(2)}
                  startLabel={t("Posée", "Calm")}
                  endLabel={t("Expressive", "Dramatic")}
                  onChange={(value) => updateTtsSetting("exaggeration", value)}
                />
                <Slider
                  className={s.slider}
                  label={t("Poids CFG", "CFG weight")}
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={ttsSettings.cfgWeight ?? 0.5}
                  valueLabel={(ttsSettings.cfgWeight ?? 0.5).toFixed(2)}
                  startLabel={t("Rythme posé, moins d’accent", "Calmer, less accent")}
                  endLabel={t("Guidage fort", "Strong guidance")}
                  onChange={(value) => updateTtsSetting("cfgWeight", value)}
                />
              </>
            )}
            <SettingRow stack label={speedLabel} meta={(isEn ? SPEED_LABELS[ttsSettings.speed]?.en : SPEED_LABELS[ttsSettings.speed]?.fr) ?? ""}>
              <div className={s.chips}>
                {SPEED_OPTIONS.map((option) => (
                  <Chip
                    key={option.value}
                    selected={Math.abs(ttsSettings.speed - option.value) < 0.01}
                    onClick={() => updateTtsSetting("speed", option.value)}
                  >
                    {option.label}
                  </Chip>
                ))}
              </div>
              <Slider
                className={s.slider}
                label={speedLabel}
                min={0.65}
                max={1.5}
                step={0.05}
                value={ttsSettings.speed}
                valueLabel={`${ttsSettings.speed.toFixed(2)}×`}
                startLabel={t("0,65×", "0.65×")}
                endLabel={t("1,5×", "1.5×")}
                onChange={(value) => updateTtsSetting("speed", value)}
              />
            </SettingRow>
          </SettingsPanel>
          <SettingsPanel
      icon={<PlayIcon size={iconSize.md} />}
            title={t("Essayer la voix", "Try the voice")}
            meta={t(
              `Avec ${engines.find((engine) => engine.id === ttsSettings.engine)?.name ?? ttsSettings.engine}, ${AVAILABLE_VOICES.find((v) => v.id === ttsSettings.voice)?.name ?? ttsSettings.voice}, à ${ttsSettings.speed.toFixed(2)}×. L’extrait est gardé en cache.`,
              `With ${engines.find((engine) => engine.id === ttsSettings.engine)?.name ?? ttsSettings.engine}, ${AVAILABLE_VOICES.find((v) => v.id === ttsSettings.voice)?.name ?? ttsSettings.voice}, at ${ttsSettings.speed.toFixed(2)}×. The clip is cached.`,
            )}
          >
            <SettingRow stack label={t("Exemples", "Samples")}>
              <div className={s.chips}>
                {SAMPLE_TEST_PHRASES.map((sample) => (
                  <Chip key={sample.text} selected={testText === sample.text} onClick={() => setTestText(sample.text)}>
                    {isEn ? sample.labelEn : sample.labelFr}
                  </Chip>
                ))}
              </div>
              <TextArea
                label={t("Texte français à prononcer", "French text to pronounce")}
                status={`${testText.length} ${t("caractères", "characters")}`}
                value={testText}
                rows={3}
                onChange={(event) => setTestText(event.target.value)}
                placeholder={t(
                  "Écrivez ou collez un texte en français pour tester la voix…",
                  "Type or paste any French text to test the voice…",
                )}
              />
              <div className={s.actions}>
                <ControlButton
                  size="row"
                  variant={isPlaying ? "secondary" : "primary"}
                  icon={isPlaying ? <StopIcon size={iconSize.md} /> : <PlayIcon size={iconSize.md} />}
                  disabled={!testText.trim()}
                  onClick={testVoice}
                >
                  {isPlaying ? t("Arrêter la lecture", "Stop playback") : t("Écouter ce texte", "Listen to this text")}
                </ControlButton>
              </div>
              {previewError && <SettingNote role="alert">{previewError}</SettingNote>}
            </SettingRow>
          </SettingsPanel>
          {floating}
        </>
      )}

      {subTab === "speaking" && (
        <>
          <SettingsPanel
      icon={<RecordIcon size={iconSize.md} />}
            title={t("Reconnaissance vocale", "Speech recognition")}
            meta={t("Le modèle qui transcrit vos réponses orales.", "The model that transcribes your spoken answers.")}
          >
            <ChoiceCards<string>
              label={t("Modèle", "Model")}
              value={asrSettings.model}
              onChange={handleAsrModelSelect}
              options={AVAILABLE_ASR_MODELS.map((model) => ({
                value: model.id,
                label: model.recommended ? `${model.name} · ${t("recommandé", "top pick")}` : model.name,
                detail: `${getAsrDesc(model.id, model.description)} · ${model.vramMB} MB VRAM · ${isEn ? model.latencyDesc.replace(/\s*\(.*\)/, "") : model.latencyDesc}`,
              }))}
            />
            <SettingRow
              label={t("Accent visé", "Target accent")}
              control={
                <Tabs
                  label={t("Accent visé", "Target accent")}
                  value={asrSettings.locale}
                  onChange={(locale: AsrSettings["locale"]) => updateAsrSetting("locale", locale)}
                  items={[
                    { id: "fr-FR", label: t("France", "France") },
                    { id: "fr-CA", label: t("Canada", "Canada") },
                    { id: "auto", label: t("Automatique", "Automatic") },
                  ]}
                />
              }
            />
            <SettingRow
              label={t("Latence", "Latency")}
              meta={t(
                "Temps réel ~80 ms pour la conversation, équilibré ~320 ms, précis ~1120 ms pour le DALF ou le C1.",
                "Realtime ~80 ms for conversation, balanced ~320 ms, precise ~1120 ms for DALF or C1.",
              )}
              control={
                <Tabs
                  label={t("Latence", "Latency")}
                  value={asrSettings.latencyMode}
                  onChange={(mode: AsrSettings["latencyMode"]) => updateAsrSetting("latencyMode", mode)}
                  items={[
                    { id: "realtime", label: t("Temps réel", "Realtime") },
                    { id: "balanced", label: t("Équilibré", "Balanced") },
                    { id: "accurate", label: t("Précis", "Precise") },
                  ]}
                />
              }
            />
            <Toggle
              layout="row"
              label={t("Ponctuation et majuscules automatiques", "Automatic punctuation and capitals")}
              hint={t(
                "Garde les apostrophes et contractions : l’apprentissage, c’est, j’ai.",
                "Keeps French apostrophes and contractions: l’apprentissage, c’est, j’ai.",
              )}
              checked={asrSettings.punctuation}
              onChange={(event) => updateAsrSetting("punctuation", event.target.checked)}
            />
          </SettingsPanel>
          <SettingsPanel
      icon={<RecordIcon size={iconSize.md} />}
            title={t("Tester le microphone", "Test the microphone")}
            meta={t(
              `Dites quelques mots en français pour essayer le modèle actif (${asrSettings.model}).`,
              `Say a few words in French to try the active model (${asrSettings.model}).`,
            )}
          >
            {micTest ? (
              <SettingRow stack>
                <VoiceRecorder
                  onTranscriptionComplete={(text) => setAsrTestTranscript(text)}
                  language={asrSettings.locale}
                  maxDurationSec={60}
                  uiLang={uiLang}
                  diagnostics
                />
                {asrTestTranscript && (
                  <SettingNote role="status">
                    {t("Transcription", "Transcript")} : « {asrTestTranscript} »
                  </SettingNote>
                )}
              </SettingRow>
            ) : (
              <SettingRow
                label={t("Essai en direct", "Live test")}
                meta={t("Le micro ne s’ouvre qu’après votre accord.", "The microphone opens only after you allow it.")}
                control={
                  <ControlButton size="row" variant="secondary" icon={<RecordIcon size={iconSize.md} />} onClick={() => setMicTest(true)}>
                    {t("Commencer l’essai", "Start the test")}
                  </ControlButton>
                }
              />
            )}
          </SettingsPanel>
          {floating}
        </>
      )}

      {subTab === "sounds" && <SoundEffectsSettings en={uiLang === "en"} />}

      {subTab === "cache" && (
        <SettingsPanel
      icon={<StorageIcon size={iconSize.md} />}
          title={t("Stockage audio", "Audio storage")}
          meta={t(
            "Deux niveaux : le vocabulaire, gardé pour toujours, et les phrases, dans un quota de 300 Mo qui efface les plus anciennes.",
            "Two tiers: vocabulary, kept for good, and sentences, in a 300 MB quota that drops the oldest.",
          )}
          actions={
            <ControlButton variant="icon" tooltip={t("Actualiser les statistiques du cache", "Refresh cache metrics")} onClick={fetchCacheStats}>
              <RefreshIcon size={iconSize.md} />
            </ControlButton>
          }
        >
          {cacheStats ? (
            <>
              <dl className={stats.metrics}>
                {[
                  [`${formatMB(cacheStats.vocabBytes)} ${t("Mo", "MB")}`, `${cacheStats.vocabFiles} ${t("mots, gardés", "words, kept")}`],
                  [`${formatMB(cacheStats.dynamicBytes)} ${t("Mo", "MB")}`, `${cacheStats.dynamicFiles} ${t("phrases", "sentences")}`],
                  [`${formatMB(cacheStats.totalBytes)} ${t("Mo", "MB")}`, `${cacheStats.totalFiles} ${t("fichiers en tout", "files in all")}`],
                ].map(([value, label]) => (
                  <div className={stats.metric} key={label}>
                    <dt className={stats.value}>{value}</dt>
                    <dd className={stats.label}>{label}</dd>
                  </div>
                ))}
              </dl>
              <SettingRow
                stack
                label={t("Quota des phrases", "Sentence quota")}
                meta={`${cacheStats.quotaPercent} % ${t("de 300 Mo", "of 300 MB")}${
                  Object.keys(cacheStats.byEngine).length
                    ? ` · ${Object.entries(cacheStats.byEngine)
                        .map(([engine, data]) => `${engine} ${formatMB(data.bytes)} ${t("Mo", "MB")} (${data.files})`)
                        .join(", ")}`
                    : ""
                }`}
              >
                <ProgressBar value={cacheStats.quotaPercent} max={100} label={t("Quota des phrases", "Sentence quota")} />
              </SettingRow>
            </>
          ) : (
            <SettingNote role="status">{t("Lecture du cache…", "Reading the cache…")}</SettingNote>
          )}
          <SettingRow
            label={t("Nettoyer l’audio temporaire", "Clear temporary audio")}
            meta={t("Les phrases seulement ; le vocabulaire reste.", "Sentences only; vocabulary stays.")}
            control={
              <ControlButton size="row" variant="secondary" icon={<DeleteIcon size={iconSize.md} />} disabled={isPruning} onClick={() => void handlePrune("clear_dynamic")}>
                {t("Nettoyer", "Clear")}
              </ControlButton>
            }
          />
          <SettingRow
            label={t("Purger les moteurs inactifs", "Purge inactive engines")}
            meta={t("L’audio des moteurs que vous n’utilisez plus.", "Audio from engines you no longer use.")}
            control={
              <ControlButton size="row" variant="secondary" icon={<RestartIcon size={iconSize.md} />} disabled={isPruning} onClick={() => void handlePrune("clear_inactive_engines")}>
                {t("Purger", "Purge")}
              </ControlButton>
            }
          />
          <SettingRow
            label={t("Tout vider", "Purge all")}
            meta={t("Tout le cache audio, vocabulaire compris.", "The whole audio cache, vocabulary included.")}
            control={
              <ControlButton size="row" variant="danger" icon={<DeleteIcon size={iconSize.md} />} disabled={isPruning} onClick={() => void confirmPurge()}>
                {t("Tout vider", "Purge all")}
              </ControlButton>
            }
          />
          {pruneMsg && <SettingNote role="status">{pruneMsg}</SettingNote>}
        </SettingsPanel>
      )}
      {confirmDialog}
    </>,
  );
}
