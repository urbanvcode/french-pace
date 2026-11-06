"use client";
import { useEffect, useState, type CSSProperties } from "react";
import { Database, HardDrive } from "lucide-react";
import { metric, type DataSectionStats } from "@/lib/data-statistics";
import { localResetMatches } from "@/lib/data-reset-catalog";
import styles from "./DataSectionStats.module.css";
export default function DataSectionStats({
  section,
  stats,
  en,
  refreshKey,
  audioFiles,
}: {
  section: string;
  stats?: DataSectionStats;
  en: boolean;
  refreshKey: unknown;
  audioFiles: number;
}) {
  const [local, setLocal] = useState<ReturnType<typeof metric>[]>([]);
  useEffect(() => {
    const keys = Object.keys(localStorage);
    const size = (key: string) => {
      try {
        const value = JSON.parse(localStorage.getItem(key) || "[]");
        return Array.isArray(value) ? value.length : 0;
      } catch {
        return 0;
      }
    };
    if (section === "tutor")
      setLocal([
        metric(
          "anciennes conversations",
          "old conversations",
          size("frenchprep:tutor-history-v1"),
        ),
        metric(
          "brouillon enregistré",
          "saved draft",
          localStorage.getItem("frenchprep:tutor-draft") ? 1 : 0,
        ),
      ]);
    else if (section === "preferences")
      setLocal([
        metric(
          "préférences enregistrées",
          "saved preference entries",
          keys.filter((key) => localResetMatches("preferences", key)).length,
        ),
      ]);
    else if (section === "speaking")
      setLocal([
        metric(
          "conversations locales",
          "local conversations",
          keys
            .filter(
              (key) =>
                key === "frenchprep:speaking-sessions" ||
                /^frenchprep:speaking-sessions:lesson:[^:]+$/.test(key),
            )
            .reduce((sum, key) => sum + size(key), 0),
        ),
      ]);
    else if (section === "lessons")
      setLocal([
        metric(
          "notes locales",
          "local notes",
          keys.filter((key) => key.startsWith("frenchprep:notes:")).length,
        ),
      ]);
    else if (section === "vocabulary")
      setLocal([
        metric(
          "exercices locaux",
          "local exercises",
          size("frenchprep-exercise-library"),
        ),
      ]);
    else setLocal([]);
  }, [section, refreshKey]);
  const progress = stats?.progress;
  const percent =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.value / progress.total) * 100))
      : 0;
  const metrics =
    section === "preferences"
      ? [metric("fichiers audio importés", "uploaded audio files", audioFiles)]
      : stats?.metrics || [];
  return (
    <section
      className={styles.stats}
      aria-label={en ? "Section statistics" : "Statistiques de la rubrique"}
    >
      <div className={styles.metrics}>
        {metrics.map((item) => (
          <div className={styles.metric} key={item.fr}>
            <Database size={13} aria-hidden="true" />
            <strong>{item.value.toLocaleString(en ? "en-US" : "fr-FR")}</strong>
            <span>{en ? item.en : item.fr}</span>
          </div>
        ))}
        {local.map((item) => (
          <div className={`${styles.metric} ${styles.local}`} key={item.fr}>
            <HardDrive size={13} aria-hidden="true" />
            <strong>{item.value}</strong>
            <span>{en ? item.en : item.fr}</span>
            <small>{en ? "This device" : "Cet appareil"}</small>
          </div>
        ))}
      </div>
      {progress && (
        <div className={styles.progress}>
          <div
            className={styles.ring}
            style={{ "--percent": `${percent}%` } as CSSProperties}
            aria-hidden="true"
          >
            <span>{progress.total ? `${percent}%` : "—"}</span>
          </div>
          <div>
            <strong>{en ? progress.en : progress.fr}</strong>
            <p>
              {progress.total
                ? `${progress.value} / ${progress.total}`
                : en
                  ? "No activity recorded yet"
                  : "Aucune activité enregistrée pour le moment"}
            </p>
          </div>
          <progress
            className={styles.bar}
            max={Math.max(1, progress.total)}
            value={progress.value}
            aria-label={en ? progress.en : progress.fr}
          />
        </div>
      )}
      <p className={styles.source}>
        {en
          ? "Database counts · device-only records are labelled separately. Progress reflects saved completion."
          : "Comptages de la base · les données propres à cet appareil sont indiquées séparément. La progression reflète vos validations enregistrées."}
      </p>
    </section>
  );
}
