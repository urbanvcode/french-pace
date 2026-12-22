// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import TextArea from "@/components/ui/TextArea";
import { SaveIcon, iconSize } from "@/components/ui/icons";
import { readJson } from "@/lib/schedule/planner";
import { useSavedText } from "@/lib/use-saved-text";
import type { ScheduleDayData } from "./ScheduleView";
import s from "./Planner.module.css";

/** A day's own notes. They save themselves a moment after the last word, and when the field is left. */
export default function DayNotes({ day, onNotes }: { day: ScheduleDayData; onNotes: (text: string) => Promise<void> }) {
  const [savedNotes, setSavedNotes] = useState(readJson<{ text?: string }>(day.notesJson, {}).text || "");
  // On this device at each keystroke, in the programme a moment later: a reload loses nothing.
  const [notes, setNotes, forgetNotes] = useSavedText(`day-notes:${day.id}`, savedNotes);
  const [noteSave, setNoteSave] = useState<"idle" | "saving" | "error">("idle");
  const noteState = noteSave !== "idle" ? noteSave : notes === savedNotes ? "saved" : "unsaved";
  const noteLine = useRef<Promise<unknown>>(Promise.resolve());
  // One save after the other, so the last text typed is the one that stays.
  function save() {
    const job = noteLine.current.then(async () => {
      setNoteSave("saving");
      try {
        await onNotes(notes);
        setSavedNotes(notes);
        forgetNotes(notes);
        setNoteSave("idle");
      } catch {
        setNoteSave("error");
      }
    });
    noteLine.current = job;
    return job;
  }
  useEffect(() => {
    if (notes === savedNotes) return;
    const timer = window.setTimeout(() => void save(), 900);
    return () => window.clearTimeout(timer);
    // A new text starts the wait; a failed save waits for the next word or the button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes]);

  return (
    <div className={`${s.notes} motion-fade-in`} data-part="notes">
      <TextArea
        label="Notes personnelles"
        rows={3}
        value={notes}
        placeholder="Une expression à retenir, un point à revoir…"
        onChange={(event) => {
          setNotes(event.target.value);
          setNoteSave((state) => (state === "error" ? "idle" : state));
        }}
        onBlur={() => {
          if (noteState === "unsaved") void save();
        }}
        status={
          <span className={s.noteStatus} data-state={noteState}>
            {noteState === "saving"
              ? "Enregistrement…"
              : noteState === "unsaved"
                ? "Modifications non enregistrées"
                : noteState === "error"
                  ? "Échec de l’enregistrement. Votre texte est conservé."
                  : "Notes enregistrées"}
            {(noteState === "error" || noteState === "unsaved") && (
              <ControlButton
                variant="quiet"
                size="row"
                icon={<SaveIcon size={iconSize.md} />}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => void save()}
              >
                Enregistrer à nouveau
              </ControlButton>
            )}
          </span>
        }
      />
    </div>
  );
}
