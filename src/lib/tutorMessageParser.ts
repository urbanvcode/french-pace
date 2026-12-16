// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export interface ParsedMessage {
  frenchTranslation?: string;
  corrections?: {
    isFlawless: boolean;
    content: string;
  };
  body: string;
  finalQuestion?: string;
  suggestedReplies?: string[];
}

export function parseTutorMessage(text: string): ParsedMessage {
  let frenchTranslation: string | undefined;
  let corrections: { isFlawless: boolean; content: string } | undefined;
  let remaining = text;

  // 1. Extraction: ### Votre message en français :
  const translationMatch = remaining.match(
    /###\s*Votre message en français\s*:\s*\n+([\s\S]*?)(?=(?:\n\s*\n)|###|$)/i
  );
  if (translationMatch) {
    frenchTranslation = translationMatch[1].trim();
    remaining = remaining.replace(translationMatch[0], "").trim();
  }

  // 2. Extraction: ### Corrections :
  const correctionsMatch = remaining.match(
    /###\s*Corrections\s*:\s*\n+([\s\S]*?)(?=(?:\n\s*\n(?!\s*[-*•]))|###|$)/i
  );
  if (correctionsMatch) {
    const rawContent = correctionsMatch[1].trim();
    const isFlawless =
      /félicitations/i.test(rawContent) ||
      /aucune erreur/i.test(rawContent) ||
      /sans erreur/i.test(rawContent);
    corrections = { isFlawless, content: rawContent };
    remaining = remaining.replace(correctionsMatch[0], "").trim();
  }

  // 3. Extraction: ### Suggestions pour continuer :
  let suggestedReplies: string[] = [];
  const suggestionsMatch = remaining.match(
    /###\s*(?:Suggestions pour continuer|Pour continuer|Suggestions d'échange|Suggestions|Options pour continuer)\s*:\s*\n+([\s\S]*?)(?=(?:\n\s*###)|$)/i
  );
  if (suggestionsMatch) {
    const rawSuggestions = suggestionsMatch[1].trim();
    suggestedReplies = rawSuggestions
      .split("\n")
      .map((line) =>
        line
          .replace(/^[\s*•\-–—\d.)]+\s*/, "")
          .replace(/\s*[*•\-–—]+$/, "")
          .trim()
      )
      .filter((line) => line.length >= 3 && line.length <= 160 && !/^[-*_]{3,}$/.test(line));
    remaining = remaining.replace(suggestionsMatch[0], "").trim();
  }

  // 4. Clean optional header
  remaining = remaining.replace(/###\s*(?:Conversation|Réponse|Échange)\s*:\s*\n*/i, "").trim();

  // 5. Extraction: Question finale ouverte à la toute fin
  const paragraphs = remaining
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  let finalQuestion: string | undefined;
  if (paragraphs.length > 0) {
    const lastParagraph = paragraphs[paragraphs.length - 1];
    // Check if the last paragraph ends with a question mark and is reasonably sized
    if (lastParagraph.endsWith("?") && paragraphs.length > 1) {
      finalQuestion = lastParagraph;
      paragraphs.pop();
    }
  }

  // 6. Contextual intelligent fallbacks if the model did not generate explicit continuation options
  if (suggestedReplies.length === 0) {
    const hasVocab = /sens & traduction|partie du discours|note grammaticale|exemple en contexte|\b\d+\.\s+[A-ZÀ-Ÿ]/i.test(remaining);
    const hasGrammar = /subjonctif|passé composé|imparfait|accord|conditionnel|règle|syntaxe|temps/i.test(remaining);

    if (hasVocab) {
      suggestedReplies = [
        "Fais-moi un quiz rapide sur ces mots",
        "Donne-moi 2 autres exemples en contexte",
        "Quels sont les pièges fréquents à éviter avec ces termes ?",
      ];
    } else if (hasGrammar) {
      suggestedReplies = [
        "Fais-moi un exercice d'application sur cette règle",
        "Donne-moi des phrases pièges pour m'entraîner",
        "Peux-tu m'expliquer une nuance plus avancée ?",
      ];
    } else if (finalQuestion) {
      suggestedReplies = [
        "Aide-moi à formuler ma réponse pas à pas",
        "Peux-tu me donner un exemple de réponse modèle ?",
        "Propose-moi un autre sujet stimulant",
      ];
    } else {
      suggestedReplies = [
        "Fais-moi un quiz rapide pour tester mes connaissances",
        "Donne-moi plus d'exemples d'usage",
        "Approfondissons avec du vocabulaire plus soutenu",
      ];
    }
  }

  return {
    frenchTranslation,
    corrections,
    body: paragraphs.join("\n\n"),
    finalQuestion,
    suggestedReplies,
  };
}

export function extractFrenchForSpeech(text: string): string {
  const parsed = parseTutorMessage(text);
  const speechParts: string[] = [];

  if (parsed.frenchTranslation) {
    speechParts.push(parsed.frenchTranslation);
  }
  if (parsed.body) {
    speechParts.push(parsed.body);
  }
  if (parsed.finalQuestion) {
    speechParts.push(parsed.finalQuestion);
  }

  const raw = speechParts.length > 0 ? speechParts.join(". ") : text;

  // Clean markdown annotations for speech synthesis
  return raw
    .replace(/#{1,6}\s+/g, "")
    .replace(/\*{1,3}/g, "")
    .replace(/_{1,3}/g, "")
    .replace(/`{1,3}[^`]*`{1,3}/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^[-*+]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}
