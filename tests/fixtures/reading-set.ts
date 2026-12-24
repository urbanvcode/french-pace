// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0

/** A question: its four answers with the right one first (the sample mixes them), why, and the text's own words that prove it. */
type Asked = [question: string, right: string, others: [string, string, string], why: string, proof: string];
export type SampleText = { size: "Court" | "Moyen" | "Long"; genre: string; title: string; text: string; questions: Asked[] };

/** One theme, seven kinds of text, from easy to demanding. Written by hand: what the app's own readings must be worth. */
export const TEXTS: SampleText[] = [
  {
    size: "Court", genre: "Affiche", title: "Médiathèque des Tilleuls : travaux d’été",
    text: "À partir du lundi 7 juillet, la médiathèque ferme pour travaux jusqu’au 30 août. Pendant cette période, vous pouvez garder vos livres : aucune pénalité ne sera appliquée.\n\nUn point de prêt provisoire ouvre à la mairie, le mercredi et le samedi matin uniquement. Seules les réservations faites en ligne y seront remises. Pour les ordinateurs, adressez-vous à la maison des associations.",
    questions: [
      ["Que se passe-t-il si vous rendez un livre en retard cet été ?", "Vous ne payez rien.", ["Vous payez à la mairie.", "Vous perdez votre carte.", "Vous devez le renouveler en ligne."], "La médiathèque renonce aux pénalités pendant les travaux.", "aucune pénalité ne sera appliquée"],
      ["Que faut-il faire pour prendre un livre à la mairie ?", "Le réserver d’abord sur Internet.", ["Le demander sur place au personnel.", "Présenter une carte d’association.", "Venir avant le 7 juillet."], "Le point de prêt ne remet que ce qui a été réservé en ligne.", "Seules les réservations faites en ligne y seront remises"],
      ["Vous êtes libre le mardi. Que pouvez-vous en conclure ?", "Le point de prêt sera fermé ce jour-là.", ["La mairie sera fermée ce jour-là.", "Les ordinateurs seront réservés aux associations.", "La médiathèque ouvrira seulement le matin."], "Deux matinées sont ouvertes, et le mardi n’en fait pas partie.", "le mercredi et le samedi matin uniquement"],
    ],
  },
  {
    size: "Court", genre: "Message", title: "Un message de Salomé",
    text: "Coucou Idris ! Finalement, je ne pourrai pas t’accompagner samedi à la mairie : ma sœur arrive plus tôt que prévu. Tu pourrais récupérer mes deux romans ? Ils sont réservés à mon nom, il te faudra juste ma carte.\n\nJe la glisse dans ta boîte aux lettres vendredi soir. Et garde le policier quelques jours si tu veux, je ne le commencerai pas avant dimanche. Merci mille fois !",
    questions: [
      ["Pourquoi Salomé change-t-elle ses plans ?", "Quelqu’un de sa famille arrive en avance.", ["Elle a déjà récupéré ses livres.", "Elle a perdu sa carte.", "La mairie ferme samedi."], "La venue de sa sœur, avancée, l’empêche de sortir samedi.", "ma sœur arrive plus tôt que prévu"],
      ["Comment Idris aura-t-il la carte ?", "Il la trouvera chez lui, dans son courrier.", ["Il ira la chercher chez Salomé.", "Sa sœur la lui donnera samedi.", "La mairie la lui prêtera."], "Salomé la dépose elle-même la veille.", "Je la glisse dans ta boîte aux lettres vendredi soir"],
      ["Que propose Salomé à propos du policier ?", "Idris peut le lire avant elle.", ["Idris peut le garder définitivement.", "Idris doit le rendre dimanche à la mairie.", "Idris doit l’échanger contre un autre roman."], "Elle ne le lira pas tout de suite : il peut en profiter quelques jours.", "garde le policier quelques jours si tu veux"],
    ],
  },
  {
    size: "Court", genre: "Petite annonce", title: "Cherche lecteurs bénévoles",
    text: "Vous aimez lire à voix haute ? La résidence Beausoleil cherche trois bénévoles pour lire la presse à ses résidents, une heure par semaine, de septembre à juin. Aucune expérience n’est demandée, mais nous tenons à la régularité : nos résidents s’attachent vite à leur lecteur.\n\nUne rencontre avec l’équipe aura lieu avant tout engagement. Écrivez-nous en indiquant vos disponibilités, plutôt l’après-midi.",
    questions: [
      ["Quelle qualité la résidence juge-t-elle essentielle ?", "Venir de façon régulière.", ["Avoir déjà travaillé avec des personnes âgées.", "Bien connaître la presse.", "Être libre toute la journée."], "L’annonce insiste sur ce point après avoir dit que l’expérience ne compte pas.", "nous tenons à la régularité"],
      ["Que se passe-t-il avant de commencer ?", "On fait connaissance avec l’équipe.", ["On suit une formation payante.", "On lit devant tous les résidents.", "On signe un engagement de trois ans."], "Personne ne s’engage avant cette rencontre.", "Une rencontre avec l’équipe aura lieu avant tout engagement"],
      ["Qui pourrait difficilement répondre à cette annonce ?", "Une personne qui déménage en décembre.", ["Une personne sans expérience.", "Une personne qui travaille le matin.", "Une personne qui n’a qu’une heure par semaine."], "L’engagement dure toute l’année scolaire : partir en décembre le romprait.", "de septembre à juin"],
    ],
  },
  {
    size: "Court", genre: "Avis en ligne", title: "Belle idée, mais prévoyez du temps",
    text: "J’ai testé le nouveau service de livres à domicile. L’idée est excellente pour ceux qui se déplacent mal, et la bénévole qui est passée était charmante. En revanche, il a fallu dix jours pour recevoir deux romans, alors que le site en promettait trois.\n\nQuand j’ai appelé, on m’a expliqué que la demande avait dépassé toutes les prévisions. Je recommencerai, mais je m’y prendrai plus tôt.",
    questions: [
      ["Qu’est-ce qui a déçu l’auteur de l’avis ?", "Le délai de livraison.", ["L’accueil de la bénévole.", "Le choix des romans.", "Le prix du service."], "Il a attendu bien plus longtemps que ce qui était annoncé.", "il a fallu dix jours pour recevoir deux romans"],
      ["Comment le service justifie-t-il le problème ?", "Trop de personnes l’ont demandé.", ["Une bénévole était absente.", "Le site était en panne.", "Les romans étaient déjà empruntés."], "Le succès a été plus grand que prévu.", "la demande avait dépassé toutes les prévisions"],
      ["Que fera l’auteur la prochaine fois ?", "Il commandera ses livres à l’avance.", ["Il ira les chercher lui-même.", "Il appellera avant de commander.", "Il choisira un autre service."], "Il reste client, mais il tient compte de l’attente.", "Je recommencerai, mais je m’y prendrai plus tôt"],
    ],
  },
  {
    size: "Moyen", genre: "Courriel", title: "Votre proposition d’atelier",
    text: "Madame Ferrand,\n\nNous avons lu avec intérêt votre proposition d’atelier d’écriture pour adolescents, et nous vous en remercions. L’équipe a particulièrement apprécié l’idée de faire écrire les jeunes à partir de photos anciennes du quartier.\n\nNous souhaiterions toutefois revoir deux points avec vous. D’abord, le nombre de participants : vous prévoyez vingt places, or notre nouvelle salle n’en compte que douze. Deux groupes seraient envisageables, à condition que vous soyez disponible une heure de plus. Ensuite, le calendrier : commencer en septembre nous paraît risqué, car les travaux pourraient durer plus longtemps que prévu. Un démarrage après les vacances d’automne nous laisserait une marge.\n\nQuant à votre rémunération, elle correspond à notre budget et ne pose aucune difficulté. Pourriez-vous nous appeler avant vendredi ? Le programme part à l’impression lundi, et nous aimerions beaucoup vous y faire figurer.\n\nBien cordialement,\nThomas Roy, responsable de la programmation",
    questions: [
      ["Quel est le but principal de ce courriel ?", "Accepter le projet en demandant des changements.", ["Refuser poliment le projet.", "Demander une baisse du tarif.", "Inviter Mme Ferrand à visiter la salle."], "L’équipe est favorable, mais elle veut revoir deux points avant de confirmer.", "Nous souhaiterions toutefois revoir deux points avec vous"],
      ["Pourquoi vingt participants posent-ils problème ?", "La salle est trop petite.", ["Il n’y a pas assez d’inscrits.", "Le budget ne le permet pas.", "Les adolescents préfèrent les petits groupes."], "Il manque huit places dans la nouvelle salle.", "notre nouvelle salle n’en compte que douze"],
      ["Que devrait faire Mme Ferrand pour garder tous ses participants ?", "Travailler une heure supplémentaire.", ["Trouver une autre salle.", "Attendre la fin des travaux.", "Renoncer aux photos anciennes."], "Deux groupes sont possibles seulement si elle a ce temps.", "à condition que vous soyez disponible une heure de plus"],
      ["Que craint l’équipe si l’atelier commence en septembre ?", "Que la médiathèque ne soit pas encore prête.", ["Que les jeunes soient encore en vacances.", "Que le programme ne soit pas imprimé.", "Que Mme Ferrand ne soit pas libre."], "Un retard du chantier empêcherait l’ouverture à temps.", "les travaux pourraient durer plus longtemps que prévu"],
      ["Pourquoi la réponse est-elle urgente ?", "Le programme sera bientôt imprimé.", ["La salle sera donnée à quelqu’un d’autre.", "Le budget doit être voté vendredi.", "Les inscriptions ferment lundi."], "Après lundi, l’atelier ne pourrait plus y être annoncé.", "Le programme part à l’impression lundi"],
    ],
  },
  {
    size: "Moyen", genre: "Article", title: "Des livres sans date de retour",
    text: "Depuis janvier, les retards ne coûtent plus rien à la médiathèque des Tilleuls. La mesure en inquiétait plus d’un : sans amende, qui se donnerait encore la peine de rapporter ses livres ?\n\nUn an plus tard, le bilan surprend. Les livres reviennent un peu plus tard, de quatre jours en moyenne, mais il s’en perd moins qu’avant. « Beaucoup de gens n’osaient plus revenir parce qu’ils devaient de l’argent, explique la directrice, Inès Morel. Ils gardaient le livre par honte, pas par négligence. » Plus de trois cents anciens lecteurs se sont réinscrits, dont une majorité de familles.\n\nTout n’est pas réglé pour autant. Les nouveautés, très demandées, circulent moins vite, et les listes d’attente s’allongent. La médiathèque envisage donc de limiter leur prêt à deux semaines. Pas question, en revanche, de rétablir les amendes : elles rapportaient à peine de quoi payer les lettres de rappel.",
    questions: [
      ["Quelle crainte la mesure avait-elle provoquée ?", "Que les livres ne soient plus rendus.", ["Que les livres coûtent plus cher.", "Que la médiathèque perde des employés.", "Que les familles se désinscrivent."], "Sans sanction, certains pensaient que personne ne ferait l’effort de les rapporter.", "qui se donnerait encore la peine de rapporter ses livres"],
      ["Qu’a-t-on constaté au bout d’un an ?", "Les retards ont augmenté, mais les pertes ont diminué.", ["Les retards et les pertes ont diminué.", "Les retards ont diminué, mais les pertes ont augmenté.", "Rien n’a vraiment changé."], "Les livres reviennent quatre jours plus tard en moyenne, mais ils reviennent.", "il s’en perd moins qu’avant"],
      ["Selon la directrice, pourquoi certains gardaient-ils leurs livres ?", "Ils avaient honte de leur dette.", ["Ils oubliaient la date de retour.", "Ils ne respectaient pas les règles.", "Ils n’avaient pas fini de les lire."], "Elle écarte l’idée d’un manque de sérieux.", "Ils gardaient le livre par honte, pas par négligence"],
      ["Quel nouveau problème est apparu ?", "Il faut attendre plus longtemps les livres récents.", ["Les familles empruntent trop de livres.", "Les lettres de rappel coûtent plus cher.", "Les anciens lecteurs demandent un remboursement."], "Comme ils circulent moins vite, plus de lecteurs les attendent.", "les listes d’attente s’allongent"],
      ["Que laisse entendre la dernière phrase sur les amendes ?", "Elles n’étaient pas rentables.", ["Elles étaient trop élevées.", "Elles finançaient les nouveautés.", "Elles seront bientôt remplacées."], "Ce qu’elles rapportaient partait presque entièrement en courriers.", "elles rapportaient à peine de quoi payer les lettres de rappel"],
    ],
  },
  {
    size: "Long", genre: "Tribune", title: "Laissez-nous un peu de silence",
    text: "On nous l’annonce avec enthousiasme : la nouvelle médiathèque sera « vivante ». Comprenez qu’il y aura un café, des jeux vidéo, des concerts le samedi et des canapés où discuter. Je ne suis pas contre. J’ai moi-même amené mes enfants aux ateliers de cuisine de l’ancienne, et ils y ont pris goût à un lieu où ils n’auraient jamais mis les pieds pour un livre.\n\nMais une question me gêne, et je l’ai posée sans succès à la réunion publique : où ira-t-on pour se taire ? Sur les plans, la salle de travail a perdu la moitié de sa surface. On m’a répondu qu’« aujourd’hui, chacun peut travailler chez soi ». C’est oublier bien vite ceux qui n’ont pas de chez-soi où travailler. L’étudiante qui partage sa chambre avec deux sœurs, l’homme qui prépare un concours pendant que ses enfants regardent la télévision, la dame qui vient surtout parce qu’il fait chaud : pour eux, le silence n’est pas un caprice de professeur à la retraite. C’est un service public, au même titre que le prêt.\n\nOn me dira que les chiffres parlent d’eux-mêmes, et que les médiathèques animées attirent deux fois plus de monde. Sans doute. Encore faudrait-il savoir qui l’on compte. Celui qui reste six heures à la même table ne pèse pas plus, dans une statistique, que celui qui traverse le hall pour acheter un café.\n\nJe ne demande pas qu’on renonce au projet. Je demande une porte, une vraie, qui ferme, avec des tables derrière. Elle ne coûterait presque rien aujourd’hui ; dans deux ans, il faudra casser un mur.",
    questions: [
      ["Quelle est la position de l’auteur sur la nouvelle médiathèque ?", "Il accepte le projet, mais il y manque quelque chose.", ["Il souhaite l’abandon du projet.", "Il soutient le projet sans réserve.", "Il préfère que l’ancienne reste ouverte."], "Il dit ne pas vouloir y renoncer, et ne réclame qu’un ajout.", "Je ne demande pas qu’on renonce au projet"],
      ["Pourquoi parle-t-il des ateliers de cuisine ?", "Pour montrer que les animations peuvent être utiles.", ["Pour critiquer des activités sans rapport avec les livres.", "Pour prouver que ses enfants n’aiment pas lire.", "Pour demander leur retour."], "L’exemple appuie « Je ne suis pas contre » : ses enfants y ont découvert le lieu.", "ils y ont pris goût à un lieu où ils n’auraient jamais mis les pieds pour un livre"],
      ["Que reproche-t-il à la réponse reçue à la réunion ?", "Elle ignore ceux qui n’ont pas de place chez eux.", ["Elle était volontairement impolie.", "Elle donnait de faux chiffres.", "Elle concernait seulement les étudiants."], "Tout le monde n’a pas un logement où travailler au calme.", "C’est oublier bien vite ceux qui n’ont pas de chez-soi où travailler"],
      ["Que veut-il montrer avec ses trois exemples ?", "Le silence répond à des besoins très concrets.", ["Le silence plaît surtout aux personnes âgées.", "Les habitants utilisent mal la médiathèque.", "La salle devrait être réservée aux étudiants."], "Une étudiante, un père, une dame qui a froid : aucun ne vient par caprice.", "le silence n’est pas un caprice de professeur à la retraite"],
      ["Quelle critique fait-il des statistiques ?", "Elles comptent de la même façon des usages très différents.", ["Elles ont été inventées par la mairie.", "Elles oublient les clients du café.", "Elles montrent que les gens restent moins longtemps."], "Six heures de travail et un café acheté valent chacun une visite.", "Celui qui reste six heures à la même table ne pèse pas plus, dans une statistique"],
      ["Quel est son dernier argument ?", "Agir maintenant coûtera bien moins cher que plus tard.", ["Les travaux dureront deux ans de plus.", "Un mur menace déjà de tomber.", "Une porte attirera davantage de visiteurs."], "Il oppose une petite dépense aujourd’hui à des travaux plus lourds ensuite.", "dans deux ans, il faudra casser un mur"],
    ],
  },
];

/** The same texts as the writer returns them: every question asks to think, its right answer first. */
export const WRITTEN = TEXTS.map((text, index) => ({
  n: index + 1, genre: text.genre, title: text.title, text: text.text, english: `English version. ${"word ".repeat(Math.ceil(text.text.length / 5))}`,
  questions: text.questions.map(([question, right, others, why, proof]) => ({ question, english: "A question?", options: [right, ...others], optionsEnglish: ["a", "b", "c", "d"], correct: 0, why: [why, "Le texte dit autre chose ici.", "Rien ne le dit dans le texte.", "C’est une mauvaise lecture."], proof, kind: "deduction" })),
}));
