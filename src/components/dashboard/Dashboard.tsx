import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  FilePenLine,
  Layers,
  Languages,
  MessageCircle,
  Mic,
  Plus,
  RotateCcw,
  SpellCheck,
  CalendarDays,
  type LucideIcon,
} from "lucide-react";
import type { DashboardSummary, HomeActivity } from "@/lib/dashboard-summary";
import type { DashboardDiscoveries } from "@/lib/dashboard-discoveries";
import TodayPlanCard from "./TodayPlanCard";
import DailyWordSpotlight from "./DailyWordSpotlight";
import NewsSuggestions from "./NewsSuggestions";
import s from "./Dashboard.module.css";

const activityIcons: Record<HomeActivity["kind"], LucideIcon> = {
  revision: Layers,
  conversation: MessageCircle,
  quiz: BookOpen,
  writing: FilePenLine,
  speaking: Mic,
};
const statIcons = {
  activity: Layers,
  conversation: MessageCircle,
  writing: FilePenLine,
  speaking: Mic,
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
          <div className={s.dateBadge} aria-hidden="true">
            <span>{weekday}</span>
            <strong>{date.getDate()}</strong>
            <small>{month}</small>
          </div>
          <div>
            <span className="eyebrow">
              <CalendarDays size={13} /> Aujourd’hui · {weekday}{" "}
              {date.getDate()} {month}
            </span>
            <h1>Un peu de français, chaque jour.</h1>
            <p>De quoi apprendre, pratiquer et vous laisser surprendre.</p>
          </div>
        </div>
        <Link href="/new" className="button home-create-button">
          <Plus size={17} /> Nouvelle activité
        </Link>
      </header>
      <section
        className={`home-panel ${s.statsPanel}`}
        aria-label="Statistiques d’apprentissage"
      >
        <div className={s.statsHeading}>
          <h2>Votre français en chiffres</h2>
          <span>
            {data.completedThisWeek} séances terminées sur les 7 derniers jours
          </span>
        </div>
        <div className={s.stats}>
          <Link href="/vocabulary" className={s.stat}>
            <Languages size={17} />
            <strong>{data.savedWords}</strong>
            <span>Mots enregistrés</span>
            <small>Votre collection</small>
          </Link>
          {data.weeklyActivityTypes.map((item) => {
            const Icon = statIcons[item.kind];
            return (
              <div key={item.kind} className={s.stat}>
                <Icon size={17} />
                <strong>{item.count}</strong>
                <span>{item.label}</span>
                <small>7 derniers jours</small>
              </div>
            );
          })}
          <Link href="/grammar" className={s.stat}>
            <SpellCheck size={17} />
            <strong>{data.grammarLessons}</strong>
            <span>Leçons de grammaire</span>
            <small>Votre collection</small>
          </Link>
        </div>
      </section>
      <div className={s.discoveryGrid}>
        <DailyWordSpotlight words={discoveries.words} />
        <NewsSuggestions
          initialNews={discoveries.news}
          dateKey={discoveries.dateKey}
        />
      </div>
      {data.resumable.length > 0 && (
        <section
          className={`home-panel ${s.resume}`}
          aria-label="Séances à reprendre"
        >
          <div className="home-section-heading">
            <h2>
              <RotateCcw size={16} /> Reprendre une séance
            </h2>
          </div>
          <div className={s.resumeList}>
            {data.resumable.map((item) => (
              <Link href={item.href} key={`${item.kind}-${item.id}`}>
                <span>
                  <b>{item.title}</b>
                  <small>{item.description}</small>
                </span>
                <ArrowRight size={16} />
              </Link>
            ))}
          </div>
        </section>
      )}
      <TodayPlanCard initialPlan={data.plan} />
      <div className={s.bottomGrid}>
        <section
          className={`home-panel ${s.practice}`}
          aria-label="Pratique libre"
        >
          <div className="home-section-heading">
            <h2>À vous de jouer</h2>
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
            <ArrowRight size={18} />
            <span className={s.srOnly}>
              {data.dueWords ? "Réviser mes mots" : "Explorer le vocabulaire"}
            </span>
          </Link>
          <div className={s.shortcuts}>
            {[
              { href: "/vocabulary", label: "Vocabulaire", Icon: Languages },
              { href: "/grammar", label: "Grammaire", Icon: SpellCheck },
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
                <ArrowRight size={13} />
              </Link>
            ))}
          </div>
        </section>
        <section
          className={`home-panel ${s.recent}`}
          aria-label="Activité récente"
        >
          <div className="home-section-heading">
            <h2>Dernières séances</h2>
            <Link href="/progress" className="home-text-link">
              Mes progrès <ArrowRight size={14} />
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
                  <ArrowRight size={14} />
                </Link>
              );
            })
          ) : (
            <p className={s.note}>Vos séances enregistrées apparaîtront ici.</p>
          )}
        </section>
      </div>
    </div>
  );
}
