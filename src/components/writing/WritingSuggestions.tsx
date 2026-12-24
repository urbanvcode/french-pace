// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import type { WritingActivityContext } from "@/lib/writing/activity-context";
import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { AiIcon, ConstructionIcon, PhrasesIcon, SavedWordIcon, WordIcon, iconSize, partOfSpeechIcons } from "@/components/ui/icons";
import { motionMs } from "@/lib/motion";
import SurfaceButton from "@/components/ui/SurfaceButton";
import ControlButton from "@/components/ui/ControlButton";
import WritingSuggestionOptions from "./WritingSuggestionOptions";
import { suggestionType } from "@/lib/writing/suggestion-types";
import { useWritingSuggestionsPreference } from "@/lib/writing/suggestion-preferences";
import { suggestionKey, type WritingSuggestion } from "@/lib/writing/suggestions";
import s from "./WritingSuggestions.module.css";

/** What a suggestion is, said in front of it: its part of speech for one word, or that it is an expression. */
function kindOf(item: WritingSuggestion) {
  const type = suggestionType(item);
  if (type === "expression" || /\s/u.test(item.text.trim())) return type === "construction" ? "grammaire" : "expression";
  return item.part || (type === "construction" ? "grammaire" : "mot");
}
/** Its picture, quiet in front of the word; its name comes when it is pointed at. */
function Kind({ name }: { name: string }) {
  const Icon = name === "expression" || name === "locution" ? PhrasesIcon : name === "grammaire" ? ConstructionIcon : partOfSpeechIcons[name] ?? WordIcon;
  return <span className={s.kind} title={name[0].toUpperCase() + name.slice(1)}><Icon size={iconSize.md} aria-hidden="true" /></span>;
}
/** What a rule says, in marks: its name, then the pattern it follows. */
const RULES: [RegExp, string, string[]][] = [
  [/hypothèse|si \+ imparfait/i, "Hypothèse", ["si", "imparfait", "conditionnel"]],
  [/subjonctif/i, "Subjonctif", ["que", "subjonctif"]],
  [/participe passé/i, "Participe passé", ["avoir / être", "participe"]],
  [/présent de l’indicatif/i, "Présent", ["sujet", "verbe accordé"]],
  [/s’accorde avec le sujet/i, "Accord", ["sujet", "verbe"]],
  [/^à est suivi/i, "Infinitif", ["à", "infinitif"]],
  [/^de est suivi/i, "Infinitif", ["de", "infinitif"]],
  [/besoin de/i, "Construction", ["avoir besoin de", "nom / infinitif"]],
  [/construit avec de/i, "Construction", ["de", "nom / infinitif"]],
  [/poli/i, "Politesse", ["conditionnel"]],
  [/conditionnel/i, "Conditionnel", ["sujet", "verbe accordé"]],
  [/proposition relative/i, "Relative", ["nom", "pronom", "phrase"]],
];
type Field = HTMLTextAreaElement | HTMLInputElement;
type View = {
  field: Field;
  value: string;
  cursor: number;
  items: WritingSuggestion[];
  selected: number;
};
function caretPosition(field: Field) {
  const style = getComputedStyle(field),
    rect = field.getBoundingClientRect();
  const mirror = document.createElement("div");
  for (const property of [
    "font",
    "fontSize",
    "fontFamily",
    "fontWeight",
    "lineHeight",
    "letterSpacing",
    "padding",
    "border",
    "boxSizing",
    "textIndent",
    "tabSize",
    "wordSpacing",
  ])
    mirror.style.setProperty(
      property.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`),
      style.getPropertyValue(
        property.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`),
      ),
    );
  Object.assign(mirror.style, {
    position: "fixed",
    visibility: "hidden",
    width: `${field.clientWidth}px`,
    whiteSpace: field instanceof HTMLTextAreaElement ? "pre-wrap" : "pre",
    overflowWrap: "break-word",
    top: "0",
    left: "0",
    border: "0",
  });
  mirror.textContent = field.value.slice(0, field.selectionStart || 0);
  const marker = document.createElement("span");
  marker.textContent = "\u200b";
  mirror.append(marker);
  document.body.append(mirror);
  const point = marker.getBoundingClientRect(),
    origin = mirror.getBoundingClientRect();
  const x = rect.left + point.left - origin.left - field.scrollLeft;
  const y = rect.top + point.top - origin.top - field.scrollTop;
  mirror.remove();
  return {
    x: Math.max(rect.left, Math.min(x, rect.right - 20)),
    y,
    line: parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.5,
    rect,
  };
}
/** What of a suggestion is already written. */
const typedOf = (view: View, item: WritingSuggestion) => {
  const written = view.value.slice(view.cursor - item.deleteBefore, view.cursor);
  return item.text.toLowerCase().startsWith(written.toLowerCase()) ? item.text.slice(0, written.length) : "";
};
/** Under the list, only when there is something to learn: the rule at work, as a pattern and in words. */
function About({ item, why }: { item: WritingSuggestion; why: boolean }) {
  const hint = item.hint?.replace(/[«»<>]/g, "").replace(/\s+/g, " ").trim();
  const rule = hint ? RULES.find(([pattern]) => pattern.test(hint)) : undefined;
  if (!rule && !(why && hint)) return null;
  return (
    <div className={s.about} aria-live="polite">
      {rule && <span className={s.rule}><em><ConstructionIcon size={iconSize.sm} aria-hidden="true" />{rule[1]}</em>{rule[2].map((piece, index) => <b key={piece}>{index > 0 && <u aria-hidden="true">+</u>}{piece}</b>)}</span>}
      {why && hint && <small>{hint}</small>}
    </div>
  );
}

/**
 * Suggestions while you write (redrawn 23 Dec 2026): the word finishes itself in pale ink, and the other
 * choices stand in a small card under it. Tab takes the first, the arrows choose, Échap puts them away.
 */
export default function WritingSuggestions({
  scope,
  editorKey,
  activity,
  disabled,
  onInsert,
}: {
  scope: RefObject<HTMLElement | null>;
  editorKey: string;
  activity?: WritingActivityContext;
  disabled?: boolean;
  onInsert: (value: string, field: Field) => void;
}) {
  const activityRef = useRef(activity);
  activityRef.current = activity;
  const preference = useWritingSuggestionsPreference(editorKey);
  const preferenceRef = useRef(preference);
  preferenceRef.current = preference;
  const typesKey = JSON.stringify(preference.types);
  const insertRef = useRef(onInsert);
  insertRef.current = onInsert;
  const [view, setView] = useState<View | null>(null);
  const side = useRef<{ key: string; below: boolean } | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  // The popup stays mounted for its exit motion after Escape or an insertion.
  const [leaving, setLeaving] = useState<View | null>(null);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const shown = view ?? leaving;
  function dismiss() {
    const current = viewRef.current;
    clearTimeout(leaveTimer.current);
    setView(null);
    if (!current) return;
    setLeaving(current);
    leaveTimer.current = setTimeout(
      () => setLeaving(null),
      motionMs("--motion-exit"),
    );
  }
  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;
  useEffect(() => () => clearTimeout(leaveTimer.current), []);
  useEffect(() => {
    if (view) {
      clearTimeout(leaveTimer.current);
      setLeaving(null);
    }
  }, [view]);
  const [notice, setNotice] = useState("");
  const ghost = useRef<HTMLSpanElement>(null);
  const popup = useRef<HTMLDivElement>(null),
    id = useId();
  const invalidate = useRef<() => void>(() => {});
  const vocabularyRevision = useRef(0);
  const vocabularyLoaded = useRef(-1);
  useEffect(() => {
    const changed = () => {
      vocabularyRevision.current++;
    };
    window.addEventListener("frenchprep:vocabulary-changed", changed);
    return () =>
      window.removeEventListener("frenchprep:vocabulary-changed", changed);
  }, []);
  function accept(index: number) {
    const current = viewRef.current;
    if (!current || disabled || !preferenceRef.current.enabled) return;
    const { field, value, cursor } = current,
      item = current.items[index];
    if (
      !item ||
      !preferenceRef.current.types[suggestionType(item)] ||
      field.value !== value ||
      field.selectionStart !== cursor ||
      field.selectionEnd !== cursor ||
      field.disabled ||
      field.readOnly
    ) {
      setView(null);
      return;
    }
    const start = cursor - item.deleteBefore,
      end = cursor + item.deleteAfter;
    if (start < 0 || end > value.length) return;
    const next = value.slice(0, start) + item.text + value.slice(end);
    if (field.maxLength >= 0 && next.length > field.maxLength) {
      setNotice("La suggestion dépasse la longueur autorisée.");
      return;
    }
    invalidate.current();
    insertRef.current(next, field);
    preferenceRef.current.learn(suggestionKey(item.text), 2);
    dismissRef.current();
    setNotice(`Suggestion insérée : ${item.text}`);
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(
        start + item.text.length,
        start + item.text.length,
      );
    });
  }
  const acceptRef = useRef(accept);
  acceptRef.current = accept;
  useEffect(() => {
    setView(null);
    if (
      !preference.ready ||
      !preference.enabled ||
      !Object.values(preference.types).some(Boolean) ||
      disabled
    ) {
      setView(null);
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined,
      controller: AbortController | undefined,
      version = 0,
      composing = false,
      dismissed = "";
    const valid = (target: EventTarget | null): target is Field =>
      (target instanceof HTMLTextAreaElement ||
        target instanceof HTMLInputElement) &&
      !!scope.current?.contains(target) &&
      !target.disabled &&
      !target.readOnly &&
      !(
        target instanceof HTMLInputElement &&
        !["text", "search"].includes(target.type)
      );
    const cancel = () => {
      clearTimeout(timer);
      controller?.abort();
      version++;
    };
    invalidate.current = cancel;
    const schedule = (event?: Event) => {
      if (
        event?.target instanceof Node &&
        popup.current?.contains(event.target)
      )
        return;
      const field =
        event?.target && valid(event.target)
          ? event.target
          : document.activeElement;
      cancel();
      if (
        !valid(field) ||
        composing ||
        field.selectionStart !== field.selectionEnd
      ) {
        setView(null);
        return;
      }
      const value = field.value,
        cursor = field.selectionStart ?? value.length;
      if (dismissed === `${value}:${cursor}`) return;
      if (
        !value
          .slice(Math.max(0, cursor - 500), cursor)
          .match(/[\p{L}\p{M}]{2}/u)
      ) {
        setView(null);
        return;
      }
      setView(null);
      const current = version;
      timer = setTimeout(async () => {
        controller = new AbortController();
        try {
          const requestedVocabulary = vocabularyRevision.current;
          const response = await fetch("/api/writing/suggestions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              before: value.slice(Math.max(0, cursor - 500), cursor),
              after: value.slice(cursor, cursor + 80),
              learned: preferenceRef.current.learned,
              activity: activityRef.current,
              types: preferenceRef.current.types,
              refreshVocabulary:
                requestedVocabulary !== vocabularyLoaded.current,
            }),
          });
          if (!response.ok) throw new Error("Suggestions indisponibles");
          const data = await response.json();
          data.suggestions = data.suggestions.filter(
            (item: WritingSuggestion) =>
              preferenceRef.current.types[suggestionType(item)],
          );
          vocabularyLoaded.current = requestedVocabulary;
          if (
            current === version &&
            document.activeElement === field &&
            field.value === value &&
            field.selectionStart === cursor &&
            data.suggestions.length
          )
            setView({
              field,
              value,
              cursor,
              items: data.suggestions,
              selected: -1,
            });
        } catch (error) {
          if (
            !(error instanceof DOMException && error.name === "AbortError") &&
            current === version
          )
            setNotice(
              "Suggestions locales indisponibles. Vous pouvez continuer à écrire.",
            );
        }
      }, 180);
    };
    const keydown = (event: KeyboardEvent) => {
      if (!valid(event.target) || event.isComposing || composing) return;
      const current = viewRef.current;
      if (!current || current.field !== event.target) return;
      if (event.key === "Escape") {
        event.preventDefault();
        dismissed = `${current.value}:${current.cursor}`;
        preferenceRef.current.learn(
          suggestionKey(current.items[Math.max(current.selected, 0)].text),
          -1,
        );
        cancel();
        dismissRef.current();
      } else if (["ArrowDown", "ArrowUp"].includes(event.key)) {
        event.preventDefault();
        const next =
          current.selected < 0
            ? event.key === "ArrowDown"
              ? 0
              : current.items.length - 1
            : (current.selected +
                (event.key === "ArrowDown" ? 1 : current.items.length - 1)) %
              current.items.length;
        setView({ ...current, selected: next });
      } else if (
        (event.key === "Tab" && !event.shiftKey) ||
        (event.key === "Enter" && current.selected >= 0)
      ) {
        event.preventDefault();
        acceptRef.current(Math.max(current.selected, 0));
      }
    };
    const selection = () => {
      const current = viewRef.current;
      if (
        current &&
        current.field === document.activeElement &&
        current.cursor === current.field.selectionStart &&
        current.field.selectionStart === current.field.selectionEnd
      )
        return;
      schedule();
    };
    const blur = (event: FocusEvent) => {
      if (valid(event.target)) {
        cancel();
        setView(null);
      }
    };
    const start = () => {
      composing = true;
      cancel();
      setView(null);
    };
    const end = (event: Event) => {
      composing = false;
      schedule(event);
    };
    document.addEventListener("input", schedule);
    document.addEventListener("focusin", schedule);
    document.addEventListener("click", schedule);
    document.addEventListener("selectionchange", selection);
    document.addEventListener("keydown", keydown, true);
    document.addEventListener("focusout", blur);
    document.addEventListener("compositionstart", start);
    document.addEventListener("compositionend", end);
    return () => {
      cancel();
      document.removeEventListener("input", schedule);
      document.removeEventListener("focusin", schedule);
      document.removeEventListener("click", schedule);
      document.removeEventListener("selectionchange", selection);
      document.removeEventListener("keydown", keydown, true);
      document.removeEventListener("focusout", blur);
      document.removeEventListener("compositionstart", start);
      document.removeEventListener("compositionend", end);
    };
  }, [scope, preference.ready, preference.enabled, disabled, typesKey]);
  useLayoutEffect(() => {
    if (!shown || !popup.current) return;
    const view = shown;
    const box = popup.current;
    const place = () => {
      if (!view.field.isConnected) {
        setView(null);
        setLeaving(null);
        return;
      }
      const caret = caretPosition(view.field),
        height = box.offsetHeight;
      if (
        caret.y < caret.rect.top ||
        caret.y > caret.rect.bottom ||
        caret.rect.bottom < 0 ||
        caret.rect.top > innerHeight
      ) {
        setView(null);
        setLeaving(null);
        return;
      }
      // Keep the chosen side while the caret stays put: a taller popup (an explanation
      // for the selected item) must not flip it under a resting pointer.
      const key = `${view.cursor}:${view.value.length}`;
      if (side.current?.key !== key)
        side.current = {
          key,
          below: caret.y + caret.line + height + 12 <= innerHeight,
        };
      box.dataset.side = side.current.below ? "below" : "above";
      box.style.left = `${Math.max(8, Math.min(caret.x - 24, innerWidth - box.offsetWidth - 8))}px`;
      box.style.top = `${Math.max(8, Math.min(side.current.below ? caret.y + caret.line + 6 : caret.y - height - 6, innerHeight - height - 8))}px`;
      // The pale end of the word stands on the text itself, where the next letter would be.
      const pale = ghost.current;
      if (pale) {
        const style = getComputedStyle(view.field);
        pale.style.font = style.font;
        pale.style.letterSpacing = style.letterSpacing;
        pale.style.lineHeight = `${caret.line}px`;
        pale.style.left = `${caret.x - box.offsetLeft}px`;
        pale.style.top = `${caret.y - box.offsetTop - (caret.line - parseFloat(style.fontSize) * 1.21) / 2}px`;
        pale.hidden = caret.x + pale.offsetWidth > caret.rect.right - parseFloat(style.paddingRight || "0");
      }
    };
    box.showPopover();
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [shown, preference.hints]);
  useEffect(() => {
    if (!view) return;
    const field = view.field;
    const attributes = [
      "aria-controls",
      "aria-expanded",
      "aria-autocomplete",
      "aria-activedescendant",
    ] as const;
    const previous = attributes.map((key) => field.getAttribute(key));
    field.setAttribute("aria-controls", id);
    field.setAttribute("aria-expanded", "true");
    field.setAttribute("aria-autocomplete", "list");
    if (view.selected >= 0)
      field.setAttribute("aria-activedescendant", `${id}-${view.selected}`);
    return () =>
      attributes.forEach((key, index) => {
        if (previous[index] === null) field.removeAttribute(key);
        else field.setAttribute(key, previous[index]!);
      });
  }, [view, id]);
  const label = preference.enabled
    ? "Désactiver les suggestions"
    : "Activer les suggestions";
  const chosen = shown?.items[Math.max(0, shown.selected)];
  const start = shown && chosen ? typedOf(shown, chosen) : "";
  // Only at the end of a line, and only when what is written is its beginning.
  const pale = view && chosen && !view.value.slice(view.cursor).split("\n")[0] && (start || !chosen.deleteBefore) ? chosen.text.slice(start.length) : "";
  return (
    <>
      <span className={s.control} role="group" aria-label="Aides à l’écriture">
        <ControlButton
          variant="quiet"
          size="row"
          className={s.power}
          icon={<AiIcon size={iconSize.md} aria-hidden="true" />}
          tooltip={`${label}${preference.overridden ? " · choix de cet éditeur" : " · préférence générale"}`}
          aria-label={label}
          aria-pressed={preference.enabled}
          disabled={disabled || !preference.ready}
          onClick={() => {
            invalidate.current();
            setView(null);
            preference.toggle();
          }}
        >
          {preference.enabled ? "Suggestions" : "Sans suggestions"}
        </ControlButton>
        <WritingSuggestionOptions preference={preference} disabled={disabled} />
      </span>
      <span className={s.srOnly} role="status" aria-live="polite">
        {notice}
      </span>
      {shown && chosen &&
        createPortal(
          <div ref={popup} popover="manual" className={`${s.popup} ${view ? "motion-fade-in" : "motion-exit"}`} data-closing={view ? undefined : ""}>
            {pale && <span ref={ghost} className={s.ghost} aria-hidden="true">{pale}</span>}
            <div className={s.card}>
              <div id={id} role="listbox" className={s.list} aria-label="Suggestions de mots et expressions">
                {shown.items.map((item, index) => {
                  const written = typedOf(shown, item), on = item === chosen, mine = item.kind === "saved";
                  return (
                    <SurfaceButton
                      key={`${item.text}:${index}`}
                      id={`${id}-${index}`}
                      role="option"
                      className={s.option}
                      data-on={on || undefined}
                      aria-label={item.text}
                      aria-description={mine ? `${kindOf(item)}, dans mon vocabulaire` : kindOf(item)}
                      aria-selected={shown.selected === index}
                      tabIndex={-1}
                      onPointerDown={(event) => event.preventDefault()}
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseMove={() => view && view.selected !== index && setView({ ...view, selected: index })}
                      onClick={() => view && accept(index)}
                    >
                      <Kind name={kindOf(item)} />
                      <span className={s.text}><i>{written}</i>{item.text.slice(written.length)}</span>
                      {mine && <span className={s.saved} title="Dans mon vocabulaire"><SavedWordIcon size={iconSize.sm} aria-hidden="true" /></span>}
                      {on && <kbd aria-hidden="true">Tab</kbd>}
                    </SurfaceButton>
                  );
                })}
              </div>
              {/* Under the list, not inside it: the rows never move under a resting pointer. */}
              <About item={chosen} why={preference.hints} />
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
