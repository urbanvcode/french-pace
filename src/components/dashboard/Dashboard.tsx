// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { CSSProperties } from "react";
import Link from "next/link";
import { ControlLink } from "@/components/ui/ControlButton";
import {
  ChartIcon,
  GoIcon,
  ConversationIcon,
  RestartIcon,
  RevisionIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
import PageWash from "@/components/ui/PageWash";
import SectionHeading, { RowMark } from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { sessionMark } from "@/components/progress/session-mark";
import type { DashboardSummary } from "@/lib/dashboard-summary";
import type { DashboardDiscoveries } from "@/lib/dashboard-discoveries";
import TodayPlanCard from "./TodayPlanCard";
import DailyWordSpotlight from "./DailyWordSpotlight";
import NewsSuggestions from "./NewsSuggestions";
import DueWords from "./DueWords";
import CreationMenu from "./CreationMenu";
import s from "./Dashboard.module.css";

function formatActivityDate(value: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
  }).format(new Date(value));
}

const ways = [
  { href: "/vocabulary", label: "Vocabulaire" },
  { href: "/grammar", label: "Grammaire" },
  { href: "/text-analysis?mode=writing", label: "Écriture libre" },
  { href: "/daily-french", label: "Daily French" },
];

/**
 * The home page: the word of the day and the schedule lead, side by side on their own panels.
 * Everything else is smaller and sits below them. Panels are glass over a wash of colour, or white
 * cards when the learner turns « Verre et voile de couleur » off, on this one layout.
 */
export default function Dashboard({
  data,
  discoveries,
}: {
  data: DashboardSummary;
  discoveries: DashboardDiscoveries;
}) {
  const date = new Date(`${discoveries.dateKey}T12:00:00`);
  const today = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
  const totals: Array<{ label: string; value: number; href?: string }> = [
    { label: "Mots enregistrés", value: data.savedWords, href: "/vocabulary" },
    ...data.activityTotals.map((item) => ({ label: item.label, value: item.count })),
    { label: "Leçons de grammaire", value: data.grammarLessons, href: "/grammar" },
  ];
  return (
    <div className={`home-dashboard ${s.dashboard}`}>
      <PageWash />
      <header className={`${s.top} motion-fade-in`}>
        <div>
          <h1>Bonjour.</h1>
          <span>{today}</span>
        </div>
        <CreationMenu />
      </header>

      <div className={s.lead}>
        <DailyWordSpotlight words={discoveries.words} />
        <TodayPlanCard initialPlan={data.plan} />
      </div>

      <div className={s.lower}>
        <div className={`${s.lowerMain} motion-enter`} style={{ "--motion-order": 8 } as CSSProperties}>
          <NewsSuggestions initialNews={discoveries.news} dateKey={discoveries.dateKey} />
        </div>
        <div className={s.side}>
          <Surface
            as="section"
            material="panel"
            padding="none"
            tint="vocabulary"
            className={`${s.panel} ${s.review} motion-enter`}
            style={{ "--motion-order": 9 } as CSSProperties}
            aria-label="Mots à revoir"
          >
            <div className={s.reviewText}>
              <SectionHeading as="span" icon={WordIcon} tone="vocabulary">
                Vocabulaire
              </SectionHeading>
              {data.dueWords ? (
                <p>
                  <strong>{data.dueWords}</strong>{" "}
                  <span>{data.dueWords === 1 ? "mot à revoir" : "mots à revoir"}</span>
                </p>
              ) : (
                <p>Votre vocabulaire vous attend</p>
              )}
            </div>
            {data.dueWords > 0 && <DueWords words={discoveries.dueWords} />}
            <ControlLink
              href={data.dueWords ? "/flashcards?mode=vocabulary" : "/vocabulary"}
              size="row"
              icon={<RevisionIcon size={iconSize.md} />}
              aria-label={data.dueWords ? "Réviser mes mots" : "Explorer le vocabulaire"}
            >
              {data.dueWords ? "Réviser" : "Explorer"}
            </ControlLink>
          </Surface>
          {data.resumable.length > 0 && (
            <Surface
              as="section"
              material="panel"
              padding="none"
              className={`${s.panel} ${s.resume} motion-enter`}
              style={{ "--motion-order": 10 } as CSSProperties}
              aria-label="Séances à reprendre"
            >
              <SectionHeading as="span" icon={RestartIcon} tone="flag-1">
                Reprendre
              </SectionHeading>
              {data.resumable.map((item) => (
                <div key={`${item.kind}-${item.id}`} className={`${s.nudge} ${s.resumeRow}`}>
                  <RowMark
                    icon={item.kind === "revision" ? RevisionIcon : ConversationIcon}
                    tone={item.kind === "revision" ? "vocabulary" : "flag-1"}
                  />
                  <p>
                    <span>{item.title}</span>
                    <small>{item.description}</small>
                  </p>
                  <ControlLink
                    href={item.href}
                    size="row"
                    icon={<RestartIcon size={iconSize.md} />}
                    aria-label={`Reprendre : ${item.title}`}
                  >
                    Reprendre
                  </ControlLink>
                </div>
              ))}
            </Surface>
          )}
        </div>
      </div>

      <Surface
        as="section"
        material="panel"
        padding="none"
        className={`${s.panel} ${s.progressPanel} motion-enter`}
        style={{ "--motion-order": 11 } as CSSProperties}
        aria-label="Statistiques d’apprentissage"
      >
        <div className={s.newsHead}>
          <span className={s.headWithNote}>
            <SectionHeading as="span" icon={ChartIcon} tone="flag-1">
              Mes progrès
            </SectionHeading>
            <small className={s.headNote}>{data.completedTotal} séances terminées au total</small>
          </span>
          <ControlLink
            href="/progress"
            variant="quiet"
            size="row"
            icon={<GoIcon size={iconSize.md} />}
            aria-label="Voir tous mes progrès"
          >
            Tout voir
          </ControlLink>
        </div>
        <div className={s.progressBody}>
          <ul className={s.totals} aria-label="Au total">
            {totals.map((item) => (
              <li key={item.label}>
                {item.href ? (
                  <SurfaceButton href={item.href} className={`${s.total} motion-lift`} data-whole-row>
                    <strong>{item.value}</strong>
                    <span>{item.label}</span>
                  </SurfaceButton>
                ) : (
                  <span className={s.total}>
                    <strong>{item.value}</strong>
                    <span>{item.label}</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
          <div className={s.recentColumn} role="group" aria-label="Dernières séances">
            {data.recent.length ? (
              <ul className={s.recent}>
                {data.recent.slice(0, 3).map((item) => {
                  const mark = sessionMark(item);
                  return (
                    <li key={item.id} className={`${s.row} ${s.recentRow} motion-lift`}>
                      <RowMark icon={mark.icon} tone={mark.tone} />
                      <span className={s.recentText}>
                        <Link className={s.rowLink} href={item.href}>
                          {item.title}
                        </Link>
                        <small>
                          {item.label} · <time dateTime={item.occurredAt}>{formatActivityDate(item.occurredAt)}</time>
                        </small>
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className={s.note}>Vos séances enregistrées apparaîtront ici.</p>
            )}
          </div>
        </div>
      </Surface>

      <nav className={s.ways} aria-label="Aller à">
        {ways.map((way) => (
          <Link key={way.href} href={way.href}>
            {way.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
