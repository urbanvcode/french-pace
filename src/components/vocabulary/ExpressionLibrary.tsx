// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useMemo, useState, type CSSProperties } from "react";
import Badge from "@/components/ui/Badge";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import SearchField from "@/components/ui/SearchField";
import { RowMark } from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import t from "@/components/ui/Type.module.css";
import { ExpressionIcon, JumpIcon, ListenIcon, NextIcon, PreviousIcon, iconSize } from "@/components/ui/icons";
import { FRENCH_CORPUS } from "@/lib/corpus";
import InteractiveText from "./InteractiveText";
import { playFrenchAudio } from "@/lib/audioSettings";
import { expressionCategory } from "@/lib/expressions";
import { USEFUL_EXPRESSIONS } from "@/lib/expression-packs";
import s from "./Expressions.module.css";

const curatedPhrases = new Set(USEFUL_EXPRESSIONS.map((item) => item.phrase.toLocaleLowerCase("fr")));
const expressions = Array.from(
  new Map([
    ...FRENCH_CORPUS.flatMap((word) => word.collocations.map((phrase) => [phrase.toLocaleLowerCase("fr"), { phrase, english: word.english, context: word.contextSentence, contextEnglish: word.contextSentenceEnglish, category: expressionCategory(word.tags, word.partOfSpeech), level: word.cefrLevel }] as const)),
    ...USEFUL_EXPRESSIONS.map((item) => [item.phrase.toLocaleLowerCase("fr"), { phrase: item.phrase, english: item.english, context: item.context, contextEnglish: item.contextEnglish, category: item.category, level: item.level }] as const),
  ]).values(),
).sort((a, b) => Number(curatedPhrases.has(b.phrase.toLocaleLowerCase("fr"))) - Number(curatedPhrases.has(a.phrase.toLocaleLowerCase("fr"))));
const categories = ["Tous", "Vie quotidienne", "Restaurants et achats", "Travail et rendez-vous", "Logement et transport", "Clarifier et échanger", "Donner son avis", "Argumentation", "Autres"];
const PAGE = 24;

/**
 * Expressions (12.9, "Keep layout, restyle"): the same places and order. One panel holds the title,
 * the way to the practice, the search and the themes; the expressions follow as glass cards on the
 * wash, each with its theme and level, the phrase, its meaning, a sentence and a round listen.
 */
export default function ExpressionLibrary({ selected, onSelect }: { selected: string; onSelect: (category: string) => void }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const filtered = useMemo(() => expressions.filter(({ phrase, category, english }) => (selected === "Tous" || category === selected) && (!query || `${phrase} ${english}`.toLocaleLowerCase("fr").includes(query.toLocaleLowerCase("fr")))), [query, selected]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const pager = (
    <span className={s.pager}>
      <span className={`${t.meta} ${s.muted}`} role="status">
        {filtered.length} expressions · page {page + 1} sur {pages}
      </span>
      <ControlButton variant="icon" size="row" tooltip="Page précédente" disabled={page === 0} onClick={() => setPage(page - 1)}>
        <PreviousIcon size={iconSize.md} />
      </ControlButton>
      <ControlButton variant="icon" size="row" tooltip="Page suivante" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>
        <NextIcon size={iconSize.md} />
      </ControlButton>
    </span>
  );
  return (
    <section className={s.library} aria-labelledby="expressions-title">
      <Surface as="div" material="panel" padding="none" tint="vocabulary" className={`${s.panel} motion-enter`} style={{ "--motion-order": 5 } as CSSProperties}>
        <div className={s.head}>
          <RowMark icon={ExpressionIcon} tone="vocabulary" size="lg" />
          <span className={s.stack}>
            <h2 id="expressions-title" className={t.panelTitle}>{expressions.length} expressions et associations naturelles</h2>
            <span className={`${t.meta} ${s.muted}`}>Explorez des morceaux de phrases en contexte, écoutez-les, puis pratiquez leur emploi dans l’atelier ci-dessous.</span>
          </span>
          <ControlButton variant="secondary" size="row" icon={<JumpIcon size={iconSize.md} />} onClick={() => document.getElementById("expression-practice")?.scrollIntoView({ behavior: "smooth" })}>
            Pratiquer {selected === "Tous" ? "les expressions" : "ce thème"}
          </ControlButton>
        </div>
        <SearchField label="Chercher une expression" placeholder="Chercher une expression ou une idée…" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} />
        <ChipRow label="Thèmes des expressions" className={s.chips}>
          {categories.map((category) => (
            <Chip key={category} selected={selected === category} onClick={() => { onSelect(category); setPage(0); }}>
              {category}
            </Chip>
          ))}
        </ChipRow>
      </Surface>

      <div className={s.bar}>{pager}</div>
      <div className={s.grid}>
        {filtered.slice(page * PAGE, page * PAGE + PAGE).map(({ phrase, english, context, contextEnglish, category, level }, index) => (
          <div key={`${page}-${phrase}`} className="motion-enter motion-release" style={{ "--motion-order": Math.min(index, 10) } as CSSProperties}>
            <Surface as="article" material="panel" padding="none" className={`${s.card} motion-lift`}>
              <span className={s.cardTop}>
                <span className={`${t.meta} ${s.muted}`}>{category}</span>
                <Badge>{level}</Badge>
              </span>
              <h3 className={s.phrase} lang="fr"><InteractiveText text={phrase} /></h3>
              <span lang="en" className={`${t.meta} ${s.muted}`}>{english}</span>
              <span className={s.context}>
                <span lang="fr" className={t.body}><InteractiveText text={context} /></span>
                <span lang="en" className={`${t.meta} ${s.muted}`}>{contextEnglish}</span>
              </span>
              <span className={s.cardFoot}>
                <ControlButton variant="icon" size="row" tooltip={`Écouter ${phrase}`} onClick={() => void playFrenchAudio(phrase, { source: { title: "Expressions" } })}>
                  <ListenIcon size={iconSize.md} />
                </ControlButton>
              </span>
            </Surface>
          </div>
        ))}
      </div>
      <div className={s.bar}>{pager}</div>
    </section>
  );
}
