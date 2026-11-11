"use client";
import { useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Search,
} from "lucide-react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { AddIcon, ConfirmIcon } from "@/components/ui/icons";
import TooltipButton from "@/components/ui/TooltipButton";
import s from "./ActivityVocabularySeries.module.css";

type Series = {
  id: string;
  title: string;
  words?: string[];
  wordCount?: number;
  levels?: string[];
};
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
    key([item.title, ...(item.words || [])].join(" ")).includes(
      key(query.trim()),
    ),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 5));
  const current = Math.min(page, pages);
  return (
    <section className={s.series} aria-label="Série de vocabulaire">
      <header className={s.header}>
        <BookOpen size={18} className={s.mark} />
        <div className={s.heading}>
          <strong>
            Série de vocabulaire <small>{series.length}</small>
          </strong>
          <span>{context}</span>
        </div>
        <TooltipButton
          className={s.icon}
          tooltip="Créer une autre série"
          aria-label="Créer une autre série"
          disabled={busy}
          onClick={onCreate}
        >
          <AddIcon size={18} />
        </TooltipButton>
        {!!series.length && (
          <TooltipButton
            className={s.icon}
            tooltip={expanded ? "Réduire les séries" : "Afficher les séries"}
            aria-label={expanded ? "Réduire les séries" : "Afficher les séries"}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
          </TooltipButton>
        )}
      </header>
      {expanded && !!series.length && (
        <div className={s.body}>
          {series.length > 5 && (
            <label className={s.search}>
              <Search size={15} />
              <input
                type="search"
                aria-label="Rechercher une série de cette activité"
                placeholder="Rechercher une série…"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
              />
            </label>
          )}
          <ul className={s.list}>
            {filtered.slice((current - 1) * 5, current * 5).map((item) => (
              <li key={item.id}>
                <SurfaceButton
                  type="button"
                  disabled={busy}
                  className={s.row}
                  onClick={() => onOpen(item.id)}
                  aria-label={`Ouvrir : ${item.title}`}
                >
                  <span className={s.copy}>
                    <strong>{item.title}</strong>
                    <small>
                      {item.wordCount} mots
                      {item.levels?.length
                        ? ` · ${item.levels.join(" · ")}`
                        : ""}
                    </small>
                  </span>
                  {selectedId === item.id && (
                    <ConfirmIcon size={15} className={s.mark} />
                  )}
                  <BookOpen size={16} className={s.mark} />
                </SurfaceButton>
              </li>
            ))}
          </ul>
          {!filtered.length && (
            <p className={s.empty}>Aucune série correspondante.</p>
          )}
          {pages > 1 && (
            <footer className={s.footer}>
              <small>
                {(current - 1) * 5 + 1}–{Math.min(current * 5, filtered.length)}{" "}
                sur {filtered.length}
              </small>
              <TooltipButton
                className={s.icon}
                tooltip="Séries précédentes"
                aria-label="Séries précédentes"
                disabled={current === 1}
                onClick={() => setPage(current - 1)}
              >
                <ChevronLeft size={16} />
              </TooltipButton>
              <TooltipButton
                className={s.icon}
                tooltip="Séries suivantes"
                aria-label="Séries suivantes"
                disabled={current === pages}
                onClick={() => setPage(current + 1)}
              >
                <ChevronRight size={16} />
              </TooltipButton>
            </footer>
          )}
        </div>
      )}
    </section>
  );
}
