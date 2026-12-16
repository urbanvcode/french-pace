// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { LabScenario } from "./audio-lab";

export const earlyHotelScene: LabScenario = {
  id: "hotel-early-departure",
  title: "Un départ matinal · trois personnages",
  description:
    "Une voyageuse, un réceptionniste et son collègue organisent un départ tôt : panier petit déjeuner et taxi. Un seul essai court à régler ensemble.",
  speakers: [
    {
      id: "camille",
      name: "Camille",
      gender: "female",
      role: "Voyageuse seule, polie et pratique ; son train part tôt.",
    },
    {
      id: "hugo",
      name: "Hugo",
      gender: "male",
      role: "Réceptionniste aimable, posé ; il confirme la réservation et propose une solution.",
    },
    {
      id: "paul",
      name: "Paul",
      gender: "male",
      role: "Collègue de réception, précis et professionnel ; il prépare le panier et organise le taxi.",
    },
  ],
  turns: [
    {
      speakerId: "camille",
      text: "Bonsoir, j’ai une réservation au nom de Martin pour deux nuits.",
      purpose: "Présenter sa réservation calmement.",
      pauseMs: 300,
    },
    {
      speakerId: "hugo",
      text: "Bonsoir, madame Martin. Votre chambre est prête. Le petit déjeuner commence à sept heures.",
      purpose: "Accueillir et donner une information pratique.",
      pauseMs: 300,
    },
    {
      speakerId: "camille",
      text: "Ah… mon train part à sept heures. Je dois quitter l’hôtel vers six heures et demie.",
      purpose:
        "Constater un problème concret ; hésitation brève, sans panique.",
      pauseMs: 300,
    },
    {
      speakerId: "hugo",
      text: "On peut vous préparer un panier à emporter. Paul, tu peux t’en occuper pour demain matin ?",
      purpose: "Proposer une solution rassurante puis inclure son collègue.",
      pauseMs: 300,
      audioCues: [
        {
          before:
            "On peut vous préparer un panier à emporter. Paul, tu peux t’en occuper pour demain matin ?",
          tag: "reassuring",
          reason:
            "Camille vient de signaler que son départ précède le petit déjeuner ; Hugo propose une solution concrète.",
          triggerTurn: 2,
        },
      ],
    },
    {
      speakerId: "paul",
      text: "Oui, bien sûr. Vous préférez un fruit ou un yaourt avec votre sandwich ?",
      purpose: "Accepter la tâche et demander une préférence.",
      pauseMs: 300,
    },
    {
      speakerId: "camille",
      text: "Un fruit, s’il vous plaît. Et est-ce que vous pourriez appeler un taxi ?",
      purpose: "Répondre puis demander un service lié au départ.",
      pauseMs: 300,
    },
    {
      speakerId: "paul",
      text: "Oui. Je le réserve pour six heures vingt : vous aurez le temps de récupérer votre panier.",
      purpose: "Prévoir un horaire cohérent et une petite marge.",
      pauseMs: 300,
    },
    {
      speakerId: "hugo",
      text: "Parfait. Voici votre clé. L’ascenseur est juste derrière vous.",
      purpose: "Revenir aux informations ordinaires de l’arrivée.",
      pauseMs: 300,
      audioCues: [
        {
          before:
            "Parfait. Voici votre clé. L’ascenseur est juste derrière vous.",
          tag: "speaking normally",
          reason:
            "Le panier et le taxi sont organisés ; Hugo revient aux indications de la chambre.",
          triggerTurn: 6,
        },
      ],
    },
    {
      speakerId: "camille",
      text: "Merci, c’est parfait. Je peux partir l’esprit tranquille. Bonne soirée !",
      purpose: "Remercier avec un soulagement discret.",
      pauseMs: 300,
      audioCues: [
        {
          before:
            "Merci, c’est parfait. Je peux partir l’esprit tranquille. Bonne soirée !",
          tag: "warmly",
          reason:
            "Le panier et le taxi répondent aux besoins de Camille ; elle remercie simplement.",
          triggerTurn: 7,
        },
      ],
    },
    {
      speakerId: "paul",
      text: "Bonne soirée, madame Martin. À demain matin.",
      purpose: "Clore aimablement sans rire ou chuchoter.",
      pauseMs: 0,
    },
  ],
  scene: {
    setting:
      "À la réception d’un hôtel calme, le soir. Camille parle face à face avec Hugo ; Paul, son collègue, se tient au même comptoir.",
    progression:
      "Camille arrive. Le petit déjeuner commence après son départ nécessaire. Hugo propose un panier et sollicite Paul, qui précise le contenu puis réserve un taxi. Ils terminent l’arrivée et se saluent.",
    delivery:
      "Français clair, débit conversationnel régulier. Une hésitation écrite au constat de l’horaire. Rassurer en proposant une solution, puis revenir au ton professionnel. Remerciement chaleureux mais retenu. Aucun rire ou chuchotement motivé ici.",
    performance: {
      relationship:
        "Une cliente et deux collègues de réception, courtois et à distance professionnelle.",
      anchors: {
        camille:
          "Voyageuse seule, polie et pratique ; son train part tôt. Même timbre et même identité pendant toute la scène.",
        hugo: "Réceptionniste aimable, posé ; il confirme la réservation et propose une solution. Même timbre et même identité pendant toute la scène.",
        paul: "Collègue de réception, précis et professionnel ; il prépare le panier et organise le taxi. Même timbre et même identité pendant toute la scène.",
      },
      beats: [
        {
          id: "arrival",
          start: 0,
          end: 1,
          trigger: "Camille arrive avec une réservation.",
          channel: "normal",
          states: {
            camille: "Échange professionnel ordinaire.",
            hugo: "Échange professionnel ordinaire.",
            paul: "Échange professionnel ordinaire.",
          },
        },
        {
          id: "early-departure",
          start: 2,
          end: 4,
          trigger:
            "Son train part avant le service du petit déjeuner ; le personnel propose un panier.",
          channel: "normal",
          states: {
            camille:
              "Camille réfléchit à son départ ; le personnel reste pratique et serviable.",
            hugo: "Camille réfléchit à son départ ; le personnel reste pratique et serviable.",
            paul: "Camille réfléchit à son départ ; le personnel reste pratique et serviable.",
          },
        },
        {
          id: "arrangements",
          start: 5,
          end: 7,
          trigger:
            "Camille demande un taxi ; Paul organise une marge avant le départ.",
          channel: "normal",
          states: {
            camille: "Les détails sont résolus calmement.",
            hugo: "Les détails sont résolus calmement.",
            paul: "Les détails sont résolus calmement.",
          },
        },
        {
          id: "closing",
          start: 8,
          end: 9,
          trigger: "Les dispositions conviennent à Camille.",
          channel: "normal",
          states: {
            camille: "Remerciement légèrement chaleureux et conclusion polie.",
            hugo: "Remerciement légèrement chaleureux et conclusion polie.",
            paul: "Remerciement légèrement chaleureux et conclusion polie.",
          },
        },
      ],
    },
  },
};
