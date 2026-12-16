// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export const VOCABULARY_THEMES = [
  { id: "daily", label: "Vie quotidienne", terms: ["quotidien", "routine", "journée", "habitude", "organisation", "planning", "tâche", "colis", "réparer", "week-end"] },
  { id: "personal", label: "Vie personnelle", terms: ["présenter", "famille", "proche", "origine", "identité", "enfance", "avenir", "parcours personnel"] },
  { id: "housing", label: "Logement & maison", terms: ["logement", "maison", "appartement", "colocation", "propriétaire", "déménagement", "habiter", "immeuble", "pièce", "meuble", "loyer", "bail", "cuisine", "chambre", "appareil", "objet", "outil", "ménage", "rangement", "équipement", "maison et entretien"] },
  { id: "clothing", label: "Vêtements", terms: ["vêtement", "habit", "chemise", "pantalon", "robe", "jupe", "manteau", "veste", "chaussure", "chapeau", "chaussette", "taille", "tissu", "mode"] },
  { id: "relations", label: "Rencontres & relations", terms: ["relation", "rencontre", "ami", "voisin", "inviter", "sortie entre amis", "présentation dans un groupe"] },
  { id: "work", label: "Travail", terms: ["travail", "emploi", "collègue", "équipe", "projet", "bureau", "professionnel", "client", "poste", "réunion", "télétravail", "entreprise", "carrière"] },
  { id: "studies", label: "Études", terms: ["étude", "étudiant", "professeur", "classe", "école", "université", "cours", "examen", "apprentissage scolaire"] },
  { id: "health", label: "Santé", terms: ["santé", "médecin", "pharmacie", "traitement", "symptôme", "douleur", "allergie", "sommeil", "stress", "urgence", "bien-être"] },
  { id: "transport", label: "Déplacements", terms: ["transport", "gare", "train", "chemin", "mobilité", "billet", "retard", "correspondance", "bus", "métro", "route", "itinéraire"] },
  { id: "travel", label: "Voyages", terms: ["voyage", "aéroport", "hôtel", "douane", "visiter", "tourisme", "patrimoine", "vacances", "séjour", "tourisme"] },
  { id: "food", label: "Sorties & repas", terms: ["repas", "restaurant", "café", "boulangerie", "boisson", "végétarien", "addition", "marché alimentaire", "alimentation", "commander", "ingrédient", "recette", "cuire", "four", "poêle", "gastronomie"] },
  { id: "shopping", label: "Achats & services", terms: ["achat", "acheter", "magasin", "remboursement", "échange", "service client", "commerce", "commande", "livraison", "garantie"] },
  { id: "finance", label: "Budget & banque", terms: ["banque", "budget", "compte bancaire", "paiement", "facture", "dépense", "épargne", "revenu", "prix", "argent", "carte bancaire", "crédit"] },
  { id: "administration", label: "Démarches & services publics", terms: ["démarche", "administratif", "service public", "formulaire", "document officiel", "mairie", "préfecture", "inscription", "impôt", "assurance", "dossier"] },
  { id: "society", label: "Société & débats", terms: ["opinion", "argumentation", "débat", "société", "immigration", "intégration", "consommation responsable", "citoyenneté", "actualité", "politique"] },
  { id: "language", label: "Mots & expressions", terms: ["verbe", "connecteur", "expression", "idiomatique", "faux ami", "registre", "adjectif", "grammaire", "raconter une histoire"] },
  { id: "nature", label: "Nature & environnement", terms: ["nature", "environnement", "animal", "plante", "arbre", "fleur", "météo", "écologie", "recyclage", "climat", "saison"] },
  { id: "culture", label: "Culture & loisirs", terms: ["loisir", "culture", "musique", "film", "livre", "art", "jeu", "spectacle", "cinéma", "lecture"] },
  { id: "technology", label: "Technologie", terms: ["technologie", "numérique", "ordinateur", "téléphone", "internet", "application", "logiciel", "écran", "réseau", "appareil électronique"] },
  { id: "sports", label: "Sports & activité physique", terms: ["sport", "exercice physique", "entraînement", "équipe sportive", "compétition", "match", "fitness", "randonnée"] },
  { id: "media", label: "Médias & communication", terms: ["communication", "média", "presse", "journal", "radio", "télévision", "réseau social", "message", "appel téléphonique", "conversation"] },
  { id: "emotions", label: "Émotions & personnalité", terms: ["émotion", "sentiment", "humeur", "joie", "surprise", "déception", "colère", "peur", "personnalité", "caractère", "qualité personnelle"] },
] as const;

export function normalizeVocabularyTheme(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

// Speed (12.9 follow-up): a theme's normalised terms are worked out once, not for every tag.
const themeTermCache = new Map<string, string[]>();
function normalizedThemeTerms(theme: string) {
  let terms = themeTermCache.get(theme);
  if (!terms) {
    const selected = VOCABULARY_THEMES.find((item) => item.id === theme || item.label === theme);
    terms = (selected ? [selected.label, ...selected.terms] : [theme])
      .map(normalizeVocabularyTheme)
      .filter((term) => term.length >= 4)
      .map((term) => ` ${term} `);
    themeTermCache.set(theme, terms);
  }
  return terms;
}

export function vocabularyThemeMatches(theme: string, tag: string) {
  const normalizedTag = normalizeVocabularyTheme(tag);
  if (!normalizedTag) return false;
  const padded = ` ${normalizedTag} `;
  return normalizedThemeTerms(theme).some((term) => padded.includes(term));
}

/** Add every catalog theme supported by the word card's lexical context. */
export function addVocabularyThemeTags<T extends object>(
  details: T,
  extraContext: string[] = [],
): T & { tags: string[] } {
  const record = details as Record<string, unknown>;
  const tags = Array.isArray(record.tags)
    ? record.tags.filter((tag): tag is string => typeof tag === "string")
    : [];
  const text = [
    record.french,
    record.english,
    record.definitionFrench,
    record.grammarFrench,
    record.notes,
    record.commonMistake,
    record.contextSentence,
    ...tags,
    ...(Array.isArray(record.collocations) ? record.collocations : []),
    ...(Array.isArray(record.wordFamily) ? record.wordFamily : []),
    ...(Array.isArray(record.examples)
      ? record.examples.flatMap((example) =>
          example && typeof example === "object"
            ? [(example as Record<string, unknown>).french, (example as Record<string, unknown>).english]
            : [],
        )
      : []),
    ...extraContext,
  ]
    .filter((value): value is string => typeof value === "string")
    .join(" ");
  const normalizedText = ` ${normalizeVocabularyTheme(text)} `;
  const matchedLabels = VOCABULARY_THEMES.filter(({ label, terms }) =>
    [label, ...terms].some((term) => {
      const normalizedTerm = normalizeVocabularyTheme(term);
      return normalizedTerm.length >= 4 && normalizedText.includes(` ${normalizedTerm} `);
    }),
  ).map(({ label }) => label);

  return { ...details, tags: Array.from(new Set([...tags, ...matchedLabels])) };
}
