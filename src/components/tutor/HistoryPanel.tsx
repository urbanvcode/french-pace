// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useState } from "react";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import ControlButton from "@/components/ui/ControlButton";
import { ArchiveIcon, DeleteIcon, EditIcon, NoteIcon, SearchIcon, TutorNavIcon, UnarchiveIcon, iconSize } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/Progress";
import QuotedText from "@/components/ui/QuotedText";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import {
  archiveConversation,
  renameConversation,
  deleteConversation,
  deleteNote,
  fetchConversations,
  fetchNotes,
  groupByDay,
  type ConversationSummary,
  type TutorNoteRow,
} from "@/lib/tutor/client";
import RenameField from "./RenameField";
import s from "./TutorPage.module.css";

const noteDate = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });

/** The conversations in the database and the notes kept from them. */
export default function HistoryPanel({
  activeId,
  version,
  onOpen,
  onDeleted,
  onRenamed,
}: {
  activeId: string | null;
  /** Changes when the list behind it has. */
  version: number;
  onOpen: (id: string) => void;
  onDeleted: (id: string) => void;
  /** A row renamed here: the open conversation's header follows. */
  onRenamed?: (id: string, title: string) => void;
}) {
  const [tab, setTab] = useState<"talks" | "notes">("talks");
  const [query, setQuery] = useState("");
  const [archived, setArchived] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [rows, setRows] = useState<ConversationSummary[] | null>(null);
  const [notes, setNotes] = useState<TutorNoteRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const { confirm, confirmDialog } = useConfirmDialog();

  useEffect(() => {
    let live = true;
    setFailed(false);
    const timer = setTimeout(
      () => {
        const load =
          tab === "talks"
            ? fetchConversations(query, archived).then((next) => live && setRows(next))
            : fetchNotes().then((next) => live && setNotes(next));
        load.catch(() => live && setFailed(true));
      },
      query ? 200 : 0,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [tab, query, archived, version]);

  const groups = useMemo(() => groupByDay(rows ?? []), [rows]);
  const shownNotes = useMemo(() => {
    const wanted = query.trim().toLocaleLowerCase("fr");
    return (notes ?? []).filter((note) => note.text.toLocaleLowerCase("fr").includes(wanted));
  }, [notes, query]);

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

  async function archive(row: ConversationSummary) {
    if (await archiveConversation(row.id, !archived))
      setRows((now) => now?.filter((item) => item.id !== row.id) ?? now);
  }

  async function removeNote(note: TutorNoteRow) {
    const yes = await confirm({ title: "Supprimer cette note ?", message: note.text, destructive: true });
    if (!yes || !(await deleteNote(note.id))) return;
    setNotes((now) => now?.filter((item) => item.id !== note.id) ?? now);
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
      <div className={s.historyFilters}>
      <Tabs
        size="row"
        label="Historique"
        value={tab}
        onChange={setTab}
        items={[
          { id: "talks", label: "Conversations", icon: <TutorNavIcon size={iconSize.sm} /> },
          { id: "notes", label: "Notes", icon: <NoteIcon size={iconSize.sm} /> },
        ]}
      />
        {tab === "talks" && (
          <ControlButton variant="icon" size="row" tooltip={archived ? "Revenir aux conversations" : "Voir les archives"} aria-label="Archivées" aria-pressed={archived} onClick={() => setArchived((now) => !now)} data-archived-filter>
            <ArchiveIcon size={iconSize.md} />
          </ControlButton>
        )}
      </div>
      <div className={s.historyList}>
        {failed ? (
          <p className={s.quiet} role="alert">
            L’historique n’a pas pu se charger.
          </p>
        ) : tab === "notes" ? (
          notes === null ? (
            <Skeleton lines={3} label="Chargement des notes" />
          ) : !shownNotes.length ? (
            <p className={s.quiet} data-notes-empty>
              {query.trim() ? "Aucune note ne correspond." : "Les notes gardées depuis le tuteur apparaîtront ici."}
            </p>
          ) : (
            <ul className={s.noteList} data-notes>
              {shownNotes.map((note) => (
                <li key={note.id} className={s.noteRow} data-note-row>
                  <NoteIcon size={iconSize.sm} className={s.mutedIcon} />
                  <div className={s.noteText}>
                    <span>
                      <QuotedText text={note.text} />
                    </span>
                    <span className={s.historyMeta}>
                      {noteDate(note.createdAt)}
                      {note.conversationTitle ? " · " : ""}
                      {note.conversationId && note.conversationTitle ? (
                        <SurfaceButton className={s.noteSource} onClick={() => onOpen(note.conversationId!)}>
                          <QuotedText text={note.conversationTitle} />
                        </SurfaceButton>
                      ) : null}
                    </span>
                  </div>
                  <ControlButton
                    variant="icon"
                    tooltip="Supprimer la note"
                    aria-label={`Supprimer la note : ${note.text.replace(/[«»]/gu, "").slice(0, 50)}`}
                    className={s.noteDelete}
                    onClick={() => removeNote(note)}
                  >
                    <DeleteIcon size={iconSize.sm} />
                  </ControlButton>
                </li>
              ))}
            </ul>
          )
        ) : rows === null ? (
          <Skeleton lines={5} label="Chargement de l’historique" />
        ) : !rows.length ? (
          <p className={s.quiet} data-history-empty>
            {query.trim()
              ? "Rien ne correspond à cette recherche."
              : archived
                ? "Aucune conversation archivée."
                : "Vos conversations apparaîtront ici."}
          </p>
        ) : (
          groups.map((group) => (
            <section key={group.label} className={s.historyGroup}>
              <h2 className={s.historyHeading}>{group.label}</h2>
              {group.rows.map((row) => (
                <div key={row.id} className={s.historyRow} data-active={row.id === activeId || undefined} data-history-row>
                  {renamingId === row.id ? (
                    <RenameField
                      title={row.title}
                      onSave={async (next) => {
                        const done = await renameConversation(row.id, next);
                        if (done) {
                          setRows((now) => now?.map((item) => (item.id === row.id ? { ...item, title: next } : item)) ?? now);
                          onRenamed?.(row.id, next);
                        }
                        return done;
                      }}
                      onClose={() => setRenamingId(null)}
                    />
                  ) : (
                  <>
                  <SurfaceButton className={s.historyOpen} onClick={() => onOpen(row.id)}>
                    <span className={s.historyTitle}>
                      <QuotedText text={row.title} />
                    </span>
                    <span className={s.historyMeta}>
                      {noteDate(row.updatedAt)} · {row.messageCount} {row.messageCount === 1 ? "message" : "messages"}
                    </span>
                  </SurfaceButton>
                  <span className={s.historyTools}>
                    <ControlButton
                      variant="icon"
                      tooltip="Renommer la conversation"
                      aria-label={`Renommer : ${row.title.replace(/[«»]/gu, "")}`}
                      className={s.historyTool}
                      data-history-rename
                      onClick={() => setRenamingId(row.id)}
                    >
                      <EditIcon size={iconSize.sm} />
                    </ControlButton>
                    <ControlButton
                      variant="icon"
                      tooltip={archived ? "Sortir des archives" : "Archiver la conversation"}
                      aria-label={`${archived ? "Sortir des archives" : "Archiver"} : ${row.title.replace(/[«»]/gu, "")}`}
                      className={s.historyTool}
                      onClick={() => archive(row)}
                    >
                      {archived ? <UnarchiveIcon size={iconSize.sm} /> : <ArchiveIcon size={iconSize.sm} />}
                    </ControlButton>
                    <ControlButton
                      variant="icon"
                      tooltip="Supprimer la conversation"
                      aria-label={`Supprimer : ${row.title.replace(/[«»]/gu, "")}`}
                      className={s.historyTool}
                      onClick={() => remove(row)}
                    >
                      <DeleteIcon size={iconSize.sm} />
                    </ControlButton>
                  </span>
                  </>
                  )}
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
