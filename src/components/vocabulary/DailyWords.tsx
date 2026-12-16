// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import GenerationSparkles from "@/components/GenerationSparkles";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import VocabularyProgressDialog from "./VocabularyProgressDialog";
import activityStyles from "./ActivitySeriesCreator.module.css";
import ActivitySeriesPreview from "./ActivitySeriesPreview";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";
import Badge from "@/components/ui/Badge";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import SearchField from "@/components/ui/SearchField";
import { RowMark } from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import TextArea from "@/components/ui/TextArea";
import TextField from "@/components/ui/TextField";
import FilterGroup from "@/components/ui/FilterGroup";
import t from "@/components/ui/Type.module.css";
import {
  AddIcon,
  AiIcon,
  ContinueIcon,
  AllCategoriesIcon,
  CancelIcon,
  CloseIcon,
  CopyIcon,
  DeleteIcon,
  DisclosureIcon,
  EditIcon,
  ExpressionIcon,
  GridViewIcon,
  InfoIcon,
  ListIcon,
  LoadingIcon,
  MissionIcon,
  SaveIcon,
  SearchIcon,
  SelectedIcon,
  SeriesIcon,
  ThemeIcon,
  WordIcon,
  WordKindIcon,
  iconSize,
  partOfSpeechIcons,
  vocabularyThemeIcons,
} from "@/components/ui/icons";
import d from "./DailyWords.module.css";
import { ErrorMessage, post } from "../ui";
import CardUpdates from "./CardUpdates";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useAIProvider } from "@/lib/use-ai-provider";
import { ALL_PRESET_TOPICS } from "@/components/TopicPicker";
import { normalizeWord, type WordDetails } from "@/lib/vocabulary";
import CustomVocabularyLists from "./CustomVocabularyLists";
import InteractiveText from "./InteractiveText";

type SeriesSummary = {
  id: string;
  theme: string;
  title?: string;
  words?: string[];
  levels?: string[];
  searchText?: string;
  createdAt: string;
  wordCount: number;
  seriesNumber: number;
};
type Focus =
  | "balanced"
  | "nouns"
  | "verbs"
  | "adjectives"
  | "adverbs"
  | "connectors"
  | "expressions";
type LibraryView = "cards" | "list";
type ProviderOption = { id: string; configured: boolean };
type SeriesCategory = {
  id: string;
  label: string;
  icon?: LucideIcon;
  terms: string[];
  situations: string[];
  broadTheme?: string;
  searchTerms?: string[];
};
const BASE_SERIES_CATEGORIES: SeriesCategory[] = [
  {
    id: "daily",
    label: "Vie quotidienne",
    broadTheme: "Les activités et les objets de la vie quotidienne",
    terms: [
      "quotidien",
      "routine",
      "météo",
      "voisin",
      "animaux",
      "colis",
      "réparer",
      "démarche",
      "service",
      "rendez-vous",
      "journée",
      "vie domestique",
    ],
    situations: [
      "Organiser sa journée",
      "Parler de la météo avec un voisin",
      "Récupérer un colis",
      "Faire réparer un appareil",
      "Demander un service à un voisin",
      "Prendre et déplacer un rendez-vous",
      "Faire connaissance dans son quartier",
      "Expliquer un problème dans son immeuble",
      "Inscrire son enfant à une activité",
      "Parler de ses habitudes du week-end",
    ],
  },
  {
    id: "personal",
    label: "Vie personnelle",
    broadTheme: "La famille, les relations et la vie personnelle",
    terms: [
      "présenter",
      "famille",
      "proche",
      "origine",
      "caractère",
      "goûts",
      "loisirs",
      "amis",
      "enfance",
      "avenir",
      "routine quotidienne",
    ],
    situations: [
      "Se présenter lors d’une première rencontre",
      "Parler de sa famille et de ses proches",
      "Présenter un membre de sa famille",
      "Parler de son pays et de sa ville d’origine",
      "Décrire son caractère et ses goûts",
      "Présenter son métier ou ses études",
      "Raconter sa routine quotidienne",
      "Parler de ses loisirs et de ses activités",
      "Parler de ses amis et de ses relations",
      "Raconter un souvenir important de son enfance",
      "Expliquer pourquoi on apprend le français",
      "Parler de ses projets pour l’avenir",
    ],
  },
  {
    id: "housing",
    label: "Logement",
    broadTheme: "Le logement, les pièces et la vie à la maison",
    terms: [
      "logement",
      "appartement",
      "colocation",
      "propriétaire",
      "déménagement",
      "habiter",
      "immeuble",
      "pièce",
      "meuble",
      "loyer",
      "bail",
      "cuisine",
      "chambre",
    ],
    searchTerms: [
      "housing",
      "home",
      "house",
      "apartment",
      "rent",
      "room",
      "furniture",
      "household",
    ],
    situations: [
      "Chercher un appartement",
      "Visiter un logement",
      "Parler au propriétaire",
      "Préparer un déménagement",
      "S’installer dans une nouvelle ville",
      "Discuter avec ses colocataires",
      "Signaler une panne au propriétaire",
      "Comprendre les charges et le loyer",
      "Négocier la date d’emménagement",
      "Décrire son logement idéal",
      "Les pièces et les meubles de la maison",
      "Les appareils et équipements du logement",
      "Les tâches ménagères et l’entretien",
      "Comprendre une annonce immobilière et un bail",
    ],
  },
  {
    id: "clothing",
    label: "Vêtements",
    broadTheme: "Les vêtements, les chaussures et les accessoires",
    terms: [
      "vêtement",
      "habit",
      "chemise",
      "pantalon",
      "robe",
      "jupe",
      "manteau",
      "veste",
      "chaussure",
      "chapeau",
      "chaussette",
      "taille",
      "tissu",
      "mode",
    ],
    searchTerms: [
      "clothing",
      "clothing items",
      "clothes",
      "apparel",
      "garment",
      "fashion",
      "shirt",
      "pants",
      "trousers",
      "dress",
      "skirt",
      "coat",
      "jacket",
      "shoes",
      "accessories",
    ],
    situations: [
      "Les vêtements et les accessoires",
      "Choisir des chaussures et demander sa pointure",
      "Essayer un vêtement et demander une autre taille",
      "Décrire une tenue, les couleurs et les matières",
      "Acheter un manteau adapté à la météo",
      "Échanger un vêtement ou demander un remboursement",
      "Les chaussures et les types de chaussures",
      "Les vêtements pour chaque saison",
      "Les matières, les motifs et les couleurs des vêtements",
    ],
  },
  {
    id: "relations",
    label: "Rencontres & relations",
    broadTheme: "Les rencontres, les relations et les échanges sociaux",
    terms: [
      "relation",
      "rencontre",
      "ami",
      "voisin",
      "famille",
      "proche",
      "inviter",
      "sortie entre amis",
    ],
    situations: [
      "Retrouver un ami après longtemps",
      "Faire connaissance avec un voisin",
      "Parler du déménagement récent d’un ami",
      "Proposer une sortie à un ami",
      "Inviter des amis à dîner",
      "Prendre un café et discuter",
      "Rassurer un ami qui traverse une période difficile",
      "Faire les présentations dans un groupe",
      "Parler d’une rencontre marquante",
      "Refuser une invitation avec tact",
    ],
  },
  {
    id: "work",
    label: "Travail",
    broadTheme: "Le travail, les métiers et la vie professionnelle",
    terms: [
      "travail",
      "emploi",
      "collègue",
      "équipe",
      "projet",
      "bureau",
      "professionnel",
      "client",
      "poste",
      "réunion",
      "télétravail",
      "entreprise",
    ],
    situations: [
      "Rencontrer un nouveau collègue",
      "Discuter d’un projet avec un collègue",
      "Demander un délai supplémentaire",
      "Organiser une réunion",
      "Déjeuner avec son équipe",
      "Présenter une idée à son équipe",
      "Demander un retour sur son travail",
      "Exprimer un désaccord avec tact",
      "Appeler un client",
      "Négocier les priorités d’un projet",
      "Prendre un nouveau poste",
      "Parler du télétravail",
      "Demander de l’aide à un collègue",
    ],
  },
  {
    id: "studies",
    label: "Études",
    broadTheme: "Les études, l’école et l’apprentissage",
    terms: [
      "étude",
      "étudiant",
      "professeur",
      "classe",
      "école",
      "université",
      "cours",
      "examen",
    ],
    situations: [
      "Parler avec un professeur",
      "Rencontrer ses camarades de classe",
      "Demander une explication après un cours",
      "Former un groupe de travail",
      "Présenter un exposé",
      "S’inscrire à un cours de français",
      "Parler de son parcours scolaire",
      "Demander un délai pour un devoir",
      "Préparer un examen avec un ami",
    ],
  },
  {
    id: "health",
    label: "Santé",
    broadTheme: "La santé, le corps et le bien-être",
    terms: [
      "santé",
      "médecin",
      "pharmacie",
      "traitement",
      "symptôme",
      "douleur",
      "allergie",
      "sport",
      "sommeil",
      "stress",
      "urgence",
    ],
    situations: [
      "Prendre rendez-vous chez le médecin",
      "Décrire une douleur et ses symptômes",
      "Acheter des médicaments à la pharmacie",
      "Expliquer ses allergies à un professionnel",
      "Prendre rendez-vous chez un spécialiste",
      "Parler de ses habitudes pour rester en forme",
      "Demander conseil pour mieux dormir",
      "Décrire un petit accident",
      "Appeler les urgences",
      "Expliquer comment on se sent",
    ],
  },
  {
    id: "transport",
    label: "Déplacements",
    broadTheme: "Les transports et les déplacements",
    terms: [
      "transport",
      "gare",
      "train",
      "chemin",
      "mobilité",
      "billet",
      "retard",
      "correspondance",
      "bus",
      "métro",
      "route",
    ],
    situations: [
      "Acheter un billet à la gare",
      "Demander son chemin",
      "Rater son train et trouver une solution",
      "Acheter un titre de transport",
      "Demander quand passe le prochain bus",
      "Signaler un objet perdu dans le métro",
      "Expliquer un retard à un collègue",
      "Trouver un itinéraire accessible",
    ],
  },
  {
    id: "travel",
    label: "Voyages",
    broadTheme: "Les voyages, les séjours et le tourisme",
    terms: [
      "voyage",
      "aéroport",
      "hôtel",
      "douane",
      "visiter",
      "tourisme",
      "patrimoine",
      "voiture",
      "vacances",
      "musée",
    ],
    situations: [
      "Arriver à l’hôtel",
      "Passer la douane à l’aéroport",
      "Louer une voiture",
      "Demander des conseils à l’office de tourisme",
      "Gérer un retard ou une correspondance manquée",
      "Raconter un voyage et ses souvenirs",
      "Visiter un musée et poser des questions",
      "Demander une chambre plus calme",
    ],
  },
  {
    id: "food",
    label: "Sorties & repas",
    broadTheme: "Les aliments, les repas et les sorties au restaurant",
    terms: [
      "repas",
      "restaurant",
      "café",
      "cuisine",
      "boulangerie",
      "boisson",
      "végétarien",
      "addition",
      "marché",
      "alimentation",
      "commander",
      "ingrédient",
      "recette",
      "cuire",
      "four",
      "poêle",
    ],
    searchTerms: [
      "food",
      "cooking",
      "cook",
      "kitchen",
      "cooking items",
      "cooking tools",
      "utensils",
      "ingredients",
      "recipe",
      "baking",
      "cookware",
      "pan",
      "pot",
      "knife",
    ],
    situations: [
      "Commander au café",
      "Commander au restaurant",
      "Commander dans une boulangerie",
      "Demander un plat végétarien ou sans allergène",
      "Modifier une commande au restaurant",
      "Signaler une erreur dans l’addition",
      "Commander une boisson au bar",
      "Réserver une table pour un groupe",
      "Choisir un restaurant entre amis",
      "Parler à une fête",
      "Commander un repas par téléphone",
      "Faire des courses au marché",
      "Inviter quelqu’un à déjeuner",
      "Proposer de partager l’addition",
      "Les ustensiles et appareils de cuisine",
      "Les ingrédients, les goûts et les assaisonnements",
      "Les verbes et techniques de cuisson",
      "Suivre une recette et mesurer les ingrédients",
    ],
  },
  {
    id: "shopping",
    label: "Achats & services",
    broadTheme: "Les achats, les magasins et les services",
    terms: [
      "achat",
      "acheter",
      "vêtement",
      "remboursement",
      "échange",
      "téléphone",
      "service client",
      "banque",
      "budget",
      "démarche",
      "administratif",
    ],
    situations: [
      "Acheter des vêtements et demander une autre taille",
      "Essayer et retourner un vêtement",
      "Comparer des téléphones",
      "Demander un échange ou un remboursement",
      "Appeler le service client",
      "Acheter des médicaments à la pharmacie",
      "Ouvrir un compte bancaire",
      "Expliquer un problème avec une facture",
      "Demander des informations à un service public",
      "Remplir un formulaire administratif",
    ],
  },
  {
    id: "society",
    label: "Société & débats",
    broadTheme: "La société, l’actualité et les débats",
    terms: [
      "opinion",
      "argumentation",
      "débat",
      "société",
      "immigration",
      "intégration",
      "écologie",
      "consommation responsable",
      "intelligence artificielle",
      "médias",
      "citoyenneté",
      "actualité",
    ],
    situations: [
      "Exprimer une opinion nuancée",
      "Débattre d’un sujet d’actualité",
      "Parler du logement et du coût de la vie",
      "Discuter de l’éducation et de l’école",
      "Parler du travail et de l’équilibre de vie",
      "Défendre une idée pendant un débat",
      "Discuter de l’écologie au quotidien",
      "Parler de l’intelligence artificielle",
      "Donner son avis sur les réseaux sociaux",
      "Parler de son installation dans un nouveau pays",
    ],
  },
  {
    id: "language",
    label: "Mots & expressions",
    broadTheme: "Les mots utiles et les expressions françaises",
    terms: [
      "verbe",
      "connecteur",
      "expression",
      "idiomatique",
      "faux ami",
      "registre",
      "adjectif",
      "sentiment",
      "raconter une histoire",
    ],
    situations: [
      "Les verbes utiles pour parler de ses habitudes",
      "Les verbes pour exprimer ses opinions",
      "Les expressions pour être d’accord ou nuancer",
      "Les connecteurs pour raconter une histoire",
      "Décrire une personne et son caractère",
      "Exprimer la joie, la surprise ou la déception",
      "Choisir entre registre familier et soutenu",
      "Éviter les faux amis fréquents",
    ],
  },
  {
    id: "home",
    label: "Maison & objets",
    broadTheme: "Les objets et les équipements de la maison",
    terms: [
      "maison",
      "objet",
      "appareil",
      "meuble",
      "outil",
      "ménage",
      "rangement",
      "équipement",
    ],
    searchTerms: [
      "household objects",
      "appliance",
      "furniture",
      "home equipment",
      "cleaning",
      "tools",
    ],
    situations: [
      "Les meubles et les pièces de la maison",
      "Les appareils électroménagers",
      "Les ustensiles de cuisine",
      "Les outils pour réparer la maison",
      "Les objets pour ranger et organiser",
      "Le ménage et les produits d’entretien",
    ],
  },
  {
    id: "nature",
    label: "Nature & environnement",
    broadTheme: "La nature, les animaux et l’environnement",
    terms: [
      "nature",
      "environnement",
      "animal",
      "plante",
      "arbre",
      "fleur",
      "météo",
      "écologie",
      "recyclage",
    ],
    searchTerms: [
      "nature",
      "environment",
      "animals",
      "plants",
      "weather",
      "ecology",
      "recycling",
      "climate",
    ],
    situations: [
      "Les animaux domestiques et sauvages",
      "Les plantes, les arbres et les fleurs",
      "La météo et les saisons",
      "Le tri des déchets et le recyclage",
      "La nature en ville et à la campagne",
      "Les gestes écologiques du quotidien",
    ],
  },
  {
    id: "culture",
    label: "Culture & loisirs",
    broadTheme: "Les loisirs, les arts et la culture",
    terms: [
      "loisir",
      "culture",
      "musique",
      "film",
      "livre",
      "art",
      "sport",
      "jeu",
      "spectacle",
    ],
    searchTerms: [
      "culture",
      "hobbies",
      "leisure",
      "music",
      "film",
      "book",
      "art",
      "sports",
      "games",
    ],
    situations: [
      "Les genres de musique et les instruments",
      "Les films, les séries et le cinéma",
      "Les livres et les genres littéraires",
      "Les sports et le matériel sportif",
      "Les jeux et les activités de loisir",
      "Les arts, les spectacles et les expositions",
    ],
  },
  {
    id: "technology",
    label: "Technologie",
    broadTheme: "Les appareils et le vocabulaire numérique",
    terms: [
      "technologie",
      "numérique",
      "ordinateur",
      "téléphone",
      "internet",
      "application",
      "logiciel",
      "écran",
      "réseau",
    ],
    searchTerms: [
      "technology",
      "digital",
      "computer",
      "phone",
      "internet",
      "software",
      "apps",
      "devices",
    ],
    situations: [
      "Les parties d’un ordinateur",
      "Les fonctions d’un téléphone portable",
      "Les applications et les réseaux sociaux",
      "Les problèmes de connexion à Internet",
      "Les appareils électroniques du quotidien",
      "La sécurité et les mots de passe en ligne",
    ],
  },
];

const SERIES_CATEGORIES: SeriesCategory[] = (() => {
  const home = BASE_SERIES_CATEGORIES.find(
    (category) => category.id === "home",
  )!;
  return [
    ...BASE_SERIES_CATEGORIES.filter((category) => category.id !== "home").map(
      (category) =>
        category.id === "housing"
          ? {
              ...category,
              label: "Logement & maison",
              broadTheme:
                "Le logement, la maison, les objets et la vie domestique",
              terms: [...new Set([...category.terms, ...home.terms])],
              searchTerms: [
                ...new Set([
                  ...(category.searchTerms || []),
                  ...(home.searchTerms || []),
                ]),
              ],
              situations: [
                ...new Set([...category.situations, ...home.situations]),
              ],
            }
          : category,
    ),
    {
      id: "finance",
      label: "Budget & banque",
      broadTheme: "L’argent, le budget et les services bancaires",
      terms: [
        "banque",
        "budget",
        "compte bancaire",
        "paiement",
        "facture",
        "dépense",
        "épargne",
        "revenu",
        "prix",
        "argent",
        "carte bancaire",
        "crédit",
      ],
      situations: [
        "Ouvrir un compte bancaire",
        "Suivre ses dépenses",
        "Comprendre une facture",
        "Parler d’un paiement ou d’un remboursement",
        "Épargner pour un projet",
      ],
    },
    {
      id: "administration",
      label: "Démarches & services publics",
      broadTheme: "Les démarches administratives et les services publics",
      terms: [
        "démarche",
        "administratif",
        "service public",
        "formulaire",
        "document officiel",
        "mairie",
        "préfecture",
        "inscription",
        "impôt",
        "assurance",
        "dossier",
      ],
      situations: [
        "Remplir un formulaire administratif",
        "Demander un document officiel",
        "Prendre rendez-vous dans un service public",
        "S’inscrire à un service",
        "Comprendre une démarche administrative",
      ],
    },
    {
      id: "media",
      label: "Médias & communication",
      broadTheme: "Les médias, la communication et les échanges",
      terms: [
        "communication",
        "média",
        "presse",
        "journal",
        "radio",
        "télévision",
        "réseau social",
        "message",
        "appel téléphonique",
        "conversation",
      ],
      situations: [
        "Suivre l’actualité dans les médias",
        "Écrire un message clair",
        "Téléphoner pour demander une information",
        "Parler des réseaux sociaux",
        "Donner son avis sur une émission",
      ],
    },
    {
      id: "emotions",
      label: "Émotions & personnalité",
      broadTheme: "Les émotions, les sentiments et la personnalité",
      terms: [
        "émotion",
        "sentiment",
        "humeur",
        "joie",
        "surprise",
        "déception",
        "colère",
        "peur",
        "personnalité",
        "caractère",
        "qualité personnelle",
      ],
      situations: [
        "Exprimer ce que l’on ressent",
        "Décrire le caractère d’une personne",
        "Réagir à une bonne ou une mauvaise nouvelle",
        "Parler de ses qualités et de ses défauts",
      ],
    },
    {
      id: "sports",
      label: "Sports & activité physique",
      broadTheme: "Le sport, l’exercice et l’activité physique",
      terms: [
        "sport",
        "exercice physique",
        "entraînement",
        "équipe sportive",
        "compétition",
        "match",
        "fitness",
        "randonnée",
      ],
      situations: [
        "Parler de ses activités sportives",
        "S’inscrire à une salle de sport",
        "Suivre un match ou une compétition",
        "Préparer une randonnée",
        "Décrire une séance d’entraînement",
      ],
    },
  ];
})();

const FOCUSES: { id: Focus; title: string; icon: string }[] = [
  { id: "balanced", title: "Mélange", icon: "◈" },
  { id: "nouns", title: "Noms", icon: "Aa" },
  { id: "verbs", title: "Verbes", icon: "↗" },
  { id: "adjectives", title: "Adjectifs", icon: "Aa" },
  { id: "adverbs", title: "Adverbes", icon: "≈" },
  { id: "connectors", title: "Connecteurs", icon: "⇢" },
  { id: "expressions", title: "Expressions", icon: "“ ”" },
];
const SIZES = [5, 8, 10, 15, 20];
/** Ideas offered in the creator's window, each with its theme for the mark. */
const IDEAS = [
  { topic: "se présenter et parler de sa famille", category: "personal" },
  { topic: "commander au restaurant", category: "food" },
  { topic: "chercher un appartement", category: "housing" },
  { topic: "faire connaissance avec un collègue", category: "work" },
  { topic: "prendre rendez-vous chez le médecin", category: "health" },
  { topic: "prendre le train", category: "transport" },
];
function uniqueTopics(topics: string[]) {
  return Array.from(
    new Set(topics.map((topic) => topic.trim()).filter(Boolean)),
  );
}

function normalizeTopicSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function topicSearchDocument(topic: string) {
  const category = SERIES_CATEGORIES.find(
    (item) => item.situations.includes(topic) || item.broadTheme === topic,
  );
  return normalizeTopicSearch(
    [
      topic,
      category?.label,
      ...(category?.terms || []),
      ...(category?.searchTerms || []),
    ]
      .filter(Boolean)
      .join(" "),
  );
}

function topicsForCategory(id: string) {
  if (id === "all")
    return uniqueTopics([
      ...SERIES_CATEGORIES.flatMap((category) => category.situations),
      ...ALL_PRESET_TOPICS,
    ]);
  const category = SERIES_CATEGORIES.find((item) => item.id === id);
  if (!category) return ALL_PRESET_TOPICS;
  const fromCatalog = ALL_PRESET_TOPICS.filter((topic) =>
    category.terms.some((term) => topic.toLocaleLowerCase("fr").includes(term)),
  );
  return uniqueTopics([...category.situations, ...fromCatalog]);
}

export function localDateKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function DailyWords({
  series: initialSeries,
  themeCounts,
  activityDraft,
  onCreated,
}: {
  series: SeriesSummary[];
  themeCounts: Record<string, number>;
  activityDraft?: { theme: string; instructions: string; words: string[] };
  onCreated?: (id: string) => void | Promise<void>;
}) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const router = useRouter();
  const { provider, ready } = useAIProvider();
  const [providerOptions, setProviderOptions] = useState<ProviderOption[]>([]);
  const [providerOptionsReady, setProviderOptionsReady] = useState(false);
  const [series, setSeries] = useState(initialSeries);
  const [instructions, setInstructions] = useState("");
  const [theme, setTheme] = useState("");
  const [useTheme, setUseTheme] = useState(false);
  useEffect(() => {
    if (activityDraft) {
      setTheme(activityDraft.theme);
      setUseTheme(true);
      setInstructions(activityDraft.instructions);
      setCount(Math.max(1, activityDraft.words.length));
      return;
    }
    const plannedTheme = new URLSearchParams(window.location.search).get(
      "theme",
    );
    if (plannedTheme) {
      setTheme(plannedTheme.slice(0, 150));
      setUseTheme(true);
      setCreating(true);
    }
    setInstructions(
      new URLSearchParams(window.location.search)
        .get("instructions")
        ?.slice(0, 4000) || "",
    );
    const params = new URLSearchParams(window.location.search);
    const plannedFocus = params.get("focus");
    if (FOCUSES.some((item) => item.id === plannedFocus))
      setFocus(plannedFocus as Focus);
    const plannedCount = Number(params.get("count"));
    if (
      Number.isInteger(plannedCount) &&
      plannedCount >= 1 &&
      plannedCount <= 20
    )
      setCount(plannedCount);
  }, []);
  const [topicGroup, setTopicGroup] = useState("all");
  const [showAllTopics, setShowAllTopics] = useState(false);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [count, setCount] = useState(5);
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<WordDetails[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [topicSearch, setTopicSearch] = useState("");
  const [seriesSearch, setSeriesSearch] = useState("");
  const [renaming, setRenaming] = useState<SeriesSummary | null>(null);
  const [seriesName, setSeriesName] = useState("");
  const [renameBusy, setRenameBusy] = useState(false);
  const [renameError, setRenameError] = useState("");
  const [libraryView, setLibraryView] = useState<LibraryView>("cards");
  const [visibleSeriesCount, setVisibleSeriesCount] = useState(8);
  const [customListCount, setCustomListCount] = useState(0);

  useEffect(() => {
    fetch("/api/providers")
      .then((response) => response.json())
      .then(setProviderOptions)
      .catch(() => setProviderOptions([]))
      .finally(() => setProviderOptionsReady(true));
  }, []);

  useEffect(() => setSeries(initialSeries), [initialSeries]);

  const matchingTopics = useMemo(() => {
    const all = topicsForCategory(topicSearch.trim() ? "all" : topicGroup);
    const query = normalizeTopicSearch(topicSearch);
    const tokens = query.split(" ").filter(Boolean);
    return query
      ? all.filter((topic) => {
          const document = topicSearchDocument(topic);
          return (
            document.includes(query) ||
            tokens.every((token) => document.includes(token))
          );
        })
      : all;
  }, [topicGroup, topicSearch]);
  const topics = showAllTopics ? matchingTopics : matchingTopics.slice(0, 8);

  const matchingSeries = useMemo(() => {
    const query = normalizeTopicSearch(seriesSearch.trim());
    return series.filter((item) =>
      normalizeTopicSearch([item.title, item.theme, item.searchText, ...(item.words || [])].filter(Boolean).join(" ")).includes(query),
    );
  }, [series, seriesSearch]);
  const visibleSeries = matchingSeries.slice(0, visibleSeriesCount);

  function clearDraft() {
    setPrompt("");
    setResponse("");
    setPreview([]);
    setSelected([]);
    setError("");
  }

  function chooseTheme(value: string) {
    setTheme(value);
    setTopicSearch("");
    setTopicGroup(
      SERIES_CATEGORIES.find((category) =>
        topicsForCategory(category.id).includes(value),
      )?.id || "all",
    );
    setShowAllTopics(false);
    clearDraft();
  }

  function chooseTopicGroup(id: string) {
    const selectedSuggestion = SERIES_CATEGORIES.some((category) =>
      topicsForCategory(category.id).includes(theme),
    );
    if (selectedSuggestion) setTheme("");
    setTopicGroup(id);
    setTopicSearch("");
    setShowAllTopics(false);
    clearDraft();
  }

  function randomizeTheme() {
    setUseTheme(false);
    chooseTheme("");
  }

  const generationTheme = useTheme
    ? theme.trim() ||
      SERIES_CATEGORIES.find((category) => category.id === topicGroup)
        ?.broadTheme ||
      ""
    : "";

  const [draftId, setDraftId] = useState<string | undefined>();
  const [progressOpen, setProgressOpen] = useState(false);
  /** The creator's window on the vocabulary page (the user's pick: a button opens a window). */
  const [creating, setCreating] = useState(false);
  /** The themes and situations, shown only when asked for. */
  const [browsing, setBrowsing] = useState(false);
  const [generationPhase, setGenerationPhase] = useState<"words" | "families">("words");
  const [generationProgress, setGenerationProgress] = useState({
    completed: 0,
    total: 0,
    preparedWords: 0,
    preparedFamilies: 0,
  });
  useEffect(() => {
    setDraftId(undefined);
    setGenerationProgress({
      completed: 0,
      total: 0,
      preparedWords: 0,
      preparedFamilies: 0,
    });
  }, [count, focus, generationTheme, instructions]);
  async function generate() {
    setBusy(true);
    setProgressOpen(true);
    setError("");
    setPreview([]);
    setSelected([]);
    let activeDraftId = draftId;
    if (!draftId) {
      setGenerationPhase("words");
      setGenerationProgress({ completed: 0, total: count, preparedWords: 0, preparedFamilies: 0 });
    }
    try {
      let result = await post<{
        prompt?: string;
        words?: WordDetails[];
        draftId?: string;
        ready?: boolean;
        completed?: number;
        total?: number;
        preparedWords?: number;
        preparedFamilies?: number;
        phase?: "words" | "families";
      }>("/api/vocabulary/daily", {
        dateKey: localDateKey(),
        focus,
        theme: generationTheme,
        instructions,
        requiredWords: activityDraft?.words,
        count,
        provider: configuredProvider,
        response: response || undefined,
        previewOnly: true,
        draftId,
      });
      activeDraftId = result.draftId;
      if (result.phase) setGenerationPhase(result.phase);
      while (result.draftId && !result.ready && !result.prompt) {
        activeDraftId = result.draftId;
        setDraftId(result.draftId);
        if (result.phase) setGenerationPhase(result.phase);
        setGenerationProgress({
          completed: result.completed || 0,
          total: result.total || count,
          preparedWords: result.preparedWords || 0,
          preparedFamilies: result.preparedFamilies || 0,
        });
        result = await post<typeof result>("/api/vocabulary/daily", {
          dateKey: localDateKey(),
          provider: configuredProvider,
          previewOnly: true,
          draftId: result.draftId,
        });
      }
      if (result.draftId) setDraftId(result.draftId);
      if (result.phase) setGenerationPhase(result.phase);
      setGenerationProgress({
        completed: result.completed || 0,
        total: result.total || count,
        preparedWords: result.preparedWords || 0,
        preparedFamilies: result.preparedFamilies || 0,
      });
      if (result.prompt) {
        setPrompt(result.prompt);
        setResponse("");
        return;
      }
      const words = result.words || [];
      if (!words.length)
        throw new Error(
          "L’IA n’a renvoyé aucun mot. Réessayez avec un autre thème.",
        );
      if (words.length !== count)
        throw new Error(
          `L’IA a proposé ${words.length} mots au lieu de ${count}. Réessayez pour obtenir une série complète.`,
        );
      setPrompt("");
      setResponse("");
      setPreview(words);
      if (activityDraft) setProgressOpen(false);
      setDraftId(undefined);
      setSelected(words.map((word) => word.french));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de générer cette série.",
      );
      if (activeDraftId) try {
        const checkpoint = await fetch(`/api/vocabulary/daily?draftId=${encodeURIComponent(activeDraftId)}`, { cache: "no-store" });
        if (checkpoint.ok) {
          const latest = await checkpoint.json();
          setDraftId(activeDraftId);
          setGenerationProgress({ completed: latest.completed || 0, total: latest.total || count, preparedWords: latest.preparedWords || 0, preparedFamilies: latest.preparedFamilies || 0 });
          if (latest.phase) setGenerationPhase(latest.phase);
        }
      } catch {}
    } finally {
      setBusy(false);
    }
  }

  async function savePreview() {
    const words = preview.filter((word) => selected.includes(word.french));
    if (!words.length) return;
    setBusy(true);
    setError("");
    try {
      const result = await post<{ id: string }>("/api/vocabulary/daily", {
        dateKey: localDateKey(),
        theme: generationTheme,
        instructions,
        requiredWords: activityDraft?.words,
        count: words.length,
        provider: configuredProvider,
        words: { words },
      });
      if (onCreated) { await onCreated(result.id); return; }
      setPreview([]);
      setCreating(false);
      router.push(
        `/vocabulary?mode=daily&set=${encodeURIComponent(result.id)}`,
        { scroll: false },
      );
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible d’enregistrer cette série.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function deleteSeries(item: SeriesSummary) {
    if (
      !(await confirm({
        title: `Supprimer la série « ${item.theme} » ?`,
        message: "Ses fiches de mots resteront dans votre dictionnaire.",
        confirmLabel: "Supprimer la série",
        destructive: true,
      }))
    )
      return;
    setError("");
    try {
      const result = await fetch(
        `/api/vocabulary/daily?id=${encodeURIComponent(item.id)}`,
        { method: "DELETE" },
      );
      const body = await result.json().catch(() => ({}));
      if (!result.ok)
        throw new Error(body.error || "Impossible de supprimer cette série.");
      setSeries((current) => current.filter((row) => row.id !== item.id));
      if (new URLSearchParams(window.location.search).get("set") === item.id)
        router.push("/vocabulary?mode=daily");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de supprimer cette série.",
      );
    }
  }

  async function renameSeries() {
    if (!renaming || !seriesName.trim()) return;
    setRenameBusy(true); setRenameError("");
    try {
      const response = await fetch("/api/vocabulary/daily", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: renaming.id, title: seriesName.trim() }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Impossible de renommer cette série.");
      setSeries((current) => current.map((item) => item.id === renaming.id ? { ...item, title: result.title } : item));
      setRenaming(null); router.refresh();
    } catch (cause) { setRenameError((cause as Error).message); }
    finally { setRenameBusy(false); }
  }

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt);
      setError("");
    } catch {
      setError(
        "La copie automatique n’est pas disponible. Sélectionnez la demande et copiez-la.",
      );
    }
  }

  const configuredProvider =
    provider === "manual"
      ? [
          "gemini",
          "anthropic",
          "openai",
          "openrouter",
          "gemini-cli",
          "codex-cli",
        ].find((id) =>
          providerOptions.some(
            (option) => option.id === id && option.configured,
          ),
        ) || "manual"
      : provider;

  const focusIcon = (id: Focus) => {
    const Icon =
      id === "balanced"
        ? AllCategoriesIcon
        : id === "expressions"
          ? ExpressionIcon
          : partOfSpeechIcons[{ nouns: "nom", verbs: "verbe", adjectives: "adjectif", adverbs: "adverbe", connectors: "connecteur" }[id] || ""] || WordKindIcon;
    return <Icon size={iconSize.sm} aria-hidden="true" />;
  };
  const generateLabel = busy
    ? "Préparation de la série…"
    : draftId
      ? "Reprendre la préparation"
      : configuredProvider === "manual"
        ? "Préparer ma demande IA"
        : "Générer les mots";
  const focusTitle = focus ? FOCUSES.find((item) => item.id === focus)?.title : null;
  const generateButton = (
    <ControlButton
      variant="primary"
      size="comfortable"
      icon={activityDraft && busy ? <GenerationSparkles variant="task" /> : busy ? <LoadingIcon size={iconSize.md} className="motion-turn" /> : <AiIcon size={iconSize.md} />}
      disabled={!ready || !providerOptionsReady || busy || (useTheme && generationTheme.length < 2)}
      onClick={() => void generate()}
    >
      {generateLabel}
    </ControlButton>
  );
  const builder = (
    <div className={d.builderBody}>
      {!preview.length &&
        (activityDraft ? (
          <>
            <div className={activityStyles.context}>
              <div className={activityStyles.hero} aria-hidden="true"><GenerationSparkles variant="task" active={busy} /></div>
              <span className={t.label}>Votre atelier de vocabulaire</span>
              <h3 className={t.panelTitle}>Une série pour votre activité</h3>
              <p className={activityStyles.theme}>{activityDraft.theme}</p>
              <div className={activityStyles.words} aria-label="Mots de l’activité">{activityDraft.words.map((word) => <Badge key={word} tone="word">{word}</Badge>)}</div>
              <p className={`${t.meta} ${d.muted}`}>Les fiches déjà enregistrées seront réutilisées.</p>
              {activityDraft.instructions && <details className={d.details}><summary><MissionIcon size={iconSize.sm} aria-hidden="true" /> Objectif de l’activité</summary><p className={t.meta}>{activityDraft.instructions}</p></details>}
            </div>
          <section className={d.step} aria-labelledby="series-words-label">
            <span id="series-words-label" className={d.stepTitle}>
              <span className={d.stepNumber} aria-hidden="true">{activityDraft ? 1 : 2}</span> {activityDraft ? "Taille de la série" : "Quels mots ?"}
            </span>
            <div className={d.wordChoices}>
              <Tabs<string>
                label={activityDraft ? "Taille de la série" : "Nombre de mots"}
                size="row"
                value={String(count)}
                onChange={(next) => {
                  setCount(Number(next));
                  clearDraft();
                }}
                items={[...new Set([...SIZES, ...(activityDraft ? [Math.max(1, activityDraft.words.length)] : []), count])]
                  .sort((a, b) => a - b)
                  .map((size) => ({ id: String(size), label: `${size}`, ariaLabel: `${size} mots`, disabled: !!activityDraft && size < activityDraft.words.length }))}
              />
              {!activityDraft && (
                <FilterGroup
                  label="Type de mots"
                  allLabel="Tous types"
                  icon={<WordKindIcon size={iconSize.md} aria-hidden="true" />}
                  value={focus || ""}
                  onChange={(next) => {
                    setFocus((next || null) as Focus | null);
                    clearDraft();
                  }}
                  options={FOCUSES.map((item) => ({ value: item.id, label: item.title, icon: focusIcon(item.id) }))}
                />
              )}
            </div>
            {activityDraft && <p className={`${t.meta} ${d.muted}`}>Les mots de l’activité sont toujours inclus. Une série plus grande ajoute des mots du même thème.</p>}
          </section>
          {configuredProvider === "manual" && (
            <p className={`${t.meta} ${d.muted}`}>Aucun fournisseur IA direct n’est configuré. Vous pouvez utiliser votre assistant habituel en copiant la demande générée.</p>
          )}
          </>
        ) : (
          <div className={d.creator}>
            <div className={d.creatorMain}>
            <section className={d.step} aria-labelledby="series-subject-label">
              <span id="series-subject-label" className={d.stepTitle}>Sur quel sujet ?</span>
              {instructions && (
                <TextArea label="Mots et objectif de votre programme" value={instructions} onChange={(event) => setInstructions(event.target.value)} rows={3} />
              )}
              <TextField
                id="series-theme"
                label="Thème ou situation" className={d.subject}
                hint="Facultatif : laissez vide et l’IA invente un sujet original."
                value={theme}
                onChange={(event) => {
                  setTheme(event.target.value);
                  setUseTheme(!!event.target.value.trim() || topicGroup !== "all");
                  setTopicSearch(event.target.value);
                  setShowAllTopics(false);
                  clearDraft();
                }}
                placeholder="Ex. me présenter, commander un repas…"
                maxLength={150}
                autoComplete="off"
                end={
                  theme ? (
                    <ControlButton variant="icon" size="inline" tooltip="Effacer le thème" onClick={() => randomizeTheme()}>
                      <CloseIcon size={iconSize.sm} />
                    </ControlButton>
                  ) : undefined
                }
              />
              {!browsing && (
                <div className={d.ideas} role="group" aria-label="Idées de sujets">
                  {IDEAS.map((idea, index) => {
                    const Icon = vocabularyThemeIcons[idea.category] || ThemeIcon;
                    return (
                      <SurfaceButton
                        key={idea.topic}
                        className={`${d.idea} motion-enter`}
                        style={{ "--motion-order": index } as CSSProperties}
                        aria-pressed={theme === idea.topic}
                        onClick={() => { chooseTheme(idea.topic); setUseTheme(true); }}
                      >
                        <RowMark icon={Icon} tone="vocabulary" />
                        <span className={d.ideaText}>{idea.topic}</span>
                        {theme === idea.topic && <SelectedIcon size={iconSize.md} aria-hidden="true" className={d.situationTick} />}
                      </SurfaceButton>
                    );
                  })}
                </div>
              )}
              <ControlButton
                variant="quiet"
                size="row"
                className={d.more}
                aria-expanded={browsing}
                icon={<DisclosureIcon size={iconSize.md} className={browsing ? d.flip : ""} />}
                onClick={() => setBrowsing((value) => !value)}
              >
                {browsing ? "Masquer les thèmes" : "Parcourir les thèmes et situations"}
              </ControlButton>
              {browsing && (
                <div className={`${d.themeArea} motion-unfold`}>
                  <ChipRow label="Catégories de thèmes" className={d.chips}>
                    <Chip selected={topicGroup === "all"} icon={<AllCategoriesIcon size={iconSize.sm} aria-hidden="true" />} onClick={() => { chooseTopicGroup("all"); setUseTheme(!!theme.trim()); }}>
                      Tous
                    </Chip>
                    {SERIES_CATEGORIES.map(({ id, label }) => {
                      const Icon = vocabularyThemeIcons[id] || ThemeIcon;
                      return (
                        <Chip key={id} selected={topicGroup === id} icon={<Icon size={iconSize.sm} aria-hidden="true" />} count={themeCounts[id] || 0} onClick={() => { chooseTopicGroup(id); setUseTheme(true); }}>
                          {label}
                        </Chip>
                      );
                    })}
                  </ChipRow>
                  {topicGroup !== "all" && SERIES_CATEGORIES.find((category) => category.id === topicGroup)?.broadTheme && (
                    <p className={`${t.meta} ${d.muted}`}>
                      Sans situation choisie : <strong className={d.ink}>{SERIES_CATEGORIES.find((category) => category.id === topicGroup)?.broadTheme}</strong>.
                    </p>
                  )}
                </div>
              )}
            </section>
            </div>
            <aside className={d.summary} aria-label="Votre série">
              <span className={d.summaryTitle}>
                <SeriesIcon size={iconSize.md} aria-hidden="true" className={d.tick} /> Votre série
              </span>
              <div className={d.summaryField}>
                <span className={t.label}>Nombre de mots</span>
                <Tabs<string>
                  label="Nombre de mots"
                  size="row"
                  fill
                  value={String(count)}
                  onChange={(next) => {
                    setCount(Number(next));
                    clearDraft();
                  }}
                  items={[...new Set([...SIZES, count])].sort((a, b) => a - b).map((size) => ({ id: String(size), label: `${size}`, ariaLabel: `${size} mots` }))}
                />
              </div>
              <div className={d.summaryField}>
                <span className={t.label}>Types de mots</span>
                <ChipRow label="Types de mots" className={d.chips}>
                  {FOCUSES.map((item) => (
                    <Chip
                      key={item.id}
                      selected={focus === item.id}
                      icon={focusIcon(item.id)}
                      onClick={() => {
                        setFocus((current) => (current === item.id ? null : item.id));
                        clearDraft();
                      }}
                    >
                      {item.title}
                    </Chip>
                  ))}
                </ChipRow>
              </div>
              <dl className={d.recapList}>
                <div><dt className={t.meta}>Sujet</dt><dd>{generationTheme || "Au choix de l’IA"}</dd></div>
                <div><dt className={t.meta}>Mots</dt><dd>{count}{focusTitle ? ` · ${focusTitle}` : " · tous types"}</dd></div>
                <div><dt className={t.meta}>Niveaux</dt><dd>Attribués mot par mot</dd></div>
              </dl>
              {generateButton}
              {configuredProvider === "manual" && (
                <p className={`${t.meta} ${d.muted}`}>Aucun fournisseur IA direct n’est configuré. Vous pouvez utiliser votre assistant habituel en copiant la demande générée.</p>
              )}
            </aside>
              {browsing && (
                <div className={`${d.themeArea} ${d.themeWide} motion-unfold`}>
                  <div className={d.situations} aria-label="Situations et idées" role="group">
                    {topics.length ? (
                      topics.map((topic, index) => (
                        <SurfaceButton
                          key={topic}
                          className={`${d.situation} motion-enter`}
                          style={{ "--motion-order": Math.min(index, 10) } as CSSProperties}
                          aria-pressed={theme === topic}
                          onClick={() => { chooseTheme(topic); setUseTheme(true); }}
                        >
                          {theme === topic ? <SelectedIcon size={iconSize.md} aria-hidden="true" className={d.situationTick} /> : <span className={d.circle} aria-hidden="true" />}
                          <span>{topic}</span>
                        </SurfaceButton>
                      ))
                    ) : (
                      <span className={`${t.meta} ${d.muted}`}>Aucune situation trouvée. Votre texte libre sera utilisé comme thème.</span>
                    )}
                  </div>
                  {matchingTopics.length > 8 && (
                    <ControlButton variant="quiet" size="row" className={d.more} icon={<DisclosureIcon size={iconSize.md} className={showAllTopics ? d.flip : ""} />} onClick={() => setShowAllTopics((value) => !value)}>
                      {showAllTopics ? "Afficher moins" : `Afficher les ${matchingTopics.length - topics.length} autres situations`}
                    </ControlButton>
                  )}
                </div>
              )}
          </div>
        ))}
      <ErrorMessage message={error} report="Vocabulary: daily words" />

      {prompt && (
        <section className={d.manual} aria-label="Génération manuelle">
          <span className={d.stack}>
            <span className={t.label}>Votre demande est prête</span>
            <span className={`${t.meta} ${d.muted}`}>Copiez-la dans votre assistant IA puis collez sa réponse ici.</span>
          </span>
          <ControlButton variant="secondary" size="row" icon={<CopyIcon size={iconSize.md} />} onClick={() => void copyPrompt()}>
            Copier la demande
          </ControlButton>
          <details className={d.details}>
            <summary>Afficher la demande complète</summary>
            <TextArea label="Demande à copier" value={prompt} readOnly rows={7} />
          </details>
          <TextArea label="Réponse de l’IA" value={response} onChange={(event) => setResponse(event.target.value)} placeholder="Collez la réponse complète…" rows={5} />
          <ControlButton variant="primary" size="comfortable" icon={<AiIcon size={iconSize.md} />} disabled={!response.trim() || busy} onClick={() => void generate()}>
            Créer l’aperçu
          </ControlButton>
        </section>
      )}

      {(busy || draftId) && !progressOpen && (
        <ControlButton variant="secondary" size="row" className={d.more} icon={<LoadingIcon size={iconSize.md} className={busy ? "motion-turn" : ""} />} onClick={() => setProgressOpen(true)}>
          Voir la progression
        </ControlButton>
      )}
      {progressOpen && (
        <VocabularyProgressDialog
          busy={busy}
          error={error}
          waiting={!!prompt && configuredProvider === "manual"}
          completed={generationProgress.completed}
          total={generationProgress.total || count}
          words={generationProgress.preparedWords}
          families={generationProgress.preparedFamilies}
          phase={generationPhase}
          onClose={() => setProgressOpen(false)}
          onResume={() => void generate()}
        />
      )}
      {!!preview.length && (
        <ActivitySeriesPreview
          words={preview}
          selected={selected}
          requiredWords={activityDraft?.words || []}
          theme={activityDraft?.theme || generationTheme}
          busy={busy}
          activity={!!activityDraft}
          onSelect={setSelected}
          onGenerate={() => void generate()}
          onSave={() => void savePreview()}
        />
      )}
    </div>
  );
  return formatQuotedNodes((
    <div className={`${d.page} ${activityDraft ? activityStyles.activity : ""}`} data-series-page>
      {activityDraft ? (
        <Surface as="section" material="panel" padding="none" className={d.builder} aria-label="Créer une série">
          {builder}
          {!preview.length && (
            <div className={d.foot}>
              <p className={`${t.meta} ${d.muted} ${d.footLine}`}>
                <SelectedIcon size={iconSize.sm} aria-hidden="true" className={d.tick} /> Fiches existantes réutilisées · aucun doublon
              </p>
              {generateButton}
            </div>
          )}
        </Surface>
      ) : (
        <>
          <Surface as="header" material="panel" padding="none" tint="vocabulary" className={`${d.hero} motion-enter`} style={{ "--motion-order": 5 } as CSSProperties}>
            <RowMark icon={SeriesIcon} tone="vocabulary" size="lg" />
            <span className={d.stack}>
              <h2 id="series-builder-title" className={t.panelTitle}>Vos séries de mots</h2>
              <span className={`${t.meta} ${d.muted}`}>Un sujet, quelques mots nouveaux : l’IA compose une série et attribue à chaque mot son niveau. Vous choisissez ce que vous gardez.</span>
            </span>
            <ControlButton variant="primary" size="comfortable" icon={<AddIcon size={iconSize.md} />} onClick={() => setCreating(true)} aria-haspopup="dialog">
              Créer une série
            </ControlButton>
          </Surface>
          <Dialog
            open={creating}
            onClose={() => {
              setCreating(false);
              setBrowsing(false);
            }}
            size="large"
            closeButton
            scrollBody
            className={`${d.dialog} ${d.creatorDialog}`}
            title={
              <span className={d.dialogTitle}>
                <RowMark icon={SeriesIcon} tone="vocabulary" />
                {preview.length ? "Choisissez les mots à garder" : "Créer une série"}
              </span>
            }
            description={preview.length ? undefined : "Un sujet, quelques réglages : l’IA compose la série, vous gardez les mots qui vous servent."}
          >
            {builder}
          </Dialog>
        </>
      )}

      {!activityDraft && (
        <>
          <section className={d.library} aria-labelledby="series-library-title" data-series-library>
            <div className={d.libraryHead}>
              <span className={d.stack}>
                <h2 id="series-library-title" className={t.panelTitle}>Vos séries</h2>
                <span className={`${t.meta} ${d.muted}`}>Vos collections de mots, prêtes à rouvrir ou à réviser.</span>
              </span>
              <span className={d.libraryTools}>
                <SearchField
                  label="Rechercher une série par nom, thème ou mot"
                  value={seriesSearch}
                  onChange={(event) => {
                    setSeriesSearch(event.target.value);
                    setVisibleSeriesCount(8);
                  }}
                  placeholder="Nom, thème ou mot…"
                  className={d.search}
                />
                <Tabs<"cards" | "list">
                  label="Présentation des séries"
                  size="row"
                  value={libraryView}
                  onChange={setLibraryView}
                  items={[
                    { id: "cards", label: "Cartes", tooltip: "Affichage en cartes", icon: <GridViewIcon size={iconSize.md} aria-hidden="true" /> },
                    { id: "list", label: "Liste", tooltip: "Affichage en liste", icon: <ListIcon size={iconSize.md} aria-hidden="true" /> },
                  ]}
                />
              </span>
            </div>
            {!series.length ? (
              <Surface as="div" material="panel" padding="none" className={d.empty}>
                <RowMark icon={SeriesIcon} tone="vocabulary" size="lg" />
                <span className={t.label}>Votre bibliothèque commence ici</span>
                <span className={`${t.meta} ${d.muted}`}>Créez une série à partir d’une situation ou d’un thème qui vous intéresse.</span>
              </Surface>
            ) : !visibleSeries.length ? (
              <Surface as="div" material="panel" padding="none" className={d.empty}>
                <RowMark icon={SearchIcon} tone="vocabulary" size="lg" />
                <span className={t.label}>Aucun résultat</span>
                <span className={`${t.meta} ${d.muted}`}>Essayez un autre mot-clé pour retrouver une série.</span>
              </Surface>
            ) : (
              <div className={libraryView === "list" ? d.list : d.cards} data-view={libraryView}>
                {visibleSeries.map((item, index) => (
                  <div key={item.id} className="motion-enter motion-release" style={{ "--motion-order": Math.min(index, 10) } as CSSProperties}>
                    {(() => {
                      const name = item.title || item.theme;
                      const cut = name.indexOf(" · ");
                      const main = cut > 0 ? name.slice(0, cut) : name;
                      const named = cut > 0 ? name.slice(cut + 3).split(/\s*[,·]\s*/).filter(Boolean) : [];
                      const shown = (named.length ? named : item.words || []).slice(0, 4);
                      const more = Math.max(0, item.wordCount - shown.length);
                      return (
                        <Surface as="article" material="panel" padding="none" className={`${d.series} motion-lift`} data-series-item>
                          <Link href={`/vocabulary?mode=daily&set=${encodeURIComponent(item.id)}`} scroll={false} className={d.seriesOpen} data-series-open aria-label={`Ouvrir la série ${name}`}>
                            <span className={d.seriesTop}>
                              <span className={`${t.meta} ${d.seriesMeta}`}>
                                <SeriesIcon size={iconSize.sm} aria-hidden="true" className={d.tick} /> Série n°{item.seriesNumber} · {new Date(item.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}
                              </span>
                              <Badge icon={<WordIcon size={iconSize.xs} aria-hidden="true" />}>{item.wordCount} mots</Badge>
                            </span>
                            <span className={d.seriesTitle} title={name} data-series-title>{main}</span>
                            {!!shown.length && (
                              <span className={d.seriesWords} lang="fr">
                                {shown.map((word, index) => (
                                  <span key={`${index}-${word}`} className={d.wordPill}>{word}</span>
                                ))}
                                {more > 0 && <span className={`${t.meta} ${d.muted} ${d.morePills}`}>+{more}</span>}
                              </span>
                            )}
                          </Link>
                          <span className={d.seriesFoot}>
                            <ControlGroup className={d.seriesActions} aria-label={`Actions pour ${name}`}>
                              <CardUpdates count={item.wordCount} seriesId={item.id} iconOnly grouped />
                              <ControlButton variant="icon" tooltip="Renommer cette série" aria-label={`Renommer la série ${name}`} onClick={() => { setRenaming(item); setSeriesName(name); setRenameError(""); }}>
                                <EditIcon size={iconSize.md} />
                              </ControlButton>
                              <ControlButton variant="icon" danger tooltip="Supprimer cette série" aria-label={`Supprimer la série ${item.theme} · série n°${item.seriesNumber}`} onClick={() => void deleteSeries(item)}>
                                <DeleteIcon size={iconSize.md} />
                              </ControlButton>
                            </ControlGroup>
                            <span className={d.round} aria-hidden="true">
                              <ContinueIcon size={iconSize.md} />
                            </span>
                          </span>
                        </Surface>
                      );
                    })()}
                  </div>
                ))}
              </div>
            )}
            {matchingSeries.length > 8 && (
              <ControlButton
                variant="quiet"
                size="row"
                className={d.more}
                icon={<DisclosureIcon size={iconSize.md} className={visibleSeriesCount >= matchingSeries.length ? d.flip : ""} />}
                onClick={() => setVisibleSeriesCount((current) => (current >= matchingSeries.length ? 8 : Math.min(current + 8, matchingSeries.length)))}
              >
                {visibleSeriesCount >= matchingSeries.length ? "Afficher moins" : `Afficher 8 séries de plus · ${matchingSeries.length - visibleSeriesCount} restantes`}
              </ControlButton>
            )}
            {!!series.length && (
              <p className={`${t.meta} ${d.muted} ${d.note}`}>
                <InfoIcon size={iconSize.sm} aria-hidden="true" /> Supprimer une série ne supprime pas les mots de votre dictionnaire.
              </p>
            )}
          </section>
          <section className={d.library} aria-labelledby="custom-vocabulary-library-title" data-custom-lists>
            <div className={d.libraryHead}>
              <span className={d.stack}>
                <h2 id="custom-vocabulary-library-title" className={t.panelTitle}>Vos listes personnelles</h2>
                <span className={`${t.meta} ${d.muted}`}>Organisez vos mots du dictionnaire par thème, projet ou objectif.</span>
              </span>
              <Badge icon={<ListIcon size={iconSize.xs} aria-hidden="true" />}>{customListCount} {customListCount === 1 ? "liste" : "listes"}</Badge>
            </div>
            <CustomVocabularyLists view={libraryView} onViewChange={setLibraryView} onCountChange={setCustomListCount} />
          </section>
        </>
      )}
      {confirmDialog}
      <Dialog
        open={!!renaming}
        onClose={() => { if (!renameBusy) setRenaming(null); }}
        dismissible={!renameBusy}
        className={d.dialog}
        icon={<RowMark icon={EditIcon} tone="vocabulary" size="lg" />}
        title="Renommer la série"
        description={renaming ? `Le thème « ${renaming.theme} » est conservé pour retrouver cette série dans votre programme.` : undefined}
        actions={
          <>
            <ControlButton variant="secondary" size="comfortable" icon={<CancelIcon size={iconSize.md} />} disabled={renameBusy} onClick={() => setRenaming(null)}>
              Annuler
            </ControlButton>
            <ControlButton variant="primary" size="comfortable" icon={renameBusy ? <LoadingIcon size={iconSize.md} className="motion-turn" /> : <SaveIcon size={iconSize.md} />} disabled={renameBusy || !seriesName.trim()} onClick={() => void renameSeries()}>
              {renameBusy ? "Enregistrement…" : "Enregistrer le nom"}
            </ControlButton>
          </>
        }
      >
        <TextField label="Nom de la série" autoFocus value={seriesName} maxLength={120} onChange={(event) => setSeriesName(event.target.value)} />
        <ErrorMessage message={renameError} />
      </Dialog>
    </div>
  ));
}
