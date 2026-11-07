import type { ComponentType } from "react";
import { ControlLink } from "@/components/ui/ControlButton";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import {
  ChartIcon,
  ContinueIcon,
  ConversationIcon,
  LessonIcon,
  RestartIcon,
  RevisionIcon,
  TodayIcon,
  iconSize,
} from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import type { DashboardSummary, HomeActivity } from "@/lib/dashboard-summary";
import type { DashboardDiscoveries } from "@/lib/dashboard-discoveries";
import TodayPlanCard from "./TodayPlanCard";
import DailyWordSpotlight from "./DailyWordSpotlight";
import NewsSuggestions from "./NewsSuggestions";
import CreationMenu from "./CreationMenu";
import PanelHeading from "./PanelHeading";
import s from "./Dashboard.module.css";

type Glyph = ComponentType<{ size?: number }>;

const activityIcons: Record<HomeActivity["kind"], Glyph> = {
  revision: RevisionIcon,
  conversation: ConversationIcon,
  quiz: LessonIcon,
  writing: skillIcons.writing,
  speaking: skillIcons.speaking,
};
const statIcons: Record<
  DashboardSummary["activityTotals"][number]["kind"],
  Glyph
> = {
  activity: RevisionIcon,
  conversation: ConversationIcon,
  writing: skillIcons.writing,
  speaking: skillIcons.speaking,
};
const shortcuts: Array<{ href: string; label: string; Icon: Glyph }> = [
  { href: "/vocabulary", label: "Vocabulaire", Icon: skillIcons.vocabulary },
  { href: "/grammar", label: "Grammaire", Icon: skillIcons.grammar },
  {
    href: "/text-analysis?mode=writing",
    label: "Écriture libre",
    Icon: skillIcons.writing,
  },
  { href: "/daily-french", label: "Daily French", Icon: ConversationIcon },
];

function formatActivityDate(value: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
  }).format(new Date(value));
}

export default function Dashboard({
  data,
  discoveries,
}: {
  data: DashboardSummary;
  discoveries: DashboardDiscoveries;
}) {
  const date = new Date(`${discoveries.dateKey}T12:00:00`);
  const weekday = new Intl.DateTimeFormat("fr-FR", { weekday: "long" }).format(
    date,
  );
  const month = new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
  }).format(date);
  return (
    <div className={`home-dashboard ${s.dashboard}`}>
      <header className={s.header}>
        <div className={s.welcome}>
          <span className={s.date}>
            <TodayIcon size={iconSize.sm} /> {weekday} {date.getDate()} {month}
          </span>
          <h1>
            Votre français.
            <br />
            <span>À votre rythme.</span>
          </h1>
          <p>Un espace pour avancer, découvrir et garder le fil.</p>
        </div>
        <CreationMenu />
      </header>
      {data.resumable.length > 0 && (
        <Surface
          as="section"
          padding="compact"
          className={s.resume}
          aria-label="Séances à reprendre"
        >
          <h2>
            <RestartIcon size={iconSize.md} /> Là où vous en étiez
          </h2>
          <div className={s.resumeList}>
            {data.resumable.map((item) => (
              <SurfaceButton
                href={item.href}
                key={`${item.kind}-${item.id}`}
                className={s.resumeItem}
              >
                <span>
                  <b>{item.title}</b>
                  <small>{item.description}</small>
                </span>
                <ContinueIcon size={iconSize.md} />
              </SurfaceButton>
            ))}
          </div>
        </Surface>
      )}
      <div className={s.workspaceGrid}>
        <TodayPlanCard initialPlan={data.plan} />
        <DailyWordSpotlight words={discoveries.words} />
      </div>
      <section className={s.stats} aria-label="Statistiques d’apprentissage">
        <PanelHeading
          kicker="DEPUIS LE PREMIER JOUR"
          title="Chaque pas compte."
          end={
            <span className={s.total}>
              <b>{data.completedTotal}</b> séances terminées au total
            </span>
          }
        />
        <div className={s.statGrid}>
          <SurfaceButton
            href="/vocabulary"
            className={`material-surface ${s.stat} ${s.statLink}`}
          >
            <skillIcons.vocabulary size={iconSize.lg} />
            <strong>{data.savedWords}</strong>
            <span>Mots enregistrés</span>
            <small>Votre collection</small>
          </SurfaceButton>
          {data.activityTotals.map((item) => {
            const Icon = statIcons[item.kind];
            return (
              <Surface key={item.kind} padding="none" className={s.stat}>
                <Icon size={iconSize.lg} />
                <strong>{item.count}</strong>
                <span>{item.label}</span>
                <small>Depuis le début</small>
              </Surface>
            );
          })}
          <SurfaceButton
            href="/grammar"
            className={`material-surface ${s.stat} ${s.statLink}`}
          >
            <skillIcons.grammar size={iconSize.lg} />
            <strong>{data.grammarLessons}</strong>
            <span>Leçons de grammaire</span>
            <small>Votre collection</small>
          </SurfaceButton>
        </div>
      </section>
      <div className={s.bottomGrid}>
        <Surface
          as="section"
          className={s.panel}
          aria-label="Pratique libre"
        >
          <PanelHeading kicker="ENVIE D’AUTRE CHOSE ?" title="À vous de jouer" />
          <SurfaceButton
            href={data.dueWords ? "/flashcards?mode=vocabulary" : "/vocabulary"}
            className={s.reviewAction}
          >
            <span className={s.tile}>
              <RevisionIcon size={iconSize.xl} />
            </span>
            <span>
              <b>
                {data.dueWords
                  ? `${data.dueWords} mots à revoir`
                  : "Votre vocabulaire vous attend"}
              </b>
              <small>
                {data.dueWords
                  ? "Une petite révision pour les garder en tête."
                  : "Explorez votre collection de mots."}
              </small>
            </span>
            <ContinueIcon size={iconSize.lg} />
            <span className={s.srOnly}>
              {data.dueWords ? "Réviser mes mots" : "Explorer le vocabulaire"}
            </span>
          </SurfaceButton>
          <div className={s.shortcuts}>
            {shortcuts.map(({ href, label, Icon }) => (
              <ControlLink
                key={href}
                href={href}
                size="comfortable"
                icon={<Icon size={iconSize.md} />}
                className={s.shortcut}
              >
                {label}
              </ControlLink>
            ))}
          </div>
        </Surface>
        <NewsSuggestions
          initialNews={discoveries.news}
          dateKey={discoveries.dateKey}
        />
      </div>
      <section className={s.recent} aria-label="Activité récente">
        <PanelHeading
          title="Dernières séances"
          end={
            <ControlLink
              href="/progress"
              variant="quiet"
              size="row"
              icon={<ChartIcon size={iconSize.md} />}
            >
              Mes progrès
            </ControlLink>
          }
        />
        {data.recent.length ? (
          <div className={s.recentList}>
            {data.recent.slice(0, 3).map((item) => {
              const Icon = activityIcons[item.kind];
              return (
                <SurfaceButton
                  href={item.href}
                  key={item.id}
                  className={s.recentItem}
                >
                  <span className={s.tile}>
                    <Icon size={iconSize.lg} />
                  </span>
                  <span className={s.recentCopy}>
                    <small>{item.label}</small>
                    <b>{item.title}</b>
                  </span>
                  <time dateTime={item.occurredAt}>
                    {formatActivityDate(item.occurredAt)}
                  </time>
                  <ContinueIcon size={iconSize.md} />
                </SurfaceButton>
              );
            })}
          </div>
        ) : (
          <p className={s.note}>Vos séances enregistrées apparaîtront ici.</p>
        )}
      </section>
    </div>
  );
}
