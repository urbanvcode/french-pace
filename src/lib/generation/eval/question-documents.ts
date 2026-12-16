// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { QuestionsInput } from "../recipes/questions";

/** Two original documents for the questions eval, one reading and one listening (B1). */
export const evalReadingInput: QuestionsInput = {
  level: "B1",
  mission: "Comprendre un article court sur un changement dans la vie d’un quartier et distinguer faits, opinions et conséquences.",
  document: {
    kind: "reading",
    title: "Le marché du jeudi change d’horaires",
    passages: [
      {
        title: "Le marché du jeudi change d’horaires",
        text: "Depuis le premier septembre, le marché du quartier Saint-Roch ouvre à seize heures au lieu de huit heures. La mairie explique que cette décision répond à une demande ancienne des habitants qui travaillent la journée et ne pouvaient jamais y faire leurs courses. « Avant, je passais devant les stands le matin en courant vers le tramway, raconte Nadia, infirmière. Maintenant, je rentre à pied et je choisis tranquillement mes légumes. »\n\nTous les commerçants ne sont pas aussi enthousiastes. Paul, qui vend du fromage depuis vingt ans, a dû changer son organisation : il se lève plus tard, mais il termine à vingt heures et ne voit presque plus ses enfants avant le dîner. Il reconnaît pourtant que la fréquentation a augmenté d’environ un tiers pendant le premier mois. Une marchande de fruits, Clara, est plus inquiète : ses clients âgés, qui venaient le matin, ont presque disparu, et elle craint de perdre sa clientèle fidèle avant l’hiver.\n\nPour répondre à ces critiques, la mairie a promis d’organiser un petit marché de producteurs le samedi matin, à titre d’essai. Elle publiera un bilan en décembre et décidera alors si le nouvel horaire reste en place. Si la majorité des commerçants le demande, les anciens horaires pourraient revenir dès janvier.",
      },
    ],
  },
};

export const evalListeningInput: QuestionsInput = {
  level: "B1",
  mission: "Comprendre une conversation pratique entre collègues qui organisent un déplacement et décident d’un plan.",
  document: {
    kind: "listening",
    title: "Un déplacement à Lyon",
    speakers: [
      { id: "s1", name: "Camille" },
      { id: "s2", name: "Hugo" },
    ],
    turns: [
      { speakerId: "s1", text: "Salut Hugo, tu as vu le mail de la direction ? On doit aller à Lyon jeudi pour présenter le projet." },
      { speakerId: "s2", text: "Oui, je l’ai lu ce matin. Le rendez-vous est à quatorze heures, mais je ne sais pas encore comment on y va." },
      { speakerId: "s1", text: "Moi, je pensais au train. Il y en a un à sept heures quarante qui arrive à neuf heures cinquante, ce serait confortable." },
      { speakerId: "s2", text: "C’est très tôt, et on aurait plus de quatre heures à attendre. En plus, le billet coûte quatre-vingt-quinze euros." },
      { speakerId: "s1", text: "C’est vrai. Et si on prenait celui de onze heures ? Il est à soixante-huit euros, et on arriverait vers treize heures." },
      { speakerId: "s2", text: "Ça me paraît mieux, mais treize heures, c’est un peu juste si le train a du retard. Je préfère garder une marge." },
      { speakerId: "s1", text: "Alors la voiture ? On partirait à huit heures et demie, on s’arrêterait pour déjeuner en route." },
      { speakerId: "s2", text: "Je n’aime pas trop conduire cinq heures aller-retour, et le parking près du client est cher. Je crois que le train reste plus raisonnable." },
      { speakerId: "s1", text: "D’accord. Alors prenons celui de neuf heures vingt. Je regarde le prix tout de suite… Il est à soixante-dix-huit euros." },
      { speakerId: "s2", text: "Parfait, ça nous laisse le temps de déjeuner près de la gare. Tu peux réserver les deux billets ?" },
      { speakerId: "s1", text: "Oui, je m’en occupe. Toi, peux-tu préparer le diaporama et l’envoyer à la direction mercredi soir ?" },
      { speakerId: "s2", text: "Bien sûr. Je vais aussi imprimer le budget en deux exemplaires, au cas où le client le demande." },
      { speakerId: "s1", text: "Très bien. N’oublie pas de vérifier le dernier chiffre du budget, il y avait une erreur dans la version de lundi." },
      { speakerId: "s2", text: "C’est noté, je corrige ça avant d’imprimer. On se retrouve jeudi à huit heures quarante-cinq devant la gare, alors ?" },
      { speakerId: "s1", text: "Parfait, à jeudi. Et merci de t’occuper du budget !" },
    ],
  },
};
