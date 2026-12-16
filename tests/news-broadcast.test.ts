// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import test from "node:test";
import assert from "node:assert/strict";
import {
  newsAlignmentWords,
  newsBroadcastChapters,
  newsEstimatedWords,
  newsSubtitle,
  newsRecordedDigest,
} from "../src/lib/news-broadcast";

test("broadcast captions use provider character timings, omit direction tags and reject malformed alignment", () => {
  const text = "[slowly] Bonjour à tous. Voici le journal.";
  const alignment = {
    characters: text.split(""),
    characterStartTimesSeconds: [...text].map((_, i) => i / 10),
    characterEndTimesSeconds: [...text].map((_, i) => (i + 1) / 10),
  };
  const words = newsAlignmentWords(alignment, 5, 10);
  assert.equal(words[0].text, "Bonjour");
  assert.equal(words[0].start, 10.9);
  assert.equal(words.at(-1)?.end, 14.2);
  assert.deepEqual(
    newsAlignmentWords({ ...alignment, characterEndTimesSeconds: [1] }, 5),
    [],
  );
  assert.deepEqual(
    newsAlignmentWords(
      {
        ...alignment,
        characterStartTimesSeconds: alignment.characters.map(() => NaN),
      },
      5,
    ),
    [],
  );
  assert.deepEqual(newsAlignmentWords(undefined, 5), []);
});

test("chapter matching tolerates standalone percent signs, punctuation and different token boundaries", () => {
  const summary =
    "Les ventes progressent de 7,5 % : près de 150 000 voitures ont été vendues.";
  const words = summary
    .split(/\s+/u)
    .map((text, index) => ({ text, start: index, end: index + 0.9 }));
  const digest = {
    headline: "Les nouvelles du marché",
    subtitle: "Un marché en évolution.",
    introduction: "Bonjour à tous.",
    sections: [{ sourceIndex: 1, summary }],
    closing: "Merci de votre attention.",
  };
  const sources = [
    {
      title: "Le marché automobile",
      source: "rfi",
      sourceUrl: "https://example.org",
      category: "Économie",
      imageUrl: "/test.jpg",
    },
  ];
  const chapters = newsBroadcastChapters(digest, sources, words);
  assert.equal(chapters.length, 1);
  assert.equal(chapters[0].start, 0);
  assert.equal(chapters[0].end, words.at(-1)!.end);
  const cue = newsSubtitle(words, 4, undefined, [3]);
  assert.equal(
    cue.first,
    3,
    "A subtitle must not straddle an authored passage boundary",
  );
});

test("legacy broadcasts preserve their recorded paragraphs after the digest is rewritten and reject unrelated subjects", () => {
  const oldSummary =
    "À Tarbes, le conseil municipal vote un tarif social pour les sépultures et les concessions abandonnées. Les familles modestes bénéficient de cette mesure.";
  const current = {
    headline: "Un nouveau titre pour les actualités",
    subtitle: "Les informations de cette édition.",
    introduction: "Bonjour, voici cette nouvelle édition.",
    sections: [
      {
        sourceIndex: 1,
        headline: "Tarbes aide les familles modestes",
        summary:
          "Le conseil municipal de Tarbes a voté un tarif social pour les sépultures et les concessions abandonnées. Cette mesure concerne les familles modestes.",
      },
      {
        sourceIndex: 2,
        summary:
          "Un théâtre accueille les habitants pour une nouvelle saison de spectacles.",
      },
    ],
    closing: "Voici les principaux faits à retenir.",
  };
  const script = [
    "L’ancien titre enregistré",
    "Le sous-titre enregistré.",
    "Bonjour à tous, voici le journal.",
    oldSummary,
    "Une histoire complètement différente au sujet des océans et des baleines.",
    "Merci de votre attention.",
  ].join("\n\n");
  const recovered = newsRecordedDigest(script, current);
  assert.equal(recovered.headline, "L’ancien titre enregistré");
  assert.equal(recovered.sections[0].sourceIndex, 1);
  assert.equal(recovered.sections[0].summary, oldSummary);
  assert.ok(
    recovered.sections[1].sourceIndex >= 1000,
    "Unrelated rewritten material must not borrow a news image",
  );
});

test("subtitle phrases advance on time and seeking backwards restores the preceding phrase", () => {
  const words = newsEstimatedWords(
    "Bonjour à toutes et à tous. La ville prépare de nouveaux espaces pour les habitants. Le projet avance.",
    0,
    20,
  );
  const first = newsSubtitle(words, words[0].start);
  const second = newsSubtitle(words, words[8].start);
  assert.equal(
    first.words.map((item) => item.text).join(" "),
    "Bonjour à toutes et à tous.",
  );
  assert.equal(second.words[0].text, "La");
  assert.equal(second.words[second.active].text, words[8].text);
  assert.deepEqual(newsSubtitle(words, 0), first);
  assert.equal(newsSubtitle(words, 0, 8).first, second.first);
  assert.deepEqual(newsSubtitle([], 100).words, []);
});

test("chapter visuals only attach to passages present in this recording, including edited and older scripts", () => {
  const digest = {
    headline: "Le journal de la ville",
    subtitle: "Les projets du quotidien.",
    introduction: "Bonjour à tous.",
    sections: [
      {
        sourceIndex: 1,
        headline: "La ville prépare son avenir",
        summary: "La ville prépare un nouveau projet.",
      },
    ],
    closing: "Merci de votre attention.",
  };
  const sources = [
    {
      title: "Un projet nouveau",
      source: "rfi",
      category: "Société",
      sourceUrl: "https://example.org/article",
      imageUrl: "/test.jpg",
    },
  ];
  const words = newsEstimatedWords(
    "Bonjour à tous. La ville prépare un nouveau projet. Merci.",
    0,
    20,
  );
  const chapters = newsBroadcastChapters(digest, sources, words);
  assert.equal(chapters[0].title, digest.sections[0].headline);
  assert.equal(chapters[0].start, words[3].start);
  assert.deepEqual(
    newsBroadcastChapters(
      digest,
      sources,
      newsEstimatedWords("Un autre texte sans rapport.", 0, 10),
    ),
    [],
  );
  assert.deepEqual(newsBroadcastChapters(digest, [], words), []);
});
