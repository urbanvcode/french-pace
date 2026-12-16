// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { earlyHotelScene } from "./audio-lab-hotel-scene";
import { libraryScene } from "./audio-lab-library-scene";
import { phrasedLibraryScene } from "./audio-lab-phrasing";
import type { ElevenLabConfig, ElevenLabQuote } from "./audio-lab-elevenlabs";

export type LabPerformanceBeat = {
  id: string;
  start: number;
  end: number;
  trigger: string;
  channel: "quiet" | "normal";
  states: Record<string, string>;
  place?: string;
};
export type LabPerformance = {
  relationship: string;
  anchors: Record<string, string>;
  beats: LabPerformanceBeat[];
  rendering?: "guided-v1";
};
export type LabSpeaker = {
  id: string;
  name: string;
  gender: "female" | "male";
  role?: string;
};
export type LabTurn = {
  speakerId: string;
  text: string;
  pauseMs: number;
  purpose?: string;
  audioCues?: {
    before: string;
    tag: string;
    reason: string;
    triggerTurn: number;
    sceneReason?: string;
    triggerBefore?: string;
  }[];
  phrasing?: { text: string; pauseMs: number; reason?: string }[];
  cue?: {
    kind: "chuckle";
    triggerTurn: number;
    reason: string;
    delivery: string;
  };
};
export type LabScenario = {
  id: string;
  title: string;
  description: string;
  scene?: {
    setting: string;
    progression: string;
    delivery: string;
    performance?: LabPerformance;
  };
  speakers: LabSpeaker[];
  turns: LabTurn[];
};
export const labScenarios: LabScenario[] = [
  earlyHotelScene,
  phrasedLibraryScene,
  libraryScene,
  {
    id: "forgotten-bag",
    title: "Le sac oublié au café",
    description:
      "Un appel simple : identifier un sac retrouvé, puis convenir du passage. Deux voix, une interprétation retenue.",
    scene: {
      setting:
        "Léa téléphone au café où elle a laissé son sac la veille. Marc, qui y travaille, a trouvé un sac et doit vérifier à qui il appartient.",
      progression:
        "Léa demande si son sac a été retrouvé. Marc demande une description avant de confirmer qu’il s’agit du bon sac. Une fois le sac identifié, ils conviennent d’un passage à dix-huit heures et demie, avant la fermeture à dix-neuf heures. Le problème est pratique, sans urgence ni conflit.",
      delivery:
        "Un échange quotidien posé, avec une légère chaleur humaine. Au début, Léa cherche simplement une information ; la confirmation permet un soulagement discret, sans enthousiasme appuyé. Marc reste aimable et professionnel du début à la fin. Le débit reste régulier. Une seule hésitation est écrite lorsque Léa réfléchit à son horaire.",
    },
    speakers: [
      {
        id: "lea",
        name: "Léa",
        gender: "female",
        role: "Cliente qui cherche son sac, puis organise son passage après le travail.",
      },
      {
        id: "marc",
        name: "Marc",
        gender: "male",
        role: "Employé du café, serviable et posé ; il vérifie le contenu avant de rendre le sac.",
      },
    ],
    turns: [
      {
        speakerId: "lea",
        text: "Bonjour, j’ai oublié mon sac chez vous hier soir. Est-ce que vous l’avez retrouvé ?",
        pauseMs: 350,
        purpose:
          "Expliquer la raison de l’appel et demander une information, sans dramatiser.",
      },
      {
        speakerId: "marc",
        text: "Bonjour. Nous avons trouvé un sac près de la fenêtre. Vous pouvez me le décrire ?",
        pauseMs: 350,
        purpose:
          "Signaler un sac trouvé, sans encore affirmer qu’il appartient à la cliente ; demander une vérification.",
      },
      {
        speakerId: "lea",
        text: "Oui, il est bleu foncé, avec une petite poche devant. Il y a un carnet rouge et un étui à lunettes à l’intérieur.",
        pauseMs: 450,
        purpose:
          "Donner les détails demandés pour identifier le sac, avec une diction ordinaire.",
      },
      {
        speakerId: "marc",
        text: "C’est bien celui que nous avons. Je le garde derrière le comptoir. Vous pouvez passer aujourd’hui ?",
        pauseMs: 400,
        purpose:
          "Confirmer l’identification, puis passer naturellement à l’organisation du retrait.",
      },
      {
        speakerId: "lea",
        text: "Oui. Euh… je termine le travail à dix-huit heures. Est-ce que dix-huit heures et demie vous convient ?",
        pauseMs: 350,
        purpose:
          "Réfléchir brièvement à son horaire, uniquement sur l’hésitation écrite, puis proposer une heure précise.",
      },
      {
        speakerId: "marc",
        text: "Oui, nous fermons à dix-neuf heures. Demandez Marc en arrivant, je vous le rendrai.",
        pauseMs: 350,
        purpose:
          "Accepter l’heure proposée et donner une consigne pratique, sans accélération ni ton d’annonce.",
      },
      {
        speakerId: "lea",
        text: "Très bien, je passerai à dix-huit heures et demie. Merci de l’avoir mis de côté.",
        pauseMs: 300,
        purpose:
          "Confirmer l’accord et remercier simplement, avec un soulagement discret qui ne devient pas de l’excitation.",
      },
      {
        speakerId: "marc",
        text: "Je vous en prie. À tout à l’heure.",
        pauseMs: 0,
        purpose:
          "Clore poliment un échange résolu, en gardant la même voix et le même naturel.",
      },
    ],
  },
  {
    id: "solo",
    title: "Une voix, plusieurs intentions ordinaires",
    description:
      "Une voix seule, des questions pratiques et une hésitation sobre. Convient aussi aux moteurs à une seule voix.",
    speakers: [{ id: "lea", name: "Léa", gender: "female" }],
    turns: [
      {
        speakerId: "lea",
        text: "Bonjour. Je voudrais réserver une chambre pour samedi, s’il vous plaît.",
        pauseMs: 450,
      },
      {
        speakerId: "lea",
        text: "Parfait. Vous pouvez me rappeler le prix du petit déjeuner ?",
        pauseMs: 450,
      },
      {
        speakerId: "lea",
        text: "Euh… je regarde mon billet. Nous arriverons à dix-huit heures et demie.",
        pauseMs: 0,
      },
    ],
  },
  {
    id: "pronunciation",
    title: "Les mots qui trahissent l’accent",
    description:
      "Parfait, nombres, dates et liaisons. Une même phrase revient dans deux voix.",
    speakers: [
      { id: "lea", name: "Léa", gender: "female" },
      { id: "marc", name: "Marc", gender: "male" },
    ],
    turns: [
      {
        speakerId: "lea",
        text: "Parfait. Je voudrais une chambre pour deux personnes, du vingt-trois au vingt-cinq octobre.",
        pauseMs: 500,
      },
      {
        speakerId: "marc",
        text: "Parfait. Je voudrais une chambre pour deux personnes, du vingt-trois au vingt-cinq octobre.",
        pauseMs: 500,
      },
      {
        speakerId: "lea",
        text: "Vous avez une chambre au deuxième étage ? Nous arriverons vers dix-huit heures et demie.",
        pauseMs: 400,
      },
      {
        speakerId: "marc",
        text: "Vous avez une chambre au deuxième étage ? Nous arriverons vers dix-huit heures et demie.",
        pauseMs: 0,
      },
    ],
  },
  {
    id: "hotel",
    title: "Une réservation à trois voix",
    description:
      "Un échange ordinaire et une annonce. Vérifiez que chaque personne garde sa voix.",
    speakers: [
      { id: "lea", name: "Léa", gender: "female" },
      { id: "marc", name: "Marc", gender: "male" },
      { id: "nadia", name: "Nadia", gender: "female" },
    ],
    turns: [
      {
        speakerId: "lea",
        text: "Bonjour, je voudrais réserver une chambre pour samedi soir. Vous avez encore de la place ?",
        pauseMs: 350,
      },
      {
        speakerId: "marc",
        text: "Bonjour. Oui, il nous reste une chambre pour deux personnes. Vous préférez un grand lit ou deux lits séparés ?",
        pauseMs: 450,
      },
      {
        speakerId: "lea",
        text: "Un grand lit, s’il vous plaît. Euh… je vérifie notre train. Nous arriverons vers vingt et une heures.",
        pauseMs: 400,
      },
      {
        speakerId: "marc",
        text: "C’est possible. La réception reste ouverte jusqu’à vingt-deux heures. Le petit déjeuner est compris.",
        pauseMs: 600,
      },
      {
        speakerId: "nadia",
        text: "Mesdames et messieurs, le restaurant ferme dans quinze minutes. Merci de votre attention.",
        pauseMs: 650,
      },
      {
        speakerId: "lea",
        text: "D’accord. Et si notre train a du retard, je peux vous appeler ?",
        pauseMs: 350,
      },
      {
        speakerId: "marc",
        text: "Bien sûr. Appelez-nous avant vingt-deux heures et nous préparerons votre arrivée.",
        pauseMs: 300,
      },
      {
        speakerId: "lea",
        text: "Parfait, merci beaucoup. À samedi !",
        pauseMs: 0,
      },
    ],
  },
  {
    id: "everyday",
    title: "Se mettre d’accord naturellement",
    description:
      "Une hésitation motivée, des questions simples et une décision, sans montagnes russes émotionnelles.",
    speakers: [
      { id: "lea", name: "Léa", gender: "female" },
      { id: "marc", name: "Marc", gender: "male" },
    ],
    turns: [
      {
        speakerId: "lea",
        text: "Tu es libre demain après-midi ? On pourrait aller au musée.",
        pauseMs: 400,
      },
      {
        speakerId: "marc",
        text: "Demain… attends, je regarde. Oui, à partir de quinze heures. Tu sais combien coûte l’entrée ?",
        pauseMs: 450,
      },
      {
        speakerId: "lea",
        text: "Huit euros. On peut aussi se promener au parc si tu préfères rester dehors.",
        pauseMs: 350,
      },
      {
        speakerId: "marc",
        text: "Le musée me va. Il risque de pleuvoir, et j’aimerais voir la nouvelle exposition.",
        pauseMs: 350,
      },
      {
        speakerId: "lea",
        text: "Alors, on se retrouve devant l’entrée à quinze heures et quart ?",
        pauseMs: 350,
      },
      {
        speakerId: "marc",
        text: "D’accord. Je prends les billets ce soir et je t’envoie un message.",
        pauseMs: 0,
      },
    ],
  },
];
export type LabVoice = {
  id: string;
  name: string;
  gender: "female" | "male";
  engine: string;
  reference?: string;
};
export type LabProfile = {
  id: string;
  name: string;
  description: string;
  engine: string;
  experimental: boolean;
  delivery?: "natural";
  voices: LabVoice[];
  setup?: string;
};
const voice = (
  id: string,
  name: string,
  gender: "female" | "male",
  engine: string,
  reference?: string,
): LabVoice => ({
  id,
  name,
  gender,
  engine,
  ...(reference ? { reference } : {}),
});
export const labProfiles: LabProfile[] = [
  {
    id: "elevenlabs-v4",
    name: "ElevenLabs · Eleven v4",
    description:
      "Dialogue français avec voix fixes et balises liées à la scène. Connexion et estimation dans le panneau ElevenLabs.",
    engine: "elevenlabs",
    experimental: true,
    voices: [
      voice("ucMmKRQbfDEYyb2IIGax", "Aurore", "female", "elevenlabs"),
      voice(
        "jfEwztGDkpbpy89xeku6",
        "Steve - Soft and Calm",
        "male",
        "elevenlabs",
      ),
    ],
  },
  {
    id: "kokoro",
    name: "Kokoro · Siwis",
    description:
      "Une voix française fixe. Disponible pour le scénario à une seule voix.",
    engine: "kokoro",
    experimental: false,
    voices: [voice("ff_siwis", "Siwis", "female", "kokoro")],
  },
  {
    id: "edge",
    name: "Edge · Français",
    description:
      "Référence de comparaison : les voix françaises standard de l’application.",
    engine: "edge",
    experimental: false,
    voices: [
      voice("fr-FR-DeniseNeural", "Denise", "female", "edge"),
      voice("fr-FR-HenriNeural", "Henri", "male", "edge"),
      voice("fr-BE-CharlineNeural", "Charline", "female", "edge"),
    ],
  },
  {
    id: "chatterbox",
    name: "Chatterbox · Références françaises",
    description:
      "Même référence synthétique française par personne, réutilisée pour toutes ses répliques. Interprétation modérée.",
    engine: "chatterbox",
    experimental: true,
    setup:
      "Préparer les références : python scripts/prepare_french_voices.py. Le runtime Chatterbox doit être installé.",
    voices: [
      voice(
        "lab-chatterbox-denise",
        "Référence Denise",
        "female",
        "chatterbox",
        "qwen-fr-denise",
      ),
      voice(
        "lab-chatterbox-henri",
        "Référence Henri",
        "male",
        "chatterbox",
        "qwen-fr-henri",
      ),
      voice(
        "lab-chatterbox-charline",
        "Référence Charline",
        "female",
        "chatterbox",
        "qwen-fr-charline",
      ),
    ],
  },
  {
    id: "qwen-reference",
    name: "Qwen · Clonage français",
    description:
      "Références françaises fixes. Pas de contrôle émotionnel direct : comparez identité et naturel.",
    engine: "qwen-1.7b",
    experimental: true,
    setup: "powershell -File scripts/install_qwen_tts.ps1 -FrenchVoices",
    voices: [
      voice(
        "qwen-fr-denise",
        "Référence Denise",
        "female",
        "qwen-1.7b",
        "qwen-fr-denise",
      ),
      voice(
        "qwen-fr-henri",
        "Référence Henri",
        "male",
        "qwen-1.7b",
        "qwen-fr-henri",
      ),
      voice(
        "qwen-fr-charline",
        "Référence Charline",
        "female",
        "qwen-1.7b",
        "qwen-fr-charline",
      ),
    ],
  },
  {
    id: "qwen-custom",
    name: "Qwen · Expressif",
    description:
      "Anciens préréglages expressifs. Timbres chinois ou anglais : l’accent français est à évaluer, jamais présumé.",
    engine: "qwen-1.7b",
    experimental: true,
    setup: "powershell -File scripts/install_qwen_tts.ps1 -Expressive",
    voices: [
      voice("qwen-custom-vivian", "Vivian", "female", "qwen-1.7b"),
      voice("qwen-custom-ryan", "Ryan", "male", "qwen-1.7b"),
      voice("qwen-custom-serena", "Serena", "female", "qwen-1.7b"),
    ],
  },
  {
    id: "qwen-design",
    name: "Qwen · VoiceDesign",
    description:
      "Description fixe par personne. Une identité générative peut encore varier entre les répliques.",
    engine: "qwen-1.7b",
    experimental: true,
    setup: "powershell -File scripts/install_qwen_tts.ps1 -Designed",
    voices: [
      voice("qwen-design-claire", "Claire", "female", "qwen-1.7b"),
      voice("qwen-design-thomas", "Thomas", "male", "qwen-1.7b"),
      voice("qwen-design-ines", "Inès", "female", "qwen-1.7b"),
    ],
  },
  {
    id: "qwen-custom-natural",
    name: "Qwen · Expressif · Naturel",
    description:
      "Mêmes personnages expressifs, jeu mesuré et échantillonnage reproductible. Les scènes planifiées motivent chaque changement de ton. Accent à vérifier.",
    engine: "qwen-1.7b",
    experimental: true,
    delivery: "natural",
    setup: "powershell -File scripts/install_qwen_tts.ps1 -Expressive",
    voices: [
      voice("qwen-natural-vivian", "Vivian · naturelle", "female", "qwen-1.7b"),
      voice("qwen-natural-ryan", "Ryan · naturel", "male", "qwen-1.7b"),
      voice("qwen-natural-serena", "Serena · naturelle", "female", "qwen-1.7b"),
    ],
  },
  {
    id: "qwen-design-anchored",
    name: "Qwen · VoiceDesign · Voix ancrées",
    description:
      "Conserve la première réplique enregistrée de chaque voix VoiceDesign comme référence pour les suivantes. Design puis clonage : identité plus stable, sans contrôle émotionnel direct.",
    engine: "qwen-1.7b",
    experimental: true,
    setup:
      "Générez d’abord un échantillon VoiceDesign pour les voix à comparer, et préparez Qwen Base avec scripts/install_qwen_tts.ps1 -FrenchVoices.",
    voices: [
      voice("qwen-anchor-claire", "Claire · ancrée", "female", "qwen-1.7b"),
      voice("qwen-anchor-thomas", "Thomas · ancré", "male", "qwen-1.7b"),
      voice("qwen-anchor-ines", "Inès · ancrée", "female", "qwen-1.7b"),
    ],
  },
  {
    id: "piper",
    name: "Piper · Français local",
    description:
      "Voix françaises fixes et lecture sobre. Un point de comparaison pour l’articulation.",
    engine: "piper",
    experimental: false,
    voices: [
      voice("fr_FR-siwis-medium", "Siwis", "female", "piper"),
      voice("fr_FR-upmc-medium", "UPMC", "male", "piper"),
    ],
  },
  {
    id: "bark",
    name: "Bark Small · Préréglages français",
    description:
      "Essai génératif : des sons ou des mots non prévus peuvent apparaître. Le genre des préréglages doit être vérifié à l’écoute.",
    engine: "bark",
    experimental: true,
    setup:
      "data/venvs/qwen3-tts/Scripts/python.exe scripts/prepare_bark_tts.py",
    voices: [
      voice("bark-fr-0", "Préréglage français 0", "female", "bark"),
      voice("bark-fr-1", "Préréglage français 1", "male", "bark"),
      voice("bark-fr-2", "Préréglage français 2", "female", "bark"),
    ],
  },
];
export function labCast(profile: LabProfile, scenario: LabScenario) {
  const counts = { female: 0, male: 0 };
  return Object.fromEntries(
    scenario.speakers.map((speaker) => {
      const available = profile.voices.filter(
        (item) => item.gender === speaker.gender,
      );
      const selected = available[counts[speaker.gender]++];
      if (!selected)
        throw new Error(
          `Ce moteur n’a pas assez de voix distinctes pour ${scenario.title}.`,
        );
      return [speaker.id, selected];
    }),
  );
}
export const labMetrics = [
  {
    key: "accent",
    label: "Prononciation française",
    low: "Accent étranger marqué",
    high: "Français naturel",
  },
  {
    key: "identity",
    label: "Identité des voix",
    low: "La personne change de voix",
    high: "Chaque personne garde sa voix",
  },
  {
    key: "naturalness",
    label: "Naturel de l’échange",
    low: "Robotique ou surjoué",
    high: "Simple et crédible",
  },
  {
    key: "fidelity",
    label: "Respect du texte",
    low: "Mots ajoutés ou manquants",
    high: "Texte fidèlement prononcé",
  },
] as const;
export type LabRating = {
  scores: Partial<Record<(typeof labMetrics)[number]["key"], number>>;
  englishAccent: boolean;
  notes: string;
  verdict: "unreviewed" | "keep" | "reject";
};
export const emptyLabRating = (): LabRating => ({
  scores: {},
  englishAccent: false,
  notes: "",
  verdict: "unreviewed",
});
export type LabAvailability = {
  id: string;
  available: boolean;
  reason: string;
};
export type LabRun = {
  id: string;
  profile: LabProfile;
  scenario: LabScenario;
  cast: Record<string, LabVoice>;
  order: "speaker" | "dialogue";
  status: "queued" | "running" | "ready" | "failed";
  createdAt: string;
  completedAt?: string;
  generationSeconds?: number;
  progress: {
    completed: number;
    total: number;
    stage: string;
    speaker?: string;
    device?: string;
  };
  audio?: {
    url: string;
    duration: number;
    segments: {
      turnIndex: number;
      speakerId: string;
      start: number;
      end: number;
    }[];
  };
  error?: string;
  rating: LabRating;
  replacesId?: string;
  anchors?: Record<
    string,
    {
      voiceId: string;
      sourceVoiceId: string;
      sourceRunId: string;
      sourceTurnIndex: number;
      text: string;
    }
  >;
  direction: string;
  performanceDirections?: string[];
  phraseDirections?: string[][];
  pacing?: {
    turnIndex: number;
    unitIndex: number;
    wpm: number;
    attempts: number;
    review: boolean;
  }[];
  elevenlabs?: {
    config: ElevenLabConfig;
    quote: ElevenLabQuote;
    requestId?: string;
    chargedCredits?: number;
    balanceAfter?: number;
  };
};
export function labGenerationOrder(
  scenario: LabScenario,
  order: LabRun["order"],
) {
  const indexes = scenario.turns.map((_, index) => index);
  return order === "dialogue"
    ? indexes
    : indexes.sort(
        (a, b) =>
          scenario.speakers.findIndex(
            (s) => s.id === scenario.turns[a].speakerId,
          ) -
          scenario.speakers.findIndex(
            (s) => s.id === scenario.turns[b].speakerId,
          ),
      );
}
export const labDirection =
  "Prononcez uniquement le texte fourni, en français de France, avec une articulation française, des liaisons naturelles et une intonation conversationnelle mesurée. Gardez la même identité vocale et un débit régulier au fil de l’échange. Laissez le sens guider légèrement la prosodie, sans ralentissement, accélération ni changement émotionnel arbitraire. Une question pratique reste une simple demande d’information ; un remerciement ne devient pas une exclamation enthousiaste. Pas de jeu théâtral, de rire, de soupir, de mots ajoutés ni de fond sonore. Ne prononcez une hésitation que si elle figure dans le texte. Les indications de contexte ne doivent jamais être lues.";

export const labPlannedDirection =
  "Interprétation planifiée : état distinct pour chaque personnage, transitions motivées par la scène, identité vocale constante et gestes vocaux uniquement aux moments prévus.";

/** Reject incomplete performance plans before starting GPU work. */
export function validateLabPerformance(scenario: LabScenario) {
  const plan = scenario.scene?.performance;
  if (!plan) return;
  let next = 0;
  const ids = new Set<string>();
  for (const beat of plan.beats) {
    if (
      ids.has(beat.id) ||
      beat.start !== next ||
      !Number.isInteger(beat.end) ||
      beat.end < beat.start ||
      beat.end >= scenario.turns.length ||
      !beat.trigger.trim()
    )
      throw new Error(
        "Le plan d’interprétation doit couvrir le dialogue dans l’ordre, avec une cause pour chaque transition.",
      );
    ids.add(beat.id);
    for (const speaker of scenario.speakers)
      if (!plan.anchors[speaker.id]?.trim() || !beat.states[speaker.id]?.trim())
        throw new Error(
          "Chaque personnage doit garder son identité et son propre état dans chaque étape.",
        );
    next = beat.end + 1;
  }
  if (next !== scenario.turns.length)
    throw new Error("Le plan d’interprétation est incomplet.");
  scenario.turns.forEach((turn, index) => {
    if (turn.phrasing) {
      if (
        !turn.phrasing.length ||
        turn.phrasing
          .map((unit) => unit.text.trim())
          .join(" ")
          .replace(/\s+/g, " ") !== turn.text.trim().replace(/\s+/g, " ")
      )
        throw new Error(
          "Le phrasé doit conserver exactement le texte de la réplique.",
        );
      turn.phrasing.forEach((unit, unitIndex) => {
        if (
          !unit.text.trim() ||
          !Number.isInteger(unit.pauseMs) ||
          unit.pauseMs < 0 ||
          unit.pauseMs > 1500 ||
          (unit.pauseMs > 0 && !unit.reason?.trim()) ||
          (unitIndex === turn.phrasing!.length - 1 && unit.pauseMs !== 0)
        )
          throw new Error(
            "Chaque pause intérieure doit être motivée et la dernière phrase ne doit pas ajouter de pause finale.",
          );
      });
    }
    if (!turn.purpose?.trim())
      throw new Error("Chaque réplique planifiée doit avoir une intention.");
    if (
      turn.cue &&
      (!Number.isInteger(turn.cue.triggerTurn) ||
        turn.cue.triggerTurn < 0 ||
        turn.cue.triggerTurn >= index ||
        !turn.cue.reason.trim() ||
        !turn.cue.delivery.trim())
    )
      throw new Error(
        "Un effet expressif doit être justifié par un événement déjà établi dans le dialogue.",
      );
  });
}

export function labPerformanceAt(scenario: LabScenario, index: number) {
  const plan = scenario.scene?.performance;
  if (!plan) return undefined;
  const turn = scenario.turns[index];
  const beat = plan.beats.find(
    (item) => item.start <= index && index <= item.end,
  );
  if (!turn || !beat) throw new Error("Étape d’interprétation inconnue.");
  let previous = index - 1;
  while (previous >= 0 && scenario.turns[previous].speakerId !== turn.speakerId)
    previous--;
  const previousBeat = plan.beats.find(
    (item) => item.start <= previous && previous <= item.end,
  );
  return {
    beat,
    state: beat.states[turn.speakerId],
    previousState: previousBeat?.states[turn.speakerId],
    identity: plan.anchors[turn.speakerId],
    delivery:
      beat.channel === "quiet"
        ? "Parole à voix basse pour respecter les lecteurs, articulation claire."
        : "Voix parlée à volume ordinaire, claire et détendue.",
    cue: turn.cue,
  };
}

export function labTurnDirection(
  scenario: LabScenario,
  index: number,
  natural = false,
) {
  const turn = scenario.turns[index];
  if (!turn) throw new Error("Réplique de test inconnue.");
  const speaker = scenario.speakers.find((item) => item.id === turn.speakerId)!;
  const performance = labPerformanceAt(scenario, index);
  if (performance)
    return [
      "Jouez une conversation naturelle en français de France. Prononcez uniquement le texte fourni ; les indications suivantes ne se lisent pas. Le jeu reste léger et le débit habituel.",
      `Identité constante : ${performance.identity} La situation change l’expression, pas la personne ni son timbre.`,
      `Relation : ${scenario.scene!.performance!.relationship}`,
      `Fil de la conversation : ${scenario.scene!.progression}`,
      `Événement actuel : ${performance.beat.trigger}`,
      performance.previousState &&
        `Votre état à votre dernière prise de parole : ${performance.previousState}`,
      `Votre état maintenant, à vous uniquement : ${performance.state}`,
      `Intention de cette réplique : ${turn.purpose}`,
      `Parole : ${performance.delivery}`,
      turn.cue
        ? `Geste vocal prévu : ${turn.cue.delivery} Motif : ${turn.cue.reason}`
        : "Gardez une parole continue avec une intonation liée au sens ; cette réplique ne prévoit pas de geste vocal ajouté.",
    ]
      .filter(Boolean)
      .join("\n");
  if (natural)
    return [
      "Conversation quotidienne en français de France. Une voix posée, aimable et directe. Une intonation légère, un débit habituel et régulier, des pauses courtes liées au sens. Prononcez uniquement le texte fourni.",
      `Situation : ${scenario.scene?.setting || scenario.description}`,
      scenario.scene &&
        `Fil de la conversation : ${scenario.scene.progression}`,
      `Votre rôle : ${speaker.role || speaker.name}`,
    ]
      .filter(Boolean)
      .join("\n");
  return [
    labDirection,
    `Contexte non prononcé : ${scenario.scene?.setting || scenario.description}`,
    scenario.scene &&
      `Déroulement de l’échange : ${scenario.scene.progression}`,
    scenario.scene &&
      `Interprétation de la scène entière : ${scenario.scene.delivery}`,
    `Personnage : ${speaker.name}. ${speaker.role || "Une personne dans un échange quotidien."}`,
    index > 0 &&
      scenario.turns[index - 1].purpose &&
      `Ce qui précède dans le dialogue : ${scenario.turns[index - 1].purpose}`,
    turn.purpose && `Fonction de cette réplique : ${turn.purpose}`,
    "Répondez au point où en est le dialogue, même si les enregistrements sont préparés par personne. Prononcez seulement le texte de la réplique, jamais le contexte.",
  ]
    .filter(Boolean)
    .join("\n");
}
