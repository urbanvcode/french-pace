// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { ControlLink } from "@/components/ui/ControlButton";
import QuotedText from "@/components/ui/QuotedText";
import SectionHeading, { RowMark } from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import {
  DisclosureIcon,
  GuideIcon,
  HelpIcon,
  InfoIcon,
  NextIcon,
  RescueIcon,
  StageIcon,
  iconSize,
} from "@/components/ui/icons";
import { guideBySlug, type Guide, type Text } from "@/lib/help-guides";
import GuideScene, { hasScene } from "./GuideScene";
import HelpFrame from "./HelpFrame";
import { PLACE_ICONS } from "./space-icons";
import s from "./HelpPages.module.css";

const L = {
  open: { fr: "Ouvrir", en: "Open" },
  what: { fr: "À quoi ça sert", en: "What it's for" },
  steps: { fr: "Pas à pas", en: "Step by step" },
  tips: { fr: "Astuces", en: "Tips" },
  problems: { fr: "Problèmes fréquents", en: "Common problems" },
  related: { fr: "Voir aussi", en: "See also" },
} satisfies Record<string, Text>;

/** One guide: what the space or feature is for, how to use it, tips, its problems, and what's near. */
export default function GuidePage({ slug }: { slug: string }) {
  const guide = guideBySlug(slug) as Guide;
  const Icon = PLACE_ICONS[guide.mark] ?? GuideIcon;
  const related = guide.related
    .map(guideBySlug)
    .filter((g): g is Guide => Boolean(g));
  return (
    <HelpFrame
      title={guide.name}
      lead={guide.line}
      icon={Icon}
      tone={guide.tone}
      action={(lang) =>
        guide.href ? (
          <ControlLink
            href={guide.href}
            variant="primary"
            icon={<Icon size={iconSize.md} />}
            data-guide-open
          >
            {`${L.open[lang]} · ${guide.name[lang]}`}
          </ControlLink>
        ) : null
      }
    >
      {(lang, x) => (
        <div className={s.guide} data-guide={guide.slug}>
          {hasScene(guide.slug) ? (
            <GuideScene slug={guide.slug} tone={guide.tone} lang={lang} />
          ) : null}
          <Surface
            as="section"
            material="panel"
            className={s.card}
            aria-labelledby="guide-what"
          >
            <SectionHeading icon={InfoIcon} tone={guide.tone}>
              <span id="guide-what">{x(L.what)}</span>
            </SectionHeading>
            <p className={s.body}>{x(guide.what)}</p>
          </Surface>

          <Surface
            as="section"
            material="panel"
            className={s.card}
            aria-labelledby="guide-steps"
          >
            <SectionHeading icon={StageIcon} tone={guide.tone}>
              <span id="guide-steps">{x(L.steps)}</span>
            </SectionHeading>
            <ol className={s.stepList} data-guide-steps>
              {guide.steps.map((step, i) => (
                <li key={i} className={s.stepItem}>
                  <span className={s.stepNumber} aria-hidden="true">
                    {i + 1}
                  </span>
                  <span className={s.body}>{x(step)}</span>
                </li>
              ))}
            </ol>
          </Surface>

          {guide.tips.length ? (
            <Surface
              as="section"
              material="panel"
              className={s.card}
              aria-labelledby="guide-tips"
            >
              <SectionHeading icon={HelpIcon} tone={guide.tone}>
                <span id="guide-tips">{x(L.tips)}</span>
              </SectionHeading>
              <ul className={s.tipList}>
                {guide.tips.map((tip, i) => (
                  <li key={i} className={s.body}>
                    {x(tip)}
                  </li>
                ))}
              </ul>
            </Surface>
          ) : null}

          {guide.problems.length ? (
            <section className={s.block} aria-labelledby="guide-problems">
              <SectionHeading icon={RescueIcon} tone={guide.tone}>
                <span id="guide-problems">{x(L.problems)}</span>
              </SectionHeading>
              <Surface material="panel" padding="none" className={s.questions}>
                {guide.problems.map((problem, i) => (
                  <details key={i} className={s.question}>
                    <summary className={s.questionHead}>
                      <span>{x(problem.q)}</span>
                      <DisclosureIcon
                        size={iconSize.sm}
                        className={s.questionChevron}
                        aria-hidden="true"
                      />
                    </summary>
                    <p className={s.answer}>{x(problem.a)}</p>
                  </details>
                ))}
              </Surface>
            </section>
          ) : null}

          {related.length ? (
            <section className={s.block} aria-labelledby="guide-related">
              <SectionHeading icon={NextIcon} tone={guide.tone}>
                <span id="guide-related">{x(L.related)}</span>
              </SectionHeading>
              <GuideTiles guides={related} lang={lang} />
            </section>
          ) : null}
        </div>
      )}
    </HelpFrame>
  );
}

/** Guide tiles: mark, name and one line, each opening its guide. */
export function GuideTiles({
  guides,
  lang,
}: {
  guides: Guide[];
  lang: "fr" | "en";
}) {
  return (
    <ul className={s.tiles}>
      {guides.map((guide) => (
        <li key={guide.slug}>
          <SurfaceButton
            href={`/aide/${guide.slug}`}
            className={`material-panel ${s.tile}`}
          >
            <RowMark
              icon={PLACE_ICONS[guide.mark] ?? GuideIcon}
              tone={guide.tone}
            />
            <span className={s.tileText}>
              <span className={s.tileName}>{guide.name[lang]}</span>
              <span className={s.tileLine}>
                <QuotedText text={guide.line[lang]} />
              </span>
            </span>
          </SurfaceButton>
        </li>
      ))}
    </ul>
  );
}
