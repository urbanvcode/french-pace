"use client";

import { useEffect, useMemo, useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DeleteIcon, SearchIcon, iconSize } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/Progress";
import QuotedText from "@/components/ui/QuotedText";
import SurfaceButton from "@/components/ui/SurfaceButton";
import {
  deleteConversation,
  fetchConversations,
  groupByDay,
  type ConversationSummary,
} from "@/lib/tutor/client";
import s from "./TutorPage.module.css";

/** The conversations in the database. Notes and archiving come with T.3e. */
export default function HistoryPanel({
  activeId,
  version,
  onOpen,
  onDeleted,
}: {
  activeId: string | null;
  /** Changes when the list behind it has. */
  version: number;
  onOpen: (id: string) => void;
  onDeleted: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<ConversationSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const { confirm, confirmDialog } = useConfirmDialog();

  useEffect(() => {
    let live = true;
    const timer = setTimeout(
      () => {
        fetchConversations(query)
          .then((next) => {
            if (!live) return;
            setRows(next);
            setFailed(false);
          })
          .catch(() => live && setFailed(true));
      },
      query ? 200 : 0,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query, version]);

  const groups = useMemo(() => groupByDay(rows ?? []), [rows]);

  async function remove(row: ConversationSummary) {
    const yes = await confirm({
      title: "Supprimer cette conversation ?",
      message: row.title,
      destructive: true,
    });
    if (!yes || !(await deleteConversation(row.id))) return;
    setRows((now) => now?.filter((item) => item.id !== row.id) ?? now);
    onDeleted(row.id);
  }

  return (
    <div className={s.history} data-history>
      <label className={s.search}>
        <SearchIcon size={iconSize.md} className={s.mutedIcon} />
        <input
          type="search"
          aria-label="Chercher dans l’historique"
          placeholder="Chercher"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div className={s.historyList}>
        {failed ? (
          <p className={s.quiet} role="alert">
            L’historique n’a pas pu se charger.
          </p>
        ) : rows === null ? (
          <Skeleton lines={5} label="Chargement de l’historique" />
        ) : !rows.length ? (
          <p className={s.quiet} data-history-empty>
            {query.trim() ? "Rien ne correspond à cette recherche." : "Vos conversations apparaîtront ici."}
          </p>
        ) : (
          groups.map((group) => (
            <section key={group.label} className={s.historyGroup}>
              <h2 className={s.historyHeading}>{group.label}</h2>
              {group.rows.map((row) => (
                <div key={row.id} className={s.historyRow} data-active={row.id === activeId || undefined} data-history-row>
                  <SurfaceButton className={s.historyOpen} onClick={() => onOpen(row.id)}>
                    <span className={s.historyTitle}>
                      <QuotedText text={row.title} />
                    </span>
                    <span className={s.historyMeta}>
                      {row.messageCount} {row.messageCount === 1 ? "message" : "messages"}
                    </span>
                  </SurfaceButton>
                  <ControlButton
                    variant="icon"
                    tooltip="Supprimer la conversation"
                    aria-label={`Supprimer : ${row.title.replace(/[«»]/gu, "")}`}
                    className={s.historyDelete}
                    onClick={() => remove(row)}
                  >
                    <DeleteIcon size={iconSize.sm} />
                  </ControlButton>
                </div>
              ))}
            </section>
          ))
        )}
      </div>
      {confirmDialog}
    </div>
  );
}
