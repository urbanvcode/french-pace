// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { LabScenario } from "./audio-lab";
import { libraryScene } from "./audio-lab-library-scene";

/** A comparison copy: keep the earlier performance and recording available. */
export const phrasedLibraryScene: LabScenario = {
  ...libraryScene,
  id: "library-cinema-phrased",
  title: "De la bibliothèque au cinéma · Phrasé guidé",
  description:
    "Même dialogue : repères vocaux plus courts, volume lié au lieu, pauses motivées et contrôle des ralentissements excessifs.",
  scene: {
    ...libraryScene.scene!,
    performance: {
      ...libraryScene.scene!.performance!,
      rendering: "guided-v1",
      beats: libraryScene.scene!.performance!.beats.map((beat) => ({
        ...beat,
        place:
          beat.channel === "quiet"
            ? "Dans la salle de lecture, à côté des lecteurs."
            : "Dehors, dans la cour de la bibliothèque.",
      })),
    },
  },
  turns: libraryScene.turns.map((turn, index) => {
    const pairs: Record<number, [string, string, number, string]> = {
      2: [
        "Voilà, on peut parler normalement ici.",
        "La séance commence bien à dix-neuf heures ?",
        230,
        "Passer du changement de lieu à une nouvelle question.",
      ],
      3: [
        "Oui. Mais… je viens de voir la date.",
        "J’ai réservé pour demain, pas pour ce soir.",
        450,
        "Laisser le temps de constater l’erreur avant de l’expliquer.",
      ],
      4: [
        "Ah, d’accord. Moi, je suis libre demain aussi.",
        "On peut simplement décaler notre sortie.",
        180,
        "Passer du constat de disponibilité à la proposition.",
      ],
      5: [
        "Ça ne te dérange vraiment pas ?",
        "Je croyais avoir tout compliqué.",
        260,
        "Laisser respirer la question avant d’expliquer son inquiétude.",
      ],
      7: [
        "D’accord, celle-là, je l’ai méritée.",
        "Demain, je vérifie la date avant de partir.",
        260,
        "Terminer la réaction amusée puis revenir à la décision pratique.",
      ],
      8: [
        "Alors, demain à dix-huit heures et demie devant le cinéma.",
        "Je t’envoie un rappel avec l’adresse.",
        230,
        "Séparer le rendez-vous de la promesse d’envoyer l’adresse.",
      ],
    };
    const pair = pairs[index];
    return pair
      ? {
          ...turn,
          phrasing: [
            { text: pair[0], pauseMs: pair[2], reason: pair[3] },
            { text: pair[1], pauseMs: 0 },
          ],
        }
      : { ...turn };
  }),
};

export function labSpeechUnits(scenario: LabScenario, index: number) {
  const turn = scenario.turns[index];
  return turn.phrasing || [{ text: turn.text, pauseMs: 0 }];
}

export function labPhraseDirection(
  scenario: LabScenario,
  index: number,
  unitIndex: number,
) {
  const turn = scenario.turns[index],
    plan = scenario.scene!.performance!;
  const beat = plan.beats.find(
    (item) => item.start <= index && index <= item.end,
  )!;
  return [
    "Français de France. Une conversation réelle, avec des phrases liées et un rythme de parole habituel. Gardez votre timbre, votre registre et votre articulation de personnage.",
    `Identité : ${plan.anchors[turn.speakerId]}`,
    `Relation : ${plan.relationship}`,
    `Lieu MAINTENANT : ${beat.place}`,
    beat.channel === "quiet"
      ? "Volume : parole discrète mais articulée, pour respecter les lecteurs."
      : "Volume : voix parlée sonore et claire, avec une phonation soutenue. Le rythme et les voyelles restent ceux d’une conversation ordinaire.",
    `Situation actuelle : ${beat.trigger}`,
    `Votre état : ${beat.states[turn.speakerId]}`,
    `Intention : ${turn.purpose}`,
    unitIndex === 0 && turn.cue
      ? `Expression prévue : ${turn.cue.delivery} ${turn.cue.reason}`
      : "Expression : intonation légère liée au sens, parole ordinaire.",
    unitIndex > 0 && turn.cue
      ? "La réaction amusée est terminée ; reprenez la parole normale du même personnage."
      : "",
    "Prononcez uniquement le texte de ce groupe de sens. La respiration entre les groupes est prise en charge séparément.",
  ]
    .filter(Boolean)
    .join("\n");
}

export function labPace(
  text: string,
  pcm: Buffer,
  quiet: boolean,
  gesture: boolean,
) {
  const words =
    text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)?.length || 0;
  const seconds = pcm.length / 48000;
  const wpm = (words / Math.max(seconds, 0.01)) * 60;
  const minimum = quiet || gesture ? 85 : 108;
  return {
    wpm,
    slow: words >= 4 && wpm < minimum,
    penalty: words < 4 ? 0 : Math.max(0, minimum - wpm, wpm - 210),
  };
}
