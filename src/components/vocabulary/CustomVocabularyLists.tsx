"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";


import VisualSelect from "@/components/ui/VisualSelect";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronRight,
  Grid2X2,
  Layers3,
  List,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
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

  return formatQuotedNodes((
    <div className="custom-lists-library" aria-label="Listes personnelles">
      {
        <>
          <div className="custom-lists-toolbar">
            <label className="series-library-search">
              <Search size={16} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Rechercher une liste…"
                aria-label="Rechercher une liste"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Effacer la recherche"
                  onClick={() => setSearch("")}
                >
                  <X size={15} />
                </button>
              )}
            </label>
            <div
              className="series-view-toggle"
              role="group"
              aria-label="Présentation des listes"
            >
              <button
                type="button"
                aria-label="Affichage en cartes"
                title="Cartes"
                className={view === "cards" ? "active" : ""}
                onClick={() => onViewChange("cards")}
              >
                <Grid2X2 size={16} />
              </button>
              <button
                type="button"
                aria-label="Affichage en liste"
                title="Liste"
                className={view === "list" ? "active" : ""}
                onClick={() => onViewChange("list")}
              >
                <List size={17} />
              </button>
            </div>
            <button
              type="button"
              className="custom-list-create-button"
              onClick={() => setShowCreate((current) => !current)}
            >
              <Plus size={15} /> Nouvelle liste
            </button>
          </div>
          {showCreate && (
            <form
              className="custom-list-create-form"
              onSubmit={(event) => void createList(event)}
            >
              <label htmlFor="custom-list-name">Nom de votre liste</label>
              <input
                id="custom-list-name"
                maxLength={40}
                autoFocus
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                placeholder="Ex. Expressions à retenir"
              />
              <button type="submit" disabled={!newName.trim() || creating}>
                {creating ? "Création…" : "Créer la liste"}
              </button>
              <button
                type="button"
                className="custom-list-cancel"
                onClick={() => {
                  setShowCreate(false);
                  setNewName("");
                }}
                aria-label="Annuler"
              >
                <X size={15} />
              </button>
            </form>
          )}
          {error && (
            <p className="custom-list-error" role="alert">
              {error}
            </p>
          )}
          {loading ? (
            <div className="custom-list-empty">Chargement de vos listes…</div>
          ) : !lists.length ? (
            <div className="series-library-empty">
              <span>
                <List size={20} />
              </span>
              <div>
                <b>Vos listes personnelles commencent ici</b>
                <p>
                  Créez une liste pour regrouper les mots que vous voulez
                  retrouver ensemble.
                </p>
              </div>
            </div>
          ) : !visibleLists.length ? (
            <div className="series-library-empty">
              <span>
                <Search size={20} />
              </span>
              <div>
                <b>Aucune liste trouvée</b>
                <p>Essayez un autre nom pour rechercher dans vos listes.</p>
              </div>
            </div>
          ) : (
            <div className={`series-library-items ${view}`}>
              {visibleLists.map((item) => (
                <article
                  className="series-library-item custom-list-library-item"
                  key={item.id}
                >
                  <button
                    type="button"
                    className="series-library-open custom-list-open"
                    onClick={() => {
                      setDetailMode("view");
                      setRenameOpen(false);
                      setSelectedListId(item.id);
                    }}
                  >
                    <span className="series-library-icon">
                      <List size={17} />
                    </span>
                    <span className="series-library-copy">
                      <strong>{item.name}</strong>
                      <span className="series-library-meta">
                        <span>
                          <CalendarDays size={13} />
                          {frenchDate(item.createdAt)}
                        </span>
                        <span>
                          <Layers3 size={13} />
                          {item.wordCount} mot{item.wordCount === 1 ? "" : "s"}
                        </span>
                      </span>
                    </span>
                  </button>
                  <div className="series-collection-actions">
                  <CardUpdates count={item.wordCount} listId={item.id} iconOnly onComplete={() => { if (selectedListId === item.id) void loadDetail(item.id); }} />
                  <button
                    type="button"
                    className="series-delete-button app-tooltip-trigger"
                    data-tooltip="Supprimer cette liste"
                    aria-label={`Supprimer la liste ${item.name}`}
                    onClick={() => void deleteList(item)}
                  >
                    <Trash2 size={15} />
                  </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      }
      {selectedListId && (
        <div
          className="vocabulary-series-overlay custom-list-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeList();
          }}
        >
          <section
            className="vocabulary-selected-series vocabulary-series-dialog custom-list-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="custom-list-dialog-title"
            aria-label={
              detail
                ? `Liste personnelle : ${detail.name}`
                : "Liste personnelle"
            }
          >
            {detailLoading && !detail ? (
              <div className="custom-list-empty">Ouverture de la liste…</div>
            ) : detail ? (
              <>
                <header className="custom-list-modal-header">
                  <div>
                    <button
                      type="button"
                      className="vocabulary-series-back"
                      onClick={closeList}
                    >
                      <ArrowLeft size={15} /> Toutes les listes
                    </button>
                    <span className="eyebrow">LISTE PERSONNELLE</span>
                    <div className="custom-list-name-row">
                      {renameOpen ? (
                        <form
                          className="custom-list-rename-form"
                          onSubmit={(event) => void renameList(event)}
                        >
                          <input
                            autoFocus
                            maxLength={40}
                            value={renameValue}
                            onChange={(event) =>
                              setRenameValue(event.target.value)
                            }
                            aria-label="Nouveau nom de la liste"
                          />
                          <button
                            type="submit"
                            aria-label="Enregistrer le nom"
                            disabled={!renameValue.trim() || renaming}
                          >
                            <Check size={15} />
                          </button>
                          <button
                            type="button"
                            aria-label="Annuler le renommage"
                            onClick={() => setRenameOpen(false)}
                          >
                            <X size={15} />
                          </button>
                        </form>
                      ) : (
                        <>
                          <h2 id="custom-list-dialog-title">{detail.name}</h2>
                          <button
                            type="button"
                            className="custom-list-rename-trigger app-tooltip-trigger"
                            aria-label="Renommer la liste"
                            data-tooltip="Renommer la liste"
                            onClick={() => {
                              setRenameValue(detail.name);
                              setRenameOpen(true);
                              setError("");
                            }}
                          >
                            <Pencil size={14} />
                          </button>
                        </>
                      )}
                    </div>
                    <p>
                      Créée le {frenchDate(detail.createdAt)} ·{" "}
                      {detail.wordCount} mot{detail.wordCount === 1 ? "" : "s"}{" "}
                      · Gérez les mots de cette liste.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="vocabulary-series-close"
                    aria-label="Fermer la liste"
                    onClick={closeList}
                  >
                    <X size={19} />
                  </button>
                  <div className="vocabulary-series-count">
                    <Layers3 size={16} /> {detail.wordCount} mots
                    <div className="series-count-refresh"><CardUpdates count={detail.wordCount} listId={detail.id} iconOnly onComplete={() => void loadDetail(detail.id)} /></div>
                  </div>
                </header>
                <div
                  className={`custom-list-dialog-body ${detailMode === "view" ? "view" : "edit"}`}
                >
                  {detailMode === "view" ? (
                    <>
                      <div className="custom-list-detail-toolbar custom-list-view-toolbar">
                        <label className="series-library-search">
                          <Search size={15} />
                          <input
                            value={wordSearch}
                            onChange={(event) =>
                              setWordSearch(event.target.value)
                            }
                            placeholder="Rechercher dans cette liste…"
                            aria-label="Rechercher dans cette liste"
                          />
                        </label>
                        <button
                          type="button"
                          className="custom-list-add-words"
                          onClick={() => setDetailMode("edit")}
                        >
                          <Pencil size={14} /> Modifier la liste
                        </button>
                        <button
                          type="button"
                          className="series-delete-button custom-list-modal-delete"
                          aria-label={`Supprimer la liste ${detail.name}`}
                          onClick={() => void deleteList(detail)}
                        >
                          <Trash2 size={15} />
                          <span>Supprimer la liste</span>
                        </button>
                      </div>
                      {error && (
                        <p className="custom-list-error" role="alert">
                          {error}
                        </p>
                      )}
                      {!detail.words.length ? (
                        <div className="series-library-empty custom-list-detail-empty">
                          <span>
                            <BookOpen size={20} />
                          </span>
                          <div>
                            <b>Cette liste est vide</b>
                            <p>
                              Modifiez la liste pour y ajouter des mots de votre
                              dictionnaire.
                            </p>
                          </div>
                        </div>
                      ) : !visibleWords.length ? (
                        <div className="custom-list-empty">
                          Aucun mot ne correspond à cette recherche.
                        </div>
                      ) : (
                        <div className="word-grid dictionary-collection-grid custom-list-view-cards">
                          {visibleWords.map((word) => {
                            let details = null;
                            try {
                              const parsed = wordDetailsSchema.safeParse(
                                JSON.parse(word.detailsJson || "null"),
                              );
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
                                  learned:
                                    word.learnedAt !== null ||
                                    word.status === "mastered",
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
                      )}
                    </>
                  ) : (
                    <>
                      <div className="custom-list-detail-toolbar">
                        <label className="series-library-search">
                          <Search size={15} />
                          <input
                            value={wordSearch}
                            onChange={(event) =>
                              setWordSearch(event.target.value)
                            }
                            placeholder="Rechercher dans cette liste…"
                            aria-label="Rechercher dans cette liste"
                          />
                        </label>
                        <button
                          type="button"
                          className="custom-list-add-words"
                          onClick={() => {
                            setError("");
                            setPickerOpen(true);
                            setSelectedDictionaryIds([]);
                          }}
                        >
                          <Plus size={15} /> Ajouter du dictionnaire
                        </button>
                        {!!selectedWordIds.filter((id) =>
                          detail.words.some((word) => word.id === id),
                        ).length && (
                          <button
                            type="button"
                            className="custom-list-remove-words"
                            disabled={savingWords}
                            onClick={() =>
                              void changeMembership(
                                selectedWordIds.filter((id) =>
                                  detail.words.some((word) => word.id === id),
                                ),
                                false,
                              )
                            }
                          >
                            <Trash2 size={14} /> Retirer{" "}
                            {
                              selectedWordIds.filter((id) =>
                                detail.words.some((word) => word.id === id),
                              ).length
                            }
                          </button>
                        )}
                        <button
                          type="button"
                          className="custom-list-view-words"
                          onClick={() => {
                            setDetailMode("view");
                            setSelectedWordIds([]);
                          }}
                        >
                          <Grid2X2 size={14} /> Voir les fiches
                        </button>
                        <button
                          type="button"
                          className="series-delete-button custom-list-modal-delete"
                          aria-label={`Supprimer la liste ${detail.name}`}
                          onClick={() => void deleteList(detail)}
                        >
                          <Trash2 size={15} />
                          <span>Supprimer la liste</span>
                        </button>
                      </div>
                      {error && (
                        <p className="custom-list-error" role="alert">
                          {error}
                        </p>
                      )}
                      {detail.words.length > 1 && (
                        <button
                          type="button"
                          className="custom-list-select-all"
                          onClick={() =>
                            setSelectedWordIds(
                              selectedVisibleWords.length ===
                                visibleWords.length
                                ? []
                                : visibleWords.map((word) => word.id),
                            )
                          }
                        >
                          {selectedVisibleWords.length ===
                          visibleWords.length ? (
                            <X size={13} />
                          ) : (
                            <CheckCheck size={13} />
                          )}
                          {selectedVisibleWords.length === visibleWords.length
                            ? "Tout désélectionner"
                            : "Tout sélectionner"}
                        </button>
                      )}
                      {!detail.words.length ? (
                        <div className="series-library-empty custom-list-detail-empty">
                          <span>
                            <BookOpen size={20} />
                          </span>
                          <div>
                            <b>Cette liste est vide</b>
                            <p>
                              Ajoutez plusieurs mots de votre dictionnaire pour
                              les regrouper ici.
                            </p>
                          </div>
                        </div>
                      ) : !visibleWords.length ? (
                        <div className="custom-list-empty">
                          Aucun mot ne correspond à cette recherche.
                        </div>
                      ) : (
                        <div className="custom-list-words">
                          {visibleWords.map((word) => (
                            <label
                              className={`custom-list-word-row ${selectedWordIds.includes(word.id) ? "selected" : ""}`}
                              key={word.id}
                            >
                              <input
                                type="checkbox"
                                checked={selectedWordIds.includes(word.id)}
                                onChange={() => toggleWordSelection(word.id)}
                                aria-label={`Sélectionner ${word.french}`}
                              />
                              <span className="custom-list-word-cefr">
                                {word.cefrLevel}
                              </span>
                              <span className="custom-list-word-copy">
                                <strong lang="fr">{word.french}</strong>
                                <span lang="en">{word.english}</span>
                                {word.definitionFrench && (
                                  <small>{word.definitionFrench}</small>
                                )}
                              </span>
                              {word.partOfSpeech && (
                                <span className="custom-list-word-pos">
                                  {word.partOfSpeech}
                                </span>
                              )}
                              <ChevronRight
                                className="custom-list-word-arrow"
                                size={15}
                              />
                            </label>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </>
            ) : (
              <div className="custom-list-empty">
                {error || "Cette liste n’existe plus."}
              </div>
            )}
          </section>
        </div>
      )}
      {pickerOpen && detail && (
        <div
          className="custom-word-picker-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPickerOpen(false);
          }}
        >
          <section
            className="custom-word-picker"
            role="dialog"
            aria-modal="true"
            aria-labelledby="custom-word-picker-title"
          >
            <header>
              <div>
                <span className="series-kicker">AJOUTER DES MOTS</span>
                <h3 id="custom-word-picker-title">Depuis votre dictionnaire</h3>
                <p>Les mots sélectionnés seront ajoutés à « {detail.name} ».</p>
              </div>
              <button
                type="button"
                aria-label="Fermer"
                onClick={() => setPickerOpen(false)}
              >
                <X size={17} />
              </button>
            </header>
            <div className="custom-word-picker-search">
              <Search size={15} />
              <input
                autoFocus
                value={dictionarySearch}
                onChange={(event) => setDictionarySearch(event.target.value)}
                placeholder="Rechercher par mot, traduction ou définition…"
                aria-label="Rechercher dans le dictionnaire"
              />
              {dictionarySearch && (
                <button
                  type="button"
                  aria-label="Effacer la recherche"
                  onClick={() => setDictionarySearch("")}
                >
                  <X size={14} />
                </button>
              )}
            </div>
            <div className="custom-word-picker-filters">
              <label>
                <span>Catégorie</span>
                <VisualSelect
                  value={dictionaryFilters.pos}
                  onChange={(event) =>
                    setDictionaryFilters((current) => ({
                      ...current,
                      pos: event.target.value,
                    }))
                  } aria-label="Catégorie"
                >
                  <option value="">Toutes</option>
                  <option value="nom">Noms</option>
                  <option value="verbe">Verbes</option>
                  <option value="adjectif">Adjectifs</option>
                  <option value="adverbe">Adverbes</option>
                  <option value="connecteur">Connecteurs</option>
                  <option value="locution">Locutions</option>
                </VisualSelect>
              </label>
              <label>
                <span>Niveau</span>
                <VisualSelect
                  value={dictionaryFilters.level}
                  onChange={(event) =>
                    setDictionaryFilters((current) => ({
                      ...current,
                      level: event.target.value,
                    }))
                  } aria-label="Niveau"
                >
                  <option value="">Tous</option>
                  {(["A1", "A2", "B1", "B2", "C1", "C2"] as const).map(
                    (level) => (
                      <option key={level} value={level}>
                        {level}
                      </option>
                    ),
                  )}
                </VisualSelect>
              </label>
              <label>
                <span>Favoris</span>
                <VisualSelect
                  value={dictionaryFilters.favorite}
                  onChange={(event) =>
                    setDictionaryFilters((current) => ({
                      ...current,
                      favorite: event.target.value,
                    }))
                  } aria-label="Favoris"
                >
                  <option value="">Tous</option>
                  <option value="1">Favoris seulement</option>
                  <option value="0">Sans favoris</option>
                </VisualSelect>
              </label>
              <label>
                <span>Trier</span>
                <VisualSelect
                  value={dictionaryFilters.sort}
                  onChange={(event) =>
                    setDictionaryFilters((current) => ({
                      ...current,
                      sort: event.target.value,
                    }))
                  } aria-label="Trier"
                >
                  <option value="az">A → Z</option>
                  <option value="za">Z → A</option>
                  <option value="newest">Plus récents</option>
                  <option value="oldest">Plus anciens</option>
                  <option value="favorites">Favoris d’abord</option>
                </VisualSelect>
              </label>
              <button
                type="button"
                className="custom-word-picker-reset"
                onClick={() =>
                  setDictionaryFilters({
                    level: "",
                    pos: "",
                    favorite: "",
                    sort: "az",
                  })
                }
              >
                Réinitialiser
              </button>
            </div>
            {error && (
              <p className="custom-list-error" role="alert">
                {error}
              </p>
            )}
            <div className="custom-word-picker-list">
              {dictionaryLoading ? (
                <div className="custom-list-empty">
                  Recherche dans le dictionnaire…
                </div>
              ) : !dictionaryWords.length ? (
                <div className="custom-list-empty">
                  Aucun mot disponible. Enregistrez d’abord des mots dans votre
                  dictionnaire.
                </div>
              ) : (
                dictionaryWords.map((word) => (
                  <label
                    className={`custom-word-picker-item ${selectedDictionaryIds.includes(word.id) ? "selected" : ""}`}
                    key={word.id}
                  >
                    <input
                      type="checkbox"
                      checked={selectedDictionaryIds.includes(word.id)}
                      onChange={() =>
                        setSelectedDictionaryIds((current) =>
                          current.includes(word.id)
                            ? current.filter((id) => id !== word.id)
                            : [...current, word.id],
                        )
                      }
                    />
                    <span className="custom-list-word-cefr">
                      {word.cefrLevel}
                    </span>
                    <span>
                      <strong lang="fr">{word.french}</strong>
                      <small lang="en">{word.english}</small>
                    </span>
                    {word.partOfSpeech && (
                      <small className="custom-list-word-pos">
                        {word.partOfSpeech}
                      </small>
                    )}
                    {word.favorite && (
                      <Star
                        className="custom-list-favorite"
                        size={14}
                        fill="currentColor"
                        aria-label="Favori"
                      />
                    )}
                  </label>
                ))
              )}
            </div>
            <footer>
              <span>
                {selectedDictionaryIds.length} sélectionné
                {selectedDictionaryIds.length === 1 ? "" : "s"}
                {dictionaryWords.length === 100
                  ? " · affinez la recherche pour voir d’autres mots"
                  : ""}
              </span>
              <button
                type="button"
                className="custom-list-picker-add"
                disabled={!selectedDictionaryIds.length || savingWords}
                onClick={() =>
                  void changeMembership(selectedDictionaryIds, true)
                }
              >
                <Plus size={15} /> Ajouter à la liste
              </button>
            </footer>
          </section>
        </div>
      )}
      {confirmDialog}
    </div>
  ));
}
