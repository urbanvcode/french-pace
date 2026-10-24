"use client";
import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  Search,
  X,
} from "lucide-react";
import TooltipButton from "@/components/ui/TooltipButton";
import type { ElevenLabAccount } from "@/lib/audio-lab-elevenlabs";
import ElevenVoicePreview from "./ElevenVoicePreview";
import s from "./AudioLab.module.css";
import e from "./ElevenLabsLab.module.css";
type Voice = NonNullable<ElevenLabAccount["voices"]>[number] & {
  description?: string;
};
export default function ElevenVoiceBrowser({
  gender,
  onChoose,
  onClose,
}: {
  gender: "male" | "female";
  onChoose: (voice: Voice) => void;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState(gender),
    [search, setSearch] = useState(""),
    [query, setQuery] = useState(""),
    [page, setPage] = useState(0);
  const [data, setData] = useState<{
    voices: Voice[];
    hasMore: boolean;
    total?: number;
  }>({ voices: [], hasMore: false });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError("");
    fetch(
      `/api/audio-lab/elevenlabs/voices?${new URLSearchParams({ gender: filter, search: query, page: String(page) })}`,
      { signal: controller.signal, cache: "no-store" },
    )
      .then(async (response) => {
        const value = await response.json();
        if (!response.ok) throw new Error(value.error);
        return value;
      })
      .then(setData)
      .catch((cause) => {
        if (!controller.signal.aborted)
          setError(cause.message || "Bibliothèque indisponible.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [filter, query, page]);
  return (
    <section
      className={e.browser}
      aria-label="Bibliothèque de voix françaises"
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <div className={s.sectionHeading}>
        <div>
          <h3 ref={heading} tabIndex={-1}>
            Bibliothèque de voix françaises
          </h3>
          <p>Extraits existants · aucune génération ni crédit de synthèse</p>
        </div>
        <TooltipButton
          className={s.icon}
          tooltip="Fermer la bibliothèque"
          aria-label="Fermer la bibliothèque"
          onClick={onClose}
        >
          <X size={19} />
        </TooltipButton>
      </div>
      <div className={s.iconRow}>
        {(["female", "male"] as const).map((value) => (
          <button
            key={value}
            type="button"
            className={`${e.pill} ${value === filter ? s.chosen : ""}`}
            aria-pressed={filter === value}
            onClick={() => {
              setFilter(value);
              setPage(0);
            }}
          >
            {value === "female" ? "Voix féminines" : "Voix masculines"}
          </button>
        ))}
      </div>
      <form
        className={e.search}
        onSubmit={(event) => {
          event.preventDefault();
          setQuery(search);
          setPage(0);
        }}
      >
        <input
          aria-label="Rechercher dans la bibliothèque ElevenLabs"
          placeholder="Nom, style, description…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <TooltipButton
          type="submit"
          className={s.icon}
          tooltip="Rechercher dans la bibliothèque"
          aria-label="Rechercher dans la bibliothèque"
          disabled={busy}
        >
          <Search size={18} />
        </TooltipButton>
      </form>
      {busy ? (
        <p role="status">
          <LoaderCircle className={s.spinning} size={18} /> Recherche des voix…
        </p>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : (
        <>
          <div className={e.libraryGrid}>
            {data.voices.map((voice) => (
              <article className={e.libraryCard} key={voice.id}>
                <strong>{voice.name}</strong>
                <small>Français · {voice.accent}</small>
                <p>{voice.description}</p>
                <div className={s.iconRow}>
                  <ElevenVoicePreview url={voice.preview} name={voice.name} />
                  <TooltipButton
                    className={s.icon}
                    tooltip={
                      voice.gender === gender
                        ? "Choisir cette voix pour ce personnage"
                        : "Le genre ne correspond pas à ce personnage"
                    }
                    aria-label={`Choisir ${voice.name}`}
                    disabled={voice.gender !== gender}
                    onClick={() => {
                      onChoose(voice);
                      onClose();
                    }}
                  >
                    <Check size={18} />
                  </TooltipButton>
                </div>
              </article>
            ))}
          </div>
          {!data.voices.length && (
            <p>Aucune voix correspondante. Essayez un autre terme.</p>
          )}
          <div className={e.pagination}>
            <TooltipButton
              className={s.icon}
              tooltip="Page précédente"
              aria-label="Voix précédentes"
              disabled={page === 0}
              onClick={() => setPage((value) => value - 1)}
            >
              <ChevronLeft size={18} />
            </TooltipButton>
            <span>
              Page {page + 1}
              {data.total !== undefined ? ` · ${data.total} voix` : ""}
            </span>
            <TooltipButton
              className={s.icon}
              tooltip="Page suivante"
              aria-label="Voix suivantes"
              disabled={!data.hasMore}
              onClick={() => setPage((value) => value + 1)}
            >
              <ChevronRight size={18} />
            </TooltipButton>
          </div>
        </>
      )}
      <p className={e.help}>
        Certaines voix nécessitent un ajout à votre compte ElevenLabs avant la
        synthèse. L’atelier vérifie leur accès lors de l’estimation.
      </p>
    </section>
  );
}
