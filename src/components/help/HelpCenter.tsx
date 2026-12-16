// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import { openProblemReport } from "@/components/ui/ProblemReport";
import SectionHeading, { RowMark } from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import QuotedText from "@/components/ui/QuotedText";
import Toggle from "@/components/ui/Toggle";
import {
  ConnectionIcon,
  DisclosureIcon,
  ExperimentalIcon,
  GuideIcon,
  HelpIcon,
  InfoIcon,
  HomeIcon,
  LicenceIcon,
  NextIcon,
  PlannerIcon,
  PrivacyIcon,
  ProblemReportIcon,
  RefreshIcon,
  RescueIcon,
  SourceIcon,
  StageIcon,
  TermsIcon,
  TourIcon,
  iconSize,
} from "@/components/ui/icons";
import { privacy, terms } from "@/lib/legal-content";
import { SuggestIdeaButton } from "@/components/ui/SuggestIdea";
import { SupportButton } from "@/components/ui/SupportLink";
import t from "@/components/ui/Type.module.css";
import { LanguageSwitch } from "@/components/onboarding/Onboarding";
import {
  about,
  fill,
  firstSteps,
  helpPage,
  helpQuestions,
  type HelpLang,
} from "@/lib/help-content";
import { guides } from "@/lib/help-guides";
import { topics, troubleshooting } from "@/lib/help-reference";
import { GuideTiles } from "./GuidePage";
import HelpSearch, { HelpResults } from "./HelpSearch";
import {
  openWelcome,
  readOnboarding,
  saveOnboarding,
  startTour,
} from "@/lib/onboarding";
import { PROBLEM_REPOSITORY } from "@/lib/problem-report";
import { PLACE_ICONS } from "./space-icons";
import s from "./HelpCenter.module.css";

type UpdateInfo = {
  current: string;
  latest: string | null;
  newer: boolean;
  url: string | null;
  enabled: boolean;
};

const repo = `https://github.com/${PROBLEM_REPOSITORY}`;

const STEP_ICONS = [ConnectionIcon, PlannerIcon, HomeIcon];

/**
 * Aide: something to scan, not to read. Three first steps, the spaces as tiles that open them,
 * short questions that open on a click, and a quiet foot with the licence and updates.
 */
export default function HelpCenter({ version }: { version: string }) {
  const [lang, setLangState] = useState<HelpLang>("fr");
  const [query, setQuery] = useState("");
  const searching = query.trim().length > 1;
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [checking, setChecking] = useState(false);
  useEffect(() => {
    setLangState(readOnboarding().lang);
    fetch("/api/app/update", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<UpdateInfo>) : null))
      .then(setUpdate)
      .catch(() => {});
  }, []);
  const setLang = (next: HelpLang) => {
    setLangState(next);
    saveOnboarding({ lang: next });
  };
  const x = (text: Record<HelpLang, string>) => text[lang];

  const checkNow = async () => {
    setChecking(true);
    const next = await fetch("/api/app/update?now=1", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<UpdateInfo>) : null))
      .catch(() => null);
    if (next) setUpdate(next);
    setChecking(false);
  };
  const setChecks = async (enabled: boolean) => {
    const next = await fetch("/api/app/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
    })
      .then((r) => (r.ok ? (r.json() as Promise<UpdateInfo>) : null))
      .catch(() => null);
    if (next) setUpdate(next);
  };

  const updateLine = !update?.enabled
    ? null
    : update.newer && update.latest
      ? fill(x(about.newer), { v: update.latest })
      : update.latest
        ? x(about.upToDate)
        : x(about.noRelease);

  return (
    <div className={s.page} lang={lang}>
      <header className={s.head}>
        <div className={s.headText}>
          <h1 className={t.pageTitle}>{x(helpPage.title)}</h1>
          <p className={s.lead}>{x(helpPage.lead)}</p>
        </div>
        <LanguageSwitch lang={lang} onChange={setLang} />
      </header>

      <HelpSearch lang={lang} query={query} onQuery={setQuery} />
      {searching ? <HelpResults lang={lang} query={query} /> : null}

      <div className={s.sections} hidden={searching}>
        <div className={s.actions}>
          <ControlButton
            variant="secondary"
            icon={<GuideIcon size={iconSize.md} />}
            size="row"
            onClick={openWelcome}
          >
            {x(helpPage.replayWelcome)}
          </ControlButton>
          <ControlButton
            variant="secondary"
            size="row"
            icon={<ProblemReportIcon size={iconSize.md} />}
            onClick={() => openProblemReport()}
          >
            {x(helpPage.report)}
          </ControlButton>
          <SuggestIdeaButton variant="secondary" label={x(helpPage.idea)} />
          <SupportButton variant="secondary" label={x(helpPage.coffee)} />
        </div>

        <Surface
          as="section"
          material="panel"
          className={s.tourCard}
          aria-labelledby="aide-tour"
        >
          <RowMark icon={TourIcon} tone="flag-1" size="lg" />
          <div className={s.tourText}>
            <h2 id="aide-tour" className={s.tourTitle}>
              {x(helpPage.tourTitle)}
            </h2>
            <p className={s.stepText}><QuotedText text={x(helpPage.tourLead)} /></p>
          </div>
          <ControlButton
            variant="primary"
            icon={<TourIcon size={iconSize.md} />}
            onClick={startTour}
            data-start-tour
          >
            {x(helpPage.replayTour)}
          </ControlButton>
        </Surface>

        <Surface as="section" material="panel" className={s.film} aria-labelledby="aide-film">
        <div className={s.tourText}>
          <h2 id="aide-film" className={s.tourTitle}>
            {x(helpPage.film.title)}
          </h2>
          <p className={s.stepText}>{x(helpPage.film.line)}</p>
        </div>
        <video
          className={s.filmVideo}
          src="/api/help/film"
          poster="/api/help/film?poster"
          controls
          preload="none"
          aria-label={x(helpPage.film.label)}
          data-help-film
        />
      </Surface>

      <section className={s.block} aria-labelledby="aide-start">
          <SectionHeading icon={StageIcon} tone="flag-1">
            <span id="aide-start">{x(helpPage.start)}</span>
          </SectionHeading>
          <ol className={s.steps}>
            {firstSteps.map((step, i) => {
              const Icon = STEP_ICONS[i] ?? HomeIcon;
              return (
                <li key={step.href}>
                  <Surface material="panel" className={s.step}>
                    <div className={s.stepTop}>
                      <span className={s.stepNumber} aria-hidden="true">
                        {i + 1}
                      </span>
                      <RowMark
                        icon={Icon}
                        tone={i === 1 ? "flag-3" : "flag-1"}
                      />
                    </div>
                    <h3 className={s.stepTitle}>{x(step.title)}</h3>
                    <p className={s.stepText}><QuotedText text={x(step.text)} /></p>
                    <ControlLink
                      href={step.href}
                      variant="quiet"
                      icon={<NextIcon size={iconSize.sm} />}
                      className={s.stepAction}
                    >
                      {x(step.action)}
                    </ControlLink>
                  </Surface>
                </li>
              );
            })}
          </ol>
        </section>

        <section className={s.block} aria-labelledby="aide-spaces">
          <SectionHeading icon={HomeIcon} tone="flag-3">
            <span id="aide-spaces">{x(helpPage.spaces)}</span>
          </SectionHeading>
          <p className={s.sectionLead}>{x(helpPage.spacesLead)}</p>
          <GuideTiles
            guides={guides.filter((g) => g.kind === "space")}
            lang={lang}
          />
        </section>

        <section className={s.block} aria-labelledby="aide-features">
          <SectionHeading icon={ExperimentalIcon} tone="flag-1">
            <span id="aide-features">{x(helpPage.features)}</span>
          </SectionHeading>
          <p className={s.sectionLead}>{x(helpPage.featuresLead)}</p>
          <GuideTiles
            guides={guides.filter((g) => g.kind === "feature")}
            lang={lang}
          />
        </section>

        <section className={s.block} aria-labelledby="aide-questions">
          <SectionHeading icon={HelpIcon} tone="flag-1">
            <span id="aide-questions">{x(helpPage.questions)}</span>
          </SectionHeading>
          <Surface material="panel" padding="none" className={s.questions}>
            {helpQuestions.map((item) => (
              <details key={item.id} className={s.question}>
                <summary className={s.questionHead}>
                  <span><QuotedText text={x(item.q)} /></span>
                  <DisclosureIcon
                    size={iconSize.sm}
                    className={s.questionChevron}
                    aria-hidden="true"
                  />
                </summary>
                <p className={s.answer}><QuotedText text={x(item.a)} /></p>
              </details>
            ))}
          </Surface>
          <ControlLink
            href="/aide/questions"
            variant="quiet"
            icon={<NextIcon size={iconSize.sm} />}
            className={s.stepAction}
          >
            {x(helpPage.allQuestions.title)}
          </ControlLink>
        </section>

        <section className={s.block} aria-labelledby="aide-more">
          <SectionHeading icon={GuideIcon} tone="flag-3">
            <span id="aide-more">{x(helpPage.more)}</span>
          </SectionHeading>
          <ul className={s.spaces}>
            {[
              {
                href: "/aide/questions",
                icon: HelpIcon,
                name: helpPage.allQuestions,
                count: topics.reduce((n, t) => n + t.questions.length, 0),
              },
              {
                href: "/aide/depannage",
                icon: RescueIcon,
                name: helpPage.troubleshooting,
                count: troubleshooting.length,
              },
              {
                href: "/aide/glossaire",
                icon: InfoIcon,
                name: helpPage.glossary,
                count: null,
              },
              {
                href: "/conditions",
                icon: TermsIcon,
                name: { title: terms.title, line: terms.line },
                count: null,
              },
              {
                href: "/confidentialite",
                icon: PrivacyIcon,
                name: { title: privacy.title, line: privacy.line },
                count: null,
              },
            ].map((item) => (
              <li key={item.href}>
                <SurfaceButton
                  href={item.href}
                  className={`material-panel ${s.space}`}
                >
                  <RowMark icon={item.icon} tone="flag-1" />
                  <span className={s.spaceText}>
                    <span className={s.spaceName}>{x(item.name.title)}</span>
                    <span className={s.spaceLine}>
                      {item.count ? `${item.count} · ` : ""}
                      <QuotedText text={x(item.name.line)} />
                    </span>
                  </span>
                </SurfaceButton>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className={s.foot}>
        <Surface
          as="section"
          material="panel"
          className={s.footCard}
          aria-labelledby="aide-about"
        >
          <SectionHeading icon={LicenceIcon} tone="flag-3">
            <span id="aide-about">{x(about.title)}</span>
          </SectionHeading>
          <p className={s.small}><QuotedText text={x(about.licence)} /></p>
          <p className={s.quiet}><QuotedText text={x(about.others)} /></p>
          <p className={s.small} data-support-note>{x(about.support)}</p>
          <div className={s.actions}>
            <ControlLink
              href={`${repo}/blob/main/LICENSE`}
              target="_blank"
              rel="noreferrer"
              variant="quiet"
              icon={<SourceIcon size={iconSize.sm} />}
            >
              {x(about.readLicence)}
            </ControlLink>
            <ControlLink
              href={`${repo}/blob/main/THIRD-PARTY-NOTICES.md`}
              target="_blank"
              rel="noreferrer"
              variant="quiet"
              icon={<SourceIcon size={iconSize.sm} />}
            >
              {x(about.readNotices)}
            </ControlLink>
            <SupportButton label={x(helpPage.coffee)} />
          </div>
        </Surface>

        <Surface
          as="section"
          material="panel"
          className={s.footCard}
          aria-labelledby="aide-updates"
        >
          <SectionHeading icon={RefreshIcon} tone="flag-1">
            <span id="aide-updates">{x(about.updatesTitle)}</span>
          </SectionHeading>
          <p className={s.small}>
            {x(about.version)} {version.replace("+", ".")}
          </p>
          {updateLine ? <p className={s.quiet}>{updateLine}</p> : null}
          <Toggle
            layout="row"
            label={x(about.updatesCheck)}
            checked={update?.enabled ?? true}
            disabled={!update}
            onChange={(event) => void setChecks(event.target.checked)}
          />
          <div className={s.actions}>
            {update?.newer && update.url ? (
              <ControlLink
                href={update.url}
                target="_blank"
                rel="noreferrer"
                variant="primary"
                icon={<SourceIcon size={iconSize.sm} />}
              >
                {update.latest}
              </ControlLink>
            ) : null}
            <ControlButton
              variant="quiet"
              icon={<RefreshIcon size={iconSize.sm} />}
              onClick={() => void checkNow()}
              disabled={checking || !update?.enabled}
            >
              {x(about.checkNow)}
            </ControlButton>
          </div>
        </Surface>
      </div>
    </div>
  );
}
