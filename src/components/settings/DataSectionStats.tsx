// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useState } from "react";
import { ProgressBar } from "@/components/ui/Progress";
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
    if (section === "preferences")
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
  const items = [
    ...metrics.map((item) => ({ key: item.fr, value: item.value.toLocaleString(en ? "en-US" : "fr-FR"), label: en ? item.en : item.fr, local: false })),
    ...local.map((item) => ({ key: item.fr, value: String(item.value), label: en ? item.en : item.fr, local: true })),
  ];
  return (
    <section
      className={styles.stats}
      aria-label={en ? "Section statistics" : "Statistiques de la rubrique"}
    >
      {items.length > 0 && (
        <dl className={styles.metrics}>
          {items.map((item) => (
            <div className={styles.metric} key={item.key}>
              <dt className={styles.value}>{item.value}</dt>
              <dd className={styles.label}>
                {item.label}
                {item.local && ` · ${en ? "this device" : "cet appareil"}`}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {progress && (
        <div className={styles.progress}>
          <span className={styles.progressText}>
            <span className={styles.progressName}>{en ? progress.en : progress.fr}</span>
            <span>
              {progress.total
                ? `${progress.value} / ${progress.total} · ${percent} %`
                : en
                  ? "No activity recorded yet"
                  : "Aucune activité enregistrée pour le moment"}
            </span>
          </span>
          <ProgressBar value={progress.value} max={Math.max(1, progress.total)} label={en ? progress.en : progress.fr} />
        </div>
      )}
      <span className={styles.source}>
        {en
          ? "Database counts; device-only records say so. Progress reflects saved completion."
          : "Comptages de la base ; les données propres à cet appareil l’indiquent. La progression reflète vos validations enregistrées."}
      </span>
    </section>
  );
}
