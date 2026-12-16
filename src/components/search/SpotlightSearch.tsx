// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  AddIcon,
  AiIcon,
  CloseIcon,
  ExperimentalIcon,
  GoIcon,
  NextIcon,
  RefreshIcon,
  SearchIcon,
  SettingsIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
import {
  useExperiments,
  matchesSearchShortcut,
  SEARCH_SHORTCUTS,
} from "@/lib/experimental-preferences";
import {
  SEARCH_CATEGORIES,
  SEARCH_SKILLS,
  searchIntent,
  type SearchSkill,
  type SearchCategory,
  type SearchItem,
  type SearchReply,
} from "@/lib/spotlight";
import { openWordCard } from "@/lib/open-word-card";
import SpotlightCreate from "./SpotlightCreate";
import ControlButton from "@/components/ui/ControlButton";
import Chip from "@/components/ui/Chip";
import Badge from "@/components/ui/Badge";
import SearchField from "@/components/ui/SearchField";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { LoadingRow } from "@/components/ui/Progress";
import ty from "@/components/ui/Type.module.css";
import { categoryAppearance, skillAppearance } from "./appearance";
import s from "./Spotlight.module.css";

export default function SpotlightSearch() {
  const { prefs, ready } = useExperiments();
  const router = useRouter(),
    id = useId();
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState(""),
    [category, setCategory] = useState<SearchCategory>("all");
  const [skill, setSkill] = useState<SearchSkill | "">("");
  const effectiveCategory = searchIntent(query, category).category;
  const [reply, setReply] = useState<SearchReply | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [active, setActive] = useState(0),
    [revision, setRevision] = useState(0),
    [creation, setCreation] = useState<SearchItem | null>(null);
  const dialog = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null),
    origin = useRef<HTMLElement | null>(null);
  const changed = useCallback(() => setRevision((value) => value + 1), []);
  // Read by the key listener, so a second Escape right after the first, before React re-renders,
  // isn't taken for the search's own and reaches what lies beneath (a word card).
  const isOpen = useRef(false);
  const close = useCallback(() => {
    isOpen.current = false;
    dialog.current?.close();
    setOpen(false);
  }, []);
  const show = useCallback(() => {
    origin.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    isOpen.current = true;
    setOpen(true);
  }, []);
  useEffect(() => {
    if (!ready || !prefs.spotlight.enabled) return;
    const key = (event: KeyboardEvent) => {
      if (event.isComposing || event.repeat) return;
      if (matchesSearchShortcut(event, prefs.spotlight.shortcut)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (isOpen.current) close();
        else show();
      } else if (isOpen.current && event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        close();
      }
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [ready, prefs, open, close, show]);
  useEffect(() => {
    if (!prefs.spotlight.enabled) close();
  }, [prefs.spotlight.enabled, close]);
  useEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    element.showModal();
    if (!creation) input.current?.focus();
    return () => {
      element.close();
      if (origin.current?.isConnected)
        origin.current.focus({ preventScroll: true });
    };
  }, [open]);
  useEffect(() => {
    const refresh = () => changed();
    window.addEventListener("frenchprep:vocabulary-changed", refresh);
    return () =>
      window.removeEventListener("frenchprep:vocabulary-changed", refresh);
  }, [changed]);
  useEffect(() => {
    if (!open || creation) return;
    const controller = new AbortController();
    setBusy(true);
    setError("");
    setReply(null);
    setActive(0);
    const timer = setTimeout(
      async () => {
        try {
          const res = await fetch(
            `/api/search?${new URLSearchParams({ q: query, category, skill: effectiveCategory === "lesson" || effectiveCategory === "activity" ? skill : "" })}`,
            { signal: controller.signal, cache: "no-store" },
          );
          if (!res.ok)
            throw new Error("La recherche est indisponible. Réessayez.");
          const data = (await res.json()) as SearchReply;
          if (!controller.signal.aborted) setReply(data);
        } catch (cause) {
          if (!controller.signal.aborted) setError((cause as Error).message);
        } finally {
          if (!controller.signal.aborted) setBusy(false);
        }
      },
      query ? 180 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query, category, skill, effectiveCategory, revision, creation]);
  const results = reply?.results || [],
    suggestions = reply?.suggestions || [];
  const items = [...results, ...suggestions];
  useEffect(() => {
    document
      .getElementById(`${id}-item-${active}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active, id]);
  function activate(item: SearchItem) {
    if (item.create) {
      setCreation(item);
      return;
    }
    close();
    setCreation(null);
    if (item.wordId) openWordCard(item.wordId);
    else if (item.href) router.push(item.href);
  }
  function back() {
    setCreation(null);
    requestAnimationFrame(() => input.current?.focus());
  }
  function row(item: SearchItem, index: number) {
    const appearance = item.skill
      ? skillAppearance[item.skill]
      : categoryAppearance[item.kind];
    const Icon = item.create ? AddIcon : appearance.icon;
    return (
      <SurfaceButton
        id={`${id}-item-${index}`}
        key={item.id}
        role="option"
        tabIndex={-1}
        aria-selected={active === index}
        data-whole-row
        className={s.result}
        onPointerMove={() => setActive(index)}
        onClick={() => activate(item)}
      >
        <span
          className={s.resultIcon}
          style={{ "--result-color": appearance.color } as CSSProperties}
        >
          <Icon size={iconSize.md} />
        </span>
        <span className={s.copy}>
          <span className={ty.body}>{item.title}</span>
          {item.description && <span className={ty.meta}>{item.description}</span>}
        </span>
        <span className={`${ty.meta} ${s.resultAction}`}>
          {item.create
            ? "Configurer"
            : item.wordId
              ? "Ouvrir ici"
              : item.skill
                ? SEARCH_SKILLS[item.skill]
                : SEARCH_CATEGORIES[item.kind]}
          {item.wordId ? (
            <WordIcon size={iconSize.sm} />
          ) : item.create ? (
            <NextIcon size={iconSize.sm} />
          ) : (
            <GoIcon size={iconSize.sm} />
          )}
        </span>
      </SurfaceButton>
    );
  }
  const label =
    prefs.spotlight.shortcut === "none"
      ? null
      : SEARCH_SHORTCUTS[prefs.spotlight.shortcut];
  if (!ready || !prefs.spotlight.enabled) return null;
  const skillFilter = effectiveCategory === "activity" || effectiveCategory === "lesson";
  return (
    <>
      {prefs.spotlight.showTrigger && (
        <div className={s.triggerSlot} data-search-trigger>
        <ControlButton
          size="row"
          className={s.trigger}
          aria-label="Recherche universelle"
          tooltip="Rechercher partout"
          aria-haspopup="dialog"
          aria-expanded={open}
          icon={<SearchIcon size={iconSize.md} />}
          onClick={show}
        >
          <span className={s.triggerWord}>Rechercher partout</span>
          {label && <kbd className={s.kbd}>{label}</kbd>}
        </ControlButton>
        </div>
      )}
      {createPortal(
        <dialog
          ref={dialog}
          data-search-dialog
          className={`material-dialog ${s.dialog}`}
          aria-labelledby={`${id}-title`}
          onCancel={(event) => {
            event.preventDefault();
            close();
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              const bounds = event.currentTarget.getBoundingClientRect();
              if (
                event.clientX < bounds.left ||
                event.clientX > bounds.right ||
                event.clientY < bounds.top ||
                event.clientY > bounds.bottom
              )
                close();
            }
          }}
        >
          <div className={s.shell}>
            <header className={s.header}>
              <h2 id={`${id}-title`} className={`${ty.label} ${s.title}`}>
                Recherche universelle{" "}
                <Badge icon={<ExperimentalIcon size={iconSize.xs} />}>Expérimental</Badge>
              </h2>
              <ControlButton
                variant="icon"
                aria-label="Fermer la recherche"
                tooltip="Fermer la recherche · Échap"
                onClick={close}
              >
                <CloseIcon size={iconSize.md} />
              </ControlButton>
            </header>
            {creation ? (
              <SpotlightCreate
                key={creation.id}
                item={creation}
                back={back}
                activate={activate}
                onChanged={changed}
                launchLesson={(skill, theme, level) => {
                  close();
                  setCreation(null);
                  window.dispatchEvent(
                    new CustomEvent("frenchprep:create-lesson", {
                      detail: { skill, theme, level },
                    }),
                  );
                }}
              />
            ) : (
              <>
                <div className={s.searchbar}>
                  <SearchField
                    ref={input}
                    label="Rechercher partout"
                    className={s.field}
                    role="combobox"
                    aria-controls={reply ? `${id}-results` : undefined}
                    aria-expanded={!!reply}
                    aria-autocomplete="list"
                    aria-activedescendant={
                      items.length ? `${id}-item-${active}` : undefined
                    }
                    placeholder="Un mot, une règle, une envie d’apprendre…"
                    maxLength={160}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.nativeEvent.isComposing) return;
                      if (
                        event.key === "ArrowDown" ||
                        event.key === "ArrowUp"
                      ) {
                        event.preventDefault();
                        setActive((value) =>
                          items.length
                            ? (value +
                                (event.key === "ArrowDown" ? 1 : -1) +
                                items.length) %
                              items.length
                            : 0,
                        );
                      }
                      if (event.key === "Enter" && items[active] && !busy) {
                        event.preventDefault();
                        activate(items[active]);
                      }
                    }}
                  >
                    {query && (
                      <ControlButton
                        variant="icon"
                        aria-label="Effacer la recherche"
                        tooltip="Effacer le texte, garder la recherche ouverte"
                        className={s.clear}
                        onClick={() => {
                          setQuery("");
                          input.current?.focus();
                        }}
                      >
                        <CloseIcon size={iconSize.sm} />
                      </ControlButton>
                    )}
                  </SearchField>
                </div>
                <nav className={s.filters} aria-label="Filtrer la recherche">
                  {Object.entries(SEARCH_CATEGORIES).map(([value, title]) => {
                    const appearance =
                      categoryAppearance[value as SearchCategory];
                    const Icon = appearance.icon;
                    return (
                      <Chip
                        key={value}
                        selected={effectiveCategory === value}
                        icon={
                          <Icon
                            size={iconSize.md}
                            className={s.mark}
                            style={{ "--result-color": appearance.color } as CSSProperties}
                          />
                        }
                        onClick={() => {
                          setQuery(searchIntent(query).query);
                          setCategory(value as SearchCategory);
                          setSkill("");
                        }}
                      >
                        {title}
                      </Chip>
                    );
                  })}
                </nav>
                {skillFilter && (
                  <nav className={s.filters} aria-label="Filtrer par compétence">
                    <Chip selected={!skill} onClick={() => setSkill("")}>
                      Toutes les compétences
                    </Chip>
                    {Object.entries(SEARCH_SKILLS)
                      .filter(
                        ([value]) =>
                          effectiveCategory === "activity" ||
                          !["grammar", "vocabulary"].includes(value),
                      )
                      .map(([value, title]) => {
                        const appearance = skillAppearance[value as SearchSkill],
                          Icon = appearance.icon;
                        return (
                          <Chip
                            key={value}
                            selected={skill === value}
                            icon={
                              <Icon
                                size={iconSize.md}
                                className={s.mark}
                                style={{ "--result-color": appearance.color } as CSSProperties}
                              />
                            }
                            onClick={() => setSkill(value as SearchSkill)}
                          >
                            {title}
                          </Chip>
                        );
                      })}
                  </nav>
                )}
                <div className={s.body} aria-busy={busy}>
                  {busy && (
                    <div className={s.notice}>
                      <LoadingRow>Recherche dans votre espace…</LoadingRow>
                    </div>
                  )}
                  {error && (
                    <div className={s.notice} role="alert">
                      <p className={ty.body}>{error}</p>
                      <ControlButton
                        size="row"
                        icon={<RefreshIcon size={iconSize.md} />}
                        onClick={changed}
                      >
                        Réessayer
                      </ControlButton>
                    </div>
                  )}
                  {reply && (
                    <>
                      <p className={`${ty.label} ${s.caption}`}>
                        {SEARCH_CATEGORIES[effectiveCategory]}
                        {skill && skillFilter ? ` · ${SEARCH_SKILLS[skill]}` : ""}
                        {" · "}
                        {query
                          ? `${reply.total} résultat${reply.total === 1 ? "" : "s"} dans votre espace`
                          : "votre espace, à portée de main"}
                      </p>
                      {!results.length && (
                        <div className={s.notice}>
                          <p className={ty.body}>Aucun contenu enregistré trouvé</p>
                          <p className={ty.meta}>
                            Essayez un autre terme
                            {suggestions.length
                              ? ", ou préparez quelque chose de nouveau ci-dessous."
                              : " ou une autre catégorie."}
                          </p>
                        </div>
                      )}
                      <div
                        className={s.results}
                        role="listbox"
                        aria-label="Résultats et créations"
                        id={`${id}-results`}
                      >
                        {results.map(row)}
                        {suggestions.length > 0 && (
                          <div className={s.creationCaption} role="presentation">
                            <span className={`${ty.label} ${s.withIcon}`}>
                              <AiIcon size={iconSize.sm} />
                              {query ? "Pour aller plus loin" : "Créer quelque chose"}
                            </span>
                            <span className={ty.meta}>Vous choisissez avant de lancer.</span>
                          </div>
                        )}
                        {suggestions.map((item, index) =>
                          row(item, results.length + index),
                        )}
                      </div>
                      {reply.total > results.length && (
                        <p className={`${ty.meta} ${s.caption}`}>
                          {results.length} sur {reply.total} résultats ·
                          Précisez votre recherche ou choisissez une catégorie.
                        </p>
                      )}
                    </>
                  )}
                </div>
                {!query && (
                  <div className={s.tip}>
                    <span className={ty.meta}>Cherchez aussi en anglais, ou essayez</span>
                    <Chip
                      icon={<SearchIcon size={iconSize.sm} />}
                      onClick={() => setQuery("grammaire: passé composé")}
                    >
                      grammaire: passé composé
                    </Chip>
                    <Chip
                      icon={<SearchIcon size={iconSize.sm} />}
                      onClick={() => setQuery("> réglages")}
                    >
                      &gt; réglages
                    </Chip>
                  </div>
                )}
              </>
            )}
            <footer className={s.footer}>
              <span className={ty.meta}>
                <kbd className={s.kbd}>↑</kbd> <kbd className={s.kbd}>↓</kbd> parcourir ·{" "}
                <kbd className={s.kbd}>Entrée</kbd> ouvrir · <kbd className={s.kbd}>Échap</kbd> fermer
              </span>
              <ControlButton
                variant="icon"
                aria-label="Réglages de la recherche"
                tooltip="Réglages de la recherche"
                onClick={() =>
                  activate({
                    id: "settings",
                    kind: "navigation",
                    title: "Expérimental",
                    description: "",
                    href: "/settings?tab=experimental",
                  })
                }
              >
                <SettingsIcon size={iconSize.md} />
              </ControlButton>
            </footer>
          </div>
        </dialog>,
        document.body,
      )}
    </>
  );
}
