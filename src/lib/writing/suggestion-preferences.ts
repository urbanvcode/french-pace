// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useState } from "react";
import {
  defaultSuggestionTypes,
  sanitizeSuggestionTypes,
  type SuggestionType,
  type SuggestionTypes,
} from "./suggestion-types";
export const WRITING_SUGGESTIONS_KEY = "frenchprep:writing-suggestions";
const event = "frenchprep:writing-suggestions";
type Preferences = {
  enabled: boolean;
  hints: boolean;
  overrides: Record<string, boolean>;
  learned: Record<string, number>;
  types: SuggestionTypes;
  typeOverrides: Record<string, Partial<SuggestionTypes>>;
};
const defaults: Preferences = {
  enabled: true,
  hints: true,
  overrides: {},
  learned: {},
  types: defaultSuggestionTypes,
  typeOverrides: {},
};
let sessionPreferences = defaults;
function read(): Preferences {
  try {
    const value = JSON.parse(
      localStorage.getItem(WRITING_SUGGESTIONS_KEY) || "{}",
    );
    const overrides = Object.fromEntries(
      Object.entries(
        value.overrides && typeof value.overrides === "object"
          ? value.overrides
          : {},
      )
        .filter(([key, item]) => key.length <= 200 && typeof item === "boolean")
        .slice(-200),
    ) as Record<string, boolean>;
    const learned = Object.fromEntries(
      Object.entries(
        value.learned && typeof value.learned === "object" ? value.learned : {},
      )
        .filter(
          ([key, item]) =>
            key.length <= 180 &&
            typeof item === "number" &&
            Number.isInteger(item) &&
            item >= -15 &&
            item <= 15,
        )
        .slice(-100),
    ) as Record<string, number>;
    return {
      enabled: typeof value.enabled === "boolean" ? value.enabled : true,
      hints: typeof value.hints === "boolean" ? value.hints : true,
      overrides,
      learned,
      types: {
        ...defaultSuggestionTypes,
        ...sanitizeSuggestionTypes(value.types),
      },
      typeOverrides: Object.fromEntries(
        Object.entries(
          value.typeOverrides && typeof value.typeOverrides === "object"
            ? value.typeOverrides
            : {},
        )
          .filter(([key]) => key.length <= 200)
          .slice(-200)
          .map(([key, item]) => [key, sanitizeSuggestionTypes(item)]),
      ),
    };
  } catch {
    return sessionPreferences;
  }
}
function write(value: Preferences) {
  sessionPreferences = value;
  try {
    localStorage.setItem(WRITING_SUGGESTIONS_KEY, JSON.stringify(value));
  } catch {
    /* session-only if storage is unavailable */
  }
  window.dispatchEvent(new CustomEvent(event, { detail: value }));
}
export function useWritingSuggestionsPreference(editorKey?: string) {
  const [value, setValue] = useState(defaults);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setValue(read());
    setReady(true);
    const sync = (e: Event) =>
      setValue((e as CustomEvent<Preferences>).detail || read());
    const storage = (e: StorageEvent) => {
      if (e.key === WRITING_SUGGESTIONS_KEY || e.key === null) setValue(read());
    };
    window.addEventListener(event, sync);
    window.addEventListener("storage", storage);
    return () => {
      window.removeEventListener(event, sync);
      window.removeEventListener("storage", storage);
    };
  }, []);
  const override =
    editorKey &&
    Object.prototype.hasOwnProperty.call(value.overrides, editorKey);
  return {
    ready,
    enabled: override ? value.overrides[editorKey!] : value.enabled,
    globalEnabled: value.enabled,
    hints: value.hints,
    toggleHints: () => write({ ...read(), hints: !value.hints }),
    overridden: !!override,
    learned: value.learned,
    types: {
      ...value.types,
      ...(editorKey ? value.typeOverrides[editorKey] : {}),
    },
    globalTypes: value.types,
    typesOverridden:
      !!editorKey &&
      Object.keys(value.typeOverrides[editorKey] || {}).length > 0,
    setType: (type: SuggestionType, enabled: boolean) => {
      const current = read();
      if (editorKey)
        write({
          ...current,
          typeOverrides: {
            ...current.typeOverrides,
            [editorKey]: {
              ...current.typeOverrides[editorKey],
              [type]: enabled,
            },
          },
        });
      else write({ ...current, types: { ...current.types, [type]: enabled } });
    },
    resetEditor: () => {
      if (!editorKey) return;
      const current = read(),
        overrides = { ...current.overrides },
        typeOverrides = { ...current.typeOverrides };
      delete overrides[editorKey];
      delete typeOverrides[editorKey];
      write({ ...current, overrides, typeOverrides });
    },
    toggle: () => {
      if (editorKey)
        write({
          ...read(),
          overrides: {
            ...read().overrides,
            [editorKey]: !(override
              ? value.overrides[editorKey]
              : value.enabled),
          },
        });
    },
    setGlobal: (enabled: boolean) => write({ ...read(), enabled }),
    resetOverrides: () =>
      write({ ...read(), overrides: {}, typeOverrides: {} }),
    resetLearning: () => write({ ...read(), learned: {} }),
    learn: (key: string, delta: number) => {
      const current = read(),
        learned = { ...current.learned };
      const count = Math.max(
        -15,
        Math.min(15, (Object.hasOwn(learned, key) ? learned[key] : 0) + delta),
      );
      delete learned[key];
      learned[key] = count;
      const bounded = Object.fromEntries(Object.entries(learned).slice(-100));
      write({ ...current, learned: bounded });
    },
  };
}
