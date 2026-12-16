// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ListeningExercise } from "./schedule/listening-content";

export const sceneLabels = {
  studio: "Pièce calme",
  cafe: "Au café",
  office: "Au travail",
  home: "À la maison",
  street: "En ville",
  station: "À la gare",
  nature: "En plein air",
  restaurant: "Au restaurant",
  museum: "Au musée",
  shop: "Dans une boutique",
  school: "À l’école",
  airport: "À l’aéroport",
  rain: "Sous la pluie",
  beach: "Au bord de la mer",
  busycafe: "Café animé",
  busyrestaurant: "Restaurant animé",
  busystation: "Gare animée",
  busystreet: "Rue animée",
  heavyrain: "Pluie soutenue",
  seaside: "Vagues et brise marine",
  bus: "Dans le bus",
  train: "Dans le train ou métro",
  market: "Au marché en plein air",
  supermarket: "Au supermarché",
  reception: "À l’accueil / salle d’attente",
  car: "En voiture",
  cinema: "Dans le hall du cinéma",
};
export type ListeningScene = keyof typeof sceneLabels;
/** Keep supplied recordings in place, including existing filename aliases. */
export const sceneAudioNames: Partial<Record<ListeningScene, string[]>> = {
  nature: ["park", "nature"], bus: ["insidebus", "bus"], train: ["insidetrain", "train"],
  market: ["outdoormarket", "market"], reception: ["reception_waitingroom", "reception"],
  car: ["insidecar", "car"], cinema: ["cinemahall", "cinema"],
};
export const sceneContexts: Record<ListeningScene, string> = {
  studio: "Pièce calme, entretien ou enregistrement sobre ; pas un studio obligatoire.",
  cafe: "Conversation assise dans un café calme.", busycafe: "Conversation dans un café fréquenté, ambiance animée justifiée.",
  office: "Collègues dans un bureau.", home: "Personnes présentes dans un logement.",
  street: "Conversation dehors sur un trottoir calme.", busystreet: "Conversation sur un trottoir fréquenté avec circulation.",
  station: "Conversation dans le hall d’une gare calme, hors du train.", busystation: "Conversation dans le hall fréquenté d’une gare, hors du train.",
  nature: "Parc ou espace vert, conversation en plein air.",
  restaurant: "Conversation à table dans un restaurant calme.", busyrestaurant: "Restaurant fréquenté, service animé.",
  museum: "Conversation dans une galerie de musée.", shop: "Conversation dans une petite boutique.",
  school: "Conversation dans un établissement scolaire.", airport: "Conversation dans un terminal d’aéroport.",
  rain: "Conversation à l’abri pendant une pluie douce.", heavyrain: "Conversation à l’abri pendant une pluie soutenue.",
  beach: "Conversation sur une plage, mer douce.", seaside: "Conversation au bord de la mer avec vagues plus présentes.",
  bus: "Conversation à bord d’un bus en mouvement, pas à l’arrêt de bus.",
  train: "Conversation à bord d’un train ou métro en mouvement, pas sur le quai.",
  market: "Conversation au marché en plein air, pas dans une boutique fermée.",
  supermarket: "Conversation dans les rayons d’un supermarché.",
  reception: "Conversation à un accueil ou dans une salle d’attente.",
  car: "Conversation dans une voiture en mouvement.",
  cinema: "Conversation dans le foyer du cinéma avant ou après une séance, pas dans la salle pendant le film.",
};
export const communicationModes = ["in_person", "phone_call", "voicemail", "announcement", "mixed"] as const;
export const channelLabels = {
  direct: "Voix en présence",
  phone: "Au téléphone",
  voicemail: "Message vocal",
  loudspeaker: "Haut-parleur",
};
export type ListeningChannel = keyof typeof channelLabels;
export function listeningChannel(
  speaker: { channel?: ListeningChannel },
  turn?: { channel?: ListeningChannel },
): ListeningChannel {
  return turn?.channel || speaker.channel || "direct";
}
export const emotionLabels = {
  neutral: "Neutre",
  calm: "Calme",
  curious: "Curieux",
  enthusiastic: "Enthousiaste",
  hesitant: "Hésitant",
  concerned: "Préoccupé",
  amused: "Amusé",
  surprised: "Surpris",
  frustrated: "Frustré",
  relieved: "Soulagé",
};
export type ListeningEmotion = keyof typeof emotionLabels;
export function turnEmotion(turn: {
  text: string;
  emotion?: ListeningEmotion;
}): ListeningEmotion {
  if (turn.emotion) return turn.emotion;
  if (
    /\b(peut-être|hésite|pas sûr|pas certaine|je me demande)\b/iu.test(
      turn.text,
    )
  )
    return "hesitant";
  if (/^(super|génial|excellente idée)\b/iu.test(turn.text))
    return "enthusiastic";
  if (/\?/u.test(turn.text)) return "curious";
  if (/\b(inquiet|problème|malheureusement|attention)\b/iu.test(turn.text))
    return "concerned";
  return "neutral";
}
export function turnDelivery(turn: {
  text: string;
  emotion?: ListeningEmotion;
  intent?: string;
  emotionReason?: string;
}, context?: { personality?: string; intention?: string; baselineEmotion?: ListeningEmotion; previousEmotion?: ListeningEmotion; situation?: string }) {
  const emotion = turnEmotion(turn);
  return {
    pitch:
      turn.intent === "question"
        ? 4
        : turn.intent === "reassure"
          ? -2
          : {
              neutral: 0,
              calm: -2,
              curious: 3,
              enthusiastic: 5,
              hesitant: -1,
              concerned: -3,
              amused: 4,
              surprised: 6,
              frustrated: -1,
              relieved: -2,
            }[emotion],
    rate: {
      neutral: 1,
      calm: 0.97,
      curious: 1.01,
      enthusiastic: 1.035,
      hesitant: 0.95,
      concerned: 0.97,
      amused: 1.03,
      surprised: 1.02,
      frustrated: 1.01,
      relieved: 0.97,
    }[emotion],
    exaggeration: {
      neutral: 0.5,
      calm: 0.4,
      curious: 0.56,
      enthusiastic: 0.68,
      hesitant: 0.43,
      concerned: 0.48,
      amused: 0.75,
      surprised: 0.75,
      frustrated: 0.7,
      relieved: 0.6,
    }[emotion],
    instruction: [
      "Keep a consistent character and vocal identity across this conversation. Use subtle, proportionate emotion, never theatrical mood swings. Stay emotionally grounded in the facts; a new speaker turn is not a new emotional scene. Keep energy and speaking pace consistent unless something meaningful changes. A routine question or agreement needs no dramatic change. Do not invent laughter, sighs or extra words.",
      context ? `Character context (direction only, never speak it): ${JSON.stringify(context)}. Keep the baseline and previous emotional state unless the meaning of this reply motivates a change.` : "",
      turn.emotionReason ? `Reason for this emotional shift (direction only): ${JSON.stringify(turn.emotionReason)}.` : "",
      {
      neutral:
        "Speak naturally as part of a real conversation; vary emphasis with the meaning, never read like a news bulletin.",
      calm: "Speak calmly, warmly and reassuringly with soft natural intonation.",
      curious:
        "Sound genuinely curious and engaged, with a questioning intonation.",
      enthusiastic:
        "Sound happy and enthusiastic, smiling and lively, with clear expressive intonation.",
      hesitant:
        "Sound uncertain and thoughtful, with natural hesitation and restrained questioning inflections.",
      concerned:
        "Sound worried and serious, with thoughtful pauses and concerned intonation.",
      amused:
        "Sound amused and playful, with a smile in your voice, without adding extra laughter or words.",
      surprised:
        "Sound genuinely surprised, with a clear spontaneous change in intonation.",
      frustrated:
        "Sound mildly frustrated and firm, with emphasis on the important words, without shouting.",
      relieved:
        "Sound relieved and warmly reassured, with a relaxed release of tension.",
      }[emotion],
    ].filter(Boolean).join(" "),
  };
}
export function conversationPause(
  turn: ListeningExercise["turns"][number],
  next: ListeningExercise["turns"][number],
) {
  if (turn.pauseAfterMs !== undefined) return turn.pauseAfterMs / 1000;
  const emotion = turnEmotion(next),
    text = turn.text.trim();
  if (
    /^(ensuite|pour finir|à propos|passons|revenons|maintenant)/iu.test(
      next.text.trim(),
    )
  )
    return 0.62;
  if (emotion === "hesitant") return 0.55;
  if (/[?…]$|\.\.\.$/u.test(text)) return 0.46;
  if (turn.speakerId === next.speakerId)
    return /[,;:]$/u.test(text) ? 0.14 : 0.24;
  if (
    /^(oui|non|d’accord|bien sûr|parfait|exactement)[,.!\s]/iu.test(
      next.text.trim(),
    ) &&
    text.length < 150
  )
    return 0.26;
  return text.length > 190 ? 0.43 : 0.34;
}
