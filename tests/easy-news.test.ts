import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  extractPublisherAudioUrl,
  extractPublisherImageUrl,
  extractPublisherVideoUrl,
} from "../src/lib/ingestion/article";
import {
  easyNewsDailyDigestSpeechText,
  easyNewsDailyDigestPrompt,
  prepareEasyNewsDailyDigestStories,
  validateEasyNewsDailyDigest,
} from "../src/lib/easy-news-digest";

test("daily digest speech reads its headline and subtitle before the report", () => {
  const speech = easyNewsDailyDigestSpeechText({
    headline: "Les lycéens poursuivent leur mobilisation",
    subtitle: "Le mouvement continue dans plusieurs villes françaises.",
    introduction: "Ce 5 octobre, plusieurs événements marquent la journée.",
    sections: [
      { sourceIndex: 1, summary: "Les élèves préparent une nouvelle action." },
    ],
    closing: "Voilà les principaux faits à retenir aujourd’hui.",
  });
  assert.equal(
    speech,
    [
      "Les lycéens poursuivent leur mobilisation",
      "Le mouvement continue dans plusieurs villes françaises.",
      "Ce 5 octobre, plusieurs événements marquent la journée.",
      "Les élèves préparent une nouvelle action.",
      "Voilà les principaux faits à retenir aujourd’hui.",
    ].join("\n\n"),
  );
});

let easyNews: typeof import("../src/lib/easy-news");
let dailyDigestRoute: typeof import("../src/app/api/easy-news/daily-digest/route");
import { cleanEasyNewsArticleText } from "../src/lib/easy-news-shared";

test("franceinfo RSS parser deduplicates canonical article URLs and keeps categories", () => {
  const xml = `<?xml version="1.0"?><rss><channel>
    <item><title>Le climat et la ville</title><link>https://www.franceinfo.fr/environnement/climat/ville_123.html#xtor=RSS-3</link><description><![CDATA[<p>Un article sur le climat et la ville.</p>]]></description><pubDate>Sun, 04 Oct 2026 10:00:00 +0200</pubDate><enclosure type="image/jpeg" url="https://www.franceinfo.fr/pictures/ville.jpg"/></item>
    <item><title>Doublon avec suivi</title><link>https://www.franceinfo.fr/environnement/climat/ville_123.html?utm_source=rss</link><description>Doublon.</description><pubDate>Sun, 04 Oct 2026 09:00:00 +0200</pubDate></item>
    <item><title>Un lien externe</title><link>https://example.com/news</link><description>Ignorez ce lien.</description></item>
  </channel></rss>`;
  const items = easyNews.parseFranceInfoRss(xml);
  assert.equal(items.length, 1);
  assert.equal(
    items[0].sourceUrl,
    "https://www.franceinfo.fr/environnement/climat/ville_123.html",
  );
  assert.equal(items[0].category, "Environnement");
  assert.equal(items[0].excerpt, "Un article sur le climat et la ville.");
  assert.equal(items[0].sourceName, "franceinfo");
  assert.equal(
    items[0].imageUrl,
    "https://www.franceinfo.fr/pictures/ville.jpg",
  );
});

test("RFI episode discovery keeps only dated Journal en français facile links", () => {
  const links = easyNews.parseRfiNewsIndex(`
    <a href="/fr/podcasts/journal-en-fran%C3%A7ais-facile/20261002-episode-recent">Épisode</a>
    <a href="https://francaisfacile.rfi.fr/fr/podcasts/journal-en-fran%C3%A7ais-facile/20261001-episode-old">Ancien</a>
    <a href="https://example.com/fr/podcasts/journal-en-fran%C3%A7ais-facile/20261003-fake">Externe</a>
  `);
  assert.equal(links.length, 2);
  assert.equal(links[0].dateKey, "20261002");
  assert.match(links[0].url, /francaisfacile\.rfi\.fr/);
});

test("article cleanup removes franceinfo page chrome and recommendation headlines", () => {
  const cleaned = cleanEasyNewsArticleText(
    [
      "Une semaine après sa victoire, l’équipe de France retrouve la Belgique.",
      "Pour sauvegarder cet article, connectez-vous ou créez un compte franceinfo",
      "Zinédine Zidane explique qu’il fera des changements dans son équipe.",
      "🇫🇷 Zidane : #FRABEL https://t.co/exemple",
      "Les joueurs doivent bien récupérer avant le prochain match.",
      "Vous pouvez désormais privilégier l’affichage des articles de franceinfo dans les résultats de recherche Google.",
      "Un autre article recommandé sans rapport",
      "Les mots-clés associés à cet article",
    ].join("\n\n"),
  );
  assert.match(cleaned, /retrouve la Belgique/);
  assert.match(cleaned, /fera des changements/);
  assert.match(cleaned, /bien récupérer/);
  assert.doesNotMatch(
    cleaned,
    /sauvegarder cet article|t\.co|article recommandé|mots-clés associés/i,
  );
});

test("daily digest preparation selects a small diverse set and validates article sections", () => {
  const stories = prepareEasyNewsDailyDigestStories([
    {
      title: "Le conseil municipal annonce un nouveau plan",
      sourceName: "franceinfo",
      sourceUrl: "https://www.franceinfo.fr/societe/ville.html",
      category: "Société",
      publishedAt: new Date("2026-10-04T10:00:00Z"),
      excerpt: "La mairie présente son plan pour les transports.",
      rawText:
        "La mairie présente son plan pour les transports. Les habitants pourront donner leur avis.",
    },
    {
      title: "Recevez à 8h30 notre sélection de l’actualité sportive",
      sourceName: "franceinfo",
      sourceUrl: "https://www.franceinfo.fr/sports/newsletter.html",
      category: "Sports",
      publishedAt: new Date("2026-10-04T09:00:00Z"),
      excerpt: "Inscrivez-vous à notre newsletter.",
    },
    {
      title: "Le conseil municipal annonce un nouveau plan",
      sourceName: "RFI",
      sourceUrl: "https://www.rfi.fr/fr/duplicate",
      category: "Politique",
      publishedAt: new Date("2026-10-04T08:00:00Z"),
      excerpt: "Le même sujet est repris par un autre média.",
    },
    {
      title: "Une nouvelle exposition ouvre à Montréal",
      sourceName: "RFI",
      sourceUrl: "https://www.rfi.fr/fr/culture/exposition",
      category: "Culture",
      publishedAt: new Date("2026-10-04T07:00:00Z"),
      excerpt: "Une exposition présente le travail de plusieurs artistes.",
    },
  ]);
  assert.equal(stories.length, 2);
  const prompt = easyNewsDailyDigestPrompt({
    dateKey: "2026-10-04",
    stories,
  });
  assert.match(prompt, /3 à 5 événements/);
  assert.match(prompt, /objet JSON valide/);
  assert.match(prompt, /Le conseil municipal annonce un nouveau plan/);
  assert.match(prompt, /UNE information principale/);
  assert.match(prompt, /bandeau de télévision/);
  assert.match(prompt, /date de publication et celle des événements/);
  assert.doesNotMatch(prompt, /Recevez à 8h30/);

  const digest = JSON.stringify({
    headline: "La mairie prépare de nouveaux changements pour les habitants",
    subtitle:
      "Une exposition à Montréal complète aussi les informations de cette journée.",
    introduction:
      "Voici les principaux sujets de la journée, expliqués avec des mots faciles.",
    closing: "Voilà les principaux faits à retenir aujourd’hui.",
    sections: [
      {
        sourceIndex: 1,
        summary:
          "La mairie présente un nouveau plan pour les transports. Les habitants pourront donner leur avis sur les changements proposés.",
      },
      {
        sourceIndex: 2,
        summary:
          "À Montréal, une nouvelle exposition présente le travail de plusieurs artistes. Elle met en avant la culture dans la ville.",
      },
    ],
  });
  assert.equal(validateEasyNewsDailyDigest(digest, stories).sections.length, 2);
  assert.throws(
    () => validateEasyNewsDailyDigest(digest, 1),
    /plus de sujets|différent/,
  );
  assert.throws(
    () =>
      validateEasyNewsDailyDigest(
        "Aujourd’hui, la mairie présente un plan.",
        2,
      ),
    /JSON demandé/,
  );
});

test("source URLs are allowlisted, normalized, and category rules cover common topics", () => {
  assert.equal(
    easyNews.canonicalNewsUrl(
      "https://www.franceinfo.fr/sports/football/test.html#xtor=RSS",
      "franceinfo",
    ),
    "https://www.franceinfo.fr/sports/football/test.html",
  );
  assert.throws(
    () =>
      easyNews.canonicalNewsUrl("https://example.com/article", "franceinfo"),
    /source autorisée/,
  );
  assert.equal(
    easyNews.classifyNewsCategory(
      "Le gouvernement présente son nouveau budget",
    ),
    "Politique",
  );
  assert.equal(
    easyNews.classifyNewsCategory(
      "Les chercheurs observent une nouvelle planète",
    ),
    "Sciences & technologie",
  );
  assert.equal(
    easyNews.classifyNewsCategory("La finale de rugby attire les supporters"),
    "Sports",
  );
  assert.match(
    easyNews.localNewsDateKey(new Date(2026, 9, 4, 12)),
    /^2026-10-04$/,
  );
});

test("generated aids must quote the source exactly and use source vocabulary", () => {
  const source =
    "La mairie annonce un nouveau plan. Cependant, les habitants demandent des horaires fiables. Une réunion publique aura lieu vendredi.";
  const easyText =
    "L’autobus passe moins souvent. Toutefois, la mairie promet un service fiable.";
  const prompt = easyNews.easyNewsStudyPrompt({
    title: "Les transports en ville",
    sourceName: "franceinfo",
    sourceUrl: "https://www.franceinfo.fr/exemple",
    rawText: source,
    easyText,
  });
  assert.match(prompt, /TEXTE ORIGINAL/);
  assert.match(prompt, /TEXTE EN FRANÇAIS FACILE/);
  assert.match(prompt, /niveau CECR individuel/);
  const pack = easyNews.easyNewsStudyPackSchema.parse({
    keyVocabulary: [
      {
        french: "mairie",
        cefrLevel: "A2",
        sourceVersion: "original",
        english: "city hall",
        definitionFrench: "Administration d’une commune.",
        partOfSpeech: "nom",
        context: "La mairie annonce un nouveau plan.",
      },
      {
        french: "plan",
        cefrLevel: "A2",
        sourceVersion: "original",
        english: "plan",
        definitionFrench: "Ensemble de mesures prévues.",
        partOfSpeech: "nom",
        context: "La mairie annonce un nouveau plan.",
      },
      {
        french: "habitants",
        cefrLevel: "B1",
        sourceVersion: "original",
        english: "residents",
        definitionFrench: "Personnes qui vivent dans un lieu.",
        partOfSpeech: "nom",
        context: "les habitants demandent des horaires fiables.",
      },
      {
        french: "fiables",
        cefrLevel: "B1",
        sourceVersion: "original",
        english: "reliable",
        definitionFrench: "Sur lesquels on peut compter.",
        partOfSpeech: "adjectif",
        context: "des horaires fiables.",
      },
    ],
    connectors: [
      {
        connector: "Cependant",
        cefrLevel: "B1",
        sourceVersion: "original",
        category: "opposition",
        explanation: "Introduit une idée différente.",
        quote: "Cependant, les habitants demandent des horaires fiables.",
      },
    ],
    keyPhrases: [
      {
        phrase: "nouveau plan",
        cefrLevel: "A2",
        sourceVersion: "original",
        explanation: "Une mesure qui vient d’être annoncée.",
      },
    ],
    questions: [0, 1, 2].map((index) => ({
      questionFrench: `Question ${index + 1} ?`,
      sourceVersion: "original",
      options: ["La mairie", "Les habitants", "Vendredi", "Le plan"],
      correctIndex: index,
      explanation: "La réponse est donnée dans le passage.",
      evidenceQuote: [
        "La mairie annonce un nouveau plan.",
        "les habitants demandent des horaires fiables.",
        "Une réunion publique aura lieu vendredi.",
      ][index],
    })),
    verbs: [
      {
        verb: "annonce",
        cefrLevel: "A2",
        sourceVersion: "original",
        tense: "présent",
        explanation: "Une action actuelle.",
        quote: "La mairie annonce un nouveau plan.",
      },
      {
        verb: "demandent",
        cefrLevel: "A2",
        sourceVersion: "original",
        tense: "présent",
        explanation: "Une demande actuelle.",
        quote: "Cependant, les habitants demandent des horaires fiables.",
      },
      {
        verb: "aura lieu",
        cefrLevel: "A2",
        sourceVersion: "original",
        tense: "futur simple",
        explanation: "Un événement prévu.",
        quote: "Une réunion publique aura lieu vendredi.",
      },
    ],
    grammarPoints: [
      {
        point: "Le présent",
        highlight: "annonce",
        cefrLevel: "A2",
        sourceVersion: "original",
        explanation: "Il présente une annonce actuelle.",
        quote: "La mairie annonce un nouveau plan.",
      },
      {
        point: "Le futur simple",
        highlight: "aura lieu",
        cefrLevel: "A2",
        sourceVersion: "original",
        explanation: "Il indique un événement à venir.",
        quote: "Une réunion publique aura lieu vendredi.",
      },
    ],
  });
  assert.equal(easyNews.validateEasyNewsPackGrounding(pack, source), pack);
  const packWithEasyFrench = {
    ...pack,
    keyVocabulary: [
      ...pack.keyVocabulary,
      {
        french: "autobus",
        cefrLevel: "A1" as const,
        sourceVersion: "original" as const,
        english: "bus",
        definitionFrench: "Un véhicule de transport public.",
        partOfSpeech: "nom",
        context: "L’autobus passe moins souvent.",
      },
    ],
    connectors: [
      ...pack.connectors,
      {
        connector: "Toutefois",
        cefrLevel: "B2" as const,
        sourceVersion: "original" as const,
        category: "opposition",
        explanation: "Présente une limite ou une opposition.",
        quote: "Toutefois, la mairie promet un service fiable.",
      },
    ],
  };
  assert.equal(
    easyNews.validateEasyNewsPackGrounding(
      packWithEasyFrench,
      source,
      easyText,
    ),
    packWithEasyFrench,
  );
  assert.equal(packWithEasyFrench.keyVocabulary.at(-1)?.sourceVersion, "easy");
  assert.equal(packWithEasyFrench.connectors.at(-1)?.sourceVersion, "easy");
  const unsupportedPhrasePack = {
    ...pack,
    keyPhrases: [
      {
        phrase: "phrase inventée",
        cefrLevel: "A1" as const,
        sourceVersion: "original" as const,
        explanation: "Non",
      },
    ],
  };
  easyNews.validateEasyNewsPackGrounding(unsupportedPhrasePack, source);
  assert.deepEqual(unsupportedPhrasePack.keyPhrases, []);
});

test("article audio discovery streams publisher media and rejects untrusted domains", () => {
  const articleUrl = "https://www.franceinfo.fr/replay-radio/exemple.html";
  assert.equal(
    extractPublisherAudioUrl(
      '<meta property="og:audio" content="https://media.radiofrance-podcast.net/podcast09/exemple.mp3">',
      articleUrl,
    ),
    "https://media.radiofrance-podcast.net/podcast09/exemple.mp3",
  );
  assert.equal(
    extractPublisherAudioUrl(
      '<meta property="og:audio" content="https://tracking.example.com/exemple.mp3">',
      articleUrl,
    ),
    undefined,
  );
  assert.equal(
    extractPublisherImageUrl(
      '<meta property="og:image" content="https://www.franceinfo.fr/pictures/exemple.jpg">',
      articleUrl,
    ),
    "https://www.franceinfo.fr/pictures/exemple.jpg",
  );
  assert.equal(
    extractPublisherImageUrl(
      '<meta property="og:image" content="https://tracking.example.com/exemple.jpg">',
      articleUrl,
    ),
    undefined,
  );
  assert.equal(
    extractPublisherVideoUrl(
      '<video><source src="https://www.franceinfo.fr/media/exemple.mp4"></video>',
      articleUrl,
    ),
    "https://www.franceinfo.fr/media/exemple.mp4",
  );
  assert.equal(
    extractPublisherVideoUrl(
      '<meta property="og:video" content="https://tracking.example.com/exemple.mp4">',
      articleUrl,
    ),
    undefined,
  );
});

let testDirectory: string;
let testDb: typeof import("../src/lib/db").db;
let studyPackRoute: typeof import("../src/app/api/easy-news/[storyId]/study-pack/route");
let simplificationRoute: typeof import("../src/app/api/easy-news/[storyId]/simplification/route");
const testStoryId = "easy-news-cache-test";
const sourceText =
  "Dans la ville, les bus circulent moins souvent depuis lundi. La mairie annonce un nouveau plan pour améliorer le service. Les habitants peuvent répondre au questionnaire en ligne avant vendredi. Cependant, plusieurs voyageurs demandent des horaires plus fiables. En outre, une réunion publique aura lieu la semaine prochaine.";
const easyTextForTest =
  "Dans la ville, les autobus passent moins souvent depuis lundi. La mairie annonce un nouveau plan pour améliorer le service. Les habitants peuvent répondre en ligne avant vendredi. Cependant, plusieurs voyageurs veulent des horaires plus fiables. En outre, une réunion aura lieu la semaine prochaine.";
const savedPack = {
  keyVocabulary: [
    {
      french: "circulent",
      cefrLevel: "A2",
      sourceVersion: "original",
      english: "run",
      definitionFrench: "Se déplacent en suivant un trajet.",
      partOfSpeech: "verbe",
      context: "les bus circulent moins souvent depuis lundi.",
    },
    {
      french: "mairie",
      cefrLevel: "A2",
      sourceVersion: "original",
      english: "city hall",
      definitionFrench: "Administration d’une commune.",
      partOfSpeech: "nom",
      context: "La mairie annonce un nouveau plan.",
    },
    {
      french: "questionnaire",
      cefrLevel: "B1",
      sourceVersion: "original",
      english: "questionnaire",
      definitionFrench: "Série de questions pour recueillir des réponses.",
      partOfSpeech: "nom",
      context: "répondre au questionnaire en ligne avant vendredi.",
    },
    {
      french: "fiables",
      cefrLevel: "B2",
      sourceVersion: "original",
      english: "reliable",
      definitionFrench: "Sur lesquels on peut compter.",
      partOfSpeech: "adjectif",
      context: "des horaires plus fiables.",
    },
  ],
  connectors: [
    {
      connector: "Cependant",
      cefrLevel: "B1",
      sourceVersion: "original",
      category: "opposition",
      explanation: "Introduit une réserve.",
      quote:
        "Cependant, plusieurs voyageurs demandent des horaires plus fiables.",
    },
  ],
  keyPhrases: [
    {
      phrase: "nouveau plan",
      cefrLevel: "A2",
      sourceVersion: "original",
      explanation: "La mesure récemment annoncée.",
    },
  ],
  questions: [
    {
      questionFrench: "Que font les bus depuis lundi ?",
      sourceVersion: "original",
      options: [
        "Ils circulent moins souvent.",
        "Ils changent de ville.",
        "Ils sont gratuits.",
        "Ils ne circulent plus.",
      ],
      correctIndex: 0,
      explanation: "Le texte annonce une baisse de fréquence.",
      evidenceQuote: "les bus circulent moins souvent depuis lundi.",
    },
    {
      questionFrench: "Que peuvent faire les habitants ?",
      sourceVersion: "original",
      options: [
        "Répondre à un questionnaire.",
        "Appeler le conducteur.",
        "Annuler la réunion.",
        "Changer les horaires.",
      ],
      correctIndex: 0,
      explanation: "Le questionnaire est proposé en ligne.",
      evidenceQuote:
        "Les habitants peuvent répondre au questionnaire en ligne avant vendredi.",
    },
    {
      questionFrench: "Quand aura lieu la réunion ?",
      sourceVersion: "original",
      options: [
        "La semaine prochaine.",
        "Lundi dernier.",
        "Ce vendredi.",
        "Dans un mois.",
      ],
      correctIndex: 0,
      explanation: "La date est indiquée à la fin du passage.",
      evidenceQuote: "une réunion publique aura lieu la semaine prochaine.",
    },
  ],
  verbs: [
    {
      verb: "circulent",
      cefrLevel: "A2",
      sourceVersion: "original",
      tense: "présent",
      explanation: "Décrit le service actuel.",
      quote: "Dans la ville, les bus circulent moins souvent depuis lundi.",
    },
    {
      verb: "annonce",
      cefrLevel: "A2",
      sourceVersion: "original",
      tense: "présent",
      explanation: "Présente la décision de la mairie.",
      quote: "La mairie annonce un nouveau plan pour améliorer le service.",
    },
    {
      verb: "aura lieu",
      cefrLevel: "A2",
      sourceVersion: "original",
      tense: "futur simple",
      explanation: "Indique une réunion prévue.",
      quote: "une réunion publique aura lieu la semaine prochaine.",
    },
  ],
  grammarPoints: [
    {
      point: "Le présent de l’indicatif",
      highlight: "circulent",
      cefrLevel: "A2",
      sourceVersion: "original",
      explanation: "Il décrit les faits actuels.",
      quote: "Dans la ville, les bus circulent moins souvent depuis lundi.",
    },
    {
      point: "Le futur simple",
      highlight: "aura lieu",
      cefrLevel: "A2",
      sourceVersion: "original",
      explanation: "Il annonce un événement à venir.",
      quote: "une réunion publique aura lieu la semaine prochaine.",
    },
  ],
};
const apiRequest = (body: unknown) =>
  new Request(`http://localhost/api/easy-news/${testStoryId}/study-pack`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

before(async () => {
  testDirectory = mkdtempSync(path.join(tmpdir(), "frenchprep-easy-news-"));
  const testDatabase = path.join(testDirectory, "news.db");
  Object.assign(process.env, { NODE_ENV: "test" });
  process.env.FRENCHPREP_TEST_DATABASE_URL = `file:${testDatabase.replaceAll("\\", "/")}`;
  const sourceDatabase = new DatabaseSync(
    process.env.FRENCHPREP_TEST_TEMPLATE_DATABASE!,
    {
      readOnly: true,
    },
  );
  const targetDatabase = new DatabaseSync(testDatabase);
  for (const row of sourceDatabase
    .prepare(
      "SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END",
    )
    .all() as Array<{ sql: string }>)
    targetDatabase.exec(row.sql);
  sourceDatabase.close();
  targetDatabase.close();

  easyNews = await import("../src/lib/easy-news");
  testDb = (await import("../src/lib/db")).db;
  studyPackRoute =
    await import("../src/app/api/easy-news/[storyId]/study-pack/route");
  simplificationRoute =
    await import("../src/app/api/easy-news/[storyId]/simplification/route");
  dailyDigestRoute =
    await import("../src/app/api/easy-news/daily-digest/route");
  await testDb.newsStory.create({
    data: {
      id: testStoryId,
      sourceKey: "franceinfo",
      sourceName: "franceinfo",
      sourceUrl: "https://www.franceinfo.fr/societe/test_123.html",
      title: "Les transports dans la ville",
      category: "Société",
      rawText: sourceText,
    },
  });
  await testDb.newsSimplification.create({
    data: {
      storyId: testStoryId,
      sourceHash: createHash("sha256").update(sourceText).digest("hex"),
      promptVersion: "v1",
      contentText: easyTextForTest,
    },
  });
});

after(async () => {
  await testDb.newsDailyDigest.deleteMany({
    where: { dateKey: { in: ["2001-01-02"] } },
  });
  await testDb.newsEdition.deleteMany({
    where: {
      stories: {
        some: {
          storyId: {
            in: [
              testStoryId,
              "easy-news-daily-cache-test",
              "easy-news-fallback-test",
            ],
          },
        },
      },
    },
  });
  await testDb.newsStory.deleteMany({
    where: {
      id: {
        in: [
          testStoryId,
          "easy-news-daily-cache-test",
          "easy-news-fallback-test",
        ],
      },
    },
  });
  await testDb.$disconnect();
  rmSync(testDirectory, { recursive: true, force: true });
});

test("mixed-level news study packs analyze both versions and cache per article", async () => {
  const lessonCount = await testDb.lesson.count();
  const mixedPack = {
    ...savedPack,
    keyVocabulary: [
      ...savedPack.keyVocabulary,
      {
        french: "autobus",
        cefrLevel: "A1",
        sourceVersion: "easy",
        english: "bus",
        definitionFrench: "Un véhicule de transport public.",
        partOfSpeech: "nom",
        context: "les autobus passent moins souvent depuis lundi.",
      },
    ],
  };
  const first = await studyPackRoute.POST(
    apiRequest({
      provider: "manual",
      response: JSON.stringify(mixedPack),
    }),
    { params: Promise.resolve({ storyId: testStoryId }) },
  );
  assert.equal(first.status, 200);
  assert.equal((await first.json()).cached, false);
  assert.equal(
    await testDb.newsStudyPack.count({
      where: { storyId: testStoryId, cefrLevel: "MIXED" },
    }),
    1,
  );

  const repeated = await studyPackRoute.POST(
    apiRequest({ provider: "manual" }),
    { params: Promise.resolve({ storyId: testStoryId }) },
  );
  assert.equal(repeated.status, 200);
  assert.equal((await repeated.json()).cached, true);
  assert.equal(
    await testDb.newsStudyPack.count({
      where: { storyId: testStoryId, cefrLevel: "MIXED" },
    }),
    1,
  );

  const independentOfLearnerLevel = await studyPackRoute.POST(
    apiRequest({ provider: "manual" }),
    { params: Promise.resolve({ storyId: testStoryId }) },
  );
  assert.equal(independentOfLearnerLevel.status, 200);
  assert.equal((await independentOfLearnerLevel.json()).cached, true);

  // Speed pass: a saved pack answers an automatic request at once, with no queued job.
  const jobs = await testDb.generationJob.count();
  const automatic = await studyPackRoute.POST(apiRequest({ provider: "codex-cli" }), {
    params: Promise.resolve({ storyId: testStoryId }),
  });
  assert.equal(automatic.status, 200);
  assert.equal((await automatic.json()).cached, true);
  assert.equal(await testDb.generationJob.count(), jobs);
  assert.equal(
    await testDb.newsStudyPack.count({
      where: { storyId: testStoryId, cefrLevel: "MIXED" },
    }),
    1,
  );
  assert.equal(await testDb.lesson.count(), lessonCount);
});

test("full-article easy-French explanations are multi-paragraph and cached once per article", async () => {
  await testDb.newsSimplification.delete({ where: { storyId: testStoryId } });
  const lessonCount = await testDb.lesson.count();
  const api = (body: unknown) =>
    new Request(
      `http://localhost/api/easy-news/${testStoryId}/simplification`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      },
    );
  const requestPrompt = await simplificationRoute.POST(
    api({ provider: "manual" }),
    { params: Promise.resolve({ storyId: testStoryId }) },
  );
  assert.equal(requestPrompt.status, 200);
  const promptResult = (await requestPrompt.json()) as { prompt: string };
  assert.match(promptResult.prompt, /ARTICLE COMPLET/);
  assert.match(promptResult.prompt, /plusieurs paragraphes/);

  const fullExplanation = [
    "Dans cette ville, les bus passent moins souvent depuis lundi. La mairie annonce un nouveau plan pour améliorer le service et invite les habitants à répondre à un questionnaire en ligne avant vendredi.",
    "Cependant, certains voyageurs demandent des horaires plus fiables. Ils souhaitent mieux savoir quand les bus arrivent.",
    "Une réunion publique aura lieu la semaine prochaine. Les habitants pourront y parler de leurs difficultés et poser leurs questions.",
  ].join("\n\n");
  const first = await simplificationRoute.POST(
    api({ provider: "manual", response: fullExplanation }),
    { params: Promise.resolve({ storyId: testStoryId }) },
  );
  assert.equal(first.status, 200);
  assert.equal((await first.json()).cached, false);
  assert.equal(
    await testDb.newsSimplification.count({ where: { storyId: testStoryId } }),
    1,
  );

  const repeated = await simplificationRoute.POST(api({ provider: "manual" }), {
    params: Promise.resolve({ storyId: testStoryId }),
  });
  assert.equal(repeated.status, 200);
  assert.equal((await repeated.json()).cached, true);
  assert.equal(await testDb.lesson.count(), lessonCount);

  // Speed pass: a saved explanation answers an automatic request at once, with no queued job.
  const jobs = await testDb.generationJob.count();
  const automatic = await simplificationRoute.POST(api({ provider: "codex-cli" }), {
    params: Promise.resolve({ storyId: testStoryId }),
  });
  assert.equal(automatic.status, 200);
  const saved = await testDb.newsSimplification.findUniqueOrThrow({ where: { storyId: testStoryId } });
  assert.deepEqual(await automatic.json(), { text: saved.contentText, cached: true });
  assert.equal(await testDb.generationJob.count(), jobs);
});

test("daily refresh is attempted once and cached stories survive failed refreshes", async () => {
  const dateKey = easyNews.localNewsDateKey();
  let rfiCalls = 0;
  let franceInfoCalls = 0;
  const story: import("../src/lib/easy-news").NewsFeedItem = {
    sourceKey: "rfi",
    sourceName: "RFI · Journal en français facile",
    sourceUrl:
      "https://francaisfacile.rfi.fr/fr/podcasts/journal-en-fran%C3%A7ais-facile/20261004-test-easy-news",
    title: "Le journal du jour",
    publishedAt: new Date(),
    category: "International",
    excerpt: "Un bulletin d’actualité en français facile.",
    rawText: "Un texte assez long sur l’actualité du jour.",
  };
  const successfulDiscovery = {
    rfi: async () => {
      rfiCalls += 1;
      return story;
    },
    franceInfo: async () => {
      franceInfoCalls += 1;
      return [];
    },
  };
  const first = await easyNews.getEasyNewsForDate(
    dateKey,
    false,
    successfulDiscovery,
  );
  assert.equal(rfiCalls, 1);
  assert.equal(franceInfoCalls, 1);
  assert.equal(
    first.stories.some((item) => item.sourceUrl === story.sourceUrl),
    true,
  );

  let unexpectedCalls = 0;
  const shouldNotRefresh = {
    rfi: async () => {
      unexpectedCalls += 1;
      throw new Error("Le flux ne devrait pas être rappelé.");
    },
    franceInfo: async () => {
      unexpectedCalls += 1;
      throw new Error("Le flux ne devrait pas être rappelé.");
    },
  };
  const second = await easyNews.getEasyNewsForDate(
    dateKey,
    false,
    shouldNotRefresh,
  );
  assert.equal(unexpectedCalls, 0);
  assert.equal(
    second.stories.some((item) => item.sourceUrl === story.sourceUrl),
    true,
  );

  const failedDiscovery = {
    rfi: async () => {
      throw new Error("hors ligne");
    },
    franceInfo: async () => {
      throw new Error("hors ligne");
    },
  };
  const afterFailure = await easyNews.getEasyNewsForDate(
    dateKey,
    true,
    failedDiscovery,
  );
  assert.equal(
    afterFailure.stories.some((item) => item.sourceUrl === story.sourceUrl),
    true,
  );
  assert.ok(afterFailure.lastError);

  await testDb.newsStory.create({
    data: {
      id: "easy-news-fallback-test",
      sourceKey: "franceinfo",
      sourceName: "franceinfo",
      sourceUrl:
        "https://www.franceinfo.fr/societe/easy-news-fallback-test.html",
      title: "Une actualité conservée",
      category: "Société",
      excerpt: "Une ancienne actualité conservée hors ligne.",
    },
  });
  await testDb.newsEdition.create({
    data: {
      dateKey: "2999-12-30",
      lastFetchedAt: new Date("2999-12-30T12:00:00.000Z"),
      stories: { create: { storyId: "easy-news-fallback-test", position: 0 } },
    },
  });
  const fallback = await easyNews.getEasyNewsForDate(
    "2999-12-31",
    false,
    failedDiscovery,
  );
  assert.equal(fallback.isFallback, true);
  assert.equal(fallback.dateKey, "2999-12-30");
  assert.equal(fallback.stories[0]?.id, "easy-news-fallback-test");

  const archived = await easyNews.getEasyNewsForCachedDate("2999-12-30");
  assert.equal(archived.isFallback, false);
  assert.equal(archived.dateKey, "2999-12-30");
  assert.equal(archived.stories[0]?.id, "easy-news-fallback-test");
  assert.ok(
    (await easyNews.getEasyNewsEditionSummaries()).some(
      (edition) => edition.dateKey === "2999-12-30",
    ),
  );
});

test("daily digest is cached for an edition and stays outside lesson history", async () => {
  const lessonCount = await testDb.lesson.count();
  const request = (body: unknown) =>
    new Request("http://localhost/api/easy-news/daily-digest", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const promptResponse = await dailyDigestRoute.POST(
    request({ provider: "manual" }),
  );
  assert.equal(promptResponse.status, 200);
  const promptResult = (await promptResponse.json()) as {
    prompt: string;
    dateKey: string;
    storyCount: number;
  };
  assert.match(promptResult.prompt, /SUJETS SÉLECTIONNÉS/);
  assert.match(promptResult.prompt, /événements les plus importants/);
  assert.equal(promptResult.dateKey, easyNews.localNewsDateKey());
  assert.equal(promptResult.storyCount, 1);

  const digest = JSON.stringify({
    headline: "Les transports changent et les habitants donnent leur avis",
    subtitle:
      "La journée aborde aussi la culture avec une nouvelle exposition à Montréal.",
    introduction:
      "Le journal du jour présente les principales informations de cette édition.",
    closing: "Voilà les principaux faits à retenir aujourd’hui.",
    sections: [
      {
        sourceIndex: 1,
        summary:
          "Les nouvelles parlent de plusieurs sujets qui concernent la vie quotidienne. Les informations sont expliquées avec des mots simples et utiles.",
      },
    ],
  });
  const generated = await dailyDigestRoute.POST(
    request({ provider: "manual", response: digest }),
  );
  assert.equal(generated.status, 200);
  assert.equal((await generated.json()).cached, false);

  const repeated = await dailyDigestRoute.POST(request({ provider: "manual" }));
  assert.equal(repeated.status, 200);
  assert.equal((await repeated.json()).cached, true);
  assert.equal(
    await testDb.newsDailyDigest.count({
      where: { dateKey: easyNews.localNewsDateKey() },
    }),
    1,
  );
  assert.equal(await testDb.lesson.count(), lessonCount);
});

test("an archived edition saves and reuses its own daily digest", async () => {
  const archivedDate = "2001-01-02";
  await testDb.newsEdition.create({
    data: {
      dateKey: archivedDate,
      stories: { create: { storyId: testStoryId, position: 0 } },
    },
  });
  const request = (body: unknown) =>
    new Request("http://localhost/api/easy-news/daily-digest", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const promptResponse = await dailyDigestRoute.POST(
    request({ provider: "manual", dateKey: archivedDate }),
  );
  assert.equal(promptResponse.status, 200);
  const promptResult = (await promptResponse.json()) as {
    dateKey: string;
    storyCount: number;
  };
  assert.equal(promptResult.dateKey, archivedDate);
  assert.equal(promptResult.storyCount, 1);

  const digest = JSON.stringify({
    headline: "Les transports en ville évoluent pour les habitants",
    subtitle:
      "Cette ancienne édition présente les changements prévus par la mairie.",
    introduction: "Cette ancienne édition parle des transports en ville.",
    closing: "Voilà les principaux faits à retenir aujourd’hui.",
    sections: [
      {
        sourceIndex: 1,
        summary:
          "Les habitants utilisent différents moyens de transport. Le texte explique simplement les changements dans la ville.",
      },
    ],
  });
  const saved = await dailyDigestRoute.POST(
    request({ provider: "manual", dateKey: archivedDate, response: digest }),
  );
  assert.equal(saved.status, 200);
  assert.equal((await saved.json()).cached, false);

  const reopened = await dailyDigestRoute.POST(
    request({ provider: "manual", dateKey: archivedDate }),
  );
  assert.equal(reopened.status, 200);
  assert.equal((await reopened.json()).cached, true);
  assert.equal(
    await testDb.newsDailyDigest.count({ where: { dateKey: archivedDate } }),
    1,
  );
  const calendarEditions = await easyNews.getEasyNewsEditionSummaries();
  assert.equal(
    calendarEditions.find((edition) => edition.dateKey === archivedDate)
      ?.hasDigest,
    true,
  );
});
