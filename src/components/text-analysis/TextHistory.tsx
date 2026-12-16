// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useRef, useState } from "react";
import {
  AnalyseIcon,
  CloseIcon,
  ContinueIcon,
  DeleteIcon,
  EditIcon,
  HistoryIcon,
  LoadingIcon,
  NextIcon,
  PreviousIcon,
  RefreshIcon,
  SelectAllIcon,
  SelectManyIcon,
  iconSize,
} from "@/components/ui/icons";
import type { TextHistoryItem, TextMode } from "@/lib/text-workspace";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import SearchField from "@/components/ui/SearchField";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import TickRing from "@/components/ui/TickRing";
import s from "./TextHistory.module.css";

const PER_PAGE = 20;
const statuses: Record<string, string> = {
  complete: "Terminée",
  processing: "En cours",
  paused: "À reprendre",
  failed: "À réessayer",
};
const keyOf = (item: TextHistoryItem) => `${item.mode}:${item.id}`;

/**
 * Every reading and writing, in one place (12.17): searched and paged on the server, so it stays quick
 * however many there are; each row opens or is deleted, and several can be chosen and deleted at once.
 */
export default function TextHistory({
  onClose,
  onOpen,
  onDelete,
  onDeleteMany,
  currentReading,
  currentWriting,
  revision,
}: {
  onClose: () => void;
  onOpen: (item: TextHistoryItem) => void;
  onDelete: (item: TextHistoryItem) => Promise<void>;
  /** Asks once, then deletes every chosen item. */
  onDeleteMany: (items: TextHistoryItem[]) => Promise<void>;
  currentReading?: string;
  currentWriting?: string;
  revision: number;
}) {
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
  const [selecting, setSelecting] = useState(false);
  const [chosen, setChosen] = useState<TextHistoryItem[]>([]);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));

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
        if (!response.ok) throw new Error("Historique indisponible. Réessayez dans un instant.");
        const data = await response.json();
        if (controller.signal.aborted) return;
        setItems(data.items);
        setTotal(data.total);
        if (page > Math.max(1, Math.ceil(data.total / PER_PAGE))) setPage(Math.max(1, Math.ceil(data.total / PER_PAGE)));
      } catch (issue) {
        if (!controller.signal.aborted) setError(issue instanceof Error ? issue.message : "Historique indisponible.");
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [mode, query, page, revision, retry]);

  async function run(work: () => Promise<void>) {
    setDeleting(true);
    try {
      await work();
      setRetry((value) => value + 1);
    } catch {
      setError("Suppression impossible. Réessayez.");
    } finally {
      setDeleting(false);
    }
  }

  const isChosen = (item: TextHistoryItem) => chosen.some((other) => keyOf(other) === keyOf(item));
  const toggle = (item: TextHistoryItem) =>
    setChosen((current) => (isChosen(item) ? current.filter((other) => keyOf(other) !== keyOf(item)) : [...current, item]));
  const allOnPage = items.length > 0 && items.every(isChosen);

  return (
    <Dialog
      open
      onClose={onClose}
      title="Historique des textes"
      description="Lectures et écrits, au même endroit."
      icon={<HistoryIcon size={iconSize.lg} />}
      size="wide"
      closeButton
      scrollBody
      initialFocus={search}
    >
      <div className={s.tools}>
        <SearchField
          ref={search}
          label="Rechercher dans l’historique"
          placeholder="Rechercher un texte…"
          className={s.search}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
          }}
        >
          {query && (
            <ControlButton
              variant="icon"
              tooltip="Effacer la recherche"
              onClick={() => {
                setQuery("");
                setPage(1);
                search.current?.focus();
              }}
            >
              <CloseIcon size={iconSize.sm} />
            </ControlButton>
          )}
        </SearchField>
        <ControlGroup aria-label="Gérer l’historique">
          <ControlButton
            variant="icon"
            tooltip={selecting ? "Annuler la sélection" : "Sélectionner des textes"}
            aria-pressed={selecting}
            onClick={() => {
              setSelecting(!selecting);
              setChosen([]);
            }}
          >
            {selecting ? <CloseIcon size={iconSize.md} /> : <SelectManyIcon size={iconSize.md} />}
          </ControlButton>
        </ControlGroup>
      </div>
      <Tabs
        label="Filtrer l’historique"
        size="row"
        value={mode}
        onChange={(next) => {
          setMode(next);
          setPage(1);
        }}
        items={[
          { id: "all", label: "Tous les textes" },
          { id: "reading", label: "Compréhension", icon: <AnalyseIcon size={iconSize.md} aria-hidden="true" /> },
          { id: "writing", label: "Écriture", icon: <EditIcon size={iconSize.md} aria-hidden="true" /> },
        ]}
      />
      {selecting && (
        <div className={`${s.selection} motion-unfold`}>
          <ControlButton
            variant="quiet"
            size="row"
            icon={<SelectAllIcon size={iconSize.md} />}
            disabled={!items.length}
            onClick={() =>
              setChosen((current) =>
                allOnPage
                  ? current.filter((other) => !items.some((item) => keyOf(item) === keyOf(other)))
                  : [...current, ...items.filter((item) => !isChosen(item))],
              )
            }
          >
            {allOnPage ? "Désélectionner la page" : "Sélectionner la page"}
          </ControlButton>
          <span aria-live="polite" className={s.count}>
            {chosen.length} sélectionné{chosen.length > 1 ? "s" : ""}
          </span>
          <ControlButton
            variant="icon"
            size="row"
            danger
            tooltip="Supprimer la sélection"
            disabled={!chosen.length || deleting}
            onClick={() =>
              void run(async () => {
                await onDeleteMany(chosen);
                setChosen([]);
                setSelecting(false);
              })
            }
          >
            {deleting ? <LoadingIcon size={iconSize.md} className="spin" /> : <DeleteIcon size={iconSize.md} />}
          </ControlButton>
        </div>
      )}
      <div className={s.list} aria-busy={busy}>
        {error ? (
          <div className={s.empty} role="alert">
            <p>{error}</p>
            <ControlButton size="row" icon={<RefreshIcon size={iconSize.md} />} onClick={() => setRetry(retry + 1)}>
              Réessayer
            </ControlButton>
          </div>
        ) : busy && !items.length ? (
          <div className={s.empty} role="status">
            <LoadingIcon size={iconSize.lg} className="spin" />
            <p>Chargement de vos textes…</p>
          </div>
        ) : !items.length ? (
          <div className={s.empty}>
            <HistoryIcon size={iconSize.xl} />
            <strong>{query ? "Aucun texte trouvé" : "Une page à la fois"}</strong>
            <p>{query ? "Essayez un autre mot ou un autre filtre." : "Vos analyses et vos bilans d’écriture apparaîtront ici."}</p>
          </div>
        ) : (
          items.map((item) => {
            const active = item.mode === "reading" ? item.id === currentReading : item.id === currentWriting;
            const kind = item.mode === "reading" ? "cette analyse" : "cet écrit";
            return (
              <div key={keyOf(item)} className={s.row} data-current={active || undefined} data-chosen={isChosen(item) || undefined}>
                {selecting && (
                  <TickRing
                    checked={isChosen(item)}
                    label={`Sélectionner ${item.title || "Sans titre"}`}
                    tooltip={isChosen(item) ? "Retirer de la sélection" : "Ajouter à la sélection"}
                    onToggle={() => toggle(item)}
                  />
                )}
                <SurfaceButton
                  className={s.open}
                  disabled={deleting}
                  aria-current={active ? "true" : undefined}
                  onClick={() => (selecting ? toggle(item) : onOpen(item))}
                >
                  <span className={s.mark} data-mode={item.mode}>
                    {item.mode === "reading" ? <AnalyseIcon size={iconSize.md} /> : <EditIcon size={iconSize.md} />}
                  </span>
                  <span className={s.copy}>
                    <strong>{item.title || "Sans titre"}</strong>
                    <span>
                      {item.mode === "reading" ? "Compréhension" : "Écriture libre"} ·{" "}
                      {new Date(item.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })} ·{" "}
                      {item.mode === "reading" ? statuses[item.status] || item.status : `Niveau ${item.status}`}
                    </span>
                  </span>
                  {!selecting && <ContinueIcon size={iconSize.md} className={s.go} aria-hidden="true" />}
                </SurfaceButton>
                {!selecting && (
                  <ControlButton
                    variant="icon"
                    danger
                    className={s.delete}
                    tooltip={`Supprimer ${kind}`}
                    disabled={deleting}
                    onClick={() => void run(() => onDelete(item))}
                  >
                    <DeleteIcon size={iconSize.md} />
                  </ControlButton>
                )}
              </div>
            );
          })
        )}
      </div>
      <footer className={s.footer}>
        <span>
          {total} texte{total !== 1 ? "s" : ""}
        </span>
        <ControlGroup aria-label="Pages de l’historique">
          <ControlButton variant="icon" tooltip="Page précédente" disabled={busy || page === 1} onClick={() => setPage(page - 1)}>
            <PreviousIcon size={iconSize.md} />
          </ControlButton>
          <span className={s.page}>
            {page} / {pages}
          </span>
          <ControlButton variant="icon" tooltip="Page suivante" disabled={busy || page >= pages} onClick={() => setPage(page + 1)}>
            <NextIcon size={iconSize.md} />
          </ControlButton>
        </ControlGroup>
      </footer>
    </Dialog>
  );
}
