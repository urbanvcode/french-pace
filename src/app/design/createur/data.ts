// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { SkillId } from "@/lib/skill-appearance";

/* Sample data: days the app really wrote for this programme. */
export type Day = { topic: string; scene: string; hear: string; make: string; words: string[]; input: SkillId; output: SkillId };
export const WEEK: Day[] = [
  { topic: "Les manteaux du vestiaire solidaire", scene: "Ce matin, une famille est repartie sans manteau pour sa fille. À la fermeture, les bénévoles cherchent à comprendre.", hear: "Fatou et Gérard refont la matinée", make: "Donner votre avis aux bénévoles", words: ["mettre de côté", "passer en premier", "se retrouver sans rien"], input: "listening", output: "speaking" },
  { topic: "Une erreur sur la paie", scene: "Le virement vient d’arriver et il manque de l’argent. Manon craint que vous lui en vouliez.", hear: "Les messages de Manon et de Luc", make: "Écrire à Manon pour la rassurer", words: ["il manque une partie de", "ne pas en vouloir à quelqu’un", "faire le nécessaire"], input: "reading", output: "writing" },
  { topic: "Un savoir-faire à partager", scene: "Vous proposez une activité à la maison de quartier, mais vous hésitez à la montrer devant un groupe.", hear: "Joël raconte son premier atelier", make: "Faire connaissance avec l’animatrice", words: ["apprendre sur le tas", "se lancer", "perdre ses moyens"], input: "listening", output: "speaking" },
  { topic: "Des cartons à la mauvaise adresse", scene: "Vous avez passé la matinée à chercher les brochures d’une cliente. Les collègues veulent savoir ce qui s’est passé.", hear: "Le courriel d’Inès", make: "Raconter la matinée aux collègues", words: ["se tromper d’adresse", "mettre la main sur", "prendre du retard"], input: "reading", output: "writing" },
  { topic: "La course en taxi de la cliente", scene: "La cliente a payé un taxi à cause de votre erreur de livraison. Il faut régler ça avant ce soir.", hear: "Le message vocal d’Inès", make: "Appeler le service de livraison", words: ["avancer les frais", "faire un geste", "trouver un terrain d’entente"], input: "listening", output: "speaking" },
  { topic: "Les pourboires du réveillon", scene: "Le restaurant est complet ce soir. Qui touchera les pourboires ? Deux collègues ne sont pas d’accord.", hear: "Les avis d’Anaïs et de Malik", make: "Comparer, puis dire ce que vous feriez", words: ["mettre en commun", "faire sa part", "en fonction de"], input: "reading", output: "writing" },
  { topic: "Le premier bus du matin", scene: "Après la fête, plusieurs personnes attendent sous l’abribus et se demandent comment rentrer.", hear: "Élise et Bruno à la radio", make: "Défendre votre avis au micro", words: ["pouvoir compter sur", "ne pas avoir le choix", "rester sur place"], input: "listening", output: "speaking" },
];
/** What « Changer cette journée » brings. */
export const OTHERS: Day[] = [
  { topic: "Le canapé dans la cage d’escalier", scene: "Samir vous donne son canapé, mais il ne passe pas dans l’escalier. Il doit rendre son logement demain.", hear: "Samir vous appelle, un peu perdu", make: "Trouver une solution avec les déménageurs", words: ["prendre les mesures", "démonter un meuble", "faire appel à quelqu’un"], input: "listening", output: "speaking" },
  { topic: "Le gâteau pour les quarante ans", scene: "La pâtissière va commencer, et vous apprenez que Zoé ne peut pas manger de noix.", hear: "Les messages de Hugo et de Zoé", make: "Convaincre Hugo de changer de gâteau", words: ["ne prendre aucun risque", "vérifier la composition", "avoir le dernier mot"], input: "reading", output: "writing" },
  { topic: "Le linge dans la cour", scene: "La gardienne veut interdire le linge dans la cour. Chez vous, il n’y a pas la place de le faire sécher.", hear: "Une dispute entre voisins", make: "Prendre la parole devant l’immeuble", words: ["manquer de place", "donner sur la cour", "se mettre à la place de quelqu’un"], input: "listening", output: "speaking" },
];
/** A subject by the app's own theme, so each has its icon. */
export const SUBJECTS: [string, string][] = [["work", "Travail"], ["housing", "Logement"], ["relations", "Famille et amis"], ["health", "Santé"], ["food", "Cuisine"], ["travel", "Voyages"], ["culture", "Culture"], ["finance", "Argent"], ["sports", "Sport"], ["nature", "Nature"], ["technology", "Numérique"], ["society", "Société"]];
export const LIFE = ["je travaille", "je cherche un emploi", "je prépare mon départ au Canada", "j’ai des enfants"];
