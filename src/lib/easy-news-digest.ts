import { z } from "zod";
import { cleanEasyNewsArticleText } from "@/lib/easy-news-shared";

export const EASY_NEWS_DAILY_DIGEST_PROMPT_VERSION = "v4";
export const EASY_NEWS_DAILY_DIGEST_MAX_STORIES = 5;

export type EasyNewsDigestSourceStory = {
  title: string;
  sourceName: string;
  sourceUrl: string;
  category: string;
  publishedAt: Date | string | null;
  excerpt: string;
  imageUrl?: string | null;
  rawText?: string;
};

export type PreparedEasyNewsDailyDigestStory = {
  title: string;
  source: string;
  category: string;
  publishedAt: string | null;
  details: string;
  sourceUrl: string;
  imageUrl: string | null;
};

export type EasyNewsDailyDigest = {
  headline: string;
  subtitle: string;
  introduction: string;
  sections: Array<{ sourceIndex: number; summary: string }>;
  closing: string;
};

export function easyNewsDailyDigestSpeechSegments(digest: EasyNewsDailyDigest) {
  return [
    digest.headline,
    digest.subtitle,
    digest.introduction,
    ...digest.sections.map((section) => section.summary),
    digest.closing,
  ]
    .map((text) => text.trim())
    .filter((text) => text.length > 0);
}

export function easyNewsDailyDigestSpeechText(digest: EasyNewsDailyDigest) {
  return easyNewsDailyDigestSpeechSegments(digest).join("\n\n");
}

const promotionalTitle =
  /newsletter|desinscri|se d[eé]sabonner|mots[- ]cl[eé]s associ[eé]s|mentions l[eé]gales|cookies|recevez.{0,40}(s[eé]lection|actualit[eé])/i;

function normalizedKey(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Keep only a small, clean, category-diverse set from the feed's relevance order. */
export function prepareEasyNewsDailyDigestStories(
  stories: EasyNewsDigestSourceStory[],
) {
  const seenTitles = new Set<string>();
  const candidates: PreparedEasyNewsDailyDigestStory[] = [];

  for (const story of stories) {
    const title = story.title.trim();
    const titleKey = normalizedKey(title);
    if (
      !title ||
      !titleKey ||
      promotionalTitle.test(title) ||
      seenTitles.has(titleKey)
    )
      continue;
    seenTitles.add(titleKey);

    const articleText = cleanEasyNewsArticleText(story.rawText || "");
    const details = (articleText.length >= 100 ? articleText : story.excerpt)
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 1_500);
    const publishedAt = story.publishedAt
      ? new Date(story.publishedAt).toISOString().slice(0, 10)
      : null;

    candidates.push({
      title: title.slice(0, 260),
      source: story.sourceName.slice(0, 80),
      category: story.category.slice(0, 80),
      publishedAt,
      details,
      sourceUrl: story.sourceUrl,
      imageUrl: story.imageUrl || null,
    });
  }

  const selected: PreparedEasyNewsDailyDigestStory[] = [];
  const remaining: PreparedEasyNewsDailyDigestStory[] = [];
  const categories = new Set<string>();
  for (const story of candidates) {
    const key = normalizedKey(story.category);
    if (
      selected.length < EASY_NEWS_DAILY_DIGEST_MAX_STORIES &&
      !categories.has(key)
    ) {
      selected.push(story);
      categories.add(key);
    } else {
      remaining.push(story);
    }
  }
  selected.push(
    ...remaining.slice(0, EASY_NEWS_DAILY_DIGEST_MAX_STORIES - selected.length),
  );
  return selected;
}

export function easyNewsDailyDigestPrompt(input: {
  dateKey: string;
  stories: PreparedEasyNewsDailyDigestStory[];
}) {
  const source = input.stories
    .map(
      (story, index) =>
        `${index + 1}. ${story.title}\nRubrique : ${story.category} · Média : ${story.source}${story.publishedAt ? ` · Date : ${story.publishedAt}` : ""}\nÉléments disponibles : ${story.details || "Aucun extrait supplémentaire."}`,
    )
    .join("\n\n");

  return `Tu es journaliste et tu rédiges un véritable bulletin d’actualité, clair et vivant, en français facile pour des adultes qui apprennent la langue. Il doit se lire comme un reportage cohérent, pas comme une liste de résumés d’articles.

Rédige le bulletin du ${input.dateKey} à partir de la sélection courte ci-dessous.

Choix et exactitude :
- Garde les 3 à 5 événements les plus importants pour comprendre la journée. S'il y a moins de trois sujets fiables, utilise seulement ceux qui sont disponibles. Laisse de côté les détails secondaires, les appels à s’abonner et les faits divers mineurs.
- Regroupe les sujets qui parlent du même événement. Trie les événements par importance. Chaque section doit renvoyer au sujet le plus représentatif grâce à son sourceIndex.
- Utilise uniquement les faits présents dans les éléments fournis. N’invente ni contexte, ni cause, ni conséquence, ni citation. Si une information manque, ne la complète pas par une supposition.

Qualité du récit :
- Écris un titre précis qui résume le mouvement principal de la journée. Évite les titres génériques comme « Le résumé du jour ».
- Le sous-titre annonce en une phrase les autres enjeux importants et donne envie de lire le bulletin.
- Commence comme un présentateur de journal : une ouverture orale et naturelle (« Bonjour à toutes et à tous. Voici les principaux faits de cette journée… »), puis situe la journée avec les informations fournies. Ne répète pas le titre.
- Rédige toutes les sections comme un seul bulletin raconté par la même personne, jamais comme des résumés indépendants. Fais un lien clair avec ce qui précède et utilise des transitions adaptées (« D’abord », « Dans le même temps », « Par ailleurs », « À l’étranger », « Enfin »). Varie-les et évite les formules mécaniques.
- Donne dans chaque événement 3 à 5 phrases informatives et simples : qui agit, ce qui se passe, les chiffres ou dates utiles, puis la conséquence ou la prochaine étape seulement si elle est indiquée dans la source. Vise environ 45 à 75 mots par événement quand les informations le permettent. Ne répète pas l’introduction ni le même fait dans deux sections.
- Choisis un français naturel A2–B1, avec des verbes directs et des phrases faciles à suivre. Explique brièvement un terme difficile quand cela aide. Le ton est celui d’un journal sérieux, jamais scolaire, sensationnaliste ou télégraphique.
- Termine par une vraie conclusion de présentateur : rappelle en une ou deux phrases ce qui relie les principales nouvelles, sans ajouter de fait, puis ferme le bulletin avec une formule courte et naturelle (« Voilà les principaux faits à retenir aujourd’hui. »). Ne laisse pas le récit s’arrêter brusquement après le dernier sujet.
- Le titre ne dépasse pas 100 caractères et le sous-titre reste une phrase courte.

Réponds uniquement avec un objet JSON valide, sans Markdown, selon cette forme :
{"headline":"Titre informatif et précis","subtitle":"Une phrase courte qui présente les autres enjeux de la journée.","introduction":"Ouverture orale qui présente la journée et situe les faits.","sections":[{"sourceIndex":1,"summary":"Trois à cinq phrases qui poursuivent le bulletin avec une transition naturelle."}],"closing":"Conclusion courte qui relie les nouvelles et ferme le bulletin."}

SUJETS SÉLECTIONNÉS :
${source}`;
}

const digestSchema = z.object({
  headline: z.string().trim().min(12).max(100),
  subtitle: z.string().trim().min(20).max(180),
  introduction: z.string().trim().min(25).max(500),
  closing: z.string().trim().min(20).max(300),
  sections: z
    .array(
      z.object({
        sourceIndex: z.number().int().positive(),
        summary: z.string().trim().min(35).max(1_200),
      }),
    )
    .min(1)
    .max(EASY_NEWS_DAILY_DIGEST_MAX_STORIES),
});

export function validateEasyNewsDailyDigest(
  value: string,
  stories: number | PreparedEasyNewsDailyDigestStory[],
): EasyNewsDailyDigest {
  const storyCount = typeof stories === "number" ? stories : stories.length;
  const clean = value
    .trim()
    .replace(/^```(?:json|text|markdown)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(clean);
  } catch {
    throw new Error(
      "Le résumé doit respecter le format JSON demandé, avec une introduction et une section par actualité.",
    );
  }
  const result = digestSchema.parse(parsed);
  if (result.sections.length > storyCount) {
    throw new Error("Le résumé référence plus de sujets que ceux fournis.");
  }
  const indexes = new Set<number>();
  for (const section of result.sections) {
    if (section.sourceIndex > storyCount || indexes.has(section.sourceIndex))
      throw new Error(
        "Chaque section doit pointer vers un sujet fourni différent.",
      );
    indexes.add(section.sourceIndex);
  }
  const minimumSections = Math.min(storyCount, 3);
  if (result.sections.length < minimumSections)
    throw new Error(
      "Le résumé doit présenter au moins les principaux sujets disponibles, dans des sections distinctes.",
    );
  return result;
}
