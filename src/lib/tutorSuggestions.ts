import { z } from "zod";

export type SuggestionCategory =
  | "all"
  | "writing"
  | "reading"
  | "listening"
  | "grammar"
  | "vocabulary"
  | "exam"
  | "career";

export interface TutorSuggestion {
  id: string;
  label: string;
  compactLabel: string;
  prompt: string;
  category: SuggestionCategory;
  tabTarget?: "writing" | "reading" | "listening" | "grammar" | "vocabulary";
  badge: string;
  isAiGenerated?: boolean;
}

export const CATEGORY_LABELS: Record<SuggestionCategory, string> = {
  all: "Toutes les capacités",
  writing: "Écriture & Rédaction",
  reading: "Lecture & Compréhension",
  listening: "Écoute & Prononciation",
  grammar: "Grammaire & Syntaxe",
  vocabulary: "Vocabulaire & Connecteurs",
  exam: "Préparation TCF / TEF",
  career: "Monde professionnel",
};

export const TUTOR_SUGGESTIONS: TutorSuggestion[] = [
  // --- ÉCRITURE / WRITING ---
  {
    id: "writing-formal-letter",
    label: "Rédiger un courriel formel de réclamation",
    compactLabel: "Courriel formel",
    prompt:
      "Aide-moi à rédiger un courriel formel pour contester une facturation incorrecte auprès d'une administration française. Donne-moi la structure type et les formules de politesse adaptées.",
    category: "writing",
    tabTarget: "writing",
    badge: "Écriture",
  },
  {
    id: "writing-essay-structure",
    label: "Plan type pour un essai argumenté",
    compactLabel: "Plan d'essai",
    prompt:
      "Peux-tu me donner la structure idéale d'un essai argumenté en trois parties (thèse, antithèse, synthèse) avec des connecteurs logiques de transition pour le niveau B2/C1 ?",
    category: "writing",
    tabTarget: "writing",
    badge: "Écriture",
  },
  {
    id: "writing-review-text",
    label: "Corriger et styliser mon paragraphe",
    compactLabel: "Corriger mon texte",
    prompt:
      "J'ai rédigé ce paragraphe : 'Hier je suis allé au marché et j'ai acheté beaucoup des légumes qui étaient très bon marché, mais il faisait mauvais temps donc je suis rentré vite.' Peux-tu m'indiquer chaque faute, m'expliquer la règle et me proposer une version enrichie de niveau B2 ?",
    category: "writing",
    tabTarget: "writing",
    badge: "Écriture",
  },
  {
    id: "writing-synthesis",
    label: "Méthode de la synthèse de documents",
    compactLabel: "Synthèse de textes",
    prompt:
      "Quelles sont les étapes essentielles pour rédiger une synthèse de deux documents sans paraphraser ? Donne-moi des tournures pour croiser deux avis divergents.",
    category: "writing",
    tabTarget: "writing",
    badge: "Écriture",
  },

  // --- LECTURE / READING ---
  {
    id: "reading-press-article",
    label: "Article d'actualité avec questions B2",
    compactLabel: "Article de presse",
    prompt:
      "Génère un court article de presse de 120 mots au niveau B2 portant sur la transition écologique en France, suivi de trois questions de compréhension et d'un mot clé expliqué.",
    category: "reading",
    tabTarget: "reading",
    badge: "Lecture",
  },
  {
    id: "reading-implicit-meaning",
    label: "Détecter l'ironie et le second degré",
    compactLabel: "Sens implicite",
    prompt:
      "Comment repérer l'ironie ou le ton polémique dans un texte d'opinion français ? Donne-moi un court exemple commenté.",
    category: "reading",
    tabTarget: "reading",
    badge: "Lecture",
  },
  {
    id: "reading-literature-figures",
    label: "Figures de style dans un extrait",
    compactLabel: "Figures de style",
    prompt:
      "Présente-moi trois figures de style fréquentes dans les textes français (oxymore, métaphore, litote) avec des phrases illustratives et leurs effets sur le lecteur.",
    category: "reading",
    tabTarget: "reading",
    badge: "Lecture",
  },

  // --- ÉCOUTE & PRONONCIATION / LISTENING ---
  {
    id: "listening-daily-dialogue",
    label: "Simuler un dialogue oral de la vie quotidienne",
    compactLabel: "Dialogue oral",
    prompt:
      "Simulons un échange au restaurant français entre un client exigeant et un serveur. Commence le dialogue en me demandant ce que je désire commander.",
    category: "listening",
    tabTarget: "listening",
    badge: "Écoute",
  },
  {
    id: "listening-liaisons-rules",
    label: "Règles des liaisons obligatoires et interdites",
    compactLabel: "Liaisons orales",
    prompt:
      "Explique-moi simplement quand faire la liaison à l'oral en français : cite 3 cas où elle est obligatoire et 3 cas où elle est rigoureusement interdite, avec des exemples audibles.",
    category: "listening",
    tabTarget: "listening",
    badge: "Écoute",
  },
  {
    id: "listening-phonetics-trap",
    label: "Distinguer les sons [u] et [y] (ou vs u)",
    compactLabel: "Prononciation 'ou'/'u'",
    prompt:
      "J'ai du mal à distinguer la prononciation de 'dessus' et 'dessous', 'bu' et 'boue'. Peux-tu me donner la technique physique pour positionner la langue et les lèvres, avec 3 paires minimales ?",
    category: "listening",
    tabTarget: "listening",
    badge: "Écoute",
  },

  // --- GRAMMAIRE / GRAMMAR ---
  {
    id: "grammar-subjunctive-triggers",
    label: "Quand employer le subjonctif avec certitude ?",
    compactLabel: "Subjonctif B2",
    prompt:
      "Peux-tu m'expliquer clairement les déclencheurs indispensables du subjonctif (obligation, doute, sentiment) et les verbes d'opinion qui passent à l'indicatif à la forme affirmative ?",
    category: "grammar",
    tabTarget: "grammar",
    badge: "Grammaire",
  },
  {
    id: "grammar-relative-pronouns",
    label: "Maîtriser 'dont', 'lequel' et 'auquel'",
    compactLabel: "Pronoms relatifs",
    prompt:
      "Comment bien choisir entre 'dont', 'duquel', 'auquel' et 'lequel' ? Donne-moi la règle infaillible et trois phrases d'entraînement pour tester ma compréhension.",
    category: "grammar",
    tabTarget: "grammar",
    badge: "Grammaire",
  },
  {
    id: "grammar-participle-agreement",
    label: "Accord du participe passé avec les pronominaux",
    compactLabel: "Accord pronominaux",
    prompt:
      "Pourquoi dit-on 'elles se sont lavées' mais 'elles se sont lavé les mains' ? Explique-moi la règle du COD avec les verbes pronominaux de façon limpide.",
    category: "grammar",
    tabTarget: "grammar",
    badge: "Grammaire",
  },
  {
    id: "grammar-passive-voice",
    label: "La voix passive et le passif impersonnel",
    compactLabel: "Voix passive",
    prompt:
      "Comment transformer des phrases à la voix passive sans alourdir le style ? Quand doit-on utiliser 'par' ou 'de' pour introduire le complément d'agent ?",
    category: "grammar",
    tabTarget: "grammar",
    badge: "Grammaire",
  },

  // --- VOCABULAIRE & CONNECTEURS / VOCABULARY ---
  {
    id: "vocab-formal-connectors",
    label: "Connecteurs logiques pour argumenter au niveau C1",
    compactLabel: "Connecteurs C1",
    prompt:
      "Donne-moi 5 connecteurs logiques de niveau C1 pour remplacer 'mais', 'parce que' et 'donc', avec leur sens exact, leur registre et un exemple formel.",
    category: "vocabulary",
    tabTarget: "vocabulary",
    badge: "Vocabulaire",
  },
  {
    id: "vocab-idiomatic-expressions",
    label: "5 expressions idiomatiques pour l'oral",
    compactLabel: "Expressions orales",
    prompt:
      "Enseigne-moi 5 expressions idiomatiques françaises élégantes (comme 'avoir voix au chapitre' ou 'mettre la charrue avant les bœufs'), avec leur origine et leur usage naturel.",
    category: "vocabulary",
    tabTarget: "vocabulary",
    badge: "Vocabulaire",
  },
  {
    id: "vocab-false-friends",
    label: "Pièges des faux-amis anglais-français",
    compactLabel: "Faux-amis",
    prompt:
      "Quels sont les 5 faux-amis les plus dangereux entre l'anglais et le français (ex: 'actuellement', 'attendre', 'assister', 'opportunité') et comment éviter de les confondre ?",
    category: "vocabulary",
    tabTarget: "vocabulary",
    badge: "Vocabulaire",
  },

  // --- EXAMENS / EXAM PREP ---
  {
    id: "exam-tef-speaking-task",
    label: "Simulation de l'épreuve orale TCF / TEF",
    compactLabel: "Oral TCF / TEF",
    prompt:
      "Je prépare l'épreuve d'expression orale du TEF Canada (Tâche B : convaincre un ami). Propose-moi un sujet d'actualité stimulant et anime la simulation avec moi pas à pas.",
    category: "exam",
    badge: "Examen",
  },
  {
    id: "exam-writing-time-strategy",
    label: "Stratégie de gestion du temps à l'écrit",
    compactLabel: "Stratégie écrit",
    prompt:
      "Comment répartir les 60 minutes de l'épreuve d'expression écrite du TCF (brouillon, rédaction, relecture des accords) pour viser le niveau B2/C1 sans stress ?",
    category: "exam",
    badge: "Examen",
  },
  {
    id: "exam-level-test",
    label: "Évaluer mon niveau avec un test rapide",
    compactLabel: "Test de niveau",
    prompt:
      "Pose-moi 3 questions progressives (une de grammaire, une de vocabulaire et une question d'opinion) pour estimer rapidement si je me situe plutôt en B1, B2 ou C1.",
    category: "exam",
    badge: "Examen",
  },

  // --- CARRIÈRE & ENTREPRISE ---
  {
    id: "career-job-interview",
    label: "Simuler un entretien d'embauche",
    compactLabel: "Entretien d'embauche",
    prompt:
      "Bonjour ! J'aimerais simuler un entretien d'embauche en français pour un poste en entreprise. Peux-tu adopter le rôle du recruteur et me poser la première question ?",
    category: "career",
    badge: "Carrière",
  },
  {
    id: "career-negotiation-politeness",
    label: "Négocier un délai avec diplomatie",
    compactLabel: "Négociation pro",
    prompt:
      "Quelles formules diplomatiques utiliser avec son responsable pour demander un report de délai sans paraître incompétent ? Donne-moi 3 modèles de phrases.",
    category: "career",
    badge: "Carrière",
  },
];

export function getShuffledSuggestions(
  count: number = 4,
  category: SuggestionCategory = "all",
  excludeIds: string[] = []
): TutorSuggestion[] {
  const filtered = TUTOR_SUGGESTIONS.filter((s) => {
    if (excludeIds.includes(s.id)) return false;
    if (category === "all") return true;
    return s.category === category;
  });

  const pool = filtered.length >= count ? filtered : TUTOR_SUGGESTIONS;
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

export function getCompactBatch(offsetIndex: number = 0, size: number = 3): TutorSuggestion[] {
  const start = (offsetIndex * size) % TUTOR_SUGGESTIONS.length;
  const result: TutorSuggestion[] = [];
  for (let i = 0; i < size; i++) {
    result.push(TUTOR_SUGGESTIONS[(start + i) % TUTOR_SUGGESTIONS.length]);
  }
  return result;
}

export function stripEmojis(str: string): string {
  return str
    .replace(
      /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}]/gu,
      ""
    )
    .trim();
}

export const aiSuggestionItemSchema = z.object({
  label: z.string().trim().min(3).max(120),
  compactLabel: z.string().trim().min(2).max(40),
  prompt: z.string().trim().min(10).max(1000),
  category: z.enum([
    "writing",
    "reading",
    "listening",
    "grammar",
    "vocabulary",
    "exam",
    "career",
  ]),
  badge: z.string().trim().min(2).max(30),
});

export const aiSuggestionsResponseSchema = z.object({
  suggestions: z.array(aiSuggestionItemSchema).min(1).max(8),
});

export function buildSuggestionsPrompt(params: {
  level: string;
  category: SuggestionCategory;
  count?: number;
  recentMessages?: Array<{ role: string; text: string }>;
}): string {
  const count = params.count || 4;
  const categoryClause =
    params.category === "all"
      ? "répartis harmonieusement entre les différentes compétences clés : écriture, lecture, écoute, grammaire, vocabulaire, préparation aux examens TCF/TEF, ou carrière professionnelle."
      : `focalisés spécifiquement sur le domaine suivant : ${CATEGORY_LABELS[params.category]}.`;

  const contextClause =
    params.recentMessages && params.recentMessages.length > 0
      ? `\nCONTEXTE ACTUEL DE LA CONVERSATION AVEC L'APPRENANT :\n${params.recentMessages
          .slice(-3)
          .map((m) => `${m.role === "user" ? "Apprenant" : "Tuteur"}: ${m.text}`)
          .join("\n")}\n\nInspire-toi de ce contexte ou propose des approfondissements pertinents par rapport aux points abordés.`
      : "";

  return `Tu es le concepteur pédagogique de FrenchPrep, la plateforme d'élite d'apprentissage du français.
Génère exactement ${count} suggestions d'exercices ou de sujets de conversation originaux et stimulants pour un apprenant de niveau CECRL ${params.level}.

Ces exercices doivent être :
${categoryClause}
${contextClause}

RÈGLES STRICTES :
1. AUCUN ÉMOJI. N'utilise JAMAIS d'émojis (interdiction formelle de symboles Unicode d'émojis). Utilise du texte professionnel et épuré.
2. Chaque prompt doit être rédigé à la première personne comme si l'apprenant s'adressait au Tuteur IA (ex: "Peux-tu m'expliquer...", "J'aimerais simuler...", "Donne-moi un texte de...").
3. Les exercices doivent être engageants, concrets, stimulants et parfaitement adaptés au niveau ${params.level}.
4. Réponds UNIQUEMENT sous la forme d'un objet JSON strict respectant ce format :

{
  "suggestions": [
    {
      "label": "Titre court de l'exercice (ex: Analyser un éditorial politique)",
      "compactLabel": "Titre ultra-court 2-3 mots (ex: Analyse éditorial)",
      "prompt": "Consigne complète rédigée à la 1re personne pour le tuteur IA",
      "category": "writing",
      "badge": "Écriture"
    }
  ]
}

Les valeurs autorisées pour "category" sont: "writing", "reading", "listening", "grammar", "vocabulary", "exam", "career".
Les valeurs recommandées pour "badge" sont: "Écriture", "Lecture", "Écoute", "Grammaire", "Vocabulaire", "Examens", "Carrière".`;
}
