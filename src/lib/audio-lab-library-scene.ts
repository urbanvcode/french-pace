// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { LabScenario } from "./audio-lab";

export const libraryScene: LabScenario = {
  id: "library-cinema",
  title: "De la bibliothèque au cinéma",
  description:
    "Deux amis, une erreur de date et une plaisanterie. Voix basse justifiée par le lieu, puis échange ordinaire et amusement partagé.",
  scene: {
    setting:
      "Léa et Marc, amis de longue date, quittent une bibliothèque pour aller au cinéma. Ils commencent dans la salle de lecture, puis sortent dans la cour.",
    progression:
      "Ils retrouvent les billets et sortent. Marc découvre une erreur de date. Léa peut venir le lendemain et propose de décaler la sortie. Elle le taquine gentiment, il accepte la plaisanterie, puis ils confirment le rendez-vous.",
    delivery:
      "Le lieu motive la voix basse au début. Une fois dehors, le volume redevient ordinaire. L’erreur embarrasse légèrement Marc, mais Léa reste pratique. Un seul petit rire est prévu en réponse à sa plaisanterie ; la conclusion est simplement aimable.",
    performance: {
      relationship:
        "Deux amis qui se connaissent bien et se parlent avec confiance.",
      anchors: {
        lea: "Même timbre féminin, même registre et même manière de parler d’un bout à l’autre. Léa est directe et attentive.",
        marc: "Même timbre masculin, même registre et même manière de parler d’un bout à l’autre. Marc est spontané et courtois.",
      },
      beats: [
        {
          id: "reading-room",
          start: 0,
          end: 1,
          channel: "quiet",
          trigger:
            "Ils sont encore à côté des lecteurs : ils parlent bas pour respecter le calme du lieu.",
          states: {
            lea: "Tranquille, elle cherche seulement les billets.",
            marc: "Tranquille, il a retrouvé les billets et souhaite sortir sans déranger.",
          },
        },
        {
          id: "outside",
          start: 2,
          end: 2,
          channel: "normal",
          trigger:
            "Ils viennent de sortir dans la cour ; il n’y a plus de raison de parler bas.",
          states: {
            lea: "Détendue, elle vérifie l’heure de la séance.",
            marc: "Détendu, il regarde les billets.",
          },
        },
        {
          id: "wrong-date",
          start: 3,
          end: 3,
          channel: "normal",
          trigger:
            "Marc vient de lire la date sur les billets et découvre son erreur.",
          states: {
            lea: "À l’écoute, elle vient d’apprendre qu’il y a une erreur.",
            marc: "Légèrement embarrassé par sa propre erreur, il pense avoir compliqué la sortie.",
          },
        },
        {
          id: "solution",
          start: 4,
          end: 5,
          channel: "normal",
          trigger:
            "Léa sait qu’elle est libre le lendemain et propose de décaler la sortie ; Marc entend cette solution avant sa prochaine réponse.",
          states: {
            lea: "Calme et pratique : changer de jour lui convient.",
            marc: "Prudemment rassuré par la proposition de Léa, il vérifie que cela lui convient vraiment.",
          },
        },
        {
          id: "shared-joke",
          start: 6,
          end: 7,
          channel: "normal",
          trigger:
            "La sortie est sauvée ; Léa se permet une petite taquinerie entre amis. Marc comprend qu’elle plaisante.",
          states: {
            lea: "Amusée avec bienveillance, elle taquine son ami.",
            marc: "Rassuré, il accepte la plaisanterie avec un peu d’autodérision.",
          },
        },
        {
          id: "agreement",
          start: 8,
          end: 9,
          channel: "normal",
          trigger:
            "La plaisanterie est terminée ; ils confirment simplement l’heure du lendemain.",
          states: {
            lea: "Détendue, elle fixe le rendez-vous.",
            marc: "Détendu et reconnaissant, il confirme l’accord.",
          },
        },
      ],
    },
  },
  speakers: [
    {
      id: "lea",
      name: "Léa",
      gender: "female",
      role: "Amie de Marc, disponible pour changer le jour de la sortie.",
    },
    {
      id: "marc",
      name: "Marc",
      gender: "male",
      role: "Ami de Léa, il a réservé les billets et découvre son erreur de date.",
    },
  ],
  turns: [
    {
      speakerId: "lea",
      text: "Tu as retrouvé les billets ? On est encore dans la salle de lecture, parlons doucement.",
      pauseMs: 350,
      purpose: "Demander où sont les billets en respectant les lecteurs.",
    },
    {
      speakerId: "marc",
      text: "Oui, ils étaient dans mon livre. Attends, on sort, je ne veux pas déranger les gens qui lisent.",
      pauseMs: 800,
      purpose:
        "Répondre simplement et proposer de sortir pour continuer à parler.",
    },
    {
      speakerId: "lea",
      text: "Voilà, on peut parler normalement ici. La séance commence bien à dix-neuf heures ?",
      pauseMs: 350,
      purpose:
        "Reprendre la conversation à volume ordinaire dans la cour et vérifier l’horaire.",
    },
    {
      speakerId: "marc",
      text: "Oui. Mais… je viens de voir la date. J’ai réservé pour demain, pas pour ce soir.",
      pauseMs: 500,
      purpose:
        "Reconnaître une erreur qui vient d’être découverte, avec un embarras léger.",
    },
    {
      speakerId: "lea",
      text: "Ah, d’accord. Moi, je suis libre demain aussi. On peut simplement décaler notre sortie.",
      pauseMs: 350,
      purpose:
        "Proposer une solution pratique, sans reprendre l’embarras de Marc.",
    },
    {
      speakerId: "marc",
      text: "Ça ne te dérange vraiment pas ? Je croyais avoir tout compliqué.",
      pauseMs: 350,
      purpose:
        "Vérifier que la solution convient à son amie ; sa réponse commence à le rassurer.",
    },
    {
      speakerId: "lea",
      text: "Pas du tout. Ça te laisse une journée de plus pour apprendre à lire la date sur un billet.",
      pauseMs: 350,
      purpose:
        "Taquiner gentiment un ami qui sait maintenant que tout s’arrange.",
    },
    {
      speakerId: "marc",
      text: "D’accord, celle-là, je l’ai méritée. Demain, je vérifie la date avant de partir.",
      pauseMs: 350,
      purpose:
        "Accueillir la plaisanterie avec autodérision, puis reprendre une parole ordinaire.",
      cue: {
        kind: "chuckle",
        triggerTurn: 6,
        reason: "Léa vient de plaisanter sur son erreur de lecture de la date.",
        delivery:
          "Un petit rire bref au début seulement, puis une réponse parlée naturelle.",
      },
    },
    {
      speakerId: "lea",
      text: "Alors, demain à dix-huit heures et demie devant le cinéma. Je t’envoie un rappel avec l’adresse.",
      pauseMs: 350,
      purpose: "Clore la plaisanterie et confirmer les détails du rendez-vous.",
    },
    {
      speakerId: "marc",
      text: "Très bien. Merci pour le changement de programme. À demain.",
      pauseMs: 0,
      purpose:
        "Remercier et prendre congé sur un ton simplement aimable, à volume ordinaire.",
    },
  ],
};
