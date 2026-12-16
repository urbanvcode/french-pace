// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { Activity } from "../../src/lib/schedule/planner";
import type { SpeakingExercise } from "../../src/lib/schedule/speaking-content";

export const speakingActivity: Activity = {
  id: "speaking-task2",
  skill: "speaking",
  category: "speaking",
  title: "Se renseigner sur un atelier",
  minutes: 20,
  cefrLevel: "B1",
  objective: "Poser des questions pour choisir un atelier de cuisine.",
  speakingTask: { exam: "tcf", task: "task2" },
};

const questions = [
  [
    "Bonjour, vous souhaitez des renseignements sur notre atelier ?",
    "Hello, would you like information about our workshop?",
    "Ask politely about the timetable.",
    "Pourriez-vous préciser les horaires ?",
    "Could you clarify the timetable?",
  ],
  [
    "L’atelier a lieu le samedi de dix à douze heures.",
    "The workshop is on Saturday from ten to twelve.",
    "Ask how much the workshop costs.",
    "Combien coûte cet atelier ?",
    "How much does this workshop cost?",
  ],
  [
    "Le prix est de trente euros par personne.",
    "The price is thirty euros per person.",
    "Ask whether the ingredients are included.",
    "Les ingrédients sont-ils compris ?",
    "Are the ingredients included?",
  ],
  [
    "Oui, nous fournissons les ingrédients et les ustensiles.",
    "Yes, we provide ingredients and utensils.",
    "Ask whether beginners can take part.",
    "Est-ce accessible aux débutants ?",
    "Is it accessible to beginners?",
  ],
  [
    "Bien sûr, aucune expérience n’est nécessaire.",
    "Of course, no experience is required.",
    "Ask how to register.",
    "Comment puis-je m’inscrire ?",
    "How can I register?",
  ],
  [
    "Vous pouvez réserver votre place sur notre site.",
    "You can book your place on our website.",
    "Thank the person for the information.",
    "Merci pour ces précisions !",
    "Thank you for these details!",
  ],
  [
    "Il reste encore quelques places pour samedi.",
    "There are still a few places for Saturday.",
    "Ask how many participants there will be.",
    "Combien serons-nous dans le groupe ?",
    "How many of us will be in the group?",
  ],
  [
    "Nous accueillons huit participants au maximum.",
    "We welcome a maximum of eight participants.",
    "Ask whether you should bring an apron.",
    "Dois-je apporter un tablier ?",
    "Should I bring an apron?",
  ],
  [
    "Nous prêtons un tablier à chaque participant.",
    "We lend each participant an apron.",
    "Ask whether you can cancel the booking.",
    "Puis-je annuler ma réservation ?",
    "Can I cancel my booking?",
  ],
  [
    "Oui, jusqu’à deux jours avant l’atelier.",
    "Yes, until two days before the workshop.",
    "Ask whether cancellation is free.",
    "L’annulation est-elle gratuite ?",
    "Is cancellation free?",
  ],
];

function exercise(
  exam: "tcf" | "tef",
  task: string,
  count: number,
): SpeakingExercise {
  return {
    format: "speaking",
    title: "Un atelier de cuisine pour samedi",
    activityMission:
      "Vous téléphonez à une association pour choisir votre atelier de cuisine.",
    instructions:
      "Vous téléphonez à l’association. Posez des questions pour savoir si cet atelier vous convient.",
    instructionsEnglish:
      "You are calling the association. Ask questions to find out whether this workshop suits you.",
    situation:
      "Annonce : atelier de cuisine le samedi, au centre du quartier. Tous niveaux. Appelez pour connaître les horaires, le prix et les conditions d’inscription.",
    role: "Vous appelez l’association du quartier.",
    goal: "Savoir si l’atelier vous convient et comment vous inscrire.",
    task: { exam, task },
    partner: { name: "Camille", gender: "female", role: "Accueil de l’association" },
    turns: questions
      .slice(0, count)
      .map(
        (
          [partnerFrench, partnerEnglish, cueEnglish, french, english],
          index,
        ) => {
          // Two natural ways (model first) and one trap, at varied positions.
          const trap = index % 3;
          const ways = [
            {
              french,
              english,
              fits: true,
              note: "Direct et poli : la formulation la plus simple ici.",
            },
            {
              french: `Excusez-moi, j’ai une question : ${french.charAt(0).toLocaleLowerCase("fr")}${french.slice(1)}`,
              english: `Excuse me, I have a question: ${english}`,
              fits: true,
              note: "Plus développé : vous annoncez votre question avant de la poser.",
            },
          ];
          const options = [...ways];
          options.splice(trap, 0, {
            french: "Je voudrais proposer un autre atelier.",
            english: "I would like to suggest another workshop.",
            fits: false,
            note: "Vous changez de sujet au lieu de demander l’information.",
          });
          return {
            partnerFrench,
            partnerEnglish,
            intent: `Question ${index + 1}`,
            cueEnglish,
            options,
            keyPhrase: {
              french,
              english,
              tiles: french.split(" "),
              distractors: ["demain", "toujours"],
            },
            sayIt: "Faites monter la voix à la fin de la question.",
          };
        },
      ),
    phraseBank: [
      {
        french: "Pourriez-vous préciser",
        english: "Could you clarify",
        use: "Demander une précision poliment.",
      },
      { french: "D’abord", english: "First", use: "Commencer votre demande." },
      {
        french: "Ensuite",
        english: "Next",
        use: "Passer à une autre question.",
      },
      {
        french: "En revanche",
        english: "On the other hand",
        use: "Introduire une différence.",
      },
      {
        french: "Si j’ai bien compris",
        english: "If I understood correctly",
        use: "Vérifier une information.",
      },
      {
        french: "Merci pour ces précisions",
        english: "Thank you for these details",
        use: "Terminer l’échange poliment.",
      },
    ],
    checklist: [
      "J’ai posé des questions précises sur l’atelier.",
      "J’ai demandé une précision utile.",
      "J’ai gardé un ton poli.",
      "J’ai vérifié les conditions d’inscription.",
    ],
  };
}

export const tcfSpeakingExercise = exercise("tcf", "task2", 6);
export const tefSpeakingExercise = exercise("tef", "sectionA", 10);
