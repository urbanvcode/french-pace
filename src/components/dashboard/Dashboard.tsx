import Link from "next/link";
import {
  BookOpen,
  FilePenLine,
  Layers,
  Languages,
  MessageCircle,
  CalendarDays,
  type LucideIcon,
} from "lucide-react";
import { ContinueIcon, RestartIcon } from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import type { DashboardSummary, HomeActivity } from "@/lib/dashboard-summary";
import type { DashboardDiscoveries } from "@/lib/dashboard-discoveries";
import TodayPlanCard from "./TodayPlanCard";
import DailyWordSpotlight from "./DailyWordSpotlight";
import NewsSuggestions from "./NewsSuggestions";
import CreationMenu from "./CreationMenu";
import s from "./Dashboard.module.css";

const activityIcons: Record<HomeActivity["kind"], LucideIcon> = {
  revision: Layers,
  conversation: MessageCircle,
  quiz: BookOpen,
  writing: FilePenLine,
  speaking: skillIcons.speaking,
};
const statIcons = {
  activity: Layers,
  conversation: MessageCircle,
  writing: FilePenLine,
  speaking: skillIcons.speaking,
};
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
      <header className={`home-dashboard-header ${s.header}`}>
        <div className={s.welcome}>
          <div>
            <span className="eyebrow">
              <CalendarDays size={13} /> {weekday} {date.getDate()} {month}
            </span>
            <h1>
              Votre français.
              <br />
              <span>À votre rythme.</span>
            </h1>
            <p>Un espace pour avancer, découvrir et garder le fil.</p>
          </div>
        </div>
        <CreationMenu />
      </header>
      {data.resumable.length > 0 && (
        <section className={s.resume} aria-label="Séances à reprendre">
          <h2>
            <RestartIcon size={15} /> Là où vous en étiez
          </h2>
          <div className={s.resumeList}>
            {data.resumable.map((item) => (
              <Link href={item.href} key={`${item.kind}-${item.id}`}>
                <span>
                  <b>{item.title}</b>
                  <small>{item.description}</small>
                </span>
                <ContinueIcon size={16} />
              </Link>
            ))}
          </div>
        </section>
      )}
      <div className={s.workspaceGrid}>
        <TodayPlanCard initialPlan={data.plan} />
        <DailyWordSpotlight words={discoveries.words} />
      </div>
      <section
        className={`home-panel ${s.statsPanel}`}
        aria-label="Statistiques d’apprentissage"
      >
        <div className={s.statsHeading}>
          <div>
            <span className={s.kicker}>DEPUIS LE PREMIER JOUR</span>
            <h2>Chaque pas compte.</h2>
          </div>
          <span>
            <b>{data.completedTotal}</b> séances terminées au total
          </span>
        </div>
        <div className={s.stats}>
          <Link href="/vocabulary" className={s.stat}>
            <Languages size={17} />
            <strong>{data.savedWords}</strong>
            <span>Mots enregistrés</span>
            <small>Votre collection</small>
          </Link>
          {data.activityTotals.map((item) => {
            const Icon = statIcons[item.kind];
            return (
              <div key={item.kind} className={s.stat}>
                <Icon size={17} />
                <strong>{item.count}</strong>
                <span>{item.label}</span>
                <small>Depuis le début</small>
              </div>
            );
          })}
          <Link href="/grammar" className={s.stat}>
            <skillIcons.grammar size={17} />
            <strong>{data.grammarLessons}</strong>
            <span>Leçons de grammaire</span>
            <small>Votre collection</small>
          </Link>
        </div>
      </section>
      <div className={s.bottomGrid}>
        <section
          className={`home-panel ${s.practice}`}
          aria-label="Pratique libre"
        >
          <div className="home-section-heading">
            <div>
              <span className={s.kicker}>ENVIE D’AUTRE CHOSE ?</span>
              <h2>À vous de jouer</h2>
            </div>
          </div>
          <Link
            href={data.dueWords ? "/flashcards?mode=vocabulary" : "/vocabulary"}
            className={s.reviewAction}
          >
            <span className={s.reviewIcon}>
              <Layers size={23} />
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
            <ContinueIcon size={18} />
            <span className={s.srOnly}>
              {data.dueWords ? "Réviser mes mots" : "Explorer le vocabulaire"}
            </span>
          </Link>
          <div className={s.shortcuts}>
            {[
              { href: "/vocabulary", label: "Vocabulaire", Icon: Languages },
              { href: "/grammar", label: "Grammaire", Icon: skillIcons.grammar },
              {
                href: "/text-analysis?mode=writing",
                label: "Écriture libre",
                Icon: FilePenLine,
              },
              {
                href: "/daily-french",
                label: "Daily French",
                Icon: MessageCircle,
              },
            ].map(({ href, label, Icon }) => (
              <Link href={href} key={href}>
                <Icon size={16} />
                {label}
                <ContinueIcon size={13} />
              </Link>
            ))}
          </div>
        </section>
        <NewsSuggestions
          initialNews={discoveries.news}
          dateKey={discoveries.dateKey}
        />
      </div>
      <section
        className={`home-panel ${s.recent}`}
        aria-label="Activité récente"
      >
        <div className="home-section-heading">
          <h2>Dernières séances</h2>
          <Link href="/progress" className="home-text-link">
            Mes progrès <ContinueIcon size={14} />
          </Link>
        </div>
        {data.recent.length ? (
          data.recent.slice(0, 3).map((item) => {
            const Icon = activityIcons[item.kind];
            return (
              <Link href={item.href} key={item.id} className={s.recentItem}>
                <span className={s.recentIcon}>
                  <Icon size={17} />
                </span>
                <span>
                  <small>{item.label}</small>
                  <b>{item.title}</b>
                </span>
                <time dateTime={item.occurredAt}>
                  {formatActivityDate(item.occurredAt)}
                </time>
                <ContinueIcon size={14} />
              </Link>
            );
          })
        ) : (
          <p className={s.note}>Vos séances enregistrées apparaîtront ici.</p>
        )}
      </section>
    </div>
  );
}
