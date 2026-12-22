// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useRouter } from "next/navigation";
import { Fragment, useState, type CSSProperties } from "react";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import QuotedText from "@/components/ui/QuotedText";
import SearchField from "@/components/ui/SearchField";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import { AiIcon, BackIcon, CancelIcon, CorrectIcon, DataIcon, LibraryIcon, LicenceIcon, NewsIcon, PrivacyIcon, ProblemReportIcon, RefreshIcon, ShieldIcon, SourceIcon, TermsIcon, VoiceIcon, iconSize } from "@/components/ui/icons";
import { privacy, terms, type LegalDoc } from "@/lib/legal-content";
import type { HelpLang } from "@/lib/help-content";
import { PROBLEM_REPOSITORY } from "@/lib/problem-report";
import type { Notice } from "@/lib/notices";
import { useHelpLang } from "./help-lang";
import { Lang } from "./families";
import s from "./Help.module.css";

const repo = `https://github.com/${PROBLEM_REPOSITORY}/blob/main`;
export type Page = "licence" | "others" | "terms" | "privacy";
export const LEGAL_PAGES: { id: Page; href: string; fr: string; en: string; Icon: typeof LicenceIcon }[] = [
  { id: "licence", href: "/aide/licence", fr: "La licence", en: "The licence", Icon: LicenceIcon },
  { id: "terms", href: "/conditions", fr: "Conditions", en: "Terms", Icon: TermsIcon },
  { id: "privacy", href: "/confidentialite", fr: "Confidentialité", en: "Privacy", Icon: PrivacyIcon },
  { id: "others", href: "/aide/licences", fr: "Licences des autres", en: "Others’ licences", Icon: DataIcon },
];

/** The licence in three gestures; its full text, which alone counts, one click away. */
function Licence({ lang }: { lang: HelpLang }) {
  const x = (fr: string, en: string) => (lang === "fr" ? fr : en);
  const parts = [
    { tone: "var(--tint-flag-a)", Icon: CorrectIcon, title: x("Oui, librement", "Yes, freely"), items: [x("Étudier le français avec", "Study French with it"), x("Lire le code et apprendre de lui", "Read the code and learn from it"), x("Le modifier pour votre usage", "Change it for your own use"), x("La recherche et l’enseignement", "Research and teaching"), x("Proposer vos améliorations", "Offer your improvements back")] },
    { tone: "var(--tint-flag-b)", Icon: CancelIcon, title: x("Pas sans accord écrit", "Not without written permission"), items: [x("Vendre l’application ou son accès", "Sell the app or access to it"), x("Un service payant ou avec publicité", "Run a paid or ad-funded service"), x("L’inclure dans un produit commercial", "Bundle it in a commercial product"), x("La présenter comme le FrenchPace officiel", "Pass a copy off as the official FrenchPace")] },
    { tone: "var(--tint-flag-a)", Icon: ShieldIcon, title: x("Si vous copiez le code", "If you copy the code"), items: [x("Gardez le fichier LICENSE", "Keep the LICENSE file"), x("Gardez la mention « Required Notice »", "Keep the « Required Notice » line"), x("Donnez un autre nom à votre version", "Give your version another name")] },
  ];
  return (
    <div className={s.stack}>
      <ul className={s.rights}>
        {parts.map(({ tone, Icon, title, items }) => (
          <li key={title} style={{ "--tone": tone } as CSSProperties}>
            <Icon aria-hidden="true" />
            <h2>{title}</h2>
            <ul>
              {items.map((item) => (
                <li key={item}>
                  <QuotedText text={item} />
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <div className={`${s.card} ${s.full}`}>
        <p>{x("Ceci est un résumé. Seul le texte complet compte : PolyForm Noncommercial 1.0.0, © 2026 urbanvcode.", "This is a summary. Only the full text counts: PolyForm Noncommercial 1.0.0, © 2026 urbanvcode.")}</p>
        <ControlLink href={`${repo}/LICENSE`} target="_blank" rel="noreferrer" variant="primary" size="row" icon={<SourceIcon size={iconSize.md} aria-hidden="true" />}>
          {x("Lire le texte complet", "Read the full text")}
        </ControlLink>
      </div>
    </div>
  );
}

/** A document read one part at a time, large; or whole, to print or to search in. */
function Reader({ doc, lang }: { doc: LegalDoc; lang: HelpLang }) {
  const [at, setAt] = useState(0);
  const [whole, setWhole] = useState(false);
  const x = (fr: string, en: string) => (lang === "fr" ? fr : en);
  const shown = whole ? doc.sections : [doc.sections[at]];
  return (
    <section className={`${s.card} ${s.questions}`}>
      <div>
        <ul>
          {doc.sections.map((section, index) => (
            <li key={section.id}>
              <SurfaceButton
                aria-pressed={!whole && index === at}
                onClick={() => {
                  setAt(index);
                  setWhole(false);
                }}
              >
                {section.title[lang]}
              </SurfaceButton>
            </li>
          ))}
          <li>
            <SurfaceButton aria-pressed={whole} onClick={() => setWhole(!whole)}>
              <LibraryIcon size={iconSize.md} aria-hidden="true" />
              {x("Tout lire d’un trait", "Read it all at once")}
            </SurfaceButton>
          </li>
        </ul>
      </div>
      <div className={s.reading} key={whole ? "whole" : at}>
        {shown.map((section) => (
          <article key={section.id} id={section.id}>
            <h2>{section.title[lang]}</h2>
            {section.body.map((text) => (
              <p key={text.fr}>
                <QuotedText text={text[lang]} />
              </p>
            ))}
            {section.list && (
              <ul>
                {section.list.map((text) => (
                  <li key={text.fr}>
                    <QuotedText text={text[lang]} />
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))}
        <small>{doc.updated[lang]}</small>
      </div>
    </section>
  );
}

/** Privacy, drawn: what stays at home, and the few things that go out, each when you ask for it. */
function Stays({ lang }: { lang: HelpLang }) {
  const x = (fr: string, en: string) => (lang === "fr" ? fr : en);
  const out = [
    { Icon: AiIcon, when: x("Vous créez une activité", "You make an activity"), where: x("Votre service d’IA", "Your AI service") },
    { Icon: VoiceIcon, when: x("Vous écoutez une voix en ligne", "You listen to an online voice"), where: "Microsoft, ElevenLabs" },
    { Icon: NewsIcon, when: x("Vous ouvrez les actualités", "You open the news"), where: x("Les sites des journaux", "The news sites") },
    { Icon: RefreshIcon, when: x("Une fois par jour, si vous le laissez", "Once a day, unless turned off"), where: x("GitHub, pour la version", "GitHub, for the version") },
    { Icon: ProblemReportIcon, when: x("Vous envoyez un signalement", "You send a report"), where: x("GitHub, après votre accord", "GitHub, once you approve") },
  ];
  return (
    <div className={s.stays}>
      <div>
        <PrivacyIcon aria-hidden="true" />
        <h2>{x("Reste sur votre ordinateur", "Stays on your computer")}</h2>
        <p>{[x("Vos mots", "Your words"), x("Vos leçons", "Your lessons"), x("Vos réponses", "Your answers"), x("Vos progrès", "Your progress"), x("Vos réglages", "Your settings"), x("Vos clés", "Your keys")].map((item) => <span key={item}>{item}</span>)}</p>
      </div>
      <div>
        <h2>{x("Sort seulement quand vous l’utilisez", "Goes out only when you use it")}</h2>
        <ul>
          {out.map(({ Icon, when, where }) => (
            <li key={when}>
              <i>
                <Icon size={iconSize.md} aria-hidden="true" />
              </i>
              <span>{when}</span>
              <b>{where}</b>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** The few marks the notices use: **bold**, `code` and [links](…). */
function Marked({ text }: { text: string }) {
  return text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)|`[^`]+`)/).map((part, index) => {
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link)
      return (
        <a key={index} href={/^https?:/.test(link[2]) ? link[2] : `${repo}/${link[2]}`} target="_blank" rel="noreferrer">
          {link[1].replace(/`/g, "")}
        </a>
      );
    if (part.startsWith("**")) return <b key={index}>{part.slice(2, -2).replace(/`/g, "")}</b>;
    return <Fragment key={index}>{part.replace(/`/g, "")}</Fragment>;
  });
}

const SHORT: [string, string, string][] = [
  ["Bring your own", "Vos services", "Your services"],
  ["Local voice", "Voix sur l’ordinateur", "Voices on your computer"],
  ["Tools you", "Outils à installer", "Tools you install"],
  ["Shipped with", "Dans l’installateur", "In the installer"],
  ["Data included", "Données", "Data"],
  ["Media made", "Images et sons", "Pictures and sounds"],
  ["News", "Actualités", "News"],
  ["Exams", "Examens", "Exams"],
  ["npm", "Bibliothèques", "Libraries"],
];

/** What FrenchPace owes to others: one family at a time, and a field to find a name. */
function Others({ notices, lang }: { notices: Notice[]; lang: HelpLang }) {
  const [at, setAt] = useState(0);
  const [query, setQuery] = useState("");
  const x = (fr: string, en: string) => (lang === "fr" ? fr : en);
  const wanted = query.trim().toLowerCase();
  const asking = wanted.length > 1;
  const rows = asking ? notices.flatMap((part) => part.rows).filter((row) => row.join(" ").toLowerCase().includes(wanted)) : notices[at].rows;
  return (
    <section className={`${s.card} ${s.questions}`}>
      <div>
        <SearchField label={x("Chercher un nom", "Find a name")} placeholder={x("Un nom, une licence…", "A name, a licence…")} value={query} onChange={(event) => setQuery(event.target.value)} />
        <ul>
          {notices.map((part, index) => (
            <li key={part.title}>
              <SurfaceButton
                aria-pressed={!asking && index === at}
                onClick={() => {
                  setQuery("");
                  setAt(index);
                }}
              >
                {SHORT.find(([start]) => part.title.startsWith(start))?.[lang === "fr" ? 1 : 2] ?? part.title}
              </SurfaceButton>
            </li>
          ))}
        </ul>
      </div>
      <div className={s.reading} key={asking ? "found" : at} lang="en">
        <article>
          <h2>{asking ? `${rows.length} ${x("trouvés", "found")}` : notices[at].title}</h2>
          {!asking &&
            notices[at].text.map((text) => (
              <p key={text}>
                <Marked text={text} />
              </p>
            ))}
          {rows.length > 0 && (
            <ul className={s.credits}>
              {rows.map((row, index) => (
                <li key={index}>
                  <b>
                    <Marked text={row[0]} />
                  </b>
                  <span>
                    <Marked text={row.slice(1, -1).join(" · ")} />
                  </span>
                  <em>
                    <Marked text={row.at(-1) ?? ""} />
                  </em>
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>
    </section>
  );
}

/** The four pages of small print, as one room with four tabs. */
export default function HelpLegal({ page, notices = [] }: { page: Page; notices?: Notice[] }) {
  const [lang, setLang] = useHelpLang();
  const router = useRouter();
  const x = (fr: string, en: string) => (lang === "fr" ? fr : en);
  const titles: Record<Page, string> = { licence: x("Libre pour apprendre", "Free to learn with"), terms: x("Les règles, en clair", "The rules, in plain words"), privacy: x("Tout reste chez vous", "It all stays with you"), others: x("Merci à eux", "Thanks to them") };
  const leads: Record<Page, string> = { licence: x("Gratuit pour tout usage non commercial.", "Free for any noncommercial use."), terms: terms.lead[lang], privacy: privacy.lead[lang], others: x("FrenchPace s’appuie sur le travail d’autres personnes. Chaque partie garde sa licence.", "FrenchPace builds on other people’s work. Each part keeps its own licence.") };
  return (
    <div className={`${s.page} ${s.stack}`} lang={lang} data-legal={page}>
      <header className={`${s.card} ${s.roomHead}`}>
        <div>
          <ControlButton variant="icon" size="row" tooltip={x("Toute l’aide", "All help")} onClick={() => router.push("/aide?room=about")}>
            <BackIcon size={iconSize.md} aria-hidden="true" />
          </ControlButton>
          <h1>{titles[page]}</h1>
          <Lang lang={lang} onLang={setLang} />
        </div>
        <p>{leads[page]}</p>
        <Tabs<Page>
          size="row"
          label={x("Les textes", "The texts")}
          value={page}
          onChange={(next) => router.push(LEGAL_PAGES.find((item) => item.id === next)!.href)}
          items={LEGAL_PAGES.map(({ id, fr, en, Icon }) => ({ id, label: x(fr, en), icon: <Icon size={iconSize.md} aria-hidden="true" /> }))}
        />
      </header>
      <div className={s.room} key={page}>
        {page === "licence" && <Licence lang={lang} />}
        {page === "terms" && <Reader doc={terms} lang={lang} />}
        {page === "privacy" && (
          <div className={s.stack}>
            <Stays lang={lang} />
            <Reader doc={privacy} lang={lang} />
          </div>
        )}
        {page === "others" &&
          (notices.length ? (
            <Others notices={notices} lang={lang} />
          ) : (
            <div className={`${s.card} ${s.full}`}>
              <p>{x("La liste complète est avec le code de l’application.", "The full list is with the app’s code.")}</p>
              <ControlLink href={`${repo}/THIRD-PARTY-NOTICES.md`} target="_blank" rel="noreferrer" variant="primary" size="row" icon={<SourceIcon size={iconSize.md} aria-hidden="true" />}>
                {x("Lire la liste", "Read the list")}
              </ControlLink>
            </div>
          ))}
      </div>
    </div>
  );
}
