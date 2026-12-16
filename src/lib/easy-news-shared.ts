// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export const EASY_NEWS_CATEGORIES = [
  "International",
  "Politique",
  "Société",
  "Économie",
  "Environnement",
  "Sciences & technologie",
  "Culture",
  "Sports",
  "Actualité générale",
] as const;

/** Remove publisher chrome and recommendation text accidentally captured as article copy. */
export function cleanEasyNewsArticleText(value: string) {
  const paragraphs = value
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n+/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const cleaned: string[] = [];
  const stopAt = [
    /^vous pouvez désormais privilégier l['’]affichage des articles/i,
    /^recevez à 8h30 notre sélection/i,
    /^france télévisions utilise votre adresse e-mail/i,
    /^vous êtes sur le point de vous désabonner/i,
    /^les mots-clés associés à cet article/i,
    /^à lire aussi\b/i,
    /^sur le même sujet\b/i,
    /^lire aussi\b/i,
  ];
  const skip = [
    /^pour sauvegarder cet article, connectez-vous/i,
    /^🇫🇷.*#\w+.*https?:\/\/t\.co\//i,
    /^suivez-nous sur les réseaux sociaux/i,
  ];

  for (const paragraph of paragraphs) {
    if (stopAt.some((pattern) => pattern.test(paragraph))) break;
    if (skip.some((pattern) => pattern.test(paragraph))) continue;
    cleaned.push(paragraph);
  }
  return cleaned.join("\n\n");
}
