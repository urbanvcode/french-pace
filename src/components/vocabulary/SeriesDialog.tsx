// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ErrorMessage } from "@/components/ui";
import Dialog from "@/components/ui/Dialog";
import { Skeleton } from "@/components/ui/Progress";
import { RowMark } from "@/components/ui/SectionHeading";
import { SeriesIcon } from "@/components/ui/icons";
import type { SeriesView } from "@/lib/vocabulary-tile";
import CardUpdates from "./CardUpdates";
import WordCard from "./WordCard";
import s from "./SeriesDialog.module.css";

/** « 10 mots · créée le 30 nov. 2026 », and which one it is when a theme has several. */
const about = (series: SeriesView) =>
  [
    `${series.words.length} mot${series.words.length === 1 ? "" : "s"}`,
    ...(series.number > 1 ? [`série n° ${series.number}`] : []),
    `créée le ${new Date(series.createdAt).toLocaleDateString("fr-FR", { dateStyle: "medium" })}`,
  ].join(" · ");

/**
 * A saved series (12.9): one wide window over whatever page is open, its words as cards. The title
 * and its tools share one line, so the cards get the room.
 */
function SeriesWindow({
  open,
  title,
  series,
  error = "",
  onClose,
  onChanged,
}: {
  open: boolean;
  title: string;
  /** Absent while it loads. */
  series?: SeriesView;
  error?: string;
  onClose: () => void;
  onChanged?: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="full"
      headRow
      closeButton
      scrollBody
      className={s.dialog}
      icon={<RowMark icon={SeriesIcon} tone="vocabulary" size="lg" />}
      title={series?.heading ?? title}
      description={series ? about(series) : "Vos mots arrivent"}
      tools={series && <CardUpdates count={series.words.length} seriesId={series.id} iconOnly onComplete={onChanged} />}
    >
      <ErrorMessage message={error} />
      {series ? (
        <div className={`word-grid dictionary-collection-grid ${s.cards}`} data-series-dialog>
          {series.words.map((word) => (
            <WordCard key={word.id} word={word} />
          ))}
        </div>
      ) : (
        !error && <Skeleton lines={6} label="Chargement de la série" />
      )}
    </Dialog>
  );
}

/** From « Vos séries », where the series has its own address. */
export default function SeriesDialog({ series, closeHref }: { series: SeriesView; closeHref: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  return (
    <SeriesWindow
      open={open}
      title={series.heading}
      series={series}
      onClose={() => {
        setOpen(false);
        router.push(closeHref, { scroll: false });
      }}
    />
  );
}

/** From an activity: opened in place, so the exercise stays where it was behind it. */
export function SeriesOverlay({ id, title, open, onClose }: { id: string; title: string; open: boolean; onClose: () => void }) {
  const [series, setSeries] = useState<SeriesView>();
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/vocabulary/daily?id=${encodeURIComponent(id)}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Cette série n’a pas pu être ouverte.");
      setError("");
      setSeries(data);
    } catch (cause) {
      setError((cause as Error).message);
    }
  }, [id]);
  useEffect(() => void load(), [load]);
  return <SeriesWindow open={open} title={title} series={series} error={error} onClose={onClose} onChanged={() => void load()} />;
}
