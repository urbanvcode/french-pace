import test from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { providers } from "../src/lib/ai/client";

// Replicate schema used in /api/tutor
const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

const tutorRequestSchema = z.object({
  provider: z.enum(providers),
  level: z.enum(CEFR_LEVELS).optional().default("B1"),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        text: z.string().trim().min(1).max(4000),
      })
    )
    .min(1)
    .max(16),
});

import {
  parseTutorMessage,
  extractFrenchForSpeech,
} from "../src/lib/tutorMessageParser";

test("Tutor API schema accepts valid CEFR levels and defaults to B1", () => {
  const parsedDefault = tutorRequestSchema.parse({
    provider: "manual",
    messages: [{ role: "user", text: "Bonjour !" }],
  });
  assert.equal(parsedDefault.level, "B1");

  const parsedB2 = tutorRequestSchema.parse({
    provider: "manual",
    level: "B2",
    messages: [{ role: "user", text: "Je voudrais m'entraîner." }],
  });
  assert.equal(parsedB2.level, "B2");

  assert.throws(() => {
    tutorRequestSchema.parse({
      provider: "manual",
      level: "Z9",
      messages: [{ role: "user", text: "Hello" }],
    });
  });
});

test("Tutor message parser extracts 'Votre message en français' and final question", () => {
  const mockEnglishResponse = `### Votre message en français :
Je souhaite améliorer mon vocabulaire pour l'examen.

C'est une excellente initiative ! Pour enrichir votre lexique au niveau B2, nous allons explorer des connecteurs logiques.

Quel domaine préférez-vous aborder en premier ?`;

  const parsed = parseTutorMessage(mockEnglishResponse);
  assert.equal(
    parsed.frenchTranslation,
    "Je souhaite améliorer mon vocabulaire pour l'examen."
  );
  assert.ok(parsed.body.includes("C'est une excellente initiative"));
  assert.equal(
    parsed.finalQuestion,
    "Quel domaine préférez-vous aborder en premier ?"
  );
  assert.equal(parsed.corrections, undefined);
});

test("Tutor message parser detects corrections and flawless French status", () => {
  const flawlessResponse = `### Corrections :
Félicitations, aucune erreur ! Votre formulation est très naturelle.

Continuons notre discussion sur vos projets professionnels.

Quel métier envisagez-vous d'exercer ?`;

  const parsedFlawless = parseTutorMessage(flawlessResponse);
  assert.ok(parsedFlawless.corrections);
  assert.equal(parsedFlawless.corrections.isFlawless, true);
  assert.equal(parsedFlawless.frenchTranslation, undefined);

  const errorResponse = `### Corrections :
- "beaucoup des gens" -> dites plutôt "beaucoup de gens" (après un adverbe de quantité, on emploie "de").
- "je suis allé vite" -> "je me suis dépêché" est plus idiomatique.

C'est une nuance fréquente en français intermédiaire.

Avez-vous remarqué cette règle dans d'autres contextes ?`;

  const parsedError = parseTutorMessage(errorResponse);
  assert.ok(parsedError.corrections);
  assert.equal(parsedError.corrections.isFlawless, false);
  assert.ok(parsedError.corrections.content.includes("beaucoup de gens"));
  assert.ok(parsedError.corrections.content.includes("je me suis dépêché"));
  assert.ok(parsedError.body.includes("C'est une nuance fréquente"));
  assert.equal(
    parsedError.finalQuestion,
    "Avez-vous remarqué cette règle dans d'autres contextes ?"
  );
});

test("Speech extractor removes markdown syntax and keeps clean French prose", () => {
  const formattedTutorMessage = `### Votre message en français :
Je voudrais apprendre **davantage** d'expressions.

Voici quelques *locutions* courantes :
- Prendre son mal en patience
- Avoir le cœur sur la main

Laquelle de ces deux expressions aimeriez-vous réutiliser dans une phrase ?`;

  const audioText = extractFrenchForSpeech(formattedTutorMessage);
  assert.ok(!audioText.includes("###"));
  assert.ok(!audioText.includes("**"));
  assert.ok(!audioText.includes("*locutions*"));
  assert.ok(audioText.includes("Je voudrais apprendre davantage d'expressions"));
  assert.ok(audioText.includes("Avoir le cœur sur la main"));
  assert.ok(audioText.includes("Laquelle de ces deux expressions"));
});

test("Markdown normalizer fixes multiple asterisks and cleans stray formatting", () => {
  const rawWithQuadAsterisks = "****Règle importante**** : Ne dites pas ****beaucoup des**** !";
  const normalized = rawWithQuadAsterisks.replace(/\*{4,}/g, "**");
  assert.equal(normalized, "**Règle importante** : Ne dites pas **beaucoup des** !");
  assert.ok(!normalized.includes("****"));
});

test("Lexical card structure extracts word, POS, definition and example", () => {
  const rawLexical = `• 3. Ambivalence (Nom féminin)
• English meaning: Ambivalence, mixed feelings.
• Usage : Ce terme désigne l'état de quelqu'un qui éprouve des sentiments contradictoires.
• Exemple : J'éprouve une certaine ambivalence vis-à-vis de cette réforme.`;

  const lines = rawLexical.split("\n");
  const cleanedHeader = lines[0].replace(/^[•*-]\s*/, "").replace(/^[*_]+|[*_]+$/g, "").trim();
  const match = cleanedHeader.match(/^(?:(\d+)[.)]\s*)?(?:\*\*)?([A-Za-zÀ-ÖØ-öø-ÿŒœ'’ -]{2,40})(?:\*\*)?(?:\s*\(([^)]+)\))?$/);

  assert.ok(match);
  assert.equal(match[1], "3");
  assert.equal(match[2].trim(), "Ambivalence");
  assert.equal(match[3]?.trim(), "Nom féminin");

  const fields: Record<string, string> = {};
  for (const line of lines.slice(1)) {
    const fMatch = line.match(/^(?:[•*-]\s*)?(?:\*|_)?(English meaning|Meaning|Sens|Traduction|Usage|Exemple)(?:\*|_)?\s*:\s*(.+)$/i);
    if (fMatch) {
      fields[fMatch[1].toLowerCase()] = fMatch[2].trim();
    }
  }

  assert.ok(fields["english meaning"].includes("mixed feelings"));
  assert.ok(fields["usage"].includes("sentiments contradictoires"));
  assert.ok(fields["exemple"].includes("ambivalence vis-à-vis"));
});

test("Unified single card parsing for multi-line vocabulary with grammar notes and no stray asterisks", () => {
  const screenshot1 = `• 1. Pallier (Verbe)
SENS & TRADUCTION
* To overcome, to compensate for, or to provide a stopgap solution.

• Grammar note: Attention, on dit "pallier un problème" et non "pallier à un problème".

• Exemple : Il a fallu mettre en place des mesures d'urgence pour pallier la pénurie.`;

  // Verify stripping of stray bullets / asterisks
  const clean = (text: string) => text.replace(/^[\s*•\-–—]+\s*/, "").replace(/\s*[*•\-–—]+$/, "").trim();

  const lines = screenshot1.split("\n");
  const header = lines[0].replace(/^[•*-]\s*/, "").trim();
  const isPallier = header.includes("Pallier");
  assert.ok(isPallier);

  const meaningLine = clean(lines[2]);
  assert.equal(meaningLine, "To overcome, to compensate for, or to provide a stopgap solution.");
  assert.ok(!meaningLine.startsWith("*"));

  const grammarLine = clean(lines[4].replace(/^[•*-]\s*Grammar note:\s*/i, ""));
  assert.ok(grammarLine.includes("pallier un problème"));

  const exampleLine = clean(lines[6].replace(/^[•*-]\s*Exemple\s*:\s*/i, ""));
  assert.ok(exampleLine.includes("Il a fallu mettre en place"));
});

test("Horizontal rule dividers (---) are ignored and do not produce paragraphs", () => {
  const screenshot2 = `Phrase suggérée : Pourriez-vous me proposer quelques termes de vocabulaire supplémentaires ?

---

Pour approfondir votre lexique, voici trois termes d'une grande richesse sémantique.`;

  const lines = screenshot2.split("\n").map(l => l.trim()).filter(Boolean);
  const nonDividers = lines.filter(l => !/^[-*_]{3,}\s*$/.test(l));

  assert.equal(nonDividers.length, 2);
  assert.ok(!nonDividers.some(l => l === "---"));
});

test("Tutor suggestions registry covers all learning categories without emojis", async () => {
  const { TUTOR_SUGGESTIONS } = await import("../src/lib/tutorSuggestions");
  const expectedCategories = [
    "writing",
    "reading",
    "listening",
    "grammar",
    "vocabulary",
    "exam",
    "career",
  ];

  for (const cat of expectedCategories) {
    const items = TUTOR_SUGGESTIONS.filter((s) => s.category === cat);
    assert.ok(items.length >= 2, `Category ${cat} should have at least 2 suggestions`);
  }

  // Verify no emojis
  const emojiRegex = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;
  for (const item of TUTOR_SUGGESTIONS) {
    assert.ok(!emojiRegex.test(item.label), `Label should have no emojis: ${item.label}`);
    assert.ok(!emojiRegex.test(item.prompt), `Prompt should have no emojis: ${item.prompt}`);
    assert.ok(!emojiRegex.test(item.badge), `Badge should have no emojis: ${item.badge}`);
  }
});

test("Tutor suggestions shuffle and batching functions work predictably", async () => {
  const { getShuffledSuggestions, getCompactBatch } = await import("../src/lib/tutorSuggestions");
  const allShuffled = getShuffledSuggestions(4, "all");
  assert.equal(allShuffled.length, 4);

  const writingShuffled = getShuffledSuggestions(3, "writing");
  assert.equal(writingShuffled.length, 3);
  assert.ok(writingShuffled.every((s) => s.category === "writing"));

  const batch0 = getCompactBatch(0, 3);
  assert.equal(batch0.length, 3);
  const batch1 = getCompactBatch(1, 3);
  assert.equal(batch1.length, 3);
  assert.notDeepEqual(batch0.map((b) => b.id), batch1.map((b) => b.id));
});

test("AI suggestions prompt builder formats level, category, and conversation context", async () => {
  const { buildSuggestionsPrompt } = await import("../src/lib/tutorSuggestions");
  const prompt = buildSuggestionsPrompt({
    level: "B2",
    category: "writing",
    count: 4,
    recentMessages: [
      { role: "user", text: "Je voudrais réviser les connecteurs." },
      { role: "assistant", text: "Certainement ! Quels connecteurs ?" },
    ],
  });

  assert.ok(prompt.includes("CECRL B2"));
  assert.ok(prompt.includes("Écriture & Rédaction"));
  assert.ok(prompt.includes("AUCUN ÉMOJI"));
  assert.ok(prompt.includes("Je voudrais réviser les connecteurs."));
  assert.ok(prompt.includes("suggestions"));
});

test("AI suggestions schema validates structured LLM response and stripEmojis cleans rogue icons", async () => {
  const { aiSuggestionsResponseSchema, stripEmojis } = await import("../src/lib/tutorSuggestions");

  const validResponse = {
    suggestions: [
      {
        label: "Simuler un débat d'opinion",
        compactLabel: "Débat d'opinion",
        prompt: "Organisons un débat sur le télétravail. Donne-moi le rôle du contradicteur.",
        category: "career",
        badge: "Carrière",
      },
    ],
  };

  const parsed = aiSuggestionsResponseSchema.parse(validResponse);
  assert.equal(parsed.suggestions.length, 1);
  assert.equal(parsed.suggestions[0].label, "Simuler un débat d'opinion");

  // Verify emoji stripper
  const dirty = "✨ Simuler un débat 🚀 en français ! 👍";
  const cleaned = stripEmojis(dirty);
  assert.equal(cleaned, "Simuler un débat  en français !");
});

test("Tutor message parser extracts explicit continuation options", () => {
  const rawWithSuggestions = `Bien que et En revanche sont deux connecteurs d'opposition.

Pourriez-vous me proposer un sujet sur lequel appliquer cette méthode ?

### Suggestions pour continuer :
• Je préfère aborder la protection de l'environnement
• Fais-moi un quiz rapide sur ces mots
• Donne-moi 2 autres exemples en contexte
• Montre-moi les pièges fréquents à éviter`;

  const parsed = parseTutorMessage(rawWithSuggestions);
  assert.equal(parsed.suggestedReplies?.length, 4);
  assert.equal(parsed.suggestedReplies?.[0], "Je préfère aborder la protection de l'environnement");
  assert.equal(parsed.suggestedReplies?.[1], "Fais-moi un quiz rapide sur ces mots");
  assert.equal(parsed.finalQuestion, "Pourriez-vous me proposer un sujet sur lequel appliquer cette méthode ?");

  // Verify speech synthesis does NOT read out the continuation options
  const speechText = extractFrenchForSpeech(rawWithSuggestions);
  assert.ok(!speechText.includes("Suggestions pour continuer"));
  assert.ok(!speechText.includes("Fais-moi un quiz rapide"));
  assert.ok(speechText.includes("Bien que et En revanche"));
});

test("Tutor message parser creates smart contextual fallbacks when options are absent", () => {
  const rawVocab = `1. Bien que (Conjonction)
Sens & Traduction : Exprime une opposition.
Exemple : Bien que le projet avance, il reste des défis.

Comment utiliseriez-vous ce mot dans une phrase ?`;

  const parsed = parseTutorMessage(rawVocab);
  assert.ok(parsed.suggestedReplies && parsed.suggestedReplies.length > 0);
  assert.ok(parsed.suggestedReplies.some((s) => s.toLowerCase().includes("quiz")));
  assert.ok(parsed.suggestedReplies.some((s) => s.toLowerCase().includes("exemples")));
});

test("Transformation single-line & multi-line pairs parse correctly with tense notes", () => {
  const singleLine = `1. Direct : Il me demande : "Que fais-tu ?" Indirect : Il me demande ce que je fais. (Présent -> Présent)`;
  const singleMatch = singleLine.match(
    /^(?:(\d+)[.)]\s*)?(?:[•*-]\s*)?(?:\*{1,2}|_{1,2})?(Direct|Avant)(?:\*{1,2}|_{1,2})?\s*:\s*(.+?)\s*(?:->|→|=>|—|-)?\s*(?:\*{1,2}|_{1,2})?(Indirect|Après)(?:\*{1,2}|_{1,2})?\s*:\s*(.+)$/i
  );
  assert.ok(singleMatch);
  assert.equal(singleMatch[1], "1");
  assert.equal(singleMatch[2], "Direct");
  assert.ok(singleMatch[3].includes("Que fais-tu"));
  assert.equal(singleMatch[4], "Indirect");
  assert.ok(singleMatch[5].includes("Il me demande ce que je fais"));

  // Multi-line pair
  const line1 = "Direct : « Elle viendra demain. »";
  const line2 = "Indirect : Elle a dit qu'elle viendrait le lendemain. [Futur -> Conditionnel]";
  const m1 = line1.match(/^(?:(\d+)[.)]\s*)?(?:[•*-]\s*)?(?:\*{1,2}|_{1,2})?(Direct|Avant)(?:\*{1,2}|_{1,2})?\s*:\s*(.+)$/i);
  const m2 = line2.match(/^(?:[•*-]\s*)?(?:\*{1,2}|_{1,2})?(Indirect|Après)(?:\*{1,2}|_{1,2})?\s*:\s*(.+)$/i);
  assert.ok(m1 && m2);
  assert.equal(m1[2], "Direct");
  assert.equal(m2[1], "Indirect");
});

test("Formula and Trap patterns match structure and warning callouts", () => {
  const formulaLine = "Formule : Sujet + verbe introducteur + connecteur + verbe adapté";
  const formulaMatch = formulaLine.match(
    /^(?:[•*-]\s*)?(?:\*{1,2}|_{1,2})?(Formule(?:\s*syntaxique)?|Structure(?:\s*syntaxique)?|Règle(?:\s*syntaxique)?)(?:\*{1,2}|_{1,2})?\s*:\s*(.+)$/i
  );
  assert.ok(formulaMatch);
  assert.equal(formulaMatch[1], "Formule");
  assert.ok(formulaMatch[2].includes("Sujet + verbe introducteur"));

  const trapLine = "Piège fréquent : Attention à ne pas oublier la concordance des temps quand le verbe introducteur est au passé.";
  const trapMatch = trapLine.match(
    /^(?:>|[•*-]\s*)?(?:\*{1,2}|_{1,2})?(Piège(?:\s*fréquent)?|Attention\s*au\s*piège|Erreur\s*courante)(?:\*{1,2}|_{1,2})?\s*:\s*(.+)$/i
  );
  assert.ok(trapMatch);
  assert.equal(trapMatch[1], "Piège fréquent");
  assert.ok(trapMatch[2].includes("concordance des temps"));
});

test("Interactive Quiz question and options match four-choice pattern", () => {
  const qLine = "Question : Quelle phrase est correctement transformée ?";
  const optA = "A) Il me demande qu'est-ce que je fais.";
  const optB = "B) Il me demande ce que je fais.";
  const optC = "C) Il me demande quoi je fais.";
  const optD = "D) Il me demande ce que fais-je.";

  const parseOpt = (line: string) => {
    const m = line.match(/^(?:[•*-]\s*)?\(?([A-D])\)?\s*[\).-:]\s*(.+)$/i);
    return m ? { letter: m[1].toUpperCase(), text: m[2].trim() } : null;
  };

  assert.deepEqual(parseOpt(optA), { letter: "A", text: "Il me demande qu'est-ce que je fais." });
  assert.deepEqual(parseOpt(optB), { letter: "B", text: "Il me demande ce que je fais." });
  assert.deepEqual(parseOpt(optC), { letter: "C", text: "Il me demande quoi je fais." });
  assert.deepEqual(parseOpt(optD), { letter: "D", text: "Il me demande ce que fais-je." });
});

test("Tutor API schema accepts optional image payload for visual vision analysis", async () => {
  const { z } = await import("zod");
  const tutorBodySchema = z.object({
    messages: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string() })),
    provider: z.string().optional(),
    level: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]).default("B1"),
    immersion: z.boolean().default(true),
    image: z.object({
      mimeType: z.string(),
      base64: z.string(),
    }).optional(),
  });

  const payloadWithImage = {
    messages: [{ role: "user" as const, text: "Corrige cet exercice sur ma capture d'écran." }],
    level: "B2" as const,
    image: {
      mimeType: "image/png",
      base64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    },
  };

  const parsed = tutorBodySchema.parse(payloadWithImage);
  assert.ok(parsed.image);
  assert.equal(parsed.image.mimeType, "image/png");
  assert.ok(parsed.image.base64.length > 10);
});

test("Quiz evaluation header and question results parse correctly", () => {
  const evalSample = `### Évaluation du quiz :
Score : 3/3 (100%) - Excellent !

• Question 1 : Correct !
  - Votre choix : B) Il me demande ce que je fais.
  - Explication : "Ce que" remplace "qu'est-ce que" au discours indirect.

• Question 2 : À revoir
  - Votre choix : A) Elle dit qu'elle vient demain.
  - Bonne réponse : C) Elle a dit qu'elle viendrait le lendemain.
  - Explication : Lorsque le verbe introducteur est au passé, on applique la concordance des temps.

Règle d'or à retenir : Ne jamais utiliser "qu'est-ce que" ou "est-ce que" dans une interrogation indirecte.`;

  const lines = evalSample.split("\n");
  const isHeader = /^#{1,4}\s*(?:Évaluation|Correction)\s*du\s*quiz/i.test(lines[0]);
  assert.ok(isHeader);

  const scoreMatch = lines[1].match(/^Score\s*:\s*([^–—\n]+?)(?:\s*[-–—]\s*(.+))?$/i);
  assert.ok(scoreMatch);
  assert.equal(scoreMatch[1].trim(), "3/3 (100%)");
  assert.equal(scoreMatch[2]?.trim(), "Excellent !");

  const q1Match = lines[3].match(/^[•*-]\s*(?:Question\s*\d+\s*:\s*)?(Correct\s*!|Bravo\s*!|Exact|À\s*revoir|Incorrect|Erreur)(.*)$/i);
  assert.ok(q1Match);
  assert.equal(q1Match[1].trim(), "Correct !");

  const q2Match = lines[7].match(/^[•*-]\s*(?:Question\s*\d+\s*:\s*)?(Correct\s*!|Bravo\s*!|Exact|À\s*revoir|Incorrect|Erreur)(.*)$/i);
  assert.ok(q2Match);
  assert.equal(q2Match[1].trim(), "À revoir");

  const goldenRuleMatch = lines[12].match(/^(?:Règle\s*d'or\s*à\s*retenir|Synthèse|À\s*retenir)\s*:\s*(.+)$/i);
  assert.ok(goldenRuleMatch);
  assert.ok(goldenRuleMatch[1].includes("interrogation indirecte"));
});

test("Quiz submission prompt builds expected structured summary", () => {
  const quizAnswers: Record<string, { letter: string; text: string }> = {
    "quiz-0-q0": { letter: "B", text: "ce que je fais" },
    "quiz-0-q1": { letter: "C", text: "qu'elle viendrait le lendemain" },
  };

  const quizItems = [
    { question: "Quelle phrase est correcte ?", options: [{ letter: "B", text: "ce que je fais" }] },
    { question: "Concordance au passé ?", options: [{ letter: "C", text: "qu'elle viendrait le lendemain" }] },
  ];

  const lines: string[] = ["Voici mes réponses au quiz :"];
  quizItems.forEach((q, idx) => {
    const qKey = `quiz-0-q${idx}`;
    const ans = quizAnswers[qKey];
    if (ans) {
      lines.push(`• Question ${idx + 1} (${q.question}) : ${ans.letter}) ${ans.text}`);
    }
  });
  lines.push("Peux-tu corriger mes réponses, m'indiquer mon score, et m'expliquer chaque choix ?");

  const fullPrompt = lines.join("\n");
  assert.ok(fullPrompt.includes("Voici mes réponses au quiz :"));
  assert.ok(fullPrompt.includes("• Question 1 (Quelle phrase est correcte ?) : B) ce que je fais"));
  assert.ok(fullPrompt.includes("• Question 2 (Concordance au passé ?) : C) qu'elle viendrait le lendemain"));
  assert.ok(fullPrompt.includes("Peux-tu corriger mes réponses"));
});







