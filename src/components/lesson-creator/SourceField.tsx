// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import { AudioFileIcon, LinkIcon, ReadingSheetIcon, SourceIcon, iconSize } from "@/components/ui/icons";
import FilePicker from "@/components/ui/FilePicker";
import TextArea from "@/components/ui/TextArea";
import TextField from "@/components/ui/TextField";
import { classifySourceInput } from "@/lib/ingestion/classify-source";
import s from "./SourceField.module.css";

const linkNames = { rfi: "Lien RFI reconnu", youtube: "Vidéo YouTube reconnue", article: "Article reconnu" } as const;

/** What the field understood, in words, so the learner knows before creating anything. */
export function describeSource(value: string, file: File | null) {
  if (file) return `Fichier audio · ${file.name} · ${(file.size / 1024 / 1024).toFixed(1)} Mo`;
  const guess = classifySourceInput(value);
  if (guess.kind === "link") return linkNames[guess.source];
  if (guess.kind === "text")
    return guess.ready ? `Texte reconnu · ${guess.words} mots` : "Ce texte est un peu court : collez un passage complet.";
  return "Collez un lien ou un texte, ou joignez un fichier audio.";
}

export function sourceFieldReady(value: string, file: File | null) {
  if (file) return true;
  const guess = classifySourceInput(value);
  return guess.kind === "link" || (guess.kind === "text" && guess.ready);
}

/**
 * The one source field (7.6, rebuilt in 12.1): a link, some text, or an audio file. With a file
 * chosen the same box holds its transcript, and it only promises an automatic one when a
 * connection set up here can really listen to audio. Under it, one line says what it understood,
 * with the mark of that kind of document.
 */
export default function SourceField({
  value,
  onValue,
  file,
  onFile,
  title,
  onTitle,
  allowFile = true,
}: {
  value: string;
  onValue: (value: string) => void;
  file: File | null;
  onFile: (file: File | null) => void;
  /** A pasted text's title, offered once the field holds a text. */
  title?: string;
  onTitle?: (value: string) => void;
  /** Reading has no audio: the file button stays out. */
  allowFile?: boolean;
}) {
  // Unknown until the answer arrives: nothing is promised meanwhile.
  const [canTranscribe, setCanTranscribe] = useState<boolean | null>(null);
  useEffect(() => {
    if (!file) return;
    let live = true;
    fetch("/api/lessons/capabilities", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => live && setCanTranscribe(!!data.transcription))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [file]);

  const guess = classifySourceInput(value);
  const Mark = file ? AudioFileIcon : guess.kind === "link" ? LinkIcon : guess.kind === "text" ? ReadingSheetIcon : SourceIcon;
  const recognised = !!file || guess.kind === "link" || (guess.kind === "text" && guess.ready);
  return (
    <div className={s.wrap}>
      <TextArea
        label={file ? "Transcription · facultative" : allowFile ? "Lien, texte ou fichier audio" : "Lien ou texte"}
        rows={file ? 4 : 6}
        value={value}
        onChange={(event) => onValue(event.target.value)}
        placeholder={
          file
            ? canTranscribe
              ? "Laissez vide pour la transcrire automatiquement."
              : "Collez ici la transcription du fichier."
            : "Collez un lien (RFI, article, YouTube) ou un texte français."
        }
      />
      <div className={s.foot}>
        <p className={s.hint} role="status" data-recognised={recognised || undefined}>
          <Mark size={iconSize.md} aria-hidden="true" />
          {describeSource(value, file)}
        </p>
        {allowFile && (
          <FilePicker
            file={file}
            onFile={onFile}
            accept=".mp3,.wav,.m4a"
            label="Joindre un fichier audio"
            changeLabel="Changer de fichier"
            inputLabel="Fichier audio"
            size="row"
          />
        )}
      </div>
      {onTitle && !file && guess.kind === "text" && (
        <TextField label="Titre · facultatif" value={title || ""} onChange={(event) => onTitle(event.target.value)} />
      )}
    </div>
  );
}
