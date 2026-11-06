"use client";

import { useEffect, useRef, useState } from "react";
import { FileAudio, FileText, Link2, Upload } from "lucide-react";
import ControlButton from "@/components/ui/ControlButton";
import { CloseIcon } from "@/components/ui/icons";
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
 * The one field of a link lesson (7.6): a link, some text, or an audio file. With a file chosen
 * the same box holds its transcript, and it only promises an automatic one when a connection set
 * up here can really listen to audio.
 */
export default function SourceField({
  value,
  onValue,
  file,
  onFile,
}: {
  value: string;
  onValue: (value: string) => void;
  file: File | null;
  onFile: (file: File | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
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
  const Mark = file ? FileAudio : guess.kind === "link" ? Link2 : guess.kind === "text" ? FileText : Upload;
  return (
    <div className={s.wrap}>
      <label className={`field ${s.area}`}>
        <span>{file ? "Transcription" : "Lien, texte ou fichier"}</span>
        {file && <em>facultative</em>}
        <textarea
          rows={file ? 5 : 7}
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
      </label>
      <div className={s.tools}>
        <ControlButton size="comfortable" icon={<FileAudio size={16} />} onClick={() => input.current?.click()}>
          {file ? "Changer de fichier" : "Joindre un fichier audio"}
        </ControlButton>
        {file && (
          <span className={s.file}>
            <span className={s.fileName}>{file.name}</span>
            <ControlButton variant="icon" tooltip="Retirer le fichier" onClick={() => onFile(null)}>
              <CloseIcon size={16} />
            </ControlButton>
          </span>
        )}
        <input
          ref={input}
          className={s.hidden}
          type="file"
          accept=".mp3,.wav,.m4a"
          aria-label="Fichier audio"
          onChange={(event) => onFile(event.target.files?.[0] || null)}
        />
      </div>
      <p className={s.hint} role="status">
        <Mark size={16} />
        {describeSource(value, file)}
      </p>
    </div>
  );
}
