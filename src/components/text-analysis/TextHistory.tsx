"use client";
import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  PencilLine,
  Search,
} from "lucide-react";
import { CloseIcon, DeleteIcon, HistoryIcon, LoadingIcon, RefreshIcon } from "@/components/ui/icons";
import type { TextHistoryItem, TextMode } from "@/lib/text-workspace";
import s from "./TextAnalysisWorkspace.module.css";
import ControlButton from "@/components/ui/ControlButton";

const statuses: Record<string, string> = {
  complete: "Terminée",
  processing: "En cours",
  paused: "À reprendre",
  failed: "À réessayer",
};

export default function TextHistory({
  onClose,
  onOpen,
  onDelete,
  currentReading,
  currentWriting,
  revision,
}: {
  onClose: () => void;
  onOpen: (item: TextHistoryItem) => void;
  onDelete: (item: TextHistoryItem) => Promise<void>;
  currentReading?: string;
  currentWriting?: string;
  revision: number;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"all" | TextMode>("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<TextHistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement;
    element?.showModal();
    search.current?.focus();
    return () => {
      element?.close();
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError("");
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/text-workspace/history?${new URLSearchParams({ mode, q: query, page: String(page) })}`,
          { signal: controller.signal },
        );
        if (!response.ok)
          throw new Error(
            "Historique indisponible. Réessayez dans un instant.",
          );
        const data = await response.json();
        if (controller.signal.aborted) return;
        setItems(data.items);
        setTotal(data.total);
        if (page > Math.max(1, Math.ceil(data.total / 20)))
          setPage(Math.max(1, Math.ceil(data.total / 20)));
      } catch (issue) {
        if (!controller.signal.aborted)
          setError(
            issue instanceof Error ? issue.message : "Historique indisponible.",
          );
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [mode, query, page, revision, retry]);
  return (
    <dialog
      ref={dialog}
      className={`material-dialog ${s.historyDialog}`}
      aria-label="Historique des textes"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const rect = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom
          )
            onClose();
        }
      }}
    >
      <header className={s.historyHeading}>
        <div>
          <span className={s.kicker}>Votre bibliothèque</span>
          <h2>
            <HistoryIcon size={21} /> Historique des textes
          </h2>
          <p>Lectures et écrits, au même endroit.</p>
        </div>
        <ControlButton
          variant="icon"
          tooltip="Fermer l’historique"
          className={s.icon}
          aria-label="Fermer l’historique"
          onClick={onClose}
        >
          <CloseIcon size={18} />
        </ControlButton>
      </header>
      <label className={s.historySearch}>
        <Search size={17} />
        <input
          ref={search}
          aria-label="Rechercher dans l’historique"
          placeholder="Rechercher un texte…"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
          }}
        />
        {query && (
          <ControlButton
            variant="icon"
            tooltip="Effacer la recherche"
            aria-label="Effacer la recherche"
            onClick={() => {
              setQuery("");
              setPage(1);
              search.current?.focus();
            }}
          >
            <CloseIcon size={15} />
          </ControlButton>
        )}
      </label>
      <nav className={s.historyModes} aria-label="Filtrer l’historique">
        {(
          [
            ["all", "Tous les textes"],
            ["reading", "Compréhension"],
            ["writing", "Écriture"],
          ] as const
        ).map(([value, label]) => (
          <ControlButton
            key={value}
            aria-pressed={mode === value}
            onClick={() => {
              setMode(value);
              setPage(1);
            }}
          >
            {label}
          </ControlButton>
        ))}
      </nav>
      <div className={s.historyList} aria-busy={busy}>
        {error ? (
          <div className={s.historyEmpty} role="alert">
            <p>{error}</p>
            <ControlButton onClick={() => setRetry(retry + 1)}>
              <RefreshIcon size={15} />
              Réessayer
            </ControlButton>
          </div>
        ) : busy ? (
          <div className={s.historyEmpty} role="status">
            <LoadingIcon size={22} className="spin" />
            <p>Chargement de vos textes…</p>
          </div>
        ) : !items.length ? (
          <div className={s.historyEmpty}>
            <HistoryIcon size={28} />
            <h3>{query ? "Aucun texte trouvé" : "Une page à la fois"}</h3>
            <p>
              {query
                ? "Essayez un autre mot ou un autre filtre."
                : "Vos analyses et vos bilans d’écriture apparaîtront ici."}
            </p>
          </div>
        ) : (
          items.map((item) => {
            const active =
              item.mode === "reading"
                ? item.id === currentReading
                : item.id === currentWriting;
            return (
              <div
                key={`${item.mode}:${item.id}`}
                className={`${s.historyRow} ${active ? s.currentHistory : ""}`}
              >
                <button
                  className={s.historyOpen}
                  disabled={deleting}
                  aria-current={active ? "true" : undefined}
                  onClick={() => onOpen(item)}
                >
                  <span className={s.historyGlyph}>
                    {item.mode === "reading" ? (
                      <BookOpen size={19} />
                    ) : (
                      <PencilLine size={19} />
                    )}
                  </span>
                  <span className={s.historyCopy}>
                    <strong>{item.title || "Sans titre"}</strong>
                    <span>
                      {item.mode === "reading"
                        ? "Compréhension"
                        : "Écriture libre"}
                      <i />
                      {new Date(item.date).toLocaleDateString("fr-FR", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                      <i />
                      {item.mode === "reading"
                        ? statuses[item.status] || item.status
                        : `Niveau ${item.status}`}
                    </span>
                  </span>
                  <ChevronRight size={16} />
                </button>
                <ControlButton
                  variant="icon"
                  tooltip={
                    item.mode === "reading"
                      ? "Supprimer cette analyse"
                      : "Supprimer cet écrit"
                  }
                  className={s.historyDelete}
                  aria-label={
                    item.mode === "reading"
                      ? "Supprimer cette analyse"
                      : "Supprimer cet écrit"
                  }
                  disabled={deleting}
                  onClick={async () => {
                    setDeleting(true);
                    try {
                      await onDelete(item);
                      setRetry((value) => value + 1);
                    } catch {
                      setError("Suppression impossible. Réessayez.");
                    } finally {
                      setDeleting(false);
                    }
                  }}
                >
                  <DeleteIcon size={15} />
                </ControlButton>
              </div>
            );
          })
        )}
      </div>
      <footer className={s.historyFooter}>
        <span>
          {total} texte{total !== 1 ? "s" : ""}
        </span>
        <div>
          <ControlButton
            variant="icon"
            tooltip="Page précédente"
            className={s.icon}
            aria-label="Page précédente"
            disabled={busy || page === 1}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft size={16} />
          </ControlButton>
          <span>
            {page} / {Math.max(1, Math.ceil(total / 20))}
          </span>
          <ControlButton
            variant="icon"
            tooltip="Page suivante"
            className={s.icon}
            aria-label="Page suivante"
            disabled={busy || page * 20 >= total}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight size={16} />
          </ControlButton>
        </div>
      </footer>
    </dialog>
  );
}
