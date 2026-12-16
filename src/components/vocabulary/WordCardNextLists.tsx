// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type FormEvent } from "react";
import ControlButton from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Popover from "@/components/ui/Popover";
import TextField from "@/components/ui/TextField";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  AddIcon,
  CancelIcon,
  ConfirmIcon,
  CorrectIcon,
  DeleteIcon,
  EditIcon,
  ListIcon,
  LoadingIcon,
  iconSize,
} from "@/components/ui/icons";
import s from "./WordCardNext.module.css";

type List = { id: string; name: string; wordCount: number; containsWord: boolean };

async function request(method: string, body: unknown, fallback: string) {
  const response = await fetch("/api/vocabulary/lists", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || fallback);
  return result;
}

/**
 * The learner's own lists, from the round button beside the star: tick a list to put the word in
 * it, name a new one, rename or delete one. Same routes as the current card.
 */
export default function WordCardNextLists({ wordId, word }: { wordId: string; word: string }) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const [lists, setLists] = useState<List[]>([]);
  const [loading, setLoading] = useState(true);
  const [changing, setChanging] = useState("");
  const [renaming, setRenaming] = useState("");
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    fetch(`/api/vocabulary/lists?wordId=${encodeURIComponent(wordId)}`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Impossible de charger les listes.");
        if (live) setLists(result.lists || []);
      })
      .catch((cause) => live && setError(cause instanceof Error ? cause.message : "Impossible de charger les listes."))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [wordId]);

  const fail = (cause: unknown, fallback: string) => setError(cause instanceof Error ? cause.message : fallback);

  async function toggle(list: List) {
    const inList = !list.containsWord;
    setChanging(list.id);
    setError("");
    setLists((current) =>
      current.map((item) => (item.id === list.id ? { ...item, containsWord: inList, wordCount: Math.max(0, item.wordCount + (inList ? 1 : -1)) } : item)),
    );
    try {
      await request("PATCH", { listId: list.id, wordId, inList }, "Impossible de modifier cette liste.");
    } catch (cause) {
      setLists((current) => current.map((item) => (item.id === list.id ? list : item)));
      fail(cause, "Impossible de modifier cette liste.");
    } finally {
      setChanging("");
    }
  }
  async function create(event: FormEvent) {
    event.preventDefault();
    if (!newName.trim()) return;
    setSaving(true);
    setError("");
    try {
      const result = await request("POST", { name: newName.trim(), wordId }, "Impossible de créer cette liste.");
      setLists((current) => [result.list, ...current]);
      setNewName("");
      setCreating(false);
    } catch (cause) {
      fail(cause, "Impossible de créer cette liste.");
    } finally {
      setSaving(false);
    }
  }
  async function rename(event: FormEvent, list: List) {
    event.preventDefault();
    const next = name.trim();
    if (!next) return;
    if (next === list.name) return setRenaming("");
    setSaving(true);
    setError("");
    try {
      const result = await request("PATCH", { listId: list.id, name: next }, "Impossible de renommer cette liste.");
      setLists((current) => current.map((item) => (item.id === list.id ? { ...item, name: result.list.name } : item)));
      setRenaming("");
    } catch (cause) {
      fail(cause, "Impossible de renommer cette liste.");
    } finally {
      setSaving(false);
    }
  }
  async function remove(list: List) {
    if (
      !(await confirm({
        title: `Supprimer la liste « ${list.name} » ?`,
        message: "La liste et son classement seront supprimés. Les fiches de vocabulaire resteront dans votre collection.",
        confirmLabel: "Supprimer la liste",
        destructive: true,
      }))
    )
      return;
    setError("");
    try {
      await request("DELETE", { listId: list.id }, "Impossible de supprimer cette liste.");
      setLists((current) => current.filter((item) => item.id !== list.id));
    } catch (cause) {
      fail(cause, "Impossible de supprimer cette liste.");
    }
  }

  const inCount = lists.filter((list) => list.containsWord).length;
  return (
    <>
      <Popover
        label="Mes listes"
        className={s.listsPanel}
        trigger={(props) => (
          <ControlButton
            variant="icon"
            tooltip={inCount ? `Dans ${inCount} liste${inCount > 1 ? "s" : ""}. Gérer les listes` : "Ajouter à une liste"}
            className={`${s.dot} ${s.star}`}
            data-on={inCount > 0 || undefined}
            {...props}
          >
            <ListIcon size={iconSize.lg} />
          </ControlButton>
        )}
      >
        <div className={s.lists}>
          <div className={s.listsHead}>
            <span className={s.listsTitle}>Mes listes</span>
            <span className={s.listsWord} lang="fr">
              {word}
            </span>
          </div>
          {loading ? (
            <p className={s.loading} role="status">
              <LoadingIcon size={iconSize.sm} className="spin" />
              Chargement des listes…
            </p>
          ) : lists.length ? (
            <ul className={s.listRows}>
              {lists.map((list) => (
                <li key={list.id}>
                  {renaming === list.id ? (
                    <form className={s.listForm} onSubmit={(event) => void rename(event, list)}>
                      <TextField label="Nouveau nom de la liste" autoFocus maxLength={40} value={name} onChange={(event) => setName(event.target.value)} />
                      <ControlButton variant="icon" type="submit" tooltip="Enregistrer le nom" disabled={!name.trim() || saving}>
                        {saving ? <LoadingIcon size={iconSize.sm} className="spin" /> : <ConfirmIcon size={iconSize.sm} />}
                      </ControlButton>
                      <ControlButton variant="icon" tooltip="Annuler" onClick={() => setRenaming("")}>
                        <CancelIcon size={iconSize.sm} />
                      </ControlButton>
                    </form>
                  ) : (
                    <div className={s.listRow}>
                      <SurfaceButton className={s.listToggle} aria-pressed={list.containsWord} disabled={changing === list.id} onClick={() => void toggle(list)}>
                        <span className={s.listTick} aria-hidden="true">
                          {changing === list.id ? <LoadingIcon size={iconSize.sm} className="spin" /> : list.containsWord ? <CorrectIcon size={iconSize.sm} /> : null}
                        </span>
                        <span className={s.listName}>{list.name}</span>
                        <span className={s.listCount}>
                          {list.wordCount} mot{list.wordCount === 1 ? "" : "s"}
                        </span>
                      </SurfaceButton>
                      <ControlButton
                        variant="icon"
                        size="inline"
                        tooltip="Renommer la liste"
                        aria-label={`Renommer la liste ${list.name}`}
                        onClick={() => {
                          setRenaming(list.id);
                          setName(list.name);
                          setError("");
                        }}
                      >
                        <EditIcon size={iconSize.sm} />
                      </ControlButton>
                      <ControlButton variant="icon" size="inline" danger tooltip="Supprimer la liste" aria-label={`Supprimer la liste ${list.name}`} onClick={() => void remove(list)}>
                        <DeleteIcon size={iconSize.sm} />
                      </ControlButton>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className={s.listsEmpty}>Créez des groupes personnels pour retrouver vos mots plus facilement.</p>
          )}
          {error && (
            <p className={s.listsError} role="alert">
              {error}
            </p>
          )}
          {creating ? (
            <form className={s.listForm} onSubmit={(event) => void create(event)}>
              <TextField label="Nom de la nouvelle liste" autoFocus maxLength={40} placeholder="Nom de la liste" value={newName} onChange={(event) => setNewName(event.target.value)} />
              <ControlButton variant="icon" type="submit" tooltip="Créer la liste" disabled={!newName.trim() || saving}>
                {saving ? <LoadingIcon size={iconSize.sm} className="spin" /> : <ConfirmIcon size={iconSize.sm} />}
              </ControlButton>
              <ControlButton
                variant="icon"
                tooltip="Annuler"
                onClick={() => {
                  setCreating(false);
                  setNewName("");
                }}
              >
                <CancelIcon size={iconSize.sm} />
              </ControlButton>
            </form>
          ) : (
            <ControlButton variant="quiet" size="comfortable" icon={<AddIcon size={iconSize.md} />} onClick={() => setCreating(true)}>
              Nouvelle liste
            </ControlButton>
          )}
        </div>
      </Popover>
      {confirmDialog}
    </>
  );
}
