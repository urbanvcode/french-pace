// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import type { CSSProperties } from "react";
import { LanguageSwitch } from "@/components/onboarding/LanguageSwitch";
import QuotedText from "@/components/ui/QuotedText";
import { DisclosureIcon, iconSize } from "@/components/ui/icons";
import type { HelpLang } from "@/lib/help-content";
import { guides, type Guide, type GuideTone, type Text } from "@/lib/help-guides";
import s from "./Help.module.css";

export type Props = { lang: HelpLang; onLang: (lang: HelpLang) => void };
/** A question or a problem, with its answer in words or in steps. */
export type Answer = { id: string; q: Text; a?: Text; steps?: Text[] };
const T = (fr: string, en: string): Text => ({ fr, en });

/** Four families instead of two lists of eighteen: what a learner has in mind when they come here. */
export const FAMILIES: { id: string; name: Text; line: Text; face: string; slugs: string[] }[] = [
  { id: "day", name: T("Votre journée", "Your day"), line: T("S’organiser, avancer, se motiver", "Plan, progress, keep going"), face: "tableau-de-bord", slugs: ["tableau-de-bord", "planifier", "activites", "erreurs", "progres", "serie", "defi-du-jour", "mes-lecons", "francais-libre"] },
  { id: "skills", name: T("Apprendre", "Learning"), line: T("Écouter, lire, écrire, parler", "Listen, read, write, speak"), face: "ecoute", slugs: ["ecoute", "lecture", "ecriture", "oral", "vocabulaire", "grammaire", "examens", "actualites", "daily-french", "analyse-de-texte", "ateliers", "quiz"] },
  { id: "words", name: T("Les petits outils", "The small tools"), line: T("Survoler un mot, demander, chercher", "Hover a word, ask, search"), face: "survol-des-mots", slugs: ["survol-des-mots", "menu-du-mot", "selection", "fiche-du-mot", "demander-au-tuteur", "tuteur", "recherche", "carte-son", "aide-a-l-ecriture"] },
  { id: "app", name: T("L’application", "The app"), line: T("L’IA, les voix, vos données", "AI, voices, your data"), face: "connexion-ia", slugs: ["connexion-ia", "voix-premium", "file-des-travaux", "pendant-une-preparation", "notifications", "sauvegarde", "reglages"] },
];
/** Where a guide belongs, for the way back. */
export const familyOf = (slug: string) => FAMILIES.find((family) => family.slugs.includes(slug))?.id ?? "day";
export const inFamily = (id: string) => FAMILIES.find((family) => family.id === id)!.slugs.map((slug) => guides.find((guide) => guide.slug === slug)).filter((guide): guide is Guide => !!guide);

const TONES: Record<GuideTone, string> = { "flag-1": "var(--tint-flag-a)", "flag-3": "var(--tint-flag-b)", listening: "var(--skill-listening)", reading: "var(--skill-reading)", writing: "var(--skill-writing)", speaking: "var(--skill-speaking)", vocabulary: "var(--skill-vocabulary)", grammar: "var(--skill-grammar)" };
export const toneOf = (tone: GuideTone) => ({ "--tone": TONES[tone] }) as CSSProperties;

export function Lang({ lang, onLang }: Pick<Props, "lang" | "onLang">) {
  return <LanguageSwitch lang={lang} onChange={onLang} />;
}

/** Questions that open where they are. `open` is the one a link asked for. */
export function Asked({ items, lang, open }: { items: Answer[]; lang: HelpLang; open?: string }) {
  return (
    <div className={s.asked}>
      {items.map((item) => (
        <details key={item.id} id={item.id} open={item.id === open || undefined}>
          <summary>
            <span>
              <QuotedText text={item.q[lang]} />
            </span>
            <DisclosureIcon size={iconSize.md} aria-hidden="true" />
          </summary>
          {item.a && (
            <p>
              <QuotedText text={item.a[lang]} />
            </p>
          )}
          {item.steps && (
            <ol>
              {item.steps.map((step) => (
                <li key={step.fr}>
                  <QuotedText text={step[lang]} />
                </li>
              ))}
            </ol>
          )}
        </details>
      ))}
    </div>
  );
}

/** A family's picture: quiet shapes in its colour, that stir when the tile is pointed at. */
export function FamilyDrawing({ id }: { id: string }) {
  const week = [2, 3, 1, 3, 2, 0, 1];
  const voice = [30, 58, 40, 84, 62, 96, 54, 76, 38, 66, 28];
  return (
    <svg className={s.drawing} viewBox="0 0 240 110" aria-hidden="true">
      {id === "day" && week.flatMap((count, day) => [0, 1, 2].map((row) => <rect key={`${day}${row}`} data-soft={row >= count || day > 3 || undefined} x={8 + day * 33} y={78 - row * 33} width={26} height={26} rx={13} />))}
      {id === "skills" && voice.map((height, index) => <rect key={index} data-soft={index > 6 || undefined} x={8 + index * 21} y={55 - height / 2} width={12} height={height} rx={6} />)}
      {id === "words" && (
        <>
          <rect data-soft x={8} y={70} width={62} height={14} rx={7} />
          <rect x={80} y={62} width={72} height={30} rx={15} />
          <rect data-soft x={162} y={70} width={70} height={14} rx={7} />
          <path data-soft d="M64 6h104a14 14 0 0 1 14 14v14a14 14 0 0 1-14 14h-42l-10 9-10-9H64a14 14 0 0 1-14-14V20A14 14 0 0 1 64 6Z" />
          <rect x={66} y={22} width={62} height={10} rx={5} />
        </>
      )}
      {id === "app" && (
        <>
          <rect data-soft x={8} y={6} width={130} height={44} rx={22} />
          <circle cx={116} cy={28} r={16} />
          <rect x={102} y={60} width={130} height={44} rx={22} />
          <circle data-paper cx={210} cy={82} r={16} />
          <circle data-soft cx={196} cy={28} r={20} />
          <circle data-soft cx={44} cy={82} r={20} />
        </>
      )}
    </svg>
  );
}
