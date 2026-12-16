// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";

/**
 * The reply-to-speech helper and the parser under it. They stay because the Listen button on every
 * reply reads text through them, and conversations imported from the old tutor are saved in the
 * Markdown this parser understands.
 */
import { parseTutorMessage, extractFrenchForSpeech } from "../src/lib/tutorMessageParser";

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
