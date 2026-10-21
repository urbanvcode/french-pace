"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import VocabularyProgressDialog from "./VocabularyProgressDialog";
import { PlannerDialog } from "@/components/schedule/PlannerPrimitives";
import libraryStyles from "./DailySeriesLibrary.module.css";
import activityStyles from "./ActivitySeriesCreator.module.css";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Banknote,
  BriefcaseBusiness,
  BookOpen,
  BookOpenText,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardList,
  Clock3,
  Copy,
  Dices,
  Dumbbell,
  GraduationCap,
  Grid2X2,
  HeartPulse,
  Home,
  Layers3,
  List,
  MessageCircleHeart,
  Plane,
  PencilLine,
  Search,
  Radio,
  Smile,
  ShoppingBag,
  Sparkles,
  Trash2,
  TrainFront,
  Utensils,
  UsersRound,
  WandSparkles,
  X,
  Languages,
  Target,
  type LucideIcon,
} from "lucide-react";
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
  icon: LucideIcon;
  terms: string[];
  situations: string[];
  broadTheme?: string;
  searchTerms?: string[];
};
const BASE_SERIES_CATEGORIES: SeriesCategory[] = [
  {
    id: "daily",
    label: "Vie quotidienne",
    icon: CalendarDays,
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
    icon: UsersRound,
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
    icon: Home,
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
    icon: ShoppingBag,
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
    icon: MessageCircleHeart,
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
    icon: BriefcaseBusiness,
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
    icon: GraduationCap,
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
    icon: HeartPulse,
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
    icon: TrainFront,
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
    icon: Plane,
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
    icon: Utensils,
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
    icon: ShoppingBag,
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
    icon: BookOpenText,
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
    icon: BookOpen,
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
    icon: Home,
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
    icon: HeartPulse,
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
    icon: BookOpenText,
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
    icon: Grid2X2,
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
      icon: Banknote,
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
      icon: ClipboardList,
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
      icon: Radio,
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
      icon: Smile,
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
      icon: Dumbbell,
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
const STARTER_TOPICS = [
  "se présenter et parler de sa famille",
  "commander au restaurant",
  "chercher un appartement",
  "faire connaissance avec un collègue",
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
      setPreview([]);
      if (onCreated) { await onCreated(result.id); return; }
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

  return formatQuotedNodes((
    <div className={`vocab-series-page ${activityDraft ? activityStyles.activity : ""}`}>
      <section className="series-create" aria-labelledby="series-builder-title">
        {!activityDraft && <header className="series-create-header">
          <div className="series-create-title">
            <span className="series-create-mark">
              <WandSparkles size={20} />
            </span>
            <div>
              <span className="series-kicker">ATELIER DE VOCABULAIRE</span>
              <h2 id="series-builder-title">
                Quels mots voulez-vous apprendre ?
              </h2>
              <p>
                Choisissez un thème si vous le souhaitez. L’IA compose votre
                série et attribue à chaque mot son propre niveau.
              </p>
            </div>
          </div>
          <span className="series-ai-badge">
            <Sparkles size={14} />
            Généré par l’IA
          </span>
        </header>}

        <div className="series-topic-section">
          {activityDraft ? <div className={activityStyles.context}>
            <span className={activityStyles.label}><Languages size={15} /> THÈME DE L’ACTIVITÉ</span>
            <h3>{activityDraft.theme}</h3>
            <div className={activityStyles.words} aria-label="Mots de l’activité">{activityDraft.words.map((word) => <span key={word}>{word}</span>)}</div>
            <p>Les fiches déjà enregistrées seront réutilisées.</p>
            {activityDraft.instructions && <details><summary><Target size={14} /> Objectif de l’activité</summary><p>{activityDraft.instructions}</p></details>}
          </div> : <>
          <label className="generation-toggle">
            <input
              type="checkbox"
              checked={useTheme}
              onChange={(e) => {
                setUseTheme(e.target.checked);
                clearDraft();
              }}
            />
            <span>
              <Dices size={18} />
              <span>
                <b>Choisir un thème · facultatif</b>
                <small>
                  Sans sélection, l’IA invente un sujet original hors des thèmes
                  prédéfinis.
                </small>
              </span>
            </span>
          </label>
          {instructions && (
            <label className="field">
              <span>Mots et objectif de votre programme</span>
              <textarea
                value={instructions}
                onChange={(event) => setInstructions(event.target.value)}
                rows={3}
              />
            </label>
          )}
          {useTheme && (
            <>
              <label className="series-topic-label" htmlFor="series-theme">
                Thème ou situation
              </label>
              <div className="series-topic-input-wrap">
                <Search size={18} />
                <input
                  id="series-theme"
                  value={theme}
                  onChange={(event) => {
                    setTheme(event.target.value);
                    setTopicSearch(event.target.value);
                    setTopicGroup("all");
                    setShowAllTopics(false);
                    clearDraft();
                  }}
                  placeholder="Ex. me présenter, parler de ma famille, commander un repas…"
                  maxLength={150}
                  autoComplete="off"
                />
                {theme && (
                  <button
                    type="button"
                    aria-label="Effacer le thème"
                    onClick={() => chooseTheme("")}
                  >
                    <X size={16} />
                  </button>
                )}
                <button
                  type="button"
                  className="series-topic-random"
                  title="Laisser l’IA inventer un sujet inédit"
                  onClick={randomizeTheme}
                >
                  <Dices size={15} />
                  <span>Au hasard</span>
                </button>
              </div>
              <div
                className="series-topic-groups"
                role="group"
                aria-label="Catégories de thèmes"
              >
                <button
                  type="button"
                  className={topicGroup === "all" ? "active" : ""}
                  onClick={() => chooseTopicGroup("all")}
                >
                  <Grid2X2 size={14} />
                  Tous
                </button>
                {SERIES_CATEGORIES.map(({ id, label, icon: Icon }) => (
                  <button
                    type="button"
                    key={id}
                    className={topicGroup === id ? "active" : ""}
                    onClick={() => chooseTopicGroup(id)}
                  >
                    <Icon size={14} />
                    {label}
                    <small className="series-theme-word-count">
                      {themeCounts[id] || 0}
                    </small>
                  </button>
                ))}
              </div>
              {topicGroup !== "all" &&
                SERIES_CATEGORIES.find((category) => category.id === topicGroup)
                  ?.broadTheme && (
                  <p className="series-broad-theme-hint">
                    Thème utilisé par défaut :{" "}
                    <strong>
                      {
                        SERIES_CATEGORIES.find(
                          (category) => category.id === topicGroup,
                        )?.broadTheme
                      }
                    </strong>
                    . Choisissez une situation ci-dessous pour le préciser.
                  </p>
                )}
              <div
                className="series-topic-suggestions"
                aria-label="Situations et idées"
              >
                {topics.length ? (
                  topics.map((topic) => (
                    <button
                      type="button"
                      key={topic}
                      className={theme === topic ? "active" : ""}
                      onClick={() => chooseTheme(topic)}
                    >
                      {theme === topic ? (
                        <Check size={14} />
                      ) : (
                        <MessageCircleHeart size={14} />
                      )}
                      <span className="series-topic-name">{topic}</span>
                      <ArrowRight size={13} />
                    </button>
                  ))
                ) : (
                  <span>
                    Aucune situation trouvée. Votre texte libre sera utilisé
                    comme thème.
                  </span>
                )}
              </div>
              {matchingTopics.length > 8 && (
                <button
                  type="button"
                  className="series-topics-more"
                  onClick={() => setShowAllTopics((value) => !value)}
                >
                  {showAllTopics
                    ? "Afficher moins"
                    : `Afficher les ${matchingTopics.length - topics.length} autres situations`}
                  <ChevronDown
                    size={14}
                    className={showAllTopics ? "up" : ""}
                  />
                </button>
              )}
              {!theme.trim() && (
                <div className="series-starters">
                  <span>Pour commencer</span>
                  {STARTER_TOPICS.map((topic) => (
                    <button
                      type="button"
                      key={topic}
                      onClick={() => chooseTheme(topic)}
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          </>}
        </div>

        <div className="series-controls">
          {!activityDraft && <fieldset className="series-focus">
            <legend>
              Type de vocabulaire{" "}
              <span className="series-focus-hint">
                {focus
                  ? `Filtre : ${FOCUSES.find((item) => item.id === focus)?.title}`
                  : "Aucun filtre · tous les types utiles au thème"}
              </span>
            </legend>
            <div>
              {FOCUSES.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={focus === item.id ? "active" : ""}
                  aria-pressed={focus === item.id}
                  onClick={() => {
                    setFocus((current) =>
                      current === item.id ? null : item.id,
                    );
                    clearDraft();
                  }}
                >
                  <span>{item.icon}</span>
                  {item.title}
                </button>
              ))}
            </div>
          </fieldset>}
          <fieldset className="series-count">
            <legend>{activityDraft ? <><Layers3 size={14} /> Taille de la série</> : "Nombre de mots"}</legend>
            <div>
              {[...new Set([...SIZES, count])]
                .sort((a, b) => a - b)
                .map((size) => (
                  <button
                    type="button"
                    key={size}
                    disabled={!!activityDraft && size < activityDraft.words.length}
                    className={count === size ? "active" : ""}
                    aria-pressed={count === size}
                    onClick={() => {
                      setCount(size);
                      clearDraft();
                    }}
                  >
                    {size}
                  </button>
                ))}
            </div>
          </fieldset>
          {activityDraft && <p className={activityStyles.hint}>Les mots de l’activité sont toujours inclus. Une série plus grande ajoute des mots du même thème.</p>}
        </div>

        <div className="series-create-footer">
          <p>
            <Check size={14} /> {activityDraft ? "Fiches existantes réutilisées · aucun doublon" : <>Niveau attribué mot par mot <span>·</span> vous pourrez choisir quoi enregistrer</>}
          </p>
          <button
            type="button"
            className="series-generate-button"
            disabled={
              !ready ||
              !providerOptionsReady ||
              busy ||
              (useTheme && generationTheme.length < 2)
            }
            onClick={() => void generate()}
          >
            <Sparkles size={17} />
            {busy
              ? "Préparation de la série…"
              : draftId
                ? "Reprendre la préparation"
              : configuredProvider === "manual"
                ? "Préparer ma demande IA"
                : "Générer les mots"}
            <ArrowRight size={16} />
          </button>
        </div>
        {configuredProvider === "manual" && (
          <p className="series-manual-hint">
            Aucun fournisseur IA direct n’est configuré. Vous pouvez utiliser
            votre assistant habituel en copiant la demande générée.
          </p>
        )}
        <ErrorMessage message={error} />

        {prompt && (
          <section
            className="series-manual-panel"
            aria-label="Génération manuelle"
          >
            <div>
              <b>Votre demande est prête</b>
              <p>
                Copiez-la dans votre assistant IA puis collez sa réponse JSON
                ici.
              </p>
            </div>
            <button type="button" onClick={() => void copyPrompt()}>
              <Copy size={14} />
              Copier la demande
            </button>
            <details>
              <summary>Afficher la demande complète</summary>
              <textarea
                aria-label="Demande à copier"
                value={prompt}
                readOnly
                rows={7}
              />
            </details>
            <label>
              Réponse de l’IA
              <textarea
                value={response}
                onChange={(event) => setResponse(event.target.value)}
                placeholder="Collez la réponse JSON complète…"
                rows={5}
              />
            </label>
            <button
              type="button"
              className="series-generate-button"
              disabled={!response.trim() || busy}
              onClick={() => void generate()}
            >
              <Sparkles size={16} />
              Créer l’aperçu
            </button>
          </section>
        )}

        {(busy || draftId) && !progressOpen && (
          <button type="button" className="button small" onClick={() => setProgressOpen(true)}>Voir la progression</button>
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
          <section
            className="daily-series-preview"
            aria-labelledby="series-preview-title"
          >
            <header>
              <div>
                <span className="series-kicker">
                  PROPOSITION · {preview.length} MOTS
                </span>
                <h3 id="series-preview-title">Choisissez vos fiches</h3>
                <p>
                  {selected.length} sélectionné
                  {selected.length === 1 ? "" : "s"} · Les niveaux sont propres
                  à chaque mot.
                </p>
              </div>
              <button
                type="button"
                className="button small ghost"
                onClick={() =>
                  setSelected(
                    selected.length === preview.length
                      ? []
                      : preview.map((word) => word.french),
                  )
                }
              >
                {selected.length === preview.length
                  ? "Tout retirer"
                  : "Tout garder"}
              </button>
            </header>
            <div className="daily-series-preview-grid">
              {preview.map((word) => (
                <label
                  key={word.french}
                  className={`daily-series-word ${selected.includes(word.french) ? "selected" : ""}`}
                >
                  <input
                    type="checkbox"
                    checked={selected.includes(word.french)}
                    disabled={activityDraft?.words.some((item) => normalizeWord(item) === normalizeWord(word.french))}
                    onChange={(event) =>
                      setSelected((current) =>
                        event.target.checked
                          ? [...current, word.french]
                          : current.filter((value) => value !== word.french),
                      )
                    }
                  />
                  <span className="daily-series-word-copy">
                    <span className="daily-series-word-meta">
                      <b>{word.cefrLevel}</b>
                      <small>{word.partOfSpeech}</small>
                    </span>
                    <strong lang="fr">{word.french}</strong>
                    <span>{word.english}</span>
                    <p>{word.definitionFrench}</p>
                    {word.examples[0] && (
                      <small className="daily-series-example">
                        «{" "}
                        <InteractiveText
                          text={word.examples[0].french}
                          targetWord={word.french}
                          targetWordForms={[
                            ...(word.inflections || []).map(
                              (entry) => entry.form,
                            ),
                            ...(word.conjugations || []).flatMap((table) =>
                              table.forms.map((form) => form.form),
                            ),
                          ]}
                          clickToOpen={false}
                        />{" "}
                        »
                      </small>
                    )}
                  </span>
                </label>
              ))}
            </div>
            <footer>
              <button
                type="button"
                className="button ghost"
                disabled={busy}
                onClick={() => void generate()}
              >
                <WandSparkles size={14} />
                Nouvelle proposition
              </button>
              <button
                type="button"
                className="button primary"
                disabled={busy || !selected.length}
                onClick={() => void savePreview()}
              >
                <BookOpen size={15} />
                Enregistrer {selected.length} mot
                {selected.length === 1 ? "" : "s"}
              </button>
            </footer>
          </section>
        )}
      </section>

      {!activityDraft && <>
      <section
        className={`series-library ${libraryStyles.library}`}
        aria-labelledby="series-library-title"
      >
        <header className="series-library-header">
          <div>
            <span className="series-kicker">VOTRE HISTORIQUE</span>
            <h2 id="series-library-title">Vos séries</h2>
            <p>Vos collections de mots, prêtes à rouvrir ou à réviser.</p>
          </div>
          <span className="series-library-total">
            <Layers3 size={15} />
            {series.length} {series.length === 1 ? "série" : "séries"}
          </span>
        </header>
        <div className="series-library-toolbar">
          <label className="series-library-search">
            <Search size={16} />
            <input
              value={seriesSearch}
              onChange={(event) => {
                setSeriesSearch(event.target.value);
                setVisibleSeriesCount(8);
              }}
              placeholder="Rechercher par nom, thème ou mot…"
              aria-label="Rechercher une série par nom, thème ou mot"
            />
            {seriesSearch && (
              <button
                type="button"
                aria-label="Effacer la recherche"
                onClick={() => {
                  setSeriesSearch("");
                  setVisibleSeriesCount(8);
                }}
              >
                <X size={15} />
              </button>
            )}
          </label>
          <div
            className="series-view-toggle"
            role="group"
            aria-label="Présentation des séries"
          >
            <button
              type="button"
              aria-label="Affichage en cartes"
              title="Cartes"
              className={libraryView === "cards" ? "active" : ""}
              onClick={() => setLibraryView("cards")}
            >
              <Grid2X2 size={16} />
            </button>
            <button
              type="button"
              aria-label="Affichage en liste"
              title="Liste"
              className={libraryView === "list" ? "active" : ""}
              onClick={() => setLibraryView("list")}
            >
              <List size={17} />
            </button>
          </div>
        </div>
        {!series.length ? (
          <div className="series-library-empty">
            <span>
              <BookOpen size={20} />
            </span>
            <div>
              <b>Votre bibliothèque commence ici</b>
              <p>
                Créez une série à partir d’une situation ou d’un thème qui vous
                intéresse.
              </p>
            </div>
          </div>
        ) : !visibleSeries.length ? (
          <div className="series-library-empty">
            <span>
              <Search size={20} />
            </span>
            <div>
              <b>Aucun résultat</b>
              <p>Essayez un autre mot-clé pour retrouver une série.</p>
            </div>
          </div>
        ) : (
          <div className={`series-library-items ${libraryView}`}>
            {visibleSeries.map((item) => (
              <article key={item.id} className="series-library-item">
                <Link
                  href={`/vocabulary?mode=daily&set=${encodeURIComponent(item.id)}`}
                  scroll={false}
                  className="series-library-open"
                >
                  <span className="series-library-icon">
                    <BookOpen size={17} />
                  </span>
                  <span className="series-library-copy">
                    <strong title={item.title || item.theme}>{item.title || item.theme}</strong>
                    {!!item.words?.length && <small className={libraryStyles.preview}>{item.words.slice(0, 5).join(" · ")}</small>}
                    <span className="series-library-meta">
                      <span>
                        <CalendarDays size={13} />
                        {new Date(item.createdAt).toLocaleString("fr-FR", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </span>
                      <span>Série n°{item.seriesNumber}</span>
                      <span>
                        <Layers3 size={13} />
                        {item.wordCount} mots
                      </span>
                    </span>
                  </span>
                </Link>
                <div className="series-collection-actions">
                <CardUpdates count={item.wordCount} seriesId={item.id} iconOnly />
                <button type="button" className={`series-delete-button app-tooltip-trigger ${libraryStyles.rename}`} data-tooltip="Renommer cette série" aria-label={`Renommer la série ${item.title || item.theme}`} onClick={() => { setRenaming(item); setSeriesName(item.title || item.theme); setRenameError(""); }}><PencilLine size={15} /></button>
                <button
                  type="button"
                  className="series-delete-button app-tooltip-trigger"
                  data-tooltip="Supprimer cette série"
                  aria-label={`Supprimer la série ${item.theme} · série n°${item.seriesNumber}`}
                  onClick={() => void deleteSeries(item)}
                >
                  <Trash2 size={15} />
                </button>
                </div>
              </article>
            ))}
          </div>
        )}
        {matchingSeries.length > 8 && (
          <button
            type="button"
            className="series-show-more"
            onClick={() =>
              setVisibleSeriesCount((current) =>
                current >= matchingSeries.length
                  ? 8
                  : Math.min(current + 8, matchingSeries.length),
              )
            }
          >
            {visibleSeriesCount >= matchingSeries.length
              ? "Afficher moins"
              : `Afficher 8 séries de plus · ${matchingSeries.length - visibleSeriesCount} restantes`}
            <ChevronDown
              size={15}
              className={
                visibleSeriesCount >= matchingSeries.length ? "up" : ""
              }
            />
          </button>
        )}
        {!!series.length && (
          <p className="series-library-note">
            <Clock3 size={13} /> Supprimer une série ne supprime pas les mots de
            votre dictionnaire.
          </p>
        )}
      </section>
      <section
        className="series-library custom-vocabulary-library"
        aria-labelledby="custom-vocabulary-library-title"
      >
        <header className="series-library-header">
          <div>
            <span className="series-kicker">VOTRE VOCABULAIRE</span>
            <h2 id="custom-vocabulary-library-title">
              Vos listes personnelles
            </h2>
            <p>
              Organisez vos mots du dictionnaire par thème, projet ou objectif.
            </p>
          </div>
          <span className="series-library-total">
            <Layers3 size={15} />
            {customListCount} {customListCount === 1 ? "liste" : "listes"}
          </span>
        </header>
        <CustomVocabularyLists
          view={libraryView}
          onViewChange={setLibraryView}
          onCountChange={setCustomListCount}
        />
      </section>
      </>}
      {confirmDialog}
      {renaming && <PlannerDialog title="Renommer la série" onClose={() => { if (!renameBusy) setRenaming(null); }}>
        <label className="field">Nom de la série<input autoFocus value={seriesName} maxLength={120} onChange={(event) => setSeriesName(event.target.value)} /></label>
        <p className="small muted">Le thème « {renaming.theme} » est conservé pour retrouver cette série dans votre programme.</p>
        <ErrorMessage message={renameError} />
        <div className="row gap-sm"><button type="button" className="button" disabled={renameBusy} onClick={() => setRenaming(null)}>Annuler</button><button type="button" className="button primary" disabled={renameBusy || !seriesName.trim()} onClick={() => void renameSeries()}>{renameBusy ? "Enregistrement…" : "Enregistrer le nom"}</button></div>
      </PlannerDialog>}
    </div>
  ));
}
