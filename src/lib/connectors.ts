// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export type ConnectorCategory =
  | "cause"
  | "consequence"
  | "opposition"
  | "concession"
  | "condition"
  | "addition"
  | "but"
  | "temps";

export interface ConnectorDef {
  connector: string;
  category: ConnectorCategory;
  explanation: string;
  register: "familier" | "courant" | "soutenu";
  cefrLevel?: string;
  sourceVersion?: "original" | "easy" | "both";
}

export const COMMON_FRENCH_CONNECTORS: ConnectorDef[] = [
  // Cause
  {
    connector: "à cause de",
    category: "cause",
    explanation: "Introduit une cause (souvent négative ou neutre).",
    register: "courant",
  },
  {
    connector: "grâce à",
    category: "cause",
    explanation: "Introduit une cause aux conséquences positives.",
    register: "courant",
  },
  {
    connector: "en raison de",
    category: "cause",
    explanation: "Introduit une explication factuelle ou officielle.",
    register: "soutenu",
  },
  {
    connector: "étant donné que",
    category: "cause",
    explanation: "Constate une cause avérée connue de tous.",
    register: "soutenu",
  },
  {
    connector: "du fait que",
    category: "cause",
    explanation: "Souligne le fait objectif à l'origine de la situation.",
    register: "soutenu",
  },
  {
    connector: "puisque",
    category: "cause",
    explanation: "Introduit une cause connue de l'interlocuteur ou évidente.",
    register: "courant",
  },
  {
    connector: "parce que",
    category: "cause",
    explanation: "Donne l'explication directe d'une affirmation.",
    register: "courant",
  },
  {
    connector: "car",
    category: "cause",
    explanation: "Coordonne deux propositions en justifiant la première.",
    register: "courant",
  },
  {
    connector: "en effet",
    category: "cause",
    explanation: "Confirme et explique ce qui vient d'être avancé.",
    register: "soutenu",
  },
  {
    connector: "sous prétexte que",
    category: "cause",
    explanation: "Introduit un motif mis en doute ou contesté.",
    register: "courant",
  },

  // Conséquence
  {
    connector: "par suite de",
    category: "consequence",
    explanation: "Introduit la conséquence ou la suite résultant d'un fait.",
    register: "soutenu",
  },
  {
    connector: "par suite",
    category: "consequence",
    explanation: "Introduit une conséquence de ce qui vient d'être indiqué.",
    register: "soutenu",
  },
  {
    connector: "par conséquent",
    category: "consequence",
    explanation: "Exprime la déduction logique directe d'un fait.",
    register: "soutenu",
  },
  {
    connector: "c'est pourquoi",
    category: "consequence",
    explanation: "Introduit l'aboutissement naturel de ce qui précède.",
    register: "courant",
  },
  {
    connector: "de ce fait",
    category: "consequence",
    explanation: "Lie immédiatement la cause à son effet logique.",
    register: "soutenu",
  },
  {
    connector: "dès lors",
    category: "consequence",
    explanation: "Indique une conséquence immédiate ou temporelle.",
    register: "soutenu",
  },
  {
    connector: "ainsi",
    category: "consequence",
    explanation: "Exprime la manière ou la conclusion d'un raisonnement.",
    register: "soutenu",
  },
  {
    connector: "donc",
    category: "consequence",
    explanation: "Marque la conclusion logique d'une suite de faits.",
    register: "courant",
  },
  {
    connector: "en conséquence",
    category: "consequence",
    explanation: "Terme juridique ou formel marquant le résultat.",
    register: "soutenu",
  },
  {
    connector: "si bien que",
    category: "consequence",
    explanation: "Souligne l'intensité aboutissant à un résultat.",
    register: "courant",
  },
  {
    connector: "de sorte que",
    category: "consequence",
    explanation: "Marque la conséquence inévitable d'une action.",
    register: "courant",
  },

  // Opposition
  {
    connector: "en revanche",
    category: "opposition",
    explanation: "Opposition neutre ou valorisante entre deux faits.",
    register: "soutenu",
  },
  {
    connector: "au contraire",
    category: "opposition",
    explanation: "Affirme l'inverse exact de ce qui a été dit.",
    register: "courant",
  },
  {
    connector: "par contre",
    category: "opposition",
    explanation: "Opposition familière ou courante entre deux réalités.",
    register: "courant",
  },
  {
    connector: "alors que",
    category: "opposition",
    explanation: "Souligne le contraste simultané entre deux faits.",
    register: "courant",
  },
  {
    connector: "tandis que",
    category: "opposition",
    explanation: "Met en parallèle deux éléments qui s'opposent.",
    register: "soutenu",
  },
  {
    connector: "à l'inverse",
    category: "opposition",
    explanation: "Présente une situation symétriquement opposée.",
    register: "soutenu",
  },
  {
    connector: "d'un autre côté",
    category: "opposition",
    explanation: "Introduit une perspective antithétique.",
    register: "courant",
  },
  {
    connector: "mais",
    category: "opposition",
    explanation: "Coordonne deux propositions en limitant la première.",
    register: "courant",
  },
  {
    connector: "or",
    category: "opposition",
    explanation: "Introduit une donnée nouvelle modifiant le raisonnement.",
    register: "soutenu",
  },

  // Concession
  {
    connector: "bien que",
    category: "concession",
    explanation: "Exprime la concession (toujours suivi du subjonctif).",
    register: "soutenu",
  },
  {
    connector: "quoique",
    category: "concession",
    explanation: "Variante soutenue de bien que (exige le subjonctif).",
    register: "soutenu",
  },
  {
    connector: "même si",
    category: "concession",
    explanation: "Concession basée sur une hypothèse (suivi de l'indicatif).",
    register: "courant",
  },
  {
    connector: "toutefois",
    category: "concession",
    explanation: "Nuance une affirmation sans en détruire la valeur.",
    register: "soutenu",
  },
  {
    connector: "néanmoins",
    category: "concession",
    explanation: "Opposition partielle maintenant la validité du fait.",
    register: "soutenu",
  },
  {
    connector: "cependant",
    category: "concession",
    explanation: "Formule une réserve face à un constat posé.",
    register: "soutenu",
  },
  {
    connector: "en dépit de",
    category: "concession",
    explanation: "Préposition marquant l'obstacle surmonté.",
    register: "soutenu",
  },
  {
    connector: "malgré tout",
    category: "concession",
    explanation: "Persistance d'un fait face aux difficultés.",
    register: "courant",
  },
  {
    connector: "pourtant",
    category: "concession",
    explanation: "Souligne la surprise face à un fait inattendu.",
    register: "courant",
  },

  // Addition
  {
    connector: "de plus",
    category: "addition",
    explanation: "Ajoute un élément de même sens pour renforcer l'idée.",
    register: "courant",
  },
  {
    connector: "en outre",
    category: "addition",
    explanation: "Apporte un argument complémentaire de niveau soutenu.",
    register: "soutenu",
  },
  {
    connector: "par ailleurs",
    category: "addition",
    explanation: "Élargit le sujet vers une autre dimension.",
    register: "soutenu",
  },
  {
    connector: "d'ailleurs",
    category: "addition",
    explanation: "Apporte une preuve ou une précision secondaire.",
    register: "courant",
  },
  {
    connector: "également",
    category: "addition",
    explanation: "Indique la parité ou l'équivalence d'ajout.",
    register: "courant",
  },
  {
    connector: "non seulement",
    category: "addition",
    explanation: "Prépare un double argument de renforcement.",
    register: "soutenu",
  },
  {
    connector: "d'une part",
    category: "addition",
    explanation: "Structure le premier volet d'une argumentation.",
    register: "soutenu",
  },
  {
    connector: "d'autre part",
    category: "addition",
    explanation: "Structure le second volet d'une argumentation.",
    register: "soutenu",
  },

  // Condition
  {
    connector: "à condition que",
    category: "condition",
    explanation: "Condition sine qua non (exige le subjonctif).",
    register: "soutenu",
  },
  {
    connector: "pourvu que",
    category: "condition",
    explanation: "Condition nécessaire exprimant souvent un souhait.",
    register: "soutenu",
  },
  {
    connector: "dans la mesure où",
    category: "condition",
    explanation: "Condition ou cause proportionnelle (indicatif).",
    register: "soutenu",
  },
  {
    connector: "au cas où",
    category: "condition",
    explanation: "Éventualité préventive (suivi du conditionnel).",
    register: "courant",
  },
  {
    connector: "à moins que",
    category: "condition",
    explanation: "Réserve restrictive (exige le subjonctif + ne explétif).",
    register: "soutenu",
  },

  // But
  {
    connector: "afin de",
    category: "but",
    explanation: "Indique la finalité visée (devant un infinitif).",
    register: "soutenu",
  },
  {
    connector: "afin que",
    category: "but",
    explanation: "Indique la finalité pour autrui (suivi du subjonctif).",
    register: "soutenu",
  },
  {
    connector: "pour que",
    category: "but",
    explanation: "Objectif poursuivi (suivi du subjonctif).",
    register: "courant",
  },
  {
    connector: "dans le but de",
    category: "but",
    explanation: "Explicite l'intention délibérée d'une action.",
    register: "courant",
  },

  // Temps / Chronologie
  {
    connector: "ensuite",
    category: "temps",
    explanation: "Marque la succession chronologique des étapes.",
    register: "courant",
  },
  {
    connector: "puis",
    category: "temps",
    explanation: "Indique le passage immédiat au fait suivant.",
    register: "courant",
  },
  {
    connector: "d'abord",
    category: "temps",
    explanation: "Pose le point de départ d'une énumération.",
    register: "courant",
  },
  {
    connector: "finalement",
    category: "temps",
    explanation: "Marque l'issue après diverses péripéties.",
    register: "courant",
  },
  {
    connector: "enfin",
    category: "temps",
    explanation: "Conclut une série ou exprime un soulagement.",
    register: "courant",
  },
  {
    connector: "désormais",
    category: "temps",
    explanation: "Marque un tournant à partir du moment présent.",
    register: "soutenu",
  },
];

export const CONNECTOR_CATEGORY_LABELS: Record<ConnectorCategory, string> = {
  cause: "Cause",
  consequence: "Conséquence",
  opposition: "Opposition",
  concession: "Concession",
  addition: "Addition",
  condition: "Condition",
  but: "But",
  temps: "Chronologie",
};

/**
 * Normalizes text for accent-insensitive and lowercase substring matching
 */
export function normalizeForSearch(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Builds a unified list of connectors merging lesson-extracted connectors with standard French connectors.
 */
export function mergeConnectors(
  lessonConnectors: Array<{
    id?: string;
    connector: string;
    category?: string;
    explanation?: string;
    register?: string;
    cefrLevel?: string;
    sourceVersion?: "original" | "easy" | "both";
  }> = [],
): ConnectorDef[] {
  const map = new Map<string, ConnectorDef>();

  // Add lesson connectors first (they may contain specific contextual explanations)
  for (const c of lessonConnectors) {
    const raw = c.connector?.trim();
    if (!raw) continue;
    const key = normalizeForSearch(raw);
    const cat = (c.category?.toLowerCase() || "addition") as ConnectorCategory;
    map.set(key, {
      connector: raw,
      category: [
        "cause",
        "consequence",
        "opposition",
        "concession",
        "condition",
        "addition",
        "but",
        "temps",
      ].includes(cat)
        ? cat
        : "addition",
      explanation: c.explanation || "Connecteur logique articulant les idées.",
      register: (c.register as "familier" | "courant" | "soutenu") || "courant",
      cefrLevel: c.cefrLevel,
      sourceVersion: c.sourceVersion,
    });
  }

  // Add standard common connectors if not already present
  for (const c of COMMON_FRENCH_CONNECTORS) {
    const key = normalizeForSearch(c.connector);
    if (!map.has(key)) {
      map.set(key, c);
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => b.connector.length - a.connector.length,
  );
}
