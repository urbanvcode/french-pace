// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import Chip from "@/components/ui/Chip";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import SearchField from "@/components/ui/SearchField";
import { LoadingRow } from "@/components/ui/Progress";
import {
  CloseIcon,
  ConfirmIcon,
  LibraryIcon,
  NextIcon,
  PreviousIcon,
  SearchIcon,
  iconSize,
} from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import {
  frenchAccentName,
  type ElevenLabAccount,
} from "@/lib/audio-lab-elevenlabs";
import ElevenVoicePreview from "./ElevenVoicePreview";
import e from "./ElevenLabsLab.module.css";

type Voice = NonNullable<ElevenLabAccount["voices"]>[number] & {
  description?: string;
};

/**
 * ElevenLabs' French voice library, opened for one character (12.10b): a part of the panel it opens
 * in, never a card inside it. Gender filters, a search, the voices as rows with their existing
 * sample and a choose button, and pages. Listening to a sample spends no credits.
 */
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
      className={`${e.browser} motion-unfold`}
      aria-label="Bibliothèque de voix françaises"
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <header className={e.browserHead}>
        <div className={e.headText}>
          <h3 ref={heading} tabIndex={-1} className={`${t.body} ${e.subTitle}`}>
            <LibraryIcon size={iconSize.md} aria-hidden="true" />
            Bibliothèque de voix françaises
          </h3>
          <p className={t.meta}>
            Extraits existants · aucune génération ni crédit de synthèse
          </p>
        </div>
        <ControlButton
          variant="icon"
          tooltip="Fermer la bibliothèque"
          onClick={onClose}
        >
          <CloseIcon size={iconSize.md} />
        </ControlButton>
      </header>
      <div className={e.browserTools}>
        <div className={e.chips} role="group" aria-label="Genre des voix">
          {(["female", "male"] as const).map((value) => (
            <Chip
              key={value}
              selected={filter === value}
              onClick={() => {
                setFilter(value);
                setPage(0);
              }}
            >
              {value === "female" ? "Voix féminines" : "Voix masculines"}
            </Chip>
          ))}
        </div>
        <form
          className={e.searchForm}
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            setQuery(search);
            setPage(0);
          }}
        >
          <SearchField
            label="Rechercher dans la bibliothèque ElevenLabs"
            placeholder="Nom, style, description…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <ControlButton
            type="submit"
            variant="icon"
            size="row"
            tooltip="Rechercher dans la bibliothèque"
            disabled={busy}
          >
            <SearchIcon size={iconSize.md} />
          </ControlButton>
        </form>
      </div>
      {busy ? (
        <LoadingRow>Recherche des voix…</LoadingRow>
      ) : error ? (
        <p role="alert" className={`${t.meta} ${e.error}`}>
          {error}
        </p>
      ) : (
        <>
          {data.voices.length ? (
            <ul className={e.library}>
              {data.voices.map((voice, index) => (
                <li
                  className={`${e.libraryRow} motion-enter`}
                  style={{ "--motion-order": index } as CSSProperties}
                  key={voice.id}
                >
                  <div className={e.voiceText}>
                    <span className={`${t.body} ${e.voiceName}`}>{voice.name}</span>
                    <span className={t.meta}>
                      Français · {frenchAccentName(voice.accent)}
                    </span>
                    {voice.description && (
                      // ElevenLabs writes its descriptions in English: data, shown as given.
                      <span className={`${t.meta} ${e.description}`} lang="en">
                        {voice.description}
                      </span>
                    )}
                  </div>
                  <ControlGroup aria-label={`Extrait et choix de ${voice.name}`}>
                    <ElevenVoicePreview url={voice.preview} name={voice.name} />
                    <ControlButton
                      variant="icon"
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
                      <ConfirmIcon size={iconSize.md} />
                    </ControlButton>
                  </ControlGroup>
                </li>
              ))}
            </ul>
          ) : (
            <p className={t.meta}>Aucune voix correspondante. Essayez un autre terme.</p>
          )}
          <div className={e.pagination}>
            <ControlButton
              variant="icon"
              size="row"
              tooltip="Page précédente"
              aria-label="Voix précédentes"
              disabled={page === 0}
              onClick={() => setPage((value) => value - 1)}
            >
              <PreviousIcon size={iconSize.md} />
            </ControlButton>
            <span className={t.meta}>
              Page {page + 1}
              {data.total !== undefined ? ` · ${data.total} voix` : ""}
            </span>
            <ControlButton
              variant="icon"
              size="row"
              tooltip="Page suivante"
              aria-label="Voix suivantes"
              disabled={!data.hasMore}
              onClick={() => setPage((value) => value + 1)}
            >
              <NextIcon size={iconSize.md} />
            </ControlButton>
          </div>
        </>
      )}
      <p className={t.meta}>
        Certaines voix doivent d’abord être ajoutées à votre compte ElevenLabs. L’atelier vérifie leur
        accès lors de l’estimation.
      </p>
    </section>
  );
}
