// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";


import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import type { LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";
import Badge from "@/components/ui/Badge";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import FilterGroup from "@/components/ui/FilterGroup";
import SearchField from "@/components/ui/SearchField";
import { RowMark } from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import TextField from "@/components/ui/TextField";
import t from "@/components/ui/Type.module.css";
import {
  AddIcon,
  CancelIcon,
  ClearChoiceIcon,
  CloseIcon,
  ConfirmIcon,
  DateIcon,
  DeleteIcon,
  EditIcon,
  FavoriteIcon,
  GridViewIcon,
  LevelIcon,
  ListIcon,
  NewestIcon,
  NotFavoriteIcon,
  OldestIcon,
  RestartIcon,
  ReverseAlphabeticalIcon,
  SearchIcon,
  SelectedIcon,
  SortIcon,
  WordIcon,
  WordKindIcon,
  iconSize,
  partOfSpeechIcons,
} from "@/components/ui/icons";
import { ErrorMessage } from "@/components/ui";
import c from "./CustomVocabularyLists.module.css";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import WordCard from "./WordCard";
import CardUpdates from "./CardUpdates";
import { wordDetailsSchema } from "@/lib/vocabulary";

type LibraryView = "cards" | "list";
type CustomList = {
  id: string;
  name: string;
  createdAt: string;
  wordCount: number;
};
type DictionaryWord = {
  id: string;
  french: string;
  english: string;
  definitionFrench: string | null;
  partOfSpeech: string | null;
  cefrLevel: string;
  favorite: boolean;
  grammarFrench: string | null;
  notes: string | null;
  contextSentence: string | null;
  status: string | null;
  difficulty: string | null;
  repetitions: number;
  learnedAt: string | null;
  detailsJson: string | null;
};
type WordListDetail = CustomList & { words: DictionaryWord[] };

async function responseJson(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(body.error || "Impossible de charger vos listes.");
  return body;
}

function frenchDate(value: string) {
  return new Date(value).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function CustomVocabularyLists({
  view,
  onViewChange,
  onCountChange,
}: {
  view: LibraryView;
  onViewChange: (view: LibraryView) => void;
  onCountChange: (count: number) => void;
}) {
  const { confirm, confirmDialog } = useConfirmDialog();
  const [lists, setLists] = useState<CustomList[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedListId, setSelectedListId] = useState("");
  const [detailMode, setDetailMode] = useState<"view" | "edit">("view");
  const [detail, setDetail] = useState<WordListDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [wordSearch, setWordSearch] = useState("");
  const [selectedWordIds, setSelectedWordIds] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [dictionarySearch, setDictionarySearch] = useState("");
  const [dictionaryFilters, setDictionaryFilters] = useState({
    level: "",
    pos: "",
    favorite: "",
    sort: "az",
  });
  const [dictionaryWords, setDictionaryWords] = useState<DictionaryWord[]>([]);
  const [dictionaryLoading, setDictionaryLoading] = useState(false);
  const [selectedDictionaryIds, setSelectedDictionaryIds] = useState<string[]>(
    [],
  );
  const [savingWords, setSavingWords] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [error, setError] = useState("");

  function closeList() {
    setSelectedListId("");
    setWordSearch("");
    setSelectedWordIds([]);
    setPickerOpen(false);
    setDetailMode("view");
    setRenameOpen(false);
  }

  const loadLists = useCallback(async () => {
    setLoading(true);
    try {
      const body = await responseJson(
        await fetch("/api/vocabulary/lists", { cache: "no-store" }),
      );
      const nextLists = (body.lists || []) as CustomList[];
      setLists(nextLists);
      onCountChange(nextLists.length);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de charger vos listes.",
      );
    } finally {
      setLoading(false);
    }
  }, [onCountChange]);

  useEffect(() => {
    void loadLists();
  }, [loadLists]);

  const loadDetail = useCallback(async (listId: string) => {
    setDetailLoading(true);
    setError("");
    try {
      const body = await responseJson(
        await fetch(
          `/api/vocabulary/lists?listId=${encodeURIComponent(listId)}`,
          {
            cache: "no-store",
          },
        ),
      );
      setDetail({ ...body.list, words: body.words || [] });
      setSelectedWordIds([]);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible d’ouvrir cette liste.",
      );
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedListId) void loadDetail(selectedListId);
    else setDetail(null);
  }, [loadDetail, selectedListId]);

  useEffect(() => {
    if (!selectedListId) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        event.target instanceof Element &&
        event.target.closest(".custom-word-picker, .lexical-modal")
      )
        return;
      if (event.key === "Escape") closeList();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [selectedListId]);

  useEffect(() => {
    if (!pickerOpen || !selectedListId) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setDictionaryLoading(true);
      try {
        const query = new URLSearchParams({
          dictionary: "1",
          listId: selectedListId,
          q: dictionarySearch.trim(),
          ...dictionaryFilters,
        });
        const body = await responseJson(
          await fetch(`/api/vocabulary/lists?${query}`, { cache: "no-store" }),
        );
        if (!cancelled) setDictionaryWords(body.words || []);
      } catch (cause) {
        if (!cancelled)
          setError(
            cause instanceof Error
              ? cause.message
              : "Impossible de rechercher dans le dictionnaire.",
          );
      } finally {
        if (!cancelled) setDictionaryLoading(false);
      }
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [dictionaryFilters, dictionarySearch, pickerOpen, selectedListId]);

  const visibleLists = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("fr");
    return lists.filter((item) =>
      item.name.toLocaleLowerCase("fr").includes(query),
    );
  }, [lists, search]);
  const visibleWords = useMemo(() => {
    const query = wordSearch.trim().toLocaleLowerCase("fr");
    return (detail?.words || []).filter((word) =>
      [word.french, word.english, word.definitionFrench || ""]
        .join(" ")
        .toLocaleLowerCase("fr")
        .includes(query),
    );
  }, [detail?.words, wordSearch]);

  async function createList(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newName.trim();
    if (!name) return;
    setCreating(true);
    setError("");
    try {
      const body = await responseJson(
        await fetch("/api/vocabulary/lists", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }),
        }),
      );
      const created = body.list as CustomList;
      setLists((current) => [created, ...current]);
      onCountChange(lists.length + 1);
      setNewName("");
      setShowCreate(false);
      setDetailMode("view");
      setSelectedListId(created.id);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de créer la liste.",
      );
    } finally {
      setCreating(false);
    }
  }

  async function deleteList(list: CustomList) {
    if (
      !(await confirm({
        title: `Supprimer « ${list.name} » ?`,
        message:
          "Les mots resteront dans votre dictionnaire. Seule cette liste et son classement seront supprimés.",
        confirmLabel: "Supprimer la liste",
        destructive: true,
      }))
    )
      return;
    setError("");
    try {
      await responseJson(
        await fetch("/api/vocabulary/lists", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ listId: list.id }),
        }),
      );
      const next = lists.filter((item) => item.id !== list.id);
      setLists(next);
      onCountChange(next.length);
      if (selectedListId === list.id) {
        setSelectedListId("");
        setDetail(null);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de supprimer la liste.",
      );
    }
  }

  async function renameList(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    const name = renameValue.trim();
    if (!name || name === detail.name) {
      setRenameOpen(false);
      return;
    }
    setRenaming(true);
    setError("");
    try {
      const body = await responseJson(
        await fetch("/api/vocabulary/lists", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ listId: detail.id, name }),
        }),
      );
      const renamed = body.list as CustomList;
      setDetail((current) =>
        current ? { ...current, name: renamed.name } : current,
      );
      setLists((current) =>
        current.map((item) =>
          item.id === renamed.id ? { ...item, name: renamed.name } : item,
        ),
      );
      setRenameOpen(false);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de renommer la liste.",
      );
    } finally {
      setRenaming(false);
    }
  }

  function toggleWordSelection(wordId: string) {
    setSelectedWordIds((current) =>
      current.includes(wordId)
        ? current.filter((id) => id !== wordId)
        : [...current, wordId],
    );
  }

  async function changeMembership(wordIds: string[], inList: boolean) {
    if (!detail || !wordIds.length) return;
    setSavingWords(true);
    setError("");
    try {
      await responseJson(
        await fetch("/api/vocabulary/lists", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ listId: detail.id, wordIds, inList }),
        }),
      );
      setSelectedWordIds([]);
      setSelectedDictionaryIds([]);
      if (pickerOpen) {
        setDictionarySearch("");
        setPickerOpen(false);
      }
      await Promise.all([loadDetail(detail.id), loadLists()]);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de modifier les mots de la liste.",
      );
    } finally {
      setSavingWords(false);
    }
  }

  const selectedVisibleWords = visibleWords.filter((word) =>
    selectedWordIds.includes(word.id),
  );

  const removable = selectedWordIds.filter((id) => detail?.words.some((word) => word.id === id));
  const circle = (on: boolean) =>
    on ? <SelectedIcon size={iconSize.md} aria-hidden="true" className={c.tick} /> : <span className={c.circle} aria-hidden="true" />;
  const mark = (Icon: LucideIcon) => <Icon size={iconSize.sm} aria-hidden="true" />;

  return formatQuotedNodes((
    <div className={c.root} aria-label="Listes personnelles">
      <div className={c.toolbar}>
        <SearchField label="Rechercher une liste" placeholder="Rechercher une liste…" value={search} onChange={(event) => setSearch(event.target.value)} className={c.search} />
        <Tabs<"cards" | "list">
          label="Présentation des listes"
          size="row"
          value={view}
          onChange={onViewChange}
          items={[
            { id: "cards", label: "Cartes", tooltip: "Affichage en cartes", icon: <GridViewIcon size={iconSize.md} aria-hidden="true" /> },
            { id: "list", label: "Liste", tooltip: "Affichage en liste", icon: <ListIcon size={iconSize.md} aria-hidden="true" /> },
          ]}
        />
        <ControlButton variant="secondary" size="row" icon={<AddIcon size={iconSize.md} />} aria-expanded={showCreate} onClick={() => setShowCreate((current) => !current)}>
          Nouvelle liste
        </ControlButton>
      </div>
      {showCreate && (
        <form className={`${c.create} motion-unfold`} onSubmit={(event) => void createList(event)}>
          <TextField id="custom-list-name" label="Nom de votre liste" maxLength={40} autoFocus value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Ex. Expressions à retenir" className={c.createField} />
          <ControlButton type="submit" variant="primary" size="row" icon={<AddIcon size={iconSize.md} />} disabled={!newName.trim() || creating}>
            {creating ? "Création…" : "Créer la liste"}
          </ControlButton>
          <ControlButton
            variant="icon"
            size="row"
            tooltip="Annuler"
            onClick={() => {
              setShowCreate(false);
              setNewName("");
            }}
          >
            <CloseIcon size={iconSize.md} />
          </ControlButton>
        </form>
      )}
      {error && !selectedListId && <ErrorMessage message={error} />}
      {loading ? (
        <p className={`${t.meta} ${c.muted}`} role="status">Chargement de vos listes…</p>
      ) : !lists.length ? (
        <Surface as="div" material="panel" padding="none" className={c.empty}>
          <RowMark icon={ListIcon} tone="vocabulary" size="lg" />
          <span className={t.label}>Vos listes personnelles commencent ici</span>
          <span className={`${t.meta} ${c.muted}`}>Créez une liste pour regrouper les mots que vous voulez retrouver ensemble.</span>
        </Surface>
      ) : !visibleLists.length ? (
        <Surface as="div" material="panel" padding="none" className={c.empty}>
          <RowMark icon={SearchIcon} tone="vocabulary" size="lg" />
          <span className={t.label}>Aucune liste trouvée</span>
          <span className={`${t.meta} ${c.muted}`}>Essayez un autre nom pour rechercher dans vos listes.</span>
        </Surface>
      ) : (
        <div className={view === "list" ? c.list : c.cards}>
          {visibleLists.map((item, index) => (
            <div key={item.id} className="motion-enter motion-release" style={{ "--motion-order": Math.min(index, 10) } as CSSProperties}>
              <Surface as="article" material="panel" padding="none" className={`${c.item} motion-lift`} data-custom-list>
                <SurfaceButton
                  className={c.open}
                  onClick={() => {
                    setDetailMode("view");
                    setRenameOpen(false);
                    setSelectedListId(item.id);
                  }}
                >
                  <RowMark icon={ListIcon} tone="vocabulary" />
                  <span className={c.text}>
                    <span className={c.name}>{item.name}</span>
                    <span className={`${t.meta} ${c.meta}`}>
                      <span>{mark(DateIcon)} {frenchDate(item.createdAt)}</span>
                      <span>{mark(WordIcon)} {item.wordCount} mot{item.wordCount === 1 ? "" : "s"}</span>
                    </span>
                  </span>
                </SurfaceButton>
                <ControlGroup className={c.actions} aria-label={`Actions pour ${item.name}`}>
                  <CardUpdates count={item.wordCount} listId={item.id} iconOnly grouped onComplete={() => { if (selectedListId === item.id) void loadDetail(item.id); }} />
                  <ControlButton variant="icon" danger tooltip="Supprimer cette liste" aria-label={`Supprimer la liste ${item.name}`} onClick={() => void deleteList(item)}>
                    <DeleteIcon size={iconSize.md} />
                  </ControlButton>
                </ControlGroup>
              </Surface>
            </div>
          ))}
        </div>
      )}

      <Dialog
        open={!!selectedListId}
        onClose={closeList}
        size="large"
        closeButton
        scrollBody
        className={c.dialog}
        icon={<RowMark icon={ListIcon} tone="vocabulary" size="lg" />}
        title={
          detail ? (
            renameOpen ? (
              "Renommer la liste"
            ) : (
              <span className={c.titleRow}>
                <span id="custom-list-dialog-title">{detail.name}</span>
                <ControlButton
                  variant="icon"
                  size="inline"
                  tooltip="Renommer la liste"
                  onClick={() => {
                    setRenameValue(detail.name);
                    setRenameOpen(true);
                    setError("");
                  }}
                >
                  <EditIcon size={iconSize.sm} />
                </ControlButton>
              </span>
            )
          ) : (
            "Liste personnelle"
          )
        }
        description={detail ? `Créée le ${frenchDate(detail.createdAt)} · ${detail.wordCount} mot${detail.wordCount === 1 ? "" : "s"}` : undefined}
      >
        {detailLoading && !detail ? (
          <p className={`${t.meta} ${c.muted}`} role="status">Ouverture de la liste…</p>
        ) : detail ? (
          <div className={c.detail} data-mode={detailMode}>
            {renameOpen && (
              <form className={c.rename} onSubmit={(event) => void renameList(event)}>
                  <TextField label="Nouveau nom de la liste" autoFocus maxLength={40} value={renameValue} onChange={(event) => setRenameValue(event.target.value)} className={c.renameField} />
                  <ControlButton type="submit" variant="icon" size="row" tooltip="Enregistrer le nom" disabled={!renameValue.trim() || renaming}>
                    <ConfirmIcon size={iconSize.md} />
                  </ControlButton>
                  <ControlButton variant="icon" size="row" tooltip="Annuler le renommage" onClick={() => setRenameOpen(false)}>
                    <CancelIcon size={iconSize.md} />
                  </ControlButton>
                </form>
            )}
            <div className={c.detailBar}>
              <SearchField label="Rechercher dans cette liste" placeholder="Rechercher dans cette liste…" value={wordSearch} onChange={(event) => setWordSearch(event.target.value)} className={c.search} />
              <Tabs<"view" | "edit">
                label="Mode de la liste"
                size="row"
                value={detailMode === "view" ? "view" : "edit"}
                onChange={(next) => {
                  setDetailMode(next);
                  if (next === "view") setSelectedWordIds([]);
                }}
                items={[
                  { id: "view", label: "Voir les fiches", icon: <GridViewIcon size={iconSize.sm} aria-hidden="true" /> },
                  { id: "edit", label: "Modifier la liste", icon: <EditIcon size={iconSize.sm} aria-hidden="true" /> },
                ]}
              />
              <ControlGroup aria-label="Actions de la liste">
                <CardUpdates count={detail.wordCount} listId={detail.id} iconOnly grouped onComplete={() => void loadDetail(detail.id)} />
                <ControlButton variant="icon" danger tooltip="Supprimer la liste" aria-label={`Supprimer la liste ${detail.name}`} onClick={() => void deleteList(detail)}>
                  <DeleteIcon size={iconSize.md} />
                </ControlButton>
              </ControlGroup>
            </div>
            {error && <ErrorMessage message={error} />}
            {detailMode === "view" ? (
              !detail.words.length ? (
                <div className={c.emptyInline}>
                  <RowMark icon={WordIcon} tone="vocabulary" size="lg" />
                  <span className={t.label}>Cette liste est vide</span>
                  <span className={`${t.meta} ${c.muted}`}>Modifiez la liste pour y ajouter des mots de votre dictionnaire.</span>
                </div>
              ) : !visibleWords.length ? (
                <p className={`${t.meta} ${c.muted}`}>Aucun mot ne correspond à cette recherche.</p>
              ) : (
                <div className="word-grid dictionary-collection-grid">
                  {visibleWords.map((word) => {
                    let details = null;
                    try {
                      const parsed = wordDetailsSchema.safeParse(JSON.parse(word.detailsJson || "null"));
                      if (parsed.success) details = parsed.data;
                    } catch {}
                    return (
                      <WordCard
                        key={word.id}
                        word={{
                          id: word.id,
                          french: word.french,
                          english: word.english,
                          definitionFrench: word.definitionFrench,
                          grammarFrench: word.grammarFrench,
                          partOfSpeech: word.partOfSpeech,
                          cefrLevel: word.cefrLevel,
                          notes: word.notes,
                          contextSentence: word.contextSentence,
                          learned: word.learnedAt !== null || word.status === "mastered",
                          status: word.status,
                          difficulty: word.difficulty,
                          favorite: word.favorite,
                          repetitions: word.repetitions,
                          details,
                        }}
                      />
                    );
                  })}
                </div>
              )
            ) : (
              <>
                <div className={c.editBar}>
                  <ControlButton
                    variant="primary"
                    size="row"
                    icon={<AddIcon size={iconSize.md} />}
                    onClick={() => {
                      setError("");
                      setPickerOpen(true);
                      setSelectedDictionaryIds([]);
                    }}
                  >
                    Ajouter du dictionnaire
                  </ControlButton>
                  {detail.words.length > 1 && (
                    <ControlButton
                      variant="quiet"
                      size="row"
                      icon={selectedVisibleWords.length === visibleWords.length ? <ClearChoiceIcon size={iconSize.md} /> : <SelectedIcon size={iconSize.md} />}
                      onClick={() => setSelectedWordIds(selectedVisibleWords.length === visibleWords.length ? [] : visibleWords.map((word) => word.id))}
                    >
                      {selectedVisibleWords.length === visibleWords.length ? "Tout désélectionner" : "Tout sélectionner"}
                    </ControlButton>
                  )}
                  {!!removable.length && (
                    <ControlButton variant="danger" size="row" icon={<DeleteIcon size={iconSize.md} />} disabled={savingWords} onClick={() => void changeMembership(removable, false)}>
                      Retirer {removable.length}
                    </ControlButton>
                  )}
                </div>
                {!detail.words.length ? (
                  <div className={c.emptyInline}>
                    <RowMark icon={WordIcon} tone="vocabulary" size="lg" />
                    <span className={t.label}>Cette liste est vide</span>
                    <span className={`${t.meta} ${c.muted}`}>Ajoutez plusieurs mots de votre dictionnaire pour les regrouper ici.</span>
                  </div>
                ) : !visibleWords.length ? (
                  <p className={`${t.meta} ${c.muted}`}>Aucun mot ne correspond à cette recherche.</p>
                ) : (
                  <ul className={c.words} role="group" aria-label="Mots de la liste">
                    {visibleWords.map((word) => {
                      const on = selectedWordIds.includes(word.id);
                      return (
                        <li key={word.id}>
                          <SurfaceButton className={c.word} role="checkbox" aria-checked={on} aria-label={`Sélectionner ${word.french}`} onClick={() => toggleWordSelection(word.id)}>
                            {circle(on)}
                            <Badge>{word.cefrLevel}</Badge>
                            <span className={c.text}>
                              <span lang="fr" className={c.name}>{word.french}</span>
                              <span lang="en" className={`${t.meta} ${c.muted}`}>{word.english}</span>
                              {word.definitionFrench && <span className={`${t.meta} ${c.muted} ${c.clamp}`}>{word.definitionFrench}</span>}
                            </span>
                            {word.partOfSpeech && <span className={`${t.meta} ${c.muted}`}>{word.partOfSpeech}</span>}
                          </SurfaceButton>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            )}
          </div>
        ) : (
          <p className={`${t.meta} ${c.muted}`}>{error || "Cette liste n’existe plus."}</p>
        )}
      </Dialog>

      <Dialog
        open={pickerOpen && !!detail}
        onClose={() => setPickerOpen(false)}
        size="wide"
        closeButton
        scrollBody
        className={c.dialog}
        icon={<RowMark icon={AddIcon} tone="vocabulary" size="lg" />}
        title="Ajouter depuis votre dictionnaire"
        description={detail ? `Les mots sélectionnés seront ajoutés à « ${detail.name} ».` : undefined}
        actions={
          <>
            <span className={`${t.meta} ${c.muted}`}>
              {selectedDictionaryIds.length} sélectionné{selectedDictionaryIds.length === 1 ? "" : "s"}
              {dictionaryWords.length === 100 ? " · affinez la recherche pour voir d’autres mots" : ""}
            </span>
            <ControlButton variant="primary" size="comfortable" icon={<AddIcon size={iconSize.md} />} disabled={!selectedDictionaryIds.length || savingWords} onClick={() => void changeMembership(selectedDictionaryIds, true)}>
              Ajouter à la liste
            </ControlButton>
          </>
        }
      >
        <div className={c.picker}>
          <SearchField label="Rechercher dans le dictionnaire" autoFocus placeholder="Mot, traduction ou définition…" value={dictionarySearch} onChange={(event) => setDictionarySearch(event.target.value)} />
          <div className={c.pickerFilters}>
            <FilterGroup
              label="Catégorie"
              allLabel="Toutes"
              icon={mark(WordKindIcon)}
              value={dictionaryFilters.pos}
              onChange={(pos) => setDictionaryFilters((current) => ({ ...current, pos }))}
              options={[
                ["nom", "Noms"], ["verbe", "Verbes"], ["adjectif", "Adjectifs"], ["adverbe", "Adverbes"], ["connecteur", "Connecteurs"], ["locution", "Locutions"],
              ].map(([value, label]) => ({ value, label, icon: mark(partOfSpeechIcons[value]) }))}
            />
            <FilterGroup
              label="Niveau"
              allLabel="Tous les niveaux"
              icon={mark(LevelIcon)}
              value={dictionaryFilters.level}
              onChange={(level) => setDictionaryFilters((current) => ({ ...current, level }))}
              options={(["A1", "A2", "B1", "B2", "C1", "C2"] as const).map((level) => ({ value: level, label: `Niveau ${level}`, icon: <Badge>{level}</Badge> }))}
            />
            <FilterGroup
              label="Favoris"
              allLabel="Tous"
              icon={mark(FavoriteIcon)}
              value={dictionaryFilters.favorite}
              onChange={(favorite) => setDictionaryFilters((current) => ({ ...current, favorite }))}
              options={[{ value: "1", label: "Favoris seulement", icon: mark(FavoriteIcon) }, { value: "0", label: "Sans favoris", icon: mark(NotFavoriteIcon) }]}
            />
            <FilterGroup
              label="Trier"
              allLabel="A → Z"
              icon={mark(SortIcon)}
              value={dictionaryFilters.sort === "az" ? "" : dictionaryFilters.sort}
              onChange={(sort) => setDictionaryFilters((current) => ({ ...current, sort: sort || "az" }))}
              options={[
                { value: "za", label: "Z → A", icon: mark(ReverseAlphabeticalIcon) },
                { value: "newest", label: "Plus récents", icon: mark(NewestIcon) },
                { value: "oldest", label: "Plus anciens", icon: mark(OldestIcon) },
                { value: "favorites", label: "Favoris d’abord", icon: mark(FavoriteIcon) },
              ]}
            />
            <ControlButton variant="quiet" size="row" icon={<RestartIcon size={iconSize.md} />} onClick={() => setDictionaryFilters({ level: "", pos: "", favorite: "", sort: "az" })}>
              Réinitialiser
            </ControlButton>
          </div>
          {error && <ErrorMessage message={error} />}
          {dictionaryLoading ? (
            <p className={`${t.meta} ${c.muted}`} role="status">Recherche dans le dictionnaire…</p>
          ) : !dictionaryWords.length ? (
            <p className={`${t.meta} ${c.muted}`}>Aucun mot disponible. Enregistrez d’abord des mots dans votre dictionnaire.</p>
          ) : (
            <ul className={c.words} role="group" aria-label="Mots du dictionnaire">
              {dictionaryWords.map((word) => {
                const on = selectedDictionaryIds.includes(word.id);
                return (
                  <li key={word.id}>
                    <SurfaceButton
                      className={c.word}
                      role="checkbox"
                      aria-checked={on}
                      aria-label={`${word.french} · ${word.english}`}
                      onClick={() => setSelectedDictionaryIds((current) => (current.includes(word.id) ? current.filter((id) => id !== word.id) : [...current, word.id]))}
                    >
                      {circle(on)}
                      <Badge>{word.cefrLevel}</Badge>
                      <span className={c.text}>
                        <span lang="fr" className={c.name}>{word.french}</span>
                        <span lang="en" className={`${t.meta} ${c.muted}`}>{word.english}</span>
                      </span>
                      {word.partOfSpeech && <span className={`${t.meta} ${c.muted}`}>{word.partOfSpeech}</span>}
                      {word.favorite && <FavoriteIcon size={iconSize.sm} aria-label="Favori" className={c.favorite} />}
                    </SurfaceButton>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Dialog>
      {confirmDialog}
    </div>
  ));
}
