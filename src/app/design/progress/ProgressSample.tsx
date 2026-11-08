import type { CSSProperties } from "react";
import Badge from "@/components/ui/Badge";
import { ControlLink } from "@/components/ui/ControlButton";
import { ChartIcon, StreakIcon, iconSize } from "@/components/ui/icons";
import PageWash from "@/components/ui/PageWash";
import SkillBar from "@/components/ui/SkillBar";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import t from "@/components/ui/Type.module.css";
import { PROGRESS_WEEKS, type ProgressSummary } from "@/lib/progress-summary";
import type { SkillId } from "@/lib/skill-appearance";
import s from "./ProgressSample.module.css";

const skillHref: Record<SkillId, string> = {
  listening: "/listening",
  speaking: "/speaking",
  reading: "/reading",
  writing: "/writing",
  grammar: "/grammar",
  vocabulary: "/vocabulary",
};
const dayNames = ["L", "M", "M", "J", "V", "S", "D"];
const short = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const dateOf = (key: string) => new Date(`${key}T12:00:00`);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const minutes = (n: number) => (n >= 60 ? `${Math.floor(n / 60)} h ${String(n % 60).padStart(2, "0")}` : `${n} min`);
const order = (n: number) => ({ "--motion-order": n }) as CSSProperties;

function Notice({ direction }: { direction: "a" | "b" }) {
  return (
    <div className={s.notice}>
      <Badge>Échantillon</Badge>
      <span className={t.meta}>
        {direction === "a" ? "Direction A, les compétences mènent." : "Direction B, le rythme mène."} Vos vraies
        données ; les compétences comptent les séances des {PROGRESS_WEEKS} dernières semaines, et une conversation
        guidée n’a pas encore de compétence. Autre direction :{" "}
        <a href={`/design/progress?direction=${direction === "a" ? "b" : "a"}`}>{direction === "a" ? "B" : "A"}</a>.
      </span>
    </div>
  );
}

function Header({ data }: { data: ProgressSummary }) {
  return (
    <header className={`${s.head} motion-fade-in`}>
      <h1 className={t.pageTitle}>Mes progrès</h1>
      <p className={t.meta}>
        {plural(data.completedTotal, "séance terminée", "séances terminées")} au total ·{" "}
        {plural(data.activeDays, "jour actif", "jours actifs")} sur {PROGRESS_WEEKS} semaines
      </p>
    </header>
  );
}

function Skills({ data, compact = false }: { data: ProgressSummary; compact?: boolean }) {
  const most = Math.max(1, ...data.skills.map((k) => k.sessions));
  return (
    <ul className={s.rows}>
      {data.skills.map((k, i) => (
        <li key={k.id}>
          <SurfaceButton href={skillHref[k.id]} className={compact ? s.rowCompact : s.skillRow}>
            <span className={`${t.body} ${s.name}`}>
              <SkillMark skill={k.id} size="sm" />
              {k.label}
            </span>
            <span className={t.meta}>{k.sessions ? plural(k.sessions, "séance") : "pas encore"}</span>
            {!compact && (
              <>
                <span className={s.barPlace} style={order(i)}>
                  <SkillBar parts={{ [k.id]: k.sessions }} share={k.sessions / most} />
                </span>
                {k.planned > 0 && (
                  <span className={`${t.meta} ${s.planned}`}>
                    Programme : {minutes(k.validated)} sur {minutes(k.planned)}
                  </span>
                )}
              </>
            )}
          </SurfaceButton>
        </li>
      ))}
    </ul>
  );
}

function Totals({ data }: { data: ProgressSummary }) {
  const rows: Array<{ label: string; value: number; href?: string }> = [
    { label: "Mots enregistrés", value: data.savedWords, href: "/vocabulary" },
    ...data.activityTotals.map((item) => ({ label: item.label, value: item.count })),
    { label: "Leçons de grammaire", value: data.grammarLessons, href: "/grammar" },
  ];
  return (
    <ul className={s.rows}>
      {rows.map((row) =>
        row.href ? (
          <li key={row.label}>
            <SurfaceButton href={row.href} className={s.rowCompact}>
              <span className={t.body}>{row.label}</span>
              <span className={t.body}>{row.value}</span>
            </SurfaceButton>
          </li>
        ) : (
          <li key={row.label} className={s.rowCompact}>
            <span className={t.body}>{row.label}</span>
            <span className={t.body}>{row.value}</span>
          </li>
        ),
      )}
    </ul>
  );
}

function Recent({ data }: { data: ProgressSummary }) {
  if (!data.recent.length) return <p className={t.meta}>Vos séances enregistrées apparaîtront ici.</p>;
  return (
    <ul className={s.rows}>
      {data.recent.map((item) => (
        <li key={item.id}>
          <SurfaceButton href={item.href} className={s.recentRow}>
            <span className={t.body}>{item.title}</span>
            <span className={t.meta}>
              {item.label} · {item.detail} · <time dateTime={item.occurredAt}>{short.format(new Date(item.occurredAt))}</time>
            </span>
          </SurfaceButton>
        </li>
      ))}
    </ul>
  );
}

function Streak({ data }: { data: ProgressSummary }) {
  if (!data.streak || data.streak.current <= 0) return null;
  return (
    <span className={`${t.meta} ${s.streak}`}>
      <StreakIcon size={iconSize.sm} aria-hidden="true" />
      Série : {plural(data.streak.current, "jour")} · record {data.streak.longest}
    </span>
  );
}

function Rhythm({ data }: { data: ProgressSummary }) {
  const most = Math.max(1, ...data.weeks.map((w) => w.sessions));
  const weeks = [...data.weeks].reverse();
  return (
    <ul className={s.rows}>
      {weeks.map((week, i) => {
        const named = Object.values(week.bySkill).reduce((sum, n) => sum + (n || 0), 0);
        return (
          <li key={week.start} className={s.weekRow}>
            <span className={`${t.body} ${s.name}`}>
              {i === 0 ? "Cette semaine" : `Sem. du ${short.format(dateOf(week.start))}`}
            </span>
            <span className={s.dots} aria-label={`${week.days.filter(Boolean).length} jours actifs`} role="img">
              {week.days.map((n, d) => (
                <span key={d} className={n ? s.dotOn : s.dot} title={dayNames[d]} />
              ))}
            </span>
            <span className={s.barPlace} style={order(i)}>
              <SkillBar parts={week.bySkill} other={week.sessions - named} share={week.sessions / most} />
            </span>
            <span className={`${t.meta} ${s.count}`}>{week.sessions ? plural(week.sessions, "séance") : "—"}</span>
          </li>
        );
      })}
    </ul>
  );
}

export default function ProgressSample({ direction, data }: { direction: "a" | "b"; data: ProgressSummary }) {
  return (
    <div className={s.page}>
      <PageWash />
      <Notice direction={direction} />
      <Header data={data} />
      {direction === "a" ? (
        <div className={s.gridA}>
          <Surface as="section" material="panel" padding="none" className={`${s.panel} motion-enter`} style={order(1)} aria-label="Vos compétences">
            <span className={t.label}>{PROGRESS_WEEKS} dernières semaines</span>
            <h2 className={t.panelTitle}>Vos compétences</h2>
            <p className={t.meta}>Chaque barre compte vos séances terminées ; une ligne ouvre la compétence.</p>
            <Skills data={data} />
            {data.programme && (
              <div className={s.foot}>
                <span className={t.meta}>
                  {data.programme.title} · {data.programme.currentLevel} vers {data.programme.targetLevel}
                </span>
                <ControlLink href="/schedule" variant="secondary" size="row" icon={<ChartIcon size={iconSize.md} />}>
                  Planifier
                </ControlLink>
              </div>
            )}
          </Surface>
          <div className={s.side}>
            <Surface as="section" material="panel" padding="none" className={`${s.panel} motion-enter`} style={order(2)} aria-label="Au total">
              <h2 className={t.panelTitle}>Au total</h2>
              <Streak data={data} />
              <Totals data={data} />
            </Surface>
            <Surface as="section" material="panel" padding="none" className={`${s.panel} motion-enter`} style={order(3)} aria-label="Dernières séances">
              <h2 className={t.panelTitle}>Dernières séances</h2>
              <Recent data={data} />
            </Surface>
          </div>
        </div>
      ) : (
        <>
          <Surface as="section" material="panel" padding="none" className={`${s.panel} motion-enter`} style={order(1)} aria-label="Votre rythme">
            <span className={t.label}>{PROGRESS_WEEKS} dernières semaines</span>
            <h2 className={t.panelTitle}>Votre rythme</h2>
            <p className={t.meta}>Un point par jour actif ; la barre partage les séances de la semaine entre vos compétences.</p>
            <Streak data={data} />
            <Rhythm data={data} />
          </Surface>
          <div className={s.gridB}>
            <Surface as="section" material="panel" padding="none" className={`${s.panel} motion-enter`} style={order(2)} aria-label="Dernières séances">
              <h2 className={t.panelTitle}>Dernières séances</h2>
              <Recent data={data} />
            </Surface>
            <Surface as="section" material="panel" padding="none" className={`${s.panel} motion-enter`} style={order(3)} aria-label="Compétences et totaux">
              <h2 className={t.panelTitle}>Compétences</h2>
              <Skills data={data} compact />
              <span className={t.label}>Au total</span>
              <Totals data={data} />
            </Surface>
          </div>
        </>
      )}
    </div>
  );
}
