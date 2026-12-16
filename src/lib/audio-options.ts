// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export type AudioEngine =
  | "chatterbox"
  | "kokoro"
  | "piper"
  | "edge"
  | "google"
  | "qwen-0.6b"
  | "qwen-1.7b";

export interface VoiceOption {
  id: string;
  name: string;
  gender: "female" | "male";
  accent: string;
  description: string;
  engine: AudioEngine;
  recommended?: boolean;
}

export interface AudioSettings {
  engine: AudioEngine;
  voice: string;
  speed: number; // 0.75, 0.85, 1.0, 1.15, 1.25
  device: "auto" | "gpu" | "cpu";
  exaggeration?: number; // 0.0 - 1.0 (default 0.5)
  cfgWeight?: number; // 0.0 - 1.0 (default 0.5)
  showFloatingStatus?: boolean; // default true
  showModelBadge?: boolean; // default true
  karaokeEnabled?: boolean; // default true (word highlight spotlight as TTS speaks)
}

export const AVAILABLE_VOICES: VoiceOption[] = [
  ...(
    [
      ["claire", "Claire", "female", "Alto · timbre posé et chaleureux"],
      ["ines", "Inès", "female", "Voix claire et lumineuse · registre aigu"],
      [
        "juliette",
        "Juliette",
        "female",
        "Voix mûre · articulation nette et assurée",
      ],
      ["sophie", "Sophie", "female", "Alto grave · texture légèrement voilée"],
      ["thomas", "Thomas", "male", "Baryton · timbre rond et chaleureux"],
      ["gabriel", "Gabriel", "male", "Ténor · timbre jeune et léger"],
      ["luc", "Luc", "male", "Voix mûre · grave et texturée"],
      ["nicolas", "Nicolas", "male", "Registre médium · timbre vif et amical"],
    ] as const
  ).map(([id, name, gender, description]) => ({
    id: `qwen-design-${id}`,
    name: `${name} · Interprétation`,
    gender,
    accent: "Français de France · création locale",
    description: `${description} · Qwen VoiceDesign · émotions dirigées selon la scène`,
    engine: "qwen-1.7b" as const,
    recommended: true,
  })),
  ...(
    [
      ["denise", "Denise", "female", "France"],
      ["charline", "Charline", "female", "Belgique"],
      ["ariane", "Ariane", "female", "Suisse"],
      ["sylvie", "Sylvie", "female", "Canada"],
      ["henri", "Henri", "male", "France"],
      ["fabrice", "Fabrice", "male", "Suisse"],
      ["gerard", "Gérard", "male", "Belgique"],
      ["antoine", "Antoine", "male", "Canada"],
    ] as const
  ).map(([id, name, gender, accent]) => ({
    id: `qwen-fr-${id}`,
    name: `${name} · Français local`,
    gender,
    accent: `${accent} · référence francophone`,
    description:
      "Qwen GPU · identité francophone stable · émotion guidée par le texte, sans contrôle émotionnel direct",
    engine: "qwen-1.7b" as const,
    recommended: true,
  })),
  {
    id: "qwen-custom-vivian",
    name: "Vivian · Expressive",
    gender: "female",
    accent: "Français · timbre chinois",
    description:
      "Qwen CustomVoice · émotions dirigées · accent non natif possible",
    engine: "qwen-1.7b",
  },
  {
    id: "qwen-custom-serena",
    name: "Serena · Expressive",
    gender: "female",
    accent: "Français · timbre chinois",
    description: "Qwen CustomVoice · voix douce · accent non natif possible",
    engine: "qwen-1.7b",
  },
  {
    id: "qwen-custom-ryan",
    name: "Ryan · Expressive",
    gender: "male",
    accent: "Français · timbre anglais",
    description:
      "Qwen CustomVoice · émotions dirigées · accent non natif possible",
    engine: "qwen-1.7b",
  },
  {
    id: "qwen-custom-aiden",
    name: "Aiden · Expressive",
    gender: "male",
    accent: "Français · timbre anglais",
    description: "Qwen CustomVoice · voix claire · accent non natif possible",
    engine: "qwen-1.7b",
  },
  // Chatterbox SOTA Neural
  {
    id: "chatterbox-fr-celine",
    name: "Chatterbox Céline",
    gender: "female",
    accent: "France (Studio)",
    description:
      "Modèle 500M SOTA Neural • Prosodie vivante, clonage zéro-shot (RTX 5090)",
    engine: "chatterbox",
    recommended: true,
  },
  {
    id: "chatterbox-fr-antoine",
    name: "Chatterbox Antoine",
    gender: "male",
    accent: "France (Parisien)",
    description:
      "Modèle 500M SOTA Neural • Voix masculine expressive et dynamique",
    engine: "chatterbox",
  },
  {
    id: "chatterbox-turbo-en",
    name: "Chatterbox Turbo (EN)",
    gender: "female",
    accent: "International (Anglais)",
    description:
      "Modèle 350M 1-step ultra-rapide • Balises d'émotion [laugh], [cough]",
    engine: "chatterbox",
  },
  // Kokoro SOTA
  {
    id: "ff_siwis",
    name: "Kokoro Siwis",
    gender: "female",
    accent: "France (Natif)",
    description: "Modèle 82M SOTA • Prosodie humaine vivante et naturelle",
    engine: "kokoro",
    recommended: true,
  },
  // Piper Local Neural
  {
    id: "fr_FR-siwis-medium",
    name: "Piper Siwis",
    gender: "female",
    accent: "France (Natif)",
    description: "100% Hors-ligne • Articulation claire et précise",
    engine: "piper",
    recommended: true,
  },
  {
    id: "fr_FR-upmc-medium",
    name: "Piper UPMC",
    gender: "male",
    accent: "France (Parisien)",
    description: "100% Hors-ligne • Voix masculine naturelle",
    engine: "piper",
  },
  // Edge Neural Studio
  {
    id: "fr-FR-VivienneMultilingualNeural",
    name: "Vivienne Studio",
    gender: "female",
    accent: "France (Studio)",
    description:
      "Expressive pour les textes • Mots courts lus en français par Denise",
    engine: "edge",
  },
  {
    id: "fr-FR-RemyMultilingualNeural",
    name: "Rémy Studio",
    gender: "male",
    accent: "France (Studio)",
    description:
      "Voix masculine pour les textes • Mots courts lus en français par Henri",
    engine: "edge",
    recommended: true,
  },
  {
    id: "fr-FR-DeniseNeural",
    name: "Denise",
    gender: "female",
    accent: "France (Classique)",
    description: "Ton journalistique et formel, idéal pour B2/C1",
    engine: "edge",
  },
  {
    id: "fr-FR-HenriNeural",
    name: "Henri",
    gender: "male",
    accent: "France (Classique)",
    description: "Ton calme et posé, parfait pour la compréhension orale",
    engine: "edge",
  },
  // Qwen3-TTS local French voice cloning (model weights download on first use)
  {
    id: "qwen-0.6b-celine",
    name: "Qwen3-TTS 0.6B · Céline",
    gender: "female",
    accent: "France (référence locale)",
    description:
      "Modèle léger local · Voix française de référence · GPU NVIDIA",
    engine: "qwen-0.6b",
    recommended: true,
  },
  {
    id: "qwen-1.7b-celine",
    name: "Qwen3-TTS 1.7B · Céline",
    gender: "female",
    accent: "France (référence locale)",
    description:
      "Modèle haute qualité local · Voix française de référence · GPU NVIDIA",
    engine: "qwen-1.7b",
    recommended: true,
  },
  // Google Fallback
  {
    id: "google-fr",
    name: "Google Web TTS",
    gender: "female",
    accent: "France",
    description: "Synthèse web standard légère",
    engine: "google",
  },
];

export const SPEED_OPTIONS = [
  { value: 0.75, label: "0.75x", description: "Lent (Débutant)" },
  { value: 0.85, label: "0.85x", description: "Modéré (Compréhension)" },
  { value: 1.0, label: "1.0x", description: "Normal (Natif)" },
  { value: 1.15, label: "1.15x", description: "Rapide (Fluide)" },
  { value: 1.25, label: "1.25x", description: "Avancé (TCF / DALF)" },
];

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  engine: "edge",
  voice: "fr-FR-RemyMultilingualNeural",
  speed: 1.0,
  device: "auto",
  exaggeration: 0.5,
  cfgWeight: 0.5,
  showFloatingStatus: true,
  showModelBadge: true,
  karaokeEnabled: true,
};
