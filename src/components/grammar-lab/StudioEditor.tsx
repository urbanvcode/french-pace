// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useRef, type ChangeEvent } from "react";
import AccentKeyboard from "@/components/AccentKeyboard";
import type { WritingActivityContext } from "@/lib/writing/activity-context";
import s from "./StudioViewer.module.css";

/** The same accent and word-completion tools as writing, scoped to one field. */
export default function StudioEditor({
  value,
  onChange,
  label,
  editorKey,
  activity,
  multiline = false,
  maxLength = 600,
  placeholder = "Écrivez votre réponse…",
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  editorKey: string;
  activity?: WritingActivityContext;
  multiline?: boolean;
  maxLength?: number;
  placeholder?: string;
  id: string;
}) {
  const scope = useRef<HTMLDivElement>(null);
  const props = {
    id,
    value,
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(e.target.value),
    maxLength,
    placeholder,
    lang: "fr",
    autoComplete: "off",
    spellCheck: false,
    "aria-label": label,
  };
  return (
    <div ref={scope} className={s.editor}>
      {multiline ? <textarea {...props} rows={4} /> : <input {...props} />}
      <AccentKeyboard
        scope={scope}
        suggestionsKey={editorKey}
        suggestionContext={activity}
        onInsert={onChange}
        revealOnFocus
      />
    </div>
  );
}
