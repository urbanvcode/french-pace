// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { analysisHref } from "@/components/quiz-system/results";
import Badge from "@/components/ui/Badge";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import { formatQuotedNodes } from "@/components/ui/QuotedText";
import Surface from "@/components/ui/Surface";
import {
  AnalyseIcon,
  BackIcon,
  CorrectIcon,
  LoadingIcon,
  RecurringIcon,
  RefreshIcon,
  ReviewNextIcon,
  iconSize,
} from "@/components/ui/icons";
import { isWritingTarget, misses, type MissedQuestion, type PatternTarget } from "@/lib/quiz/patterns";
import type { PatternsReply } from "@/lib/server/answer-patterns";
import ResultsChart, { describeGroup } from "./ResultsChart";
import s from "./PatternsView.module.css";

const PERIODS = [
  { days: null, label: "Tout" },
  { days: 30, label: "30 jours" },
  { days: 7, label: "7 jours" },
] as const;

const offlineMessage =
  "Vos tendances n’ont pas pu être chargées. Vérifiez que l’application est ouverte, puis réessayez.";

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? "s" : ""}`;

const shortDate = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" }).format(new Date(iso)) : null;

/** « Manquée dans 4 tentatives sur 10 », the part that says how often it comes back. */
const recurrence = (target: PatternTarget) =>
  isWritingTarget(target)
    ? `Dans ${plural(target.missedAttempts, "texte")} sur ${target.attempts}`
    : `Manquée dans ${plural(target.missedAttempts, "tentative")} sur ${target.attempts}`;

function BackButton() {
  return (
    <ControlButton
      size="comfortable"
      variant="secondary"
      icon={<BackIcon size={iconSize.md} aria-hidden="true" />}
      onClick={() => history.back()}
    >
      Retour
    </ControlButton>
  );
}

function MissedLink({ miss }: { miss: MissedQuestion }) {
  const date = shortDate(miss.attempt.finishedAt);
  return (
    <li className={s.miss} data-miss={miss.questionId}>
      <p lang="fr" className={s.missText}>
        {formatQuotedNodes(miss.prompt)}
      </p>
      <ControlLink
        variant="quiet"
        icon={<AnalyseIcon size={iconSize.md} aria-hidden="true" />}
        href={analysisHref(miss.attempt, miss.questionId)}
        data-miss-link
      >
        Question {miss.number} · {miss.attempt.title}
        {date && ` · ${date}`}
      </ControlLink>
    </li>
  );
}

function Recurring({ targets }: { targets: PatternTarget[] }) {
  return (
    <Surface padding="regular" className={s.block} data-patterns-recurring>
      <h2 className={s.heading}>
        <RecurringIcon size={iconSize.lg} aria-hidden="true" />
        Ce qui revient
      </h2>
      {targets.length ? (
        <>
          <p className={s.note}>
            Une cible manquée dans au moins deux tentatives, et dans près d’une réponse sur trois.
          </p>
          <ul className={s.list}>
            {targets.map((target) => (
              <li key={target.id} className={s.item} data-recurring={target.id}>
                <div className={s.itemHead}>
                  <span lang="fr" className={s.itemName}>
                    {target.label}
                  </span>
                  {!target.stillMissing && (
                    <Badge tone="correct" icon={<CorrectIcon size={iconSize.sm} aria-hidden="true" />}>
                      Juste la dernière fois
                    </Badge>
                  )}
                </div>
                <p className={s.itemText}>
                  {recurrence(target)} · {describeGroup(target)}
                </p>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className={s.note} data-patterns-none>
          Rien ne revient pour l’instant : aucune cible n’a été manquée dans plusieurs tentatives.
        </p>
      )}
    </Surface>
  );
}

function ReviewNext({ targets }: { targets: PatternTarget[] }) {
  return (
    <Surface padding="regular" className={s.block} data-patterns-next>
      <h2 className={s.heading}>
        <ReviewNextIcon size={iconSize.lg} aria-hidden="true" />À revoir ensuite
      </h2>
      {targets.length ? (
        <ul className={s.list}>
          {targets.map((target) => (
            <li key={target.id} className={s.item} data-next={target.id}>
              <div className={s.itemHead}>
                <span lang="fr" className={s.itemName}>
                  {target.label}
                </span>
              </div>
              <p className={s.itemText}>
                {target.missedAttempts > 1 ? recurrence(target) : "Manquée dans la dernière tentative"} · {plural(misses(target), "réponse")} à revoir
              </p>
              <ul className={s.misses}>
                {target.missed.map((miss) => (
                  <MissedLink key={`${miss.attempt.id}-${miss.questionId}`} miss={miss} />
                ))}
              </ul>
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.note} data-patterns-none>
          Rien de précis à revoir : la dernière tentative de chaque cible est juste.
        </p>
      )}
    </Surface>
  );
}

type Loaded =
  | { state: "loading"; previous: PatternsReply | null }
  | { state: "ready"; data: PatternsReply }
  | { state: "failed" };

/** The days filter as the address holds it; anything else means no period. */
const daysOf = (value: string | null) => PERIODS.find((period) => period.days !== null && String(period.days) === value)?.days ?? null;

export default function PatternsView() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const days = daysOf(params.get("days"));
  const format = params.get("format");
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading", previous: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    const query = new URLSearchParams();
    if (days) query.set("days", String(days));
    if (format) query.set("format", format);
    setLoaded((current) => ({
      state: "loading",
      previous: current.state === "ready" ? current.data : current.state === "loading" ? current.previous : null,
    }));
    (async () => {
      try {
        const response = await fetch(`/api/answer-patterns?${query}`, { signal: request.signal });
        if (!response.ok) throw new Error(String(response.status));
        setLoaded({ state: "ready", data: await response.json() });
      } catch {
        if (!request.signal.aborted) setLoaded({ state: "failed" });
      }
    })();
    return () => request.abort();
  }, [days, format, attempt]);

  /** The filters live in the address, so Back from a question returns to the same view. */
  const choose = useCallback(
    (next: { days?: number | null; format?: string | null }) => {
      const query = new URLSearchParams(params.toString());
      for (const [key, value] of Object.entries({ days: next.days, format: next.format })) {
        if (value === undefined) continue;
        if (value) query.set(key, String(value));
        else query.delete(key);
      }
      router.replace(query.size ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  const data = loaded.state === "ready" ? loaded.data : loaded.state === "loading" ? loaded.previous : null;
  const busy = loaded.state === "loading";
  return (
    <div className={s.page} data-patterns-state={loaded.state}>
      <header className={s.head}>
        <BackButton />
        <p className={s.eyebrow}>Analyser mes réponses</p>
        <h1 className={s.title}>Mes tendances</h1>
        <p className={s.lead}>
          Ce qui revient dans vos tentatives corrigées, calculé sur ce qui est déjà enregistré. Aucun appel à l’IA.
        </p>
        <div className={s.filters}>
          <div className={s.filter}>
            <span className={s.filterLabel} aria-hidden="true">
              Période
            </span>
            <ChipRow label="Période">
              {PERIODS.map((period) => (
                <Chip key={period.label} selected={days === period.days} onClick={() => choose({ days: period.days })}>
                  {period.label}
                </Chip>
              ))}
            </ChipRow>
          </div>
          {data && data.formats.length > 1 && (
            <div className={s.filter}>
              <span className={s.filterLabel} aria-hidden="true">
                Format
              </span>
              <ChipRow label="Format">
                <Chip selected={!format} onClick={() => choose({ format: null })}>
                  Tout
                </Chip>
                {data.formats.map((entry) => (
                  <Chip key={entry.label} selected={format === entry.label} count={entry.count} onClick={() => choose({ format: entry.label })}>
                    {entry.label}
                  </Chip>
                ))}
              </ChipRow>
            </div>
          )}
        </div>
      </header>

      {loaded.state === "failed" ? (
        <Surface padding="regular" className={s.block} role="alert" data-patterns-failed>
          <p className={s.note}>{offlineMessage}</p>
          <ControlButton
            size="row"
            icon={<RefreshIcon size={iconSize.md} aria-hidden="true" />}
            onClick={() => setAttempt((count) => count + 1)}
          >
            Réessayer
          </ControlButton>
        </Surface>
      ) : !data ? (
        <Surface padding="regular">
          <p className={s.loading} role="status">
            <LoadingIcon size={iconSize.md} className="motion-turn" aria-hidden="true" />
            Chargement de vos tendances…
          </p>
        </Surface>
      ) : (
        <div className={s.body} aria-busy={busy} data-stale={busy || undefined}>
          {data.attempts === 0 || (data.scored === 0 && data.writingFaults === 0) ? (
            <Surface padding="regular" className={s.block} data-patterns-empty>
              <p className={s.note}>
                {data.attempts === 0
                  ? "Aucune tentative corrigée dans cette sélection. Terminez un quiz ou une activité : ses résultats apparaîtront ici."
                  : "Les choix de ces tentatives n’ont pas été enregistrés : il n’y a rien à compter."}
              </p>
            </Surface>
          ) : (
            <>
              <p className={s.summary} data-patterns-summary>
                {plural(data.attempts, "tentative")}
                {data.scored > 0 && ` · ${plural(data.right, "réponse")} ${data.right > 1 ? "justes" : "juste"} sur ${data.scored}`}
                {data.withoutTarget > 0 && ` · ${plural(data.withoutTarget, "réponse")} sans cible connue`}
                {data.writingFaults > 0 && ` · ${plural(data.writingFaults, "faute")} d’écriture`}
                {data.truncated && " · les plus anciennes tentatives ne sont pas comptées"}
              </p>
              {data.targets.length > 0 && (
                <Surface padding="regular" className={s.block}>
                  <ResultsChart
                    id="targets"
                    groups={data.targets}
                    title="Résultats par cible"
                    note="Les cibles qui coûtent le plus de réponses d’abord."
                  />
                </Surface>
              )}
              <Recurring targets={data.recurring} />
              <ReviewNext targets={data.next} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
