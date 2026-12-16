// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import Link from "next/link";
import QuotedText from "@/components/ui/QuotedText";
import SearchField from "@/components/ui/SearchField";
import { RowMark } from "@/components/ui/SectionHeading";
import {
  GuideIcon,
  HelpIcon,
  InfoIcon,
  RescueIcon,
} from "@/components/ui/icons";
import type { HelpLang } from "@/lib/help-content";
import { guides, type Text } from "@/lib/help-guides";
import { glossary, topics, troubleshooting } from "@/lib/help-reference";
import { PLACE_ICONS } from "./space-icons";
import s from "./HelpPages.module.css";

type Hit = {
  href: string;
  title: string;
  kind: string;
  snippet: string;
  icon: typeof GuideIcon;
  score: number;
};

const KIND: Record<string, Text> = {
  guide: { fr: "Guide", en: "Guide" },
  feature: { fr: "Fonctionnalité", en: "Feature" },
  question: { fr: "Question", en: "Question" },
  fix: { fr: "Dépannage", en: "Troubleshooting" },
  term: { fr: "Glossaire", en: "Glossary" },
};

/** Lower case, no accents, so « reglages » finds « Réglages ». */
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Every word of the query must appear; a hit in the title counts more. */
function score(words: string[], title: string, body: string) {
  const head = plain(title);
  const all = `${head} ${plain(body)}`;
  if (!words.every((word) => all.includes(word))) return 0;
  return words.reduce((sum, word) => sum + (head.includes(word) ? 3 : 1), 0);
}

/** The sentence of `body` that holds the first word, for the result's line. */
function snippet(body: string, words: string[]) {
  const sentences = body.split(/(?<=[.!?])\s+/);
  const found = sentences.find((sentence) =>
    words.some((word) => plain(sentence).includes(word)),
  );
  const line = found ?? sentences[0] ?? "";
  return line.length > 160 ? `${line.slice(0, 157)}…` : line;
}

export function searchHelp(query: string, lang: HelpLang): Hit[] {
  const words = plain(query)
    .split(/\s+/)
    .filter((word) => word.length > 1);
  if (!words.length) return [];
  const x = (text: Text) => text[lang];
  const hits: Hit[] = [];
  const add = (hit: Omit<Hit, "score">, body: string) => {
    const value = score(words, hit.title, body);
    if (value)
      hits.push({
        ...hit,
        snippet: snippet(body, words) || hit.snippet,
        score: value,
      });
  };
  for (const guide of guides) {
    const body = [
      guide.line,
      guide.what,
      ...guide.steps,
      ...guide.tips,
      ...guide.problems.flatMap((p) => [p.q, p.a]),
    ]
      .map(x)
      .join(" ");
    add(
      {
        href: `/aide/${guide.slug}`,
        title: x(guide.name),
        kind: x(KIND[guide.kind === "space" ? "guide" : "feature"]),
        snippet: x(guide.line),
        icon: PLACE_ICONS[guide.mark] ?? GuideIcon,
      },
      body,
    );
  }
  for (const topic of topics)
    for (const question of topic.questions)
      add(
        {
          href: `/aide/questions#${question.id}`,
          title: x(question.q),
          kind: `${x(KIND.question)} · ${x(topic.name)}`,
          snippet: "",
          icon: HelpIcon,
        },
        x(question.a),
      );
  for (const fix of troubleshooting)
    add(
      {
        href: `/aide/depannage#${fix.id}`,
        title: x(fix.symptom),
        kind: x(KIND.fix),
        snippet: "",
        icon: RescueIcon,
      },
      fix.steps.map(x).join(" "),
    );
  for (const term of glossary)
    add(
      {
        href: "/aide/glossaire",
        title: term.term,
        kind: x(KIND.term),
        snippet: "",
        icon: InfoIcon,
      },
      x(term.def),
    );
  return hits.sort((a, b) => b.score - a.score).slice(0, 14);
}

const LABEL: Text = { fr: "Chercher dans l'aide", en: "Search help" };
const PLACEHOLDER: Text = {
  fr: "Une question, un mot : sauvegarde, voix, Luna, série…",
  en: "A question, a word: backup, voice, Luna, streak…",
};
const NONE: Text = {
  fr: "Rien trouvé. Essayez un autre mot, ou demandez au tuteur.",
  en: "Nothing found. Try another word, or ask the tutor.",
};
const COUNT: Text = { fr: "résultats", en: "results" };

/** The search field of Aide; the results replace the page while a query is typed. */
export default function HelpSearch({
  lang,
  query,
  onQuery,
}: {
  lang: HelpLang;
  query: string;
  onQuery: (query: string) => void;
}) {
  return (
    <SearchField
      label={LABEL[lang]}
      placeholder={PLACEHOLDER[lang]}
      value={query}
      onChange={(event) => onQuery(event.target.value)}
      className={s.search}
      data-help-search
    />
  );
}

export function HelpResults({
  lang,
  query,
}: {
  lang: HelpLang;
  query: string;
}) {
  const hits = searchHelp(query, lang);
  if (!hits.length)
    return (
      <p className={s.none} role="status">
        {NONE[lang]}
      </p>
    );
  return (
    <section
      aria-label={`${hits.length} ${COUNT[lang]}`}
      className={s.results}
      data-help-results
    >
      <p className={s.count} role="status">
        {hits.length} {COUNT[lang]}
      </p>
      <ul className={s.resultList}>
        {hits.map((hit) => (
          <li key={`${hit.href}-${hit.title}`}>
            <Link href={hit.href} className={`material-panel ${s.result}`}>
              <RowMark icon={hit.icon} tone="flag-1" />
              <span className={s.resultText}>
                <span className={s.resultKind}>{hit.kind}</span>
                <span className={s.resultTitle}>
                  <QuotedText text={hit.title} />
                </span>
                {hit.snippet ? (
                  <span className={s.resultLine}>
                    <QuotedText text={hit.snippet} />
                  </span>
                ) : null}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
