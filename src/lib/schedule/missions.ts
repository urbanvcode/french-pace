// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { DayDocument } from "./day-story";

/**
 * One study day = one mission: a single communicative situation. The day's
 * input document prepares it, focused practice takes its words and structure
 * from that document, and the output task carries it out. Each mission is one
 * act (request, inform, recount or argue), never two stitched constraints.
 */
export type MissionPurpose = "request" | "inform" | "recount" | "argue";
export type Mission = {
  /** Short label used in titles. */
  topic: string;
  /** What the reading/listening document is. It must not answer the output task. */
  input: string;
  /** Who the learner is, to whom, and why. */
  situation: string;
  /** The single thing the learner produces. */
  task: string;
  purpose: MissionPurpose;
  /** Where it happens (from MISSION_SETTINGS), once the plan wrote the day's own mission. */
  setting?: string;
  /** The document as it was planned: who speaks or writes, and what it holds. */
  document?: DayDocument;
  /** What the other person will say and the learner doesn’t know: never shown before the activity. */
  twist?: string;
  /** What the day takes from others, or prepares. */
  link?: string;
};

const m = (
  purpose: MissionPurpose,
  topic: string,
  input: string,
  situation: string,
  task: string,
): Mission => ({ purpose, topic, input, situation, task });

export const missionsByTheme: Record<string, Mission[]> = {
  "Travail et formation": [
    m("request", "Une formation pour changer de métier", "l’annonce d’un organisme qui présente une formation de reconversion (durée, public, financement)", "Vous envisagez une reconversion et vous écrivez à l’organisme de formation.", "Présentez votre situation en deux phrases, puis posez trois questions précises sur ce que l’annonce ne dit pas."),
    m("inform", "L’arrivée d’une nouvelle collègue", "un échange entre deux collègues qui organisent l’accueil d’une nouvelle recrue", "Votre responsable vous demande de prévenir l’équipe de l’arrivée d’une collègue.", "Informez l’équipe : qui arrive, quand, sur quelle mission, et ce que chacun doit préparer."),
    m("recount", "Un entretien d’embauche marquant", "le témoignage d’une personne qui raconte un entretien qui s’est mal puis bien passé", "Un ami prépare son premier entretien et vous demande votre expérience.", "Racontez un entretien que vous avez passé : le déroulement, une difficulté et ce que vous en avez appris."),
    m("argue", "Le télétravail dans votre service", "deux courts textes qui défendent et critiquent le télétravail deux jours par semaine", "Votre entreprise consulte les salariés sur le télétravail.", "Comparez les deux positions, puis donnez et justifiez votre avis."),
    m("request", "Négocier un aménagement d’horaires", "un échange où une salariée explique à son manager pourquoi elle souhaite changer d’horaires", "Vous souhaitez commencer et finir plus tôt deux jours par semaine.", "Expliquez votre demande à votre responsable, proposez une organisation et répondez à une objection probable."),
  ],
  "Mobilité et environnement": [
    m("request", "Une aide pour acheter un vélo", "la page de la commune qui présente une aide à l’achat d’un vélo (montant, conditions, pièces à fournir)", "Vous voulez acheter un vélo pour vos trajets et vous écrivez au service environnement de la commune.", "Présentez votre situation en deux phrases, puis posez trois questions précises sur ce que la page ne dit pas."),
    m("inform", "Un service de covoiturage dans le quartier", "un dialogue entre deux voisins qui découvrent une application de covoiturage locale", "Vous gérez le groupe des habitants de votre immeuble.", "Informez vos voisins du nouveau service : comment il fonctionne, ce qu’il coûte et comment s’inscrire."),
    m("recount", "Une semaine sans voiture", "le récit d’une habitante qui a essayé de se passer de voiture pendant un mois", "Un collègue vous demande comment s’est passée votre semaine sans voiture.", "Racontez votre semaine : ce que vous avez changé, ce qui a été difficile et ce que vous avez décidé ensuite."),
    m("argue", "Une rue fermée aux voitures", "deux courts textes, l’un pour et l’autre contre la transformation d’une rue commerçante en zone piétonne", "Votre commune organise une consultation sur ce projet.", "Comparez les deux positions, puis donnez votre avis argumenté avec un exemple."),
    m("argue", "Réduire les déchets au bureau", "un échange où des collègues constatent la quantité de déchets produits à la pause", "Vous proposez à votre équipe de réduire les déchets du bureau.", "Présentez le problème, proposez deux mesures concrètes et répondez à une objection sur le coût."),
  ],
  "Culture et loisirs": [
    m("request", "Réserver une visite guidée de groupe", "la page d’un musée qui présente ses visites guidées (horaires, tarifs, groupes)", "Vous organisez une sortie au musée pour votre association.", "Présentez votre groupe, puis posez trois questions précises sur ce que la page ne dit pas."),
    m("inform", "Le programme d’un festival", "un dialogue entre deux amis qui regardent le programme d’un festival francophone", "Vous animez la lettre d’information de votre quartier.", "Présentez le festival aux habitants : dates, temps forts, tarifs et conseils pratiques."),
    m("recount", "Un spectacle qui vous a marqué", "le récit d’une spectatrice qui raconte une soirée au théâtre", "Une amie hésite à aller voir un spectacle et vous demande votre expérience.", "Racontez un spectacle que vous avez vu : le contexte, ce qui vous a plu ou déplu et pourquoi."),
    m("argue", "La gratuité des musées", "deux courts textes, l’un pour et l’autre contre la gratuité des musées le dimanche", "Un magazine local ouvre un débat sur l’accès à la culture.", "Comparez les deux positions, puis donnez votre avis argumenté."),
    m("argue", "Le patrimoine du quartier", "un échange entre habitants à propos d’un vieux bâtiment menacé de démolition", "Votre quartier débat de l’avenir d’un ancien cinéma.", "Défendez une proposition pour ce bâtiment et répondez à une objection."),
  ],
  "Vie quotidienne et logement": [
    m("request", "Un problème de chauffage", "le message de l’agence immobilière qui annonce des travaux de chauffage dans l’immeuble", "Votre chauffage ne fonctionne plus depuis trois jours.", "Écrivez à l’agence : décrivez le problème, rappelez les démarches faites et demandez une date d’intervention."),
    m("inform", "Les nouvelles règles de l’immeuble", "un dialogue entre la gardienne et un locataire au sujet du local à vélos et des poubelles", "Le syndic vous demande d’informer les nouveaux locataires.", "Expliquez les règles principales de l’immeuble et où trouver de l’aide."),
    m("recount", "Un déménagement compliqué", "le récit d’une personne dont le déménagement ne s’est pas passé comme prévu", "Un ami va déménager et vous demande des conseils.", "Racontez votre dernier déménagement : les étapes, un imprévu et ce que vous feriez autrement."),
    m("argue", "Colocation ou logement seul", "deux courts textes qui présentent les avantages de la colocation et du logement seul", "Un jeune collègue hésite entre les deux.", "Comparez les deux options, puis conseillez-le en justifiant votre choix."),
    m("request", "Négocier avec le propriétaire", "un échange entre un locataire et son propriétaire au sujet d’une hausse de loyer", "Votre propriétaire annonce une augmentation de loyer.", "Expliquez votre situation, proposez un compromis et demandez une réponse écrite."),
  ],
  "Santé et alimentation": [
    m("request", "Un programme de prévention", "la page d’une mutuelle qui présente un programme de prévention gratuit", "Vous souhaitez participer à ce programme.", "Présentez-vous en deux phrases, puis posez trois questions précises sur ce que la page ne dit pas."),
    m("inform", "Des repas plus équilibrés à la cantine", "un dialogue entre un parent et la responsable de la cantine sur les nouveaux menus", "Vous représentez les parents d’élèves.", "Informez les autres parents des changements de menus et de leurs raisons."),
    m("recount", "Changer une habitude", "le récit d’une personne qui a réduit le sucre pendant un mois", "Une collègue vous demande comment vous avez changé une habitude.", "Racontez le changement : pourquoi, comment, et le résultat après quelques semaines."),
    m("argue", "Le sport obligatoire au travail", "deux courts textes, l’un pour et l’autre contre des séances de sport sur le temps de travail", "Votre entreprise propose ce projet.", "Comparez les deux positions, puis donnez votre avis argumenté."),
    m("request", "Un rendez-vous médical à déplacer", "un échange téléphonique entre un patient et le secrétariat d’un cabinet", "Vous devez déplacer un rendez-vous important.", "Expliquez la situation, proposez deux créneaux et demandez ce que vous devez apporter."),
  ],
  "Technologies et médias": [
    m("request", "Un compte en ligne piraté", "le message d’un service en ligne qui signale une connexion suspecte", "Vous pensez que votre compte a été piraté.", "Écrivez au service client : décrivez ce qui s’est passé et demandez précisément quoi faire."),
    m("inform", "Vérifier une information avant de la partager", "un dialogue entre deux amis à propos d’une rumeur partagée sur un réseau social", "Vous animez un atelier numérique pour des seniors.", "Expliquez en quelques étapes comment vérifier une information avant de la partager."),
    m("recount", "Une journée sans téléphone", "le témoignage d’une étudiante qui a passé une semaine sans réseaux sociaux", "Un ami vous demande comment s’est passée votre journée sans téléphone.", "Racontez la journée : ce qui a été difficile, ce que vous avez remarqué et ce que vous avez décidé."),
    m("argue", "Les écrans à l’école", "deux courts textes, l’un pour et l’autre contre les tablettes en classe", "Le conseil d’école demande l’avis des familles.", "Comparez les deux positions, puis donnez votre avis argumenté."),
    m("argue", "Protéger ses données", "un échange entre collègues qui utilisent le même mot de passe pour tout", "Vous voulez convaincre votre équipe de mieux protéger ses comptes.", "Présentez le risque, proposez deux règles simples et répondez à une objection."),
  ],
  "Consommation et services": [
    m("request", "Un remboursement refusé", "les conditions de retour et de remboursement d’une boutique en ligne", "Le vendeur refuse de rembourser un article arrivé abîmé.", "Écrivez au service client : rappelez les faits, citez la condition qui vous donne raison et demandez une solution."),
    m("inform", "Comparer deux offres", "un dialogue entre deux amis qui comparent deux abonnements de téléphone", "Votre famille vous demande quel abonnement choisir.", "Présentez les deux offres de façon claire et dites laquelle convient à quel usage."),
    m("recount", "Un achat regretté", "le récit d’une personne qui a acheté trop vite un appareil coûteux", "Un collègue vous demande votre pire achat.", "Racontez cet achat : comment vous l’avez fait, ce qui n’allait pas et ce que vous avez appris."),
    m("argue", "Acheter d’occasion", "deux courts textes, l’un pour et l’autre contre l’achat d’électroménager d’occasion", "Un forum de consommateurs ouvre une discussion.", "Comparez les deux positions, puis donnez votre avis argumenté."),
    m("request", "Négocier une remise", "un échange entre une cliente et un commerçant au sujet d’un défaut sur un meuble", "Vous voulez acheter un meuble d’exposition légèrement abîmé.", "Expliquez le défaut, proposez un prix et demandez les conditions de livraison."),
  ],
  "Solidarité et vie citoyenne": [
    m("request", "Devenir bénévole", "l’annonce d’une association qui cherche des bénévoles pour une collecte", "Vous souhaitez aider l’association quelques heures par mois.", "Présentez-vous, indiquez vos disponibilités et posez trois questions précises sur ce que l’annonce ne dit pas."),
    m("inform", "Une collecte dans le quartier", "un dialogue entre deux bénévoles qui préparent une collecte alimentaire", "Vous êtes chargé de prévenir les habitants.", "Informez les habitants : date, lieu, ce qu’on peut donner et comment aider."),
    m("recount", "Une action d’entraide", "le récit d’un habitant qui a organisé de l’aide pour un voisin malade", "Le journal de quartier vous demande un témoignage.", "Racontez une action d’entraide : le contexte, ce que vous avez fait et ce que cela a changé."),
    m("argue", "Le bénévolat obligatoire au lycée", "deux courts textes, l’un pour et l’autre contre des heures de bénévolat obligatoires", "Un débat est organisé dans votre commune.", "Comparez les deux positions, puis donnez votre avis argumenté."),
    m("argue", "Un local pour les associations", "un échange entre élus et habitants sur l’usage d’une salle municipale vide", "La mairie demande des propositions pour cette salle.", "Défendez une proposition d’usage et répondez à une objection."),
  ],
};

/** Coherent fallback for learner-chosen themes outside the bank. */
export function genericMissions(theme: string): Mission[] {
  const t = theme.toLowerCase();
  return [
    m("request", `Se renseigner : ${theme}`, `une annonce ou une page d’information liée au thème « ${t} »`, `Vous avez besoin d’informations sur un service lié au thème « ${t} ».`, "Présentez votre situation en deux phrases, puis posez trois questions précises sur ce que le document ne dit pas."),
    m("inform", `Informer : ${theme}`, `un dialogue entre deux personnes qui découvrent une nouveauté liée au thème « ${t} »`, "Des proches vous demandent de leur expliquer cette nouveauté.", "Expliquez ce dont il s’agit, comment cela fonctionne et ce qu’ils doivent faire."),
    m("recount", `Raconter : ${theme}`, `le récit d’une expérience personnelle liée au thème « ${t} »`, "Un ami vous demande de raconter une expérience semblable.", "Racontez l’expérience : le contexte, une difficulté et ce que vous en avez retenu."),
    m("argue", `Débattre : ${theme}`, `deux courts textes qui défendent des positions opposées sur une question liée au thème « ${t} »`, "Un débat est organisé sur cette question.", "Comparez les deux positions, puis donnez votre avis argumenté."),
    m("argue", `Proposer : ${theme}`, `un échange où des personnes constatent un problème lié au thème « ${t} »`, "Vous proposez une solution à votre groupe.", "Présentez le problème, proposez deux mesures et répondez à une objection."),
  ];
}

export function missionFor(theme: string, index: number): Mission {
  const list = missionsByTheme[theme] || genericMissions(theme);
  return list[index % list.length];
}

/** What the learner does that day, so every exam task comes back: writing 1, 2, 3 and 1; speaking 2, 3 and 1. */
const PURPOSES: Record<"writing" | "speaking", MissionPurpose[]> = { writing: ["request", "recount", "argue", "inform"], speaking: ["request", "argue", "recount"] };
export const purposeFor = (skill: "writing" | "speaking", turn: number) => PURPOSES[skill][turn % PURPOSES[skill].length];
/** A situation of the bank when no day was written: the one met least, for this purpose first. */
export function missionFromBank(theme: string, purpose: MissionPurpose, turn: number, met: Map<string, number>): Mission {
  const list = missionsByTheme[theme] || genericMissions(theme), start = turn % list.length;
  const order = [...list.slice(start), ...list.slice(0, start)], times = ({ topic }: Mission) => met.get(topic) ?? 0;
  return order.sort((a, b) => times(a) - times(b) || Number(b.purpose === purpose) - Number(a.purpose === purpose))[0];
}

/** Exam task that actually matches the mission's communicative act. */
export function examTaskFor(
  exam: string,
  skill: "writing" | "speaking",
  purpose: MissionPurpose,
) {
  if (exam === "tcf")
    return skill === "writing"
      ? { request: "task1", inform: "task1", recount: "task2", argue: "task3" }[purpose]
      : { request: "task2", inform: "task1", recount: "task1", argue: "task3" }[purpose];
  if (exam === "tef")
    return skill === "writing"
      ? { request: "sectionA", inform: "sectionA", recount: "sectionA", argue: "sectionB" }[purpose]
      : { request: "sectionA", inform: "sectionB", recount: "sectionB", argue: "sectionB" }[purpose];
  return undefined;
}
