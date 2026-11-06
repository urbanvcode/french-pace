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
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  BookText,
  ChevronRight,
  Compass,
  CornerDownLeft,
  FlaskConical,
  GraduationCap,
  Layers,
  List,
  MessageCircle,
  Newspaper,
  Search,
  Settings2,
  Delete,
} from "lucide-react";
import { AddIcon, AiIcon, CloseIcon, CorrectIcon, LoadingIcon } from "@/components/ui/icons";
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
import TooltipButton from "@/components/ui/TooltipButton";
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
  const close = useCallback(() => {
    dialog.current?.close();
    setOpen(false);
  }, []);
  const show = useCallback(() => {
    origin.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setOpen(true);
  }, []);
  useEffect(() => {
    if (!ready || !prefs.spotlight.enabled) return;
    const key = (event: KeyboardEvent) => {
      if (event.isComposing || event.repeat) return;
      if (matchesSearchShortcut(event, prefs.spotlight.shortcut)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (open) close();
        else show();
      } else if (open && event.key === "Escape") {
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
  const label =
    prefs.spotlight.shortcut === "none"
      ? null
      : SEARCH_SHORTCUTS[prefs.spotlight.shortcut];
  if (!ready || !prefs.spotlight.enabled) return null;
  function row(item: SearchItem, index: number) {
    const appearance = item.skill
      ? skillAppearance[item.skill]
      : categoryAppearance[item.kind];
    const Icon = item.create ? AddIcon : appearance.icon;
    return (
      <button
        type="button"
        id={`${id}-item-${index}`}
        key={item.id}
        role="option"
        aria-selected={active === index}
        className={`${s.result} ${active === index ? s.selected : ""}`}
        onPointerMove={() => setActive(index)}
        onClick={() => activate(item)}
      >
        <span
          className={s.resultIcon}
          style={{ "--result-color": appearance.color } as CSSProperties}
        >
          <Icon size={19} />
        </span>
        <span className={s.copy}>
          <strong>{item.title}</strong>
          <small>{item.description}</small>
        </span>
        <span className={s.resultAction}>
          {item.create
            ? "Configurer"
            : item.wordId
              ? "Ouvrir ici"
              : item.skill
                ? SEARCH_SKILLS[item.skill]
                : SEARCH_CATEGORIES[item.kind]}
          {item.wordId ? (
            <BookOpen size={14} />
          ) : item.create ? (
            <ChevronRight size={14} />
          ) : (
            <ArrowUpRight size={14} />
          )}
        </span>
      </button>
    );
  }
  return (
    <>
      {prefs.spotlight.showTrigger && (
        <button
          type="button"
          className={s.trigger}
          aria-label="Recherche universelle"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={show}
        >
          <Search size={16} />
          <span>Rechercher partout</span>
          <span className={s.beta}>Expérimental</span>
          {label && <kbd>{label}</kbd>}
        </button>
      )}
      {createPortal(
        <dialog
          ref={dialog}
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
              <span id={`${id}-title`}>
                <Search size={15} /> Recherche universelle{" "}
                <span className={s.beta}>
                  <FlaskConical size={10} /> Expérimental
                </span>
              </span>
              <TooltipButton
                type="button"
                className={s.iconButton}
                aria-label="Fermer la recherche"
                tooltip="Fermer la recherche · Échap"
                onClick={close}
              >
                <CloseIcon size={18} />
              </TooltipButton>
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
                  <Search size={23} />
                  <input
                    ref={input}
                    role="combobox"
                    aria-label="Rechercher partout"
                    aria-controls={`${id}-results`}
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
                  />
                  {query && (
                    <TooltipButton
                      type="button"
                      className={s.clearButton}
                      aria-label="Effacer la recherche"
                      tooltip="Effacer le texte, garder la recherche ouverte"
                      onClick={() => {
                        setQuery("");
                        input.current?.focus();
                      }}
                    >
                      <Delete size={16} />
                      <span>Effacer</span>
                    </TooltipButton>
                  )}
                </div>
                <nav className={s.filters} aria-label="Filtrer la recherche">
                  {Object.entries(SEARCH_CATEGORIES).map(([value, title]) => {
                    const appearance =
                      categoryAppearance[value as SearchCategory];
                    const Icon = appearance.icon;
                    return (
                      <TooltipButton
                        type="button"
                        key={value}
                        aria-label={title}
                        tooltip={title}
                        style={
                          {
                            "--category-color": appearance.color,
                          } as CSSProperties
                        }
                        aria-pressed={effectiveCategory === value}
                        onClick={() => {
                          setQuery(searchIntent(query).query);
                          setCategory(value as SearchCategory);
                          setSkill("");
                        }}
                      >
                        <Icon size={19} />
                      </TooltipButton>
                    );
                  })}
                </nav>
                {(effectiveCategory === "activity" ||
                  effectiveCategory === "lesson") && (
                  <nav className={s.skills} aria-label="Filtrer par compétence">
                    <button
                      type="button"
                      aria-pressed={!skill}
                      onClick={() => setSkill("")}
                    >
                      Toutes les compétences
                    </button>
                    {Object.entries(SEARCH_SKILLS)
                      .filter(
                        ([value]) =>
                          effectiveCategory === "activity" ||
                          !["grammar", "vocabulary"].includes(value),
                      )
                      .map(([value, label]) => {
                        const appearance =
                            skillAppearance[value as SearchSkill],
                          Icon = appearance.icon;
                        return (
                          <TooltipButton
                            key={value}
                            aria-label={label}
                            tooltip={label}
                            aria-pressed={skill === value}
                            style={
                              {
                                "--category-color": appearance.color,
                              } as CSSProperties
                            }
                            onClick={() => setSkill(value as SearchSkill)}
                          >
                            <Icon size={16} />
                            <span>{label}</span>
                          </TooltipButton>
                        );
                      })}
                  </nav>
                )}
                <div className={s.body} aria-busy={busy}>
                  {busy && (
                    <div className={s.loading} role="status">
                      <LoadingIcon size={20} className={s.spin} /> Recherche
                      dans votre espace…
                    </div>
                  )}
                  {error && (
                    <div className={s.empty} role="alert">
                      <p>{error}</p>
                      <button
                        className={s.back}
                        type="button"
                        onClick={changed}
                      >
                        Réessayer
                      </button>
                    </div>
                  )}
                  {reply && (
                    <>
                      <div className={s.caption}>
                        <span>
                          {SEARCH_CATEGORIES[effectiveCategory]}
                          {skill &&
                          (effectiveCategory === "activity" ||
                            effectiveCategory === "lesson")
                            ? ` · ${SEARCH_SKILLS[skill]}`
                            : ""}
                        </span>
                        {" · "}
                        {query
                          ? `${reply.total} résultat${reply.total === 1 ? "" : "s"} dans votre espace`
                          : "VOTRE ESPACE, À PORTÉE DE MAIN"}
                      </div>
                      {!results.length && (
                        <div className={s.empty}>
                          <Search size={22} />
                          <strong>Aucun contenu enregistré trouvé</strong>
                          <p>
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
                          <div
                            className={s.creationCaption}
                            role="presentation"
                          >
                            <AiIcon size={13} />
                            <span>
                              {query
                                ? "POUR ALLER PLUS LOIN"
                                : "CRÉER QUELQUE CHOSE"}
                              <small>Vous choisissez avant de lancer.</small>
                            </span>
                          </div>
                        )}
                        {suggestions.map((item, index) =>
                          row(item, results.length + index),
                        )}
                      </div>
                      {reply.total > results.length && (
                        <p className={s.limit}>
                          {results.length} sur {reply.total} résultats ·
                          Précisez votre recherche ou choisissez une catégorie.
                        </p>
                      )}
                    </>
                  )}
                </div>
                {!query && (
                  <p className={s.tip}>
                    Cherchez aussi en anglais, essayez{" "}
                    <button
                      onClick={() => setQuery("grammaire: passé composé")}
                    >
                      grammaire: passé composé
                    </button>{" "}
                    ou{" "}
                    <button onClick={() => setQuery("> réglages")}>
                      &gt; réglages
                    </button>
                    .
                  </p>
                )}
              </>
            )}
            <footer className={s.footer}>
              <span>
                <ArrowUp size={11} />
                <ArrowDown size={11} /> parcourir <CornerDownLeft size={12} />{" "}
                ouvrir <kbd>Esc</kbd> fermer
              </span>
              <button
                type="button"
                aria-label="Réglages de la recherche"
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
                <Settings2 size={14} />
                <span>Réglages</span>
              </button>
            </footer>
          </div>
        </dialog>,
        document.body,
      )}
    </>
  );
}
