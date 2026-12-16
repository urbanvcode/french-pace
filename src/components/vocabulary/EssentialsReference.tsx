// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import ControlButton from "@/components/ui/ControlButton";
import SectionHeading from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import t from "@/components/ui/Type.module.css";
import {
  AiIcon,
  DateIcon,
  EssentialsIcon,
  ExpressionIcon,
  ListenIcon,
  LoadingIcon,
  NumbersIcon,
  PictureIcon,
  WordIcon,
  iconSize,
  essentialCategoryIcons,
} from "@/components/ui/icons";
import type { LucideIcon } from "lucide-react";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { useAIProvider } from "@/lib/use-ai-provider";
import { playFrenchAudio } from "@/lib/audioSettings";
import type { Provider } from "@/lib/ai/client";
import type { EssentialCategory, EssentialExample, EssentialTerm, EssentialTopic } from "@/lib/vocabulary-essentials";
import s from "./EssentialsReference.module.css";

type Topic = Omit<EssentialTopic, "drills">;
type VocabularyImage = { french: string; english: string; imageUrl: string; fileUrl: string; title: string; artist: string; license: string; licenseUrl: string };

const order = (n: number) => ({ "--motion-order": n }) as CSSProperties;
const french = (text: string) => <InteractiveText text={text} className="" />;
const listen = (text: string) => void playFrenchAudio(text, { source: { title: "Vocabulaire essentiel" } });
function plainWord(word: string) {
  return word.normalize("NFD").replace(/\p{M}/gu, "");
}
/**
 * The swatch of a colour word, from the tokens (--essential-colour-*): the shade first (« bleu
 * marine » is marine, « vert olive » is olive), then the base colour, then a neutral grey.
 */
function swatch(word: string) {
  const parts = word.toLocaleLowerCase("fr").split(/\s+/).map(plainWord);
  const last = parts[parts.length - 1];
  const first = parts[0];
  return { "--swatch": `var(--essential-colour-${last}, var(--essential-colour-${first}, var(--essential-colour-unknown)))` } as CSSProperties;
}

function Listen({ text, label }: { text: string; label?: string }) {
  return (
    <ControlButton variant="icon" size="inline" tooltip={label || `Écouter ${text}`} onClick={() => listen(text)}>
      <ListenIcon size={iconSize.sm} />
    </ControlButton>
  );
}

function Section({ icon, title, count, order: n, className = "", children }: { icon: LucideIcon; title: string; count?: ReactNode; order: number; className?: string; children: ReactNode }) {
  return (
    <Surface as="section" material="panel" padding="none" className={`${s.panel} ${className} motion-enter`} style={order(n)}>
      <div className={s.head}>
        <SectionHeading icon={icon} tone="vocabulary" as="h3">{title}</SectionHeading>
        {count !== undefined && <span className={`${t.meta} ${s.muted}`}>{count}</span>}
      </div>
      {children}
    </Surface>
  );
}

/** A notion's reference, laid out for what it holds: numbers, a calendar, letters, colours, a compass, or words. */
export function ReferenceLayout({ topic, order: n }: { topic: Topic; order: number }) {
  if (topic.id === "nombres-cardinaux")
    return (
      <Section icon={NumbersIcon} title="Tous les nombres de 0 à 100" count={`${topic.terms.length} nombres`} order={n}>
        <ol className={s.numbers}>
          {topic.terms.map((term) => (
            <li key={term.french} className={s.cell}>
              <span className={s.figure}>{term.note}</span>
              <span className={s.words}>
                <span lang="fr" className={s.french}>{french(term.french)}</span>
                <span lang="en" className={`${t.meta} ${s.muted}`}>{term.english}</span>
              </span>
              <Listen text={term.french} />
            </li>
          ))}
        </ol>
      </Section>
    );
  if (topic.id === "calendrier-dates") return <CalendarReference terms={topic.terms} order={n} />;
  if (topic.id === "alphabet-accents") return <AlphabetReference terms={topic.terms} order={n} />;
  if (topic.category === "colors") return <ColourReference terms={topic.terms} order={n} />;
  if (topic.id === "directions-itineraire") return <CompassReference terms={topic.terms} order={n} />;
  return (
    <Section icon={essentialCategoryIcons[topic.category] || WordIcon} title="Mots et expressions" count={`${topic.terms.length} mots`} order={n}>
      <TermList terms={topic.terms} category={topic.category} defaultLevel={topic.level} />
    </Section>
  );
}

function TermList({ terms, category, defaultLevel }: { terms: EssentialTerm[]; category: EssentialCategory; defaultLevel: string }) {
  return (
    <ul className={s.terms}>
      {terms.map((term) => (
        <TermRow key={term.french} term={term} category={category} defaultLevel={defaultLevel} />
      ))}
    </ul>
  );
}

function TermRow({ term, category, defaultLevel }: { term: EssentialTerm; category: EssentialCategory; defaultLevel: string }) {
  const showImage = ["clothing", "kitchen", "cooking", "housing", "home", "food"].includes(category) && !/^to\s/i.test(term.english) && term.english.length < 55;
  return (
    <li className={s.cell}>
      {showImage ? <TermImage term={term} context={imageContext(category)} /> : <span className={s.dot} aria-hidden="true" />}
      <span className={s.words}>
        <span lang="fr" className={s.french}>{french(term.french)}</span>
        <span lang="en" className={`${t.meta} ${s.muted}`}>{term.english}</span>
        {term.note && <span className={`${t.meta} ${s.muted}`}>{term.note}</span>}
      </span>
      {term.level && term.level !== defaultLevel && <span className={s.level}>{term.level}</span>}
      <Listen text={term.french} />
    </li>
  );
}

function CalendarReference({ terms, order: n }: { terms: EssentialTerm[]; order: number }) {
  const days = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
  const months = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  const pick = (names: string[]) => names.map((name) => terms.find((term) => term.french.toLocaleLowerCase("fr") === name)).filter((term): term is EssentialTerm => !!term);
  const dayTerms = pick(days);
  const monthTerms = pick(months);
  const known = new Set([...dayTerms, ...monthTerms]);
  const others = terms.filter((term) => !known.has(term));
  const row = (term: EssentialTerm, index: number) => (
    <li key={term.french} className={s.cell}>
      <span className={s.figure}>{index + 1}</span>
      <span className={s.words}>
        <span lang="fr" className={s.french}>{french(term.french)}</span>
        <span lang="en" className={`${t.meta} ${s.muted}`}>{term.english}</span>
      </span>
      <Listen text={term.french} />
    </li>
  );
  return (
    <Section icon={DateIcon} title="Le calendrier en un coup d’œil" count={`${terms.length} mots`} order={n}>
      <h4 className={s.subhead}>Les 7 jours</h4>
      <ol className={s.days}>{dayTerms.map(row)}</ol>
      <h4 className={s.subhead}>Les 12 mois</h4>
      <ol className={s.months}>{monthTerms.map(row)}</ol>
      {others.length > 0 && (
        <>
          <h4 className={s.subhead}>Autres repères de date</h4>
          <TermList terms={others} category="dates" defaultLevel="A1" />
        </>
      )}
    </Section>
  );
}

function AlphabetReference({ terms, order: n }: { terms: EssentialTerm[]; order: number }) {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  return (
    <Section icon={essentialCategoryIcons.alphabet} title="Les 26 lettres" count="26 lettres" order={n}>
      <ol className={s.letters}>
        {letters.map((letter) => (
          <li key={letter}>
            <SurfaceButton className={s.letter} aria-label={`Écouter la lettre ${letter}`} onClick={() => listen(letter)}>
              <span className={s.letterGlyph}>{letter}</span>
              <ListenIcon size={iconSize.xs} aria-hidden="true" className={s.letterSound} />
            </SurfaceButton>
          </li>
        ))}
      </ol>
      <div className={s.accents} aria-label="Signes à reconnaître">
        <span className={`${t.label} ${s.muted}`}>Signes à reconnaître</span>
        {["é", "è", "ê", "ë", "à", "ù", "î", "ô", "ü", "ç"].map((sign) => (
          <span key={sign} className={s.accent} lang="fr">{sign}</span>
        ))}
      </div>
      <TermList terms={terms} category="alphabet" defaultLevel="A1" />
    </Section>
  );
}

function ColourReference({ terms, order: n }: { terms: EssentialTerm[]; order: number }) {
  return (
    <Section icon={essentialCategoryIcons.colors} title="Nuancier et expressions" count={`${terms.length} couleurs`} order={n}>
      <ul className={s.colours}>
        {terms.map((term) => (
          <li key={term.french} className={s.cell}>
            <span className={s.swatch} style={swatch(term.french)} aria-hidden="true" />
            <span className={s.words}>
              <span lang="fr" className={s.french}>{french(term.french)}</span>
              <span lang="en" className={`${t.meta} ${s.muted}`}>{term.english}</span>
            </span>
            <Listen text={term.french} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

function CompassReference({ terms, order: n }: { terms: EssentialTerm[]; order: number }) {
  const points = [
    { fr: "le nord-ouest", pos: "nw" }, { fr: "le nord", pos: "n" }, { fr: "le nord-est", pos: "ne" },
    { fr: "l’ouest", pos: "w" }, { fr: "", pos: "c" }, { fr: "l’est", pos: "e" },
    { fr: "le sud-ouest", pos: "sw" }, { fr: "le sud", pos: "s" }, { fr: "le sud-est", pos: "se" },
  ];
  const find = (name: string) => terms.find((term) => term.french.toLocaleLowerCase("fr") === name);
  return (
    <Section icon={EssentialsIcon} title="La boussole des 8 directions" count="8 points" order={n}>
      <div className={s.compass}>
        {points.map((point) => {
          const term = point.fr ? find(point.fr) : undefined;
          return point.pos === "c" ? (
            <span key="c" className={s.compassCentre} aria-label="Le nord est en haut">
              <EssentialsIcon size={iconSize.xl} aria-hidden="true" />
            </span>
          ) : term ? (
            <span key={point.pos} className={s.compassPoint}>
              <span lang="fr" className={s.french}>{french(term.french)}</span>
              <span lang="en" className={`${t.meta} ${s.muted}`}>{term.english}</span>
              <Listen text={term.french} />
            </span>
          ) : <span key={point.pos} />;
        })}
      </div>
      <TermList terms={terms.filter((term) => !term.english.match(/^(north|south|east|west)/i))} category="space" defaultLevel="A2" />
    </Section>
  );
}

function imageContext(category: EssentialCategory) {
  return ({ clothing: "clothing apparel fashion", kitchen: "kitchen utensil cookware", cooking: "food preparation cooking", housing: "home apartment housing", home: "household home object", food: "food ingredient produce" } as Partial<Record<EssentialCategory, string>>)[category] || "";
}

function isAllowedImage(image: VocabularyImage) {
  // Search results are vetted server-side. Require HTTPS so images from Openverse and Wikimedia
  // Commons render without accepting unsafe URLs.
  return image.imageUrl.startsWith("https://") && image.fileUrl.startsWith("https://");
}

/** A small picture of the word, fetched once it scrolls near; its credit shows on hover or focus. */
function TermImage({ term, context }: { term: EssentialTerm; context: string }) {
  const holder = useRef<HTMLSpanElement>(null);
  const [image, setImage] = useState<VocabularyImage | null>(null);
  const [loadedKey, setLoadedKey] = useState("");
  const [preview, setPreview] = useState(false);
  const lookupKey = `essentials-images-v6-20260928|${term.french}|${term.english}|${context}`;
  useEffect(() => {
    if (loadedKey && loadedKey !== lookupKey) { setImage(null); setLoadedKey(""); setPreview(false); return; }
    const node = holder.current;
    if (!node || loadedKey === lookupKey) return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      setLoadedKey(lookupKey); observer.disconnect();
      const params = new URLSearchParams({ v: "6", terms: JSON.stringify([{ french: term.french, english: term.english, context }]) });
      fetch(`/api/vocabulary/essentials/images?${params}`, { cache: "no-store" })
        .then(async (response) => response.ok ? response.json() as Promise<{ images: VocabularyImage[] }> : { images: [] })
        .then((result) => setImage(result.images?.find(isAllowedImage) || null)).catch(() => setImage(null));
    }, { rootMargin: "180px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [loadedKey, lookupKey, term.english, term.french, context]);
  const safe = image && isAllowedImage(image) ? image : null;
  return (
    <span className={s.image} ref={holder} onMouseEnter={() => safe && setPreview(true)} onMouseLeave={() => setPreview(false)}>
      <SurfaceButton
        className={s.imageButton}
        aria-label={safe ? `Voir une image de ${term.french}` : `Image de ${term.french} en cours de recherche`}
        aria-expanded={preview}
        onClick={(event) => { event.stopPropagation(); if (safe) setPreview((open) => !open); }}
        onFocus={() => safe && setPreview(true)}
        onBlur={() => setPreview(false)}
      >
        {safe ? <img src={safe.imageUrl} alt="" loading="lazy" className={s.thumb} /> : <PictureIcon size={iconSize.sm} aria-hidden="true" />}
      </SurfaceButton>
      {safe && preview && (
        <span className={`${s.preview} material-popover`} role="tooltip">
          <img src={safe.imageUrl} alt={`${term.french} — ${term.english}`} className={s.previewImage} />
          <span className={s.words}>
            <span className={s.french}>{term.french}</span>
            <span className={`${t.meta} ${s.muted}`}>{safe.title} · {safe.artist}</span>
            <a href={safe.fileUrl} target="_blank" rel="noreferrer" className={t.meta} onClick={(event) => event.stopPropagation()}>Source · {safe.license}</a>
          </span>
        </span>
      )}
    </span>
  );
}

/** « En situation »: the notion's sentences, its words marked, with new ones on request (AI). */
export function EssentialsExamples({ topic, order: n }: { topic: Topic; order: number }) {
  const { provider, ready } = useAIProvider();
  const [examples, setExamples] = useState<EssentialExample[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  const shown = examples || topic.examples;
  const keyWords = topic.terms.map((term) => ({ french: term.french, english: term.english, cefrLevel: term.level }));
  async function refresh(pasted?: string) {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const result = await post<{ prompt?: string; examples?: EssentialExample[] }>("/api/vocabulary/essentials", { action: "generateExamples", topicId: topic.id, provider: provider as Provider, response: pasted, avoid: shown.map((example) => example.french) });
      if (result.prompt) { setPrompt(result.prompt); return; }
      if (!result.examples?.length) throw new Error("Aucune phrase n’a été générée. Réessayez.");
      setExamples(result.examples); setPrompt(""); setResponse("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible de générer de nouvelles phrases."); }
    finally { setBusy(false); }
  }
  return (
    <Surface as="section" material="panel" padding="none" className={`${s.panel} motion-enter`} style={order(n)}>
      <div className={s.head}>
        <SectionHeading icon={ExpressionIcon} tone="vocabulary" as="h3">En situation</SectionHeading>
        <ControlButton
          variant="secondary"
          size="row"
          icon={busy ? <LoadingIcon size={iconSize.md} className="motion-turn" /> : <AiIcon size={iconSize.md} />}
          disabled={busy || !ready}
          aria-label="Générer de nouvelles phrases avec les mots de cette notion"
          onClick={() => void refresh()}
        >
          {busy ? "Génération…" : "Nouvelles phrases"}
        </ControlButton>
      </div>
      {prompt && (
        <div className={s.manual} role="region" aria-label="Générer des phrases avec votre compte IA">
          <p className={`${t.meta} ${s.muted}`}>Copiez la demande dans votre assistant, puis collez sa réponse ici : les nouvelles phrases utiliseront les mots de cette notion.</p>
          <ManualExchange prompt={prompt} response={response} setResponse={setResponse} placeholder={'{"examples":[{"french":"…","english":"…"}]}'} />
          <ControlButton variant="primary" size="row" icon={<AiIcon size={iconSize.md} />} disabled={busy || !response.trim()} onClick={() => void refresh(response)}>
            Utiliser ces phrases
          </ControlButton>
        </div>
      )}
      <ErrorMessage message={error} />
      <ol className={s.examples}>
        {shown.map((example, index) => (
          <li key={`${topic.id}-${index}-${example.french}`} className={`${s.example} motion-fade-in`}>
            <span className={s.exampleNumber} aria-hidden="true">{index + 1}</span>
            <span className={s.words}>
              <span lang="fr" className={t.body}>
                <InteractiveText text={example.french} keyWords={keyWords} highlightKeyWords showKeywordLevelBadge={false} showNumberBadge={false} highlightNumbers={topic.category === "numbers"} />
              </span>
              <span lang="en" className={`${t.meta} ${s.muted}`}>{example.english}</span>
            </span>
            <Listen text={example.audio || example.french} label={`Écouter ${example.french}`} />
          </li>
        ))}
      </ol>
    </Surface>
  );
}
