import type { CSSProperties } from "react";
import { ControlLink } from "@/components/ui/ControlButton";
import type { LucideIcon } from "lucide-react";
import {
  ActivityListIcon,
  ChartIcon,
  ConversationIcon,
  HistoryIcon,
  LessonIcon,
  RevisionIcon,
  StreakIcon,
  TodayIcon,
  iconSize,
} from "@/components/ui/icons";
import InfoTip from "@/components/ui/InfoTip";
import SectionHeading, { RowMark } from "@/components/ui/SectionHeading";
import { skillIcons } from "@/components/ui/skill-icons";
import PageWash from "@/components/ui/PageWash";
import SkillBar from "@/components/ui/SkillBar";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import t from "@/components/ui/Type.module.css";
import { PROGRESS_WEEKS, type ProgressSummary } from "@/lib/progress-summary";
import { skills, type SkillId } from "@/lib/skill-appearance";
import s from "./ProgressPage.module.css";

const skillHref: Record<SkillId, string> = {
  listening: "/listening",
  speaking: "/speaking",
  reading: "/reading",
  writing: "/writing",
  grammar: "/grammar",
  vocabulary: "/vocabulary",
};
const short = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const minutes = (n: number) => (n >= 60 ? `${Math.floor(n / 60)} h ${String(n % 60).padStart(2, "0")}` : `${n} min`);
const order = (n: number) => ({ "--motion-order": n }) as CSSProperties;

/** A latest session's mark: its competence when it has one (by its label or kind), else what it was. */
function sessionMark(item: ProgressSummary["recent"][number]): { icon: LucideIcon; tone: SkillId | "flag-1" } {
  const byLabel = (Object.keys(skills) as SkillId[]).find(
    (id) => skills[id].label === item.label || skills[id].shortLabel === item.label,
  );
  const id = byLabel || (item.kind === "writing" ? "writing" : item.kind === "speaking" ? "speaking" : undefined);
  if (id) return { icon: skillIcons[id], tone: id };
  return {
    icon: item.kind === "conversation" ? ConversationIcon : item.kind === "revision" ? RevisionIcon : LessonIcon,
    tone: "flag-1",
  };
}

/**
 * « Mes progrès » (12.14, direction A picked by the user): the competences lead, one row each with
 * its sessions of the last weeks and, with a programme, its validated minutes; each row opens the
 * competence. Beside them, the totals and streak, then the latest sessions. Flag wash: the page
 * covers every competence.
 */
export default function ProgressPage({ data }: { data: ProgressSummary }) {
  const most = Math.max(1, ...data.skills.map((k) => k.sessions));
  const anySession = data.skills.some((k) => k.sessions > 0);
  const totals: Array<{ label: string; value: number; href?: string }> = [
    { label: "Mots enregistrés", value: data.savedWords, href: "/vocabulary" },
    ...data.activityTotals.map((item) => ({ label: item.label, value: item.count })),
    { label: "Leçons de grammaire", value: data.grammarLessons, href: "/grammar" },
  ];
  return (
    <div className={s.page} data-page="progress">
      <PageWash />
      <header className={`${s.head} motion-fade-in`}>
        <h1 className={t.pageTitle}>Mes progrès</h1>
        <p className={t.meta}>
          {plural(data.completedTotal, "séance terminée", "séances terminées")} au total ·{" "}
          {plural(data.activeDays, "jour actif", "jours actifs")} sur {PROGRESS_WEEKS} semaines
        </p>
      </header>
      <div className={s.grid}>
        <Surface
          as="section"
          material="panel"
          padding="none"
          className={`${s.panel} motion-enter`}
          style={order(1)}
          aria-label="Vos compétences"
        >
          <SectionHeading as="span" icon={ChartIcon} tone="flag-1">
            {PROGRESS_WEEKS} dernières semaines
          </SectionHeading>
          <h2 className={t.panelTitle}>Vos compétences</h2>
          <p className={`${t.meta} ${s.metaLine}`}>
            {anySession ? (
              <>
                Séances terminées par compétence
                <InfoTip text="Chaque barre compte vos séances terminées ; une ligne ouvre la compétence." />
              </>
            ) : (
              "Terminez une séance : vos compétences se rempliront ici."
            )}
          </p>
          <ul className={s.rows} data-part="skills">
            {data.skills.map((k, i) => (
              <li key={k.id}>
                <SurfaceButton href={skillHref[k.id]} className={`${s.skillRow} motion-lift`} data-whole-row>
                  <span className={`${t.body} ${s.name}`} data-part="row-name">
                    <SkillMark skill={k.id} size="sm" />
                    {k.label}
                  </span>
                  <span className={t.meta} data-part="row-meta">{k.sessions ? plural(k.sessions, "séance") : "pas encore"}</span>
                  <span className={s.barPlace} style={order(i)}>
                    <SkillBar
                      parts={{ [k.id]: k.sessions }}
                      share={k.sessions / most}
                    />
                  </span>
                  {k.planned > 0 && (
                    <span className={`${t.meta} ${s.planned}`}>
                      Programme : {minutes(k.validated)} validées sur {minutes(k.planned)}
                    </span>
                  )}
                </SurfaceButton>
              </li>
            ))}
          </ul>
          {data.programme && (
            <div className={s.foot}>
              <span className={t.meta}>
                {data.programme.title} · {data.programme.currentLevel} vers {data.programme.targetLevel}
              </span>
              <ControlLink href="/schedule" variant="secondary" size="row" icon={<TodayIcon size={iconSize.md} />}>
                Planifier
              </ControlLink>
            </div>
          )}
        </Surface>
        <div className={s.side}>
          <Surface
            as="section"
            material="panel"
            padding="none"
            className={`${s.panel} motion-enter`}
            style={order(2)}
            aria-label="Au total"
          >
            <SectionHeading icon={ActivityListIcon} tone="flag-3">
              Au total
            </SectionHeading>
            {data.streak && data.streak.current > 0 && (
              <span className={`${t.meta} ${s.streak}`} data-part="streak">
                <RowMark icon={StreakIcon} tone="flag-3" />
                Série : {plural(data.streak.current, "jour")} · record {plural(data.streak.longest, "jour")}
              </span>
            )}
            <ul className={s.rows} data-part="totals">
              {totals.map((row) =>
                row.href ? (
                  <li key={row.label}>
                    <SurfaceButton href={row.href} className={`${s.rowCompact} motion-lift`} data-whole-row>
                      <span className={t.body}>{row.label}</span>
                      <span className={`${t.body} ${s.value}`}>{row.value}</span>
                    </SurfaceButton>
                  </li>
                ) : (
                  <li key={row.label} className={s.rowCompact}>
                    <span className={t.body}>{row.label}</span>
                    <span className={`${t.body} ${s.value}`}>{row.value}</span>
                  </li>
                ),
              )}
            </ul>
          </Surface>
          <Surface
            as="section"
            material="panel"
            padding="none"
            className={`${s.panel} motion-enter`}
            style={order(3)}
            aria-label="Dernières séances"
          >
            <SectionHeading icon={HistoryIcon} tone="flag-1">
              Dernières séances
            </SectionHeading>
            {data.recent.length ? (
              <ul className={s.rows} data-part="recent">
                {data.recent.map((item) => {
                  const mark = sessionMark(item);
                  return (
                    <li key={item.id}>
                      <SurfaceButton href={item.href} className={`${s.recentRow} motion-lift`} data-whole-row>
                        <RowMark icon={mark.icon} tone={mark.tone} />
                        <span className={s.recentText}>
                          <span className={`${t.body} ${s.recentTitle}`} data-part="row-name">
                            {item.title}
                          </span>
                          <span className={`${t.meta} ${s.recentMeta}`} data-part="row-meta">
                            {item.label} · {item.detail} ·{" "}
                            <time dateTime={item.occurredAt}>{short.format(new Date(item.occurredAt))}</time>
                          </span>
                        </span>
                      </SurfaceButton>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className={t.meta}>Vos séances enregistrées apparaîtront ici.</p>
            )}
          </Surface>
        </div>
      </div>
    </div>
  );
}
