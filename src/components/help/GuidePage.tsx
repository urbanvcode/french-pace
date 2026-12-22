// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useRouter } from "next/navigation";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import QuotedText from "@/components/ui/QuotedText";
import { BackIcon, GoIcon, GuideIcon, iconSize } from "@/components/ui/icons";
import { PLACE_ICONS } from "./space-icons";
import { guideBySlug } from "@/lib/help-guides";
import SceneFit from "./SceneFit";
import { Poster } from "./rooms";
import { useHelpLang } from "./help-lang";
import { Asked, Lang, familyOf, toneOf } from "./families";
import s from "./Help.module.css";

/** One guide: its scene and its name on one card, then the way to do it. */
export default function GuidePage({ slug }: { slug: string }) {
  const [lang, setLang] = useHelpLang();
  const router = useRouter();
  const guide = guideBySlug(slug)!;
  const x = (fr: string, en: string) => (lang === "fr" ? fr : en);
  const Icon = PLACE_ICONS[guide.mark] ?? GuideIcon;
  return (
    <div className={`${s.page} ${s.stack}`} lang={lang} style={toneOf(guide.tone)} data-guide={guide.slug}>
      <header className={s.guideHead}>
        <div>
          <span className={s.sign}>
            <ControlButton variant="icon" size="row" tooltip={x("Toute l’aide", "All help")} onClick={() => router.push(`/aide?room=${familyOf(slug)}`)}>
              <BackIcon size={iconSize.md} aria-hidden="true" />
            </ControlButton>
            <Icon size={iconSize.md} aria-hidden="true" /> {guide.line[lang]}
            <span className={s.push} />
            <Lang lang={lang} onLang={setLang} />
          </span>
          <h1>{guide.name[lang]}</h1>
          <p>
            <QuotedText text={guide.what[lang]} />
          </p>
          {guide.href && (
            <ControlLink href={guide.href} data-guide-open variant="primary" size="row" icon={<GoIcon size={iconSize.md} aria-hidden="true" />}>
              {x("Y aller", "Go there")}
            </ControlLink>
          )}
        </div>
        <SceneFit guide={guide} lang={lang} />
      </header>
      <div className={s.guideBody}>
        <section className={s.card}>
          <h2>{x("Comment faire", "How to")}</h2>
          <ol className={s.trail} data-guide-steps>
            {guide.steps.map((step) => (
              <li key={step.fr}>
                <QuotedText text={step[lang]} />
              </li>
            ))}
          </ol>
        </section>
        <div className={s.stack}>
          {guide.tips.length > 0 && (
            <section className={`${s.card} ${s.tinted}`}>
              <h2>{x("Bon à savoir", "Good to know")}</h2>
              {guide.tips.map((tip) => (
                <p key={tip.fr}>
                  <QuotedText text={tip[lang]} />
                </p>
              ))}
            </section>
          )}
          {guide.problems.length > 0 && (
            <section className={s.card}>
              <h2>{x("Un souci ?", "A problem?")}</h2>
              <Asked items={guide.problems.map((problem) => ({ id: problem.q.fr, ...problem }))} lang={lang} />
            </section>
          )}
        </div>
      </div>
      <section>
        <h2 className={s.over}>{x("À voir aussi", "See also")}</h2>
        <ul className={s.wall}>
          {guide.related.map(guideBySlug).map((near) => near && <Poster key={near.slug} guide={near} lang={lang} />)}
        </ul>
      </section>
    </div>
  );
}
