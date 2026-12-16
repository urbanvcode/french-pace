// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  AlarmClock,
  BellRing,
  BookOpen,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  Car,
  ClipboardList,
  Coffee,
  Compass,
  Croissant,
  CupSoda,
  Folders,
  Footprints,
  Gamepad2,
  Globe2,
  GraduationCap,
  Hand,
  Handshake,
  Heart,
  Hourglass,
  House,
  KeyRound,
  Laptop,
  Luggage,
  Map,
  MessageCircle,
  Package,
  PartyPopper,
  Phone,
  Pill,
  Plane,
  Receipt,
  Rocket,
  Route,
  Salad,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Smile,
  Sprout,
  Stethoscope,
  Sunset,
  Ticket,
  TrainFront,
  Undo2,
  UserRound,
  UserRoundPlus,
  Users,
  Utensils,
  type LucideIcon,
} from "lucide-react";

import { toneColour, type Tone } from "@/lib/tone-appearance";

export type Situation = { category: string; label: string; icon: LucideIcon };
export const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
export const TOPICS: Situation[] = [
  { category: "Logement", label: "Chercher un appartement", icon: House },
  { category: "Logement", label: "Visiter un logement", icon: KeyRound },
  { category: "Logement", label: "Parler au propriétaire", icon: UserRound },
  { category: "Logement", label: "Préparer un déménagement", icon: Package },
  {
    category: "Vie quotidienne",
    label: "S’installer dans une nouvelle ville",
    icon: Building2,
  },
  {
    category: "Vie quotidienne",
    label: "Arriver dans un nouveau pays",
    icon: Luggage,
  },
  { category: "Vie quotidienne", label: "Découvrir son quartier", icon: Map },
  {
    category: "Vie quotidienne",
    label: "Faire des démarches administratives",
    icon: ClipboardList,
  },
  {
    category: "Vie personnelle",
    label: "Se présenter lors d’une première rencontre",
    icon: Hand,
  },
  {
    category: "Vie personnelle",
    label: "Parler de sa famille et de ses proches",
    icon: Users,
  },
  {
    category: "Vie personnelle",
    label: "Présenter un membre de sa famille",
    icon: UserRoundPlus,
  },
  {
    category: "Vie personnelle",
    label: "Parler de son pays et de sa ville d’origine",
    icon: Globe2,
  },
  {
    category: "Vie personnelle",
    label: "Décrire son caractère et ses goûts",
    icon: Smile,
  },
  {
    category: "Vie personnelle",
    label: "Présenter son métier ou ses études",
    icon: GraduationCap,
  },
  {
    category: "Vie personnelle",
    label: "Raconter sa routine quotidienne",
    icon: AlarmClock,
  },
  {
    category: "Vie personnelle",
    label: "Parler de ses loisirs et de ses activités",
    icon: Gamepad2,
  },
  {
    category: "Rencontres",
    label: "Parler du déménagement récent d’un ami",
    icon: Sprout,
  },
  {
    category: "Rencontres",
    label: "Retrouver un ami après longtemps",
    icon: Hand,
  },
  {
    category: "Rencontres",
    label: "Faire connaissance avec un voisin",
    icon: MessageCircle,
  },
  {
    category: "Rencontres",
    label: "Proposer une sortie à un ami",
    icon: Sunset,
  },
  {
    category: "Rencontres",
    label: "Parler de ses projets et de ses envies",
    icon: Rocket,
  },
  {
    category: "Travail",
    label: "Rencontrer un nouveau collègue",
    icon: Handshake,
  },
  {
    category: "Travail",
    label: "Discuter d’un projet avec un collègue",
    icon: Folders,
  },
  {
    category: "Travail",
    label: "Demander un délai supplémentaire",
    icon: Hourglass,
  },
  { category: "Travail", label: "Organiser une réunion", icon: CalendarDays },
  { category: "Travail", label: "Déjeuner avec son équipe", icon: Utensils },
  { category: "Études", label: "Parler avec un professeur", icon: BookOpen },
  {
    category: "Études",
    label: "Rencontrer ses camarades de classe",
    icon: GraduationCap,
  },
  {
    category: "Déplacements",
    label: "Acheter un billet à la gare",
    icon: Ticket,
  },
  { category: "Déplacements", label: "Demander son chemin", icon: Footprints },
  {
    category: "Déplacements",
    label: "Rater son train et trouver une solution",
    icon: TrainFront,
  },
  { category: "Voyages", label: "Arriver à l’hôtel", icon: Luggage },
  { category: "Voyages", label: "Passer la douane à l’aéroport", icon: Plane },
  { category: "Voyages", label: "Louer une voiture", icon: Car },
  { category: "Sorties", label: "Commander au café", icon: Coffee },
  { category: "Sorties", label: "Commander un café à emporter", icon: CupSoda },
  {
    category: "Sorties",
    label: "Commander dans une boulangerie",
    icon: Croissant,
  },
  { category: "Sorties", label: "Commander au restaurant", icon: Utensils },
  {
    category: "Sorties",
    label: "Demander un plat végétarien ou sans allergène",
    icon: Salad,
  },
  {
    category: "Sorties",
    label: "Modifier une commande au restaurant",
    icon: ClipboardList,
  },
  {
    category: "Sorties",
    label: "Signaler une erreur dans l’addition",
    icon: Receipt,
  },
  { category: "Sorties", label: "Commander une boisson au bar", icon: CupSoda },
  {
    category: "Sorties",
    label: "Réserver une table pour un groupe",
    icon: CalendarDays,
  },
  {
    category: "Sorties",
    label: "Choisir un restaurant entre amis",
    icon: Utensils,
  },
  { category: "Sorties", label: "Parler à une fête", icon: PartyPopper },
  {
    category: "Sorties",
    label: "Réserver des places pour un concert",
    icon: Ticket,
  },
  {
    category: "Vie quotidienne",
    label: "Faire des courses au marché",
    icon: ShoppingCart,
  },
  {
    category: "Vie quotidienne",
    label: "Prendre rendez-vous chez le médecin",
    icon: Stethoscope,
  },
  {
    category: "Vie quotidienne",
    label: "Appeler le service client",
    icon: Phone,
  },
  {
    category: "Achats",
    label: "Acheter des vêtements et demander une autre taille",
    icon: Shirt,
  },
  {
    category: "Achats",
    label: "Essayer et retourner un vêtement",
    icon: ShoppingBag,
  },
  {
    category: "Achats",
    label: "Acheter un téléphone et comparer les modèles",
    icon: Smartphone,
  },
  {
    category: "Achats",
    label: "Demander un échange ou un remboursement",
    icon: Undo2,
  },
  {
    category: "Achats",
    label: "Commander un repas par téléphone",
    icon: Phone,
  },
  {
    category: "Vie quotidienne",
    label: "Acheter des médicaments à la pharmacie",
    icon: Pill,
  },
  {
    category: "Vie quotidienne",
    label: "Prendre un café et discuter avec un voisin",
    icon: Coffee,
  },
  {
    category: "Travail",
    label: "Demander de l’aide à un collègue",
    icon: Laptop,
  },
  {
    category: "Voyages",
    label: "Demander une chambre plus calme à l’hôtel",
    icon: BellRing,
  },
];
export const CATEGORIES: Record<string, { icon: LucideIcon; tone: Tone }> = {
  Logement: { icon: House, tone: "sand" },
  "Vie quotidienne": { icon: Building2, tone: "sky" },
  "Vie personnelle": { icon: Heart, tone: "violet" },
  Rencontres: { icon: Users, tone: "orchid" },
  Travail: { icon: BriefcaseBusiness, tone: "indigo" },
  Études: { icon: GraduationCap, tone: "slate" },
  Déplacements: { icon: Route, tone: "teal" },
  Voyages: { icon: Compass, tone: "clay" },
  Sorties: { icon: Coffee, tone: "orchid" },
  Achats: { icon: ShoppingBag, tone: "clay" },
};
export const TOPIC_CATEGORIES = Object.keys(CATEGORIES);
export function categoryStyle(category: string) {
  return {
    "--scene-color": toneColour(CATEGORIES[category]?.tone ?? "slate"),
  } as import("react").CSSProperties;
}
export function sceneIcon(topic: string, category: string) {
  return (
    TOPICS.find((scene) => scene.label === topic)?.icon ||
    CATEGORIES[category]?.icon ||
    MessageCircle
  );
}

export function situationTag(topic: string) {
  const value = topic.toLocaleLowerCase("fr");
  const tags: Array<[string[], string]> = [
    [
      ["rencontre fortuite", "café et discuter", "se croisent par hasard"],
      "Relations",
    ],
    [["famille", "proches", "membre"], "Famille"],
    [
      [
        "métier",
        "études",
        "professeur",
        "camarades",
        "collègue",
        "délai",
        "réunion",
        "équipe",
        "aide à un collègue",
      ],
      "Travail & études",
    ],
    [["présenter", "première rencontre"], "Présentation"],
    [["pays", "ville d’origine"], "Origines"],
    [["caractère", "goûts"], "Goûts"],
    [["routine", "quotidienne"], "Routine"],
    [["loisirs", "activités"], "Loisirs"],
    [["appartement", "logement", "propriétaire"], "Logement"],
    [["déménagement", "déménager", "s’installer"], "Installation"],
    [["billet", "train", "chemin"], "Transport"],
    [["hôtel", "aéroport", "douane", "voiture"], "Voyage"],
    [["appartement", "logement", "propriétaire"], "Logement"],
    [["déménagement", "déménager", "s’installer"], "Installation"],
    [["billet", "train", "chemin"], "Transport"],
    [["hôtel", "aéroport", "douane", "voiture"], "Voyage"],
    [
      [
        "café",
        "boulangerie",
        "restaurant",
        "commande",
        "commander",
        "plat",
        "addition",
        "boisson",
        "table",
        "repas",
        "concert",
        "fête",
        "marché",
        "courses",
      ],
      "Sortie & repas",
    ],
    [["vêtement", "taille", "téléphone", "remboursement", "échange"], "Achats"],
    [["médecin", "médicaments", "pharmacie"], "Santé"],
    [["démarches administratives", "service client"], "Services"],
    [
      [
        "ami",
        "voisin",
        "connaissance",
        "rencontre",
        "sortie",
        "projets",
        "quartier",
        "se croisent",
      ],
      "Relations",
    ],
  ];
  return (
    tags.find(([matches]) =>
      matches.some((match) => value.includes(match)),
    )?.[1] ?? "Scène personnalisée"
  );
}
