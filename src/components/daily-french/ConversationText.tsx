// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ListenIcon, LoadingIcon, RestartIcon, StopIcon, TranslateIcon, iconSize } from "@/components/ui/icons";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import { post } from "@/components/ui";
import {
  AVAILABLE_VOICES,
  getAudioSettings,
  playFrenchAudio,
  stopFrenchAudio,
} from "@/lib/audioSettings";
import type { dailyFrenchPersonas } from "@/lib/daily-french-personas";
import c from "./ConversationScene.module.css";

type Person = ReturnType<typeof dailyFrenchPersonas>[number];
export type AddWord = (
  word: string,
  french: string,
  english?: string,
) => Promise<void>;

export function useConversationAudio(people: Person[]) {
  const [audio, setAudio] = useState<{
    key: string;
    speaker?: string;
    playing: boolean;
  } | null>(null);
  const owner = useRef<string | null>(null);
  const serial = useRef(0);
  useEffect(
    () => () => {
      serial.current++;
      if (owner.current) stopFrenchAudio();
    },
    [],
  );
  async function play(key: string, text: string, speaker?: string) {
    const request = ++serial.current;
    stopFrenchAudio();
    owner.current = key;
    setAudio({ key, speaker, playing: false });
    const person = people.find((item) => item.name === speaker);
    const settings = getAudioSettings();
    const current = AVAILABLE_VOICES.find(
      (voice) => voice.id === settings.voice,
    );
    const voice =
      person && current?.gender !== person.gender
        ? AVAILABLE_VOICES.find(
            (voice) =>
              voice.engine === settings.engine &&
              voice.gender === person.gender,
          )?.id
        : undefined;
    const finish = () => {
      if (request !== serial.current) return;
      owner.current = null;
      setAudio(null);
    };
    try {
      await playFrenchAudio(text, {
        source: { title: "Conversation" },
        customSettings: voice ? { voice } : undefined,
        onStart: () => {
          if (request === serial.current)
            setAudio({ key, speaker, playing: true });
        },
        onPause: finish,
        onEnded: finish,
        onStop: finish,
        onError: finish,
      });
    } catch (error) {
      finish();
      throw error;
    }
  }
  function stop() {
    serial.current++;
    owner.current = null;
    stopFrenchAudio();
    setAudio(null);
  }
  return { audio, play, stop };
}

export const ConversationContext = createContext<{
  provider: string;
  onAddWord: AddWord;
  playback: ReturnType<typeof useConversationAudio>;
  translations: Map<string, string>;
  /** Expressions to mark wherever they appear in a passage. */
  highlightPhrases?: string[];
  /** Grammar forms and vocabulary to mark, each in its own style. */
  grammarPhrases?: { text: string; explanation: string; title?: string }[];
  vocabulary?: { french: string; english: string }[];
} | null>(null);

export function FrenchWords({
  text,
  context,
  english,
  highlight = true,
}: {
  text: string;
  context?: string;
  english?: string;
  highlight?: boolean;
}) {
  const value = useContext(ConversationContext)!;
  return (
    <InteractiveText
      text={text}
      contextText={context ?? text}
      highlightPhrases={highlight ? value.highlightPhrases : undefined}
      grammarPhrases={highlight ? value.grammarPhrases : undefined}
      keyWords={highlight ? value.vocabulary : undefined}
      highlightKeyWords={highlight && !!value.vocabulary?.length}
      showKeywordLevelBadge={false}
      showVocabularyLink={false}
      onAddToVocabulary={(word) =>
        value.onAddWord(word, context ?? text, english)
      }
    />
  );
}

/** Every passage owns its translation disclosure; no global English state. */
export default function ConversationText({
  text,
  english,
  label,
  speaker,
  heading,
  children,
  controls = true,
  showTranslate = true,
  className = "",
}: {
  text: string;
  english?: string;
  label: string;
  speaker?: string;
  heading?: "h1" | "h2" | "h3";
  children?: ReactNode;
  controls?: boolean;
  /** Off when the English is already shown beside the passage. */
  showTranslate?: boolean;
  className?: string;
}) {
  const value = useContext(ConversationContext)!;
  const id = useId();
  const [open, setOpen] = useState(false);
  const [translation, setTranslation] = useState(english || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [audioError, setAudioError] = useState("");
  const pending = useRef(false);
  const cacheKey = `${value.provider}:${text}`;
  const active = value.playback.audio?.key === id;
  const Heading = heading;
  const words = children ?? <FrenchWords text={text} english={english} />;
  async function translate() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (translation || pending.current) return;
    const cached = value.translations.get(cacheKey);
    if (cached) {
      setTranslation(cached);
      return;
    }
    pending.current = true;
    setLoading(true);
    setError("");
    try {
      const result = await post<{ translation: string }>(
        "/api/vocabulary/translate",
        {
          text,
          provider: value.provider === "manual" ? "gemini" : value.provider,
        },
      );
      if (!result.translation?.trim())
        throw new Error("Traduction indisponible.");
      value.translations.set(cacheKey, result.translation);
      setTranslation(result.translation);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Traduction indisponible.",
      );
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }
  return (
    <div
      className={`${c.mediaText} ${!controls ? c.proseOnly : ""} ${className}`}
      data-passage={label}
    >
      <div className={c.french} lang="fr">
        {Heading ? <Heading>{words}</Heading> : words}
      </div>
      {controls && (
        <ControlGroup
          bare
          className={c.textControls}
          aria-label={`Outils : ${label}`}
        >
          <ControlButton
            variant="icon"
            size="inline"
            tooltip={active ? `Arrêter : ${label}` : `Écouter : ${label}`}
            aria-pressed={active}
            onClick={() => {
              setAudioError("");
              if (active) value.playback.stop();
              else
                void value.playback
                  .play(id, text, speaker)
                  .catch((cause) =>
                    setAudioError(
                      cause instanceof Error
                        ? cause.message
                        : "Lecture audio impossible.",
                    ),
                  );
            }}
          >
            {active ? (
              value.playback.audio?.playing ? (
                <StopIcon size={iconSize.xs} />
              ) : (
                <LoadingIcon size={iconSize.sm} className="spin" />
              )
            ) : (
              <ListenIcon size={iconSize.sm} />
            )}
          </ControlButton>
          {showTranslate && (
          <ControlButton
            variant="icon"
            size="inline"
            tooltip={
              open ? `Masquer la traduction : ${label}` : `Traduire : ${label}`
            }
            aria-expanded={open}
            aria-controls={open ? `${id}-translation` : undefined}
            onClick={() => void translate()}
          >
            <TranslateIcon size={iconSize.sm} />
          </ControlButton>
          )}
        </ControlGroup>
      )}
      {open && (
        <div id={`${id}-translation`} className={c.translation}>
          {loading ? (
            <span role="status">Traduction…</span>
          ) : error ? (
            <span role="alert">
              {error}{" "}
              <ControlButton
                variant="quiet"
                size="row"
                icon={<RestartIcon size={iconSize.sm} />}
                onClick={() => {
                  setOpen(false);
                }}
              >
                Fermer et réessayer
              </ControlButton>
            </span>
          ) : (
            <span lang="en">{translation}</span>
          )}
        </div>
      )}
      {audioError && (
        <p className={c.mediaError} role="alert">
          {audioError}
        </p>
      )}
    </div>
  );
}
