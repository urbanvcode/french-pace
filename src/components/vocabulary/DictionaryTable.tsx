// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ArrowDownUp, ArrowDown, ArrowUp, Star, Bookmark, FolderPlus, FolderMinus, Gauge, Feather, Dumbbell } from "lucide-react";
import { CloseIcon, DeleteIcon, learningStatusIcons } from "@/components/ui/icons";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import DictionaryActionMenu from "./DictionaryActionMenu";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { post, ErrorMessage } from "@/components/ui";
import WordCard, { type CollectionWord } from "./WordCard";
import type { VocabularySortColumn } from "@/lib/vocabulary-table";
import s from "./DictionaryCollection.module.css";

export type DictionaryRow = CollectionWord & { createdAt: string };
const statuses = {
  to_learn: { label: "À apprendre", icon: learningStatusIcons.to_learn },
  learning: { label: "En cours", icon: learningStatusIcons.learning },
  mastered: { label: "Acquis", icon: learningStatusIcons.mastered },
  review: { label: "À réviser", icon: learningStatusIcons.review },
};
const columns: { key: VocabularySortColumn; label: string }[] = [
  { key: "french", label: "Mot" }, { key: "english", label: "Sens anglais" },
  { key: "partOfSpeech", label: "Catégorie" }, { key: "cefrLevel", label: "Niveau" },
  { key: "status", label: "Progression" }, { key: "createdAt", label: "Ajouté le" },
  { key: "favorite", label: "Favori" },
];
export default function DictionaryTable({ rows, matchingIds, sortBy, direction, selectionScope, lists, activeListId }: {
  rows: DictionaryRow[]; matchingIds: string[]; sortBy: VocabularySortColumn;
  direction: "asc" | "desc"; selectionScope: string; lists: { id: string; name: string }[];
  activeListId?: string;
}) {
  const router = useRouter(), { confirm, confirmDialog } = useConfirmDialog();
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [message, setMessage] = useState("");
  const selectAll = useRef<HTMLInputElement>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  const allPage = rows.length > 0 && rows.every((row) => selected.has(row.id));
  useEffect(() => { setSelected(new Set()); setError(""); setMessage(""); }, [selectionScope]);
  useEffect(() => { if (selectAll.current) selectAll.current.indeterminate = !allPage && rows.some((row) => selected.has(row.id)); }, [selected, rows, allPage]);
  useEffect(() => { if (scrollArea.current) scrollArea.current.scrollTop = 0; }, [sortBy, direction, rows[0]?.id]);
  function toggle(id: string) { setSelected((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; }); }
  function sort(column: VocabularySortColumn) {
    const params = new URLSearchParams(window.location.search);
    params.set("sortBy", column); params.set("dir", column === sortBy && direction === "asc" ? "desc" : "asc");
    params.set("layout", "table"); params.delete("page"); params.delete("open");
    startTransition(() => router.push(`/vocabulary?${params}`, { scroll: false }));
  }
  async function apply(action: Record<string, unknown>, ids = [...selected], clearSelection = true) {
    if (!ids.length || busy) return;
    if (action.action === "remove" && !(await confirm({
      title: "Retirer les fiches sélectionnées ?",
      message: `${ids.length} fiche${ids.length > 1 ? "s seront retirées" : " sera retirée"} de votre collection. Le contenu et l’historique de révision sont conservés.`,
      confirmLabel: "Retirer de ma collection", destructive: true,
    }))) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await post<{ count: number }>("/api/vocabulary/bulk", { ...action, ids });
      setMessage(`${result.count} fiche${result.count > 1 ? "s mises" : " mise"} à jour.`);
      if (clearSelection) setSelected(new Set());
      const params = new URLSearchParams(window.location.search);
      if (params.has("page") && (action.action === "remove" || (action.action === "list" && action.inList === false) ||
          (action.action === "status" && params.has("status")) || (action.action === "difficulty" && params.has("diff")))) {
        params.delete("page");
        router.replace(`/vocabulary?${params}`, { scroll: false });
      } else router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Action indisponible."); }
    finally { setBusy(false); }
  }
  const activeWord = rows.find((row) => row.id === openId);
  return <section className={s.tableSection} aria-label="Liste des fiches">
    {!!selected.size && <div className={s.bulkBar} aria-label="Actions sur les fiches sélectionnées">
      <strong>{selected.size} sélectionnée{selected.size > 1 ? "s" : ""}</strong>
      {selected.size < matchingIds.length && <SurfaceButton className={s.textAction} disabled={busy} onClick={() => setSelected(new Set(matchingIds))}>Tous les résultats ({matchingIds.length})</SurfaceButton>}
      <TooltipButton tooltip="Ajouter aux favoris" aria-label="Ajouter la sélection aux favoris" className={s.iconButton} disabled={busy} onClick={() => void apply({ action: "favorite", favorite: true })}><Star size={16} /></TooltipButton>
      <TooltipButton tooltip="Retirer des favoris" aria-label="Retirer la sélection des favoris" className={s.iconButton} disabled={busy} onClick={() => void apply({ action: "favorite", favorite: false })}><Star size={16} /><CloseIcon size={10} className={s.smallOverlay} /></TooltipButton>
      <DictionaryActionMenu label="Progression" icon={<Bookmark size={14} />} disabled={busy} onChoose={(status) => void apply({ action: "status", status })}
        options={Object.entries(statuses).map(([value, item]) => { const Icon = item.icon; return { value, label: item.label, icon: <Icon size={14} /> }; })} />
      <DictionaryActionMenu label="Difficulté" icon={<Gauge size={14} />} disabled={busy} onChoose={(difficulty) => void apply({ action: "difficulty", difficulty })}
        options={[{ value: "easy", label: "Facile", icon: <Feather size={14} /> }, { value: "medium", label: "Moyenne", icon: <Gauge size={14} /> }, { value: "hard", label: "Difficile", icon: <Dumbbell size={14} /> }]} />
      {!!lists.length && <DictionaryActionMenu label="Ajouter à une liste" icon={<FolderPlus size={14} />} disabled={busy}
        options={lists.map((list) => ({ value: list.id, label: list.name }))} onChoose={(listId) => void apply({ action: "list", listId, inList: true })} />}
      {activeListId && <TooltipButton tooltip="Retirer de cette liste" aria-label="Retirer la sélection de cette liste" className={s.iconButton} disabled={busy} onClick={() => void apply({ action: "list", listId: activeListId, inList: false })}><FolderMinus size={17} /></TooltipButton>}
      <TooltipButton tooltip="Retirer de ma collection" aria-label="Retirer la sélection de ma collection" className={`${s.iconButton} ${s.danger}`} disabled={busy} onClick={() => void apply({ action: "remove" })}><DeleteIcon size={16} /></TooltipButton>
      <TooltipButton tooltip="Effacer la sélection" aria-label="Effacer la sélection" className={s.iconButton} onClick={() => setSelected(new Set())}><CloseIcon size={16} /></TooltipButton>
    </div>}
    <ErrorMessage message={error} />
    {message && <p className={s.feedback} role="status">{message}</p>}
    <div ref={scrollArea} className={s.tableScroll} tabIndex={0} role="region" aria-label="Tableau des fiches défilant" aria-busy={pending || busy}>
      <table className={s.table}>
        <thead><tr>
          <th className={s.checkCell}><input ref={selectAll} type="checkbox" aria-label="Sélectionner les fiches de cette page" checked={allPage} disabled={busy} onChange={() => setSelected((current) => {
            const next = new Set(current); rows.forEach((row) => { if (allPage) next.delete(row.id); else next.add(row.id); }); return next;
          })} /></th>
          {columns.map((column) => <th key={column.key} aria-sort={column.key === sortBy ? direction === "asc" ? "ascending" : "descending" : "none"}>
            <SurfaceButton disabled={pending || busy} onClick={() => sort(column.key)} aria-label={`Trier par ${column.label}`}>
              {column.label}{column.key === sortBy ? direction === "asc" ? <ArrowUp size={13} /> : <ArrowDown size={13} /> : <ArrowDownUp size={13} />}
            </SurfaceButton>
          </th>)}
        </tr></thead>
        <tbody>{rows.map((row) => {
          const status = statuses[(row.status === "new" || !row.status ? "to_learn" : row.status) as keyof typeof statuses] || statuses.to_learn;
          const StatusIcon = status.icon;
          return <tr key={row.id} className={selected.has(row.id) ? s.selectedRow : ""}>
            <td className={s.checkCell}><input type="checkbox" aria-label={`Sélectionner ${row.french}`} checked={selected.has(row.id)} disabled={busy} onChange={() => toggle(row.id)} /></td>
            <td><TooltipButton className={s.wordLink} tooltip={row.french} onClick={() => setOpenId(row.id)}>{row.french}</TooltipButton></td>
            <td className={s.meaning}><span>{row.english}</span></td>
            <td><span className={s.category}>{row.partOfSpeech || "—"}</span></td>
            <td><span className={s.level}>{row.cefrLevel}</span></td>
            <td><span className={s.status} data-status={row.status}><StatusIcon size={13} />{status.label}</span></td>
            <td className={s.date}>{new Date(row.createdAt).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" })}</td>
            <td><TooltipButton className={`${s.iconButton} ${row.favorite ? s.favorite : ""}`} tooltip={row.favorite ? "Retirer des favoris" : "Ajouter aux favoris"} aria-label={`${row.favorite ? "Retirer" : "Ajouter"} ${row.french} ${row.favorite ? "des" : "aux"} favoris`} disabled={busy} onClick={() => void apply({ action: "favorite", favorite: !row.favorite }, [row.id], false)}><Star size={15} fill={row.favorite ? "currentColor" : "none"} /></TooltipButton></td>
          </tr>;
        })}</tbody>
      </table>
    </div>
    <p className={s.tableHint}>Cliquez sur un mot pour ouvrir sa fiche. La case d’en-tête sélectionne cette page.</p>
    {activeWord && createPortal(<WordCard key={activeWord.id} word={activeWord} modalOnly initialOpen onClose={() => setOpenId(null)} />, document.body)}
    {confirmDialog}
  </section>;
}
