"use client";
import { useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  Search,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import s from "./ActivitySupportPicker.module.css";

type Resource = {
  id: string;
  title: string;
  href: string;
  createdAt?: string;
  levels?: string[];
  words?: string[];
  wordCount?: number;
  theme?: string;
};
const searchKey = (value: string) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");
export default function ActivitySupportPicker({
  resources,
  selectedId,
  busy,
  onOpen,
}: {
  resources: Resource[];
  selectedId?: string;
  busy: boolean;
  onOpen: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const filtered = useMemo(
    () =>
      resources.filter((item) =>
        searchKey(
          [item.title, item.theme, ...(item.words || [])]
            .filter(Boolean)
            .join(" "),
        ).includes(searchKey(query.trim())),
      ),
    [resources, query],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 6));
  const current = Math.min(page, pages);
  return (
    <section
      className={s.picker}
      aria-label="Choisir le support de cette notion"
    >
      <header>
        <div>
          <span>VOS SUPPORTS ENREGISTRÉS</span>
          <h3>Choisir le support de cette notion</h3>
          <p>
            Retrouvez une série ou une leçon, puis choisissez celle à utiliser.
          </p>
        </div>
        <b>{resources.length} supports</b>
      </header>
      <label className={s.search}>
        <Search size={17} />
        <input
          type="search"
          aria-label="Rechercher un support par nom ou mot"
          placeholder="Rechercher par nom, thème ou mot…"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
          }}
        />
      </label>
      <div className={s.grid}>
        {filtered.slice((current - 1) * 6, current * 6).map((item) => (
          <button
            key={item.id}
            type="button"
            className={`${s.item} ${selectedId === item.id ? s.selected : ""}`}
            disabled={busy}
            aria-label={`Ouvrir : ${item.title}`}
            onClick={() => onOpen(item.id)}
          >
            <span className={s.icon}>
              <BookOpen size={20} />
            </span>
            <span className={s.copy}>
              <strong>{item.title}</strong>
              <span className={s.meta}>
                {item.wordCount !== undefined && (
                  <span>{item.wordCount} mots</span>
                )}
                {!!item.levels?.length && (
                  <span>{item.levels.join(" · ")}</span>
                )}
                {item.createdAt && (
                  <span>
                    {new Date(item.createdAt).toLocaleDateString("fr-FR")}
                  </span>
                )}
              </span>
              {!!item.words?.length && (
                <small>{item.words.slice(0, 5).join(" · ")}</small>
              )}
            </span>
            {selectedId === item.id ? (
              <Check size={18} className={s.check} />
            ) : (
              <ChevronRight size={18} className={s.check} />
            )}
          </button>
        ))}
      </div>
      {!filtered.length && (
        <p className={s.empty}>
          Aucun support ne correspond à cette recherche.
        </p>
      )}
      {pages > 1 && (
        <footer>
          <span>
            {(current - 1) * 6 + 1}–{Math.min(current * 6, filtered.length)} sur{" "}
            {filtered.length}
          </span>
          <div>
            <button
              type="button"
              aria-label="Supports précédents"
              disabled={current === 1}
              onClick={() => setPage(current - 1)}
            >
              <ChevronLeft size={16} />
            </button>
            <span>
              {current} / {pages}
            </span>
            <button
              type="button"
              aria-label="Supports suivants"
              disabled={current === pages}
              onClick={() => setPage(current + 1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </footer>
      )}
    </section>
  );
}
