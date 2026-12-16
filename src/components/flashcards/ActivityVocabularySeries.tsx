// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useState } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import SearchField from "@/components/ui/SearchField";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { RowMark } from "@/components/ui/SectionHeading";
import {
  AddIcon,
  CollapseIcon,
  ConfirmIcon,
  DisclosureIcon,
  GoIcon,
  NextIcon,
  PreviousIcon,
  SeriesIcon,
  iconSize,
} from "@/components/ui/icons";
import s from "./ActivityVocabularySeries.module.css";

type Series = {
  id: string;
  title: string;
  words?: string[];
  wordCount?: number;
  levels?: string[];
};

/**
 * The activity's vocabulary series (1.7.20+3 redesign): a soft panel in the vocabulary colour's
 * language, its head with a tinted mark and the round utilities in one capsule, and each series as a
 * tile that reads at rest in both themes (no hairline borders), the one in use marked « En cours ».
 */
export default function ActivityVocabularySeries({
  series,
  selectedId,
  context,
  busy,
  onOpen,
  onCreate,
}: {
  series: Series[];
  selectedId?: string;
  context: string;
  busy: boolean;
  onOpen: (id: string) => void;
  onCreate: () => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const key = (value: string) =>
    value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");
  const filtered = series.filter((item) =>
    key([item.title, ...(item.words || [])].join(" ")).includes(key(query.trim())),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 5));
  const current = Math.min(page, pages);
  return (
    <section className={s.series} aria-label="Série de vocabulaire" data-part="vocabulary-series">
      <header className={s.header}>
        <RowMark icon={SeriesIcon} tone="vocabulary" />
        <div className={s.heading}>
          <strong>
            Série de vocabulaire
            {!!series.length && <span className={s.count}>{series.length}</span>}
          </strong>
          <span>{context}</span>
        </div>
        <ControlGroup aria-label="Séries">
          <ControlButton
            variant="icon"
            tooltip="Créer une autre série"
            disabled={busy}
            onClick={onCreate}
          >
            <AddIcon size={iconSize.md} />
          </ControlButton>
          {!!series.length && (
            <ControlButton
              variant="icon"
              tooltip={expanded ? "Réduire les séries" : "Afficher les séries"}
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? <CollapseIcon size={iconSize.md} /> : <DisclosureIcon size={iconSize.md} />}
            </ControlButton>
          )}
        </ControlGroup>
      </header>
      {expanded && !!series.length && (
        <div className={s.body}>
          {series.length > 5 && (
            <SearchField
              label="Rechercher une série de cette activité"
              placeholder="Rechercher une série…"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          )}
          <ul className={s.list}>
            {filtered.slice((current - 1) * 5, current * 5).map((item) => {
              const chosen = selectedId === item.id;
              return (
                <li key={item.id}>
                  <SurfaceButton
                    type="button"
                    disabled={busy}
                    className={s.row}
                    data-chosen={chosen || undefined}
                    onClick={() => onOpen(item.id)}
                    aria-label={`Ouvrir : ${item.title}${chosen ? " (en cours)" : ""}`}
                  >
                    <span className={s.copy}>
                      <strong>{item.title}</strong>
                      <small>
                        {item.wordCount} mots
                        {item.levels?.length ? ` · ${item.levels.join(" · ")}` : ""}
                      </small>
                    </span>
                    {chosen && (
                      <span className={s.chosen}>
                        <ConfirmIcon size={iconSize.sm} aria-hidden="true" />
                        En cours
                      </span>
                    )}
                    <span className={s.go} aria-hidden="true">
                      <GoIcon size={iconSize.md} />
                    </span>
                  </SurfaceButton>
                </li>
              );
            })}
          </ul>
          {!filtered.length && <p className={s.empty}>Aucune série correspondante.</p>}
          {pages > 1 && (
            <footer className={s.footer}>
              <small>
                {(current - 1) * 5 + 1}–{Math.min(current * 5, filtered.length)} sur {filtered.length}
              </small>
              <ControlGroup aria-label="Pages des séries">
                <ControlButton
                  variant="icon"
                  tooltip="Séries précédentes"
                  disabled={current === 1}
                  onClick={() => setPage(current - 1)}
                >
                  <PreviousIcon size={iconSize.md} />
                </ControlButton>
                <ControlButton
                  variant="icon"
                  tooltip="Séries suivantes"
                  disabled={current === pages}
                  onClick={() => setPage(current + 1)}
                >
                  <NextIcon size={iconSize.md} />
                </ControlButton>
              </ControlGroup>
            </footer>
          )}
        </div>
      )}
    </section>
  );
}
