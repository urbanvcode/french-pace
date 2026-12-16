// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useId, useMemo, useRef, useState } from "react";
import {
  Captions,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Radio,
  Music2,
  BookOpen,
} from "lucide-react";
import { BackIcon, ContinueIcon, CorrectIcon, PauseIcon, PlayIcon, RestartIcon } from "@/components/ui/icons";
import Brand from "@/components/ui/Brand";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import ListeningAvatar from "@/components/flashcards/ListeningAvatar";
import {
  easyNewsDailyDigestSpeechSegments,
  type EasyNewsDailyDigest,
} from "@/lib/easy-news-digest";
import {
  newsBroadcastChapters,
  newsEstimatedWords,
  newsSubtitle,
  newsRecordedDigest,
  newsWordRange,
  type NewsBroadcastSource,
  type NewsTimedWord,
} from "@/lib/news-broadcast";
import type { NewsAudioVersion } from "@/lib/news-audio";
import type { KaraokeProgress } from "@/lib/audioSettings";
import { EasyNewsCategoryIcon } from "./EasyNewsCategory";
import { useNewsImages } from "./useNewsImages";
import { newsImageDimensions } from "@/lib/news-images";
import s from "./NewsBroadcast.module.css";
import { useNewsProgramme } from "./useNewsProgramme";

const clock = (time: number) =>
  `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, "0")}`;

export default function NewsBroadcast({
  digest: currentDigest,
  sources: currentSources,
  dateKey,
  engine,
  voice,
  active,
  defaultPlaying,
  activeText,
  progress,
  version,
  time,
  error,
  onToggle,
  onExit,
  onRestart,
  onSeek,
  onChapter,
  onStop,
  onReadSource,
  onReviewWords,
}: {
  digest: EasyNewsDailyDigest;
  sources: NewsBroadcastSource[];
  dateKey: string;
  engine: "app" | "elevenlabs";
  voice: { name: string; gender: "female" | "male" };
  active: boolean;
  defaultPlaying: boolean;
  activeText: string;
  progress: KaraokeProgress | null;
  version?: NewsAudioVersion;
  time: number;
  error: string;
  onToggle: () => void;
  onExit: () => void;
  onRestart: () => void;
  onSeek: (time: number) => void;
  onChapter: (index: number) => void;
  onStop: () => void;
  onReadSource: (url: string) => void;
  onReviewWords: () => void;
}) {
  const digest = useMemo(
    () =>
      engine === "elevenlabs" && version
        ? newsRecordedDigest(
            version.script,
            version.broadcast?.digest || currentDigest,
          )
        : currentDigest,
    [engine, version, currentDigest],
  );
  const sources =
    engine === "elevenlabs" && version?.broadcast?.sources.length
      ? version.broadcast.sources
      : currentSources;
  const [captions, setCaptions] = useState(true);
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const [naturalWidths, setNaturalWidths] = useState<Record<string, number>>(
    {},
  );
  const imageSources = useMemo(
    () =>
      sources.filter((_, index) =>
        digest.sections.some((section) => section.sourceIndex === index + 1),
      ),
    [sources, digest],
  );
  const imageAssets = useNewsImages(imageSources);
  const lastApp = useRef({ text: digest.headline, wordIndex: 0 });
  if (activeText)
    lastApp.current = {
      text: activeText,
      wordIndex: progress?.text === activeText ? progress.wordIndex : 0,
    };
  const recordedWords = useMemo(
    () =>
      version?.audio?.words?.length
        ? version.audio.words
        : version?.audio?.segments.flatMap((segment) =>
            newsEstimatedWords(segment.text, segment.start, segment.end),
          ) || [],
    [version],
  );
  const chapters = useMemo(
    () => newsBroadcastChapters(digest, sources, recordedWords),
    [digest, sources, recordedWords],
  );
  const appWords = useMemo(
    () => newsEstimatedWords(lastApp.current.text, 0, 1),
    [lastApp.current.text],
  );
  const boundaries = useMemo(
    () =>
      easyNewsDailyDigestSpeechSegments(digest).flatMap((text) => {
        const range = newsWordRange(text, recordedWords);
        return range ? [range.first, range.last + 1] : [];
      }),
    [digest, recordedWords],
  );
  const words: NewsTimedWord[] =
    engine === "elevenlabs" ? recordedWords : appWords;
  const mainSubtitle = newsSubtitle(
    words,
    time,
    engine === "app" ? lastApp.current.wordIndex : undefined,
    engine === "elevenlabs" ? boundaries : [],
  );
  const wordIndex = mainSubtitle.first + mainSubtitle.active;
  const story =
    engine === "elevenlabs"
      ? chapters.find(
          (item) =>
            time >= item.start &&
            time < (recordedWords[item.last + 1]?.start ?? item.end),
        )
      : (() => {
          const section = digest.sections.find(
            (section) => section.summary === lastApp.current.text,
          );
          const source = section && sources[section.sourceIndex - 1];
          return source && section
            ? {
                ...source,
                title: section.headline || source.title,
                sourceIndex: section.sourceIndex,
              }
            : undefined;
        })();
  const duration = version?.audio?.duration || 0;
  const mainEnded =
    engine === "elevenlabs"
      ? duration > 0 && time >= duration - 0.05
      : !defaultPlaying && lastApp.current.text === digest.closing;
  const mainTalking =
    active &&
    (engine === "app"
      ? progress?.text === activeText && !!progress.playing
      : !!words[wordIndex] &&
        time >= words[wordIndex].start &&
        time <= words[wordIndex].end + 0.15);
  const sectionIndex = story
    ? digest.sections.findIndex(
        (item) => item.sourceIndex === story.sourceIndex,
      )
    : -1;
  const segments = easyNewsDailyDigestSpeechSegments(digest);
  const navigationIndex =
    sectionIndex >= 0
      ? sectionIndex
      : engine === "elevenlabs"
        ? digest.sections.findLastIndex((section) =>
            chapters.some(
              (chapter) =>
                chapter.sourceIndex === section.sourceIndex &&
                chapter.end <= time,
            ),
          )
        : lastApp.current.text === digest.closing
          ? digest.sections.length - 1
          : -1;
  const appSegment = Math.max(0, segments.indexOf(lastApp.current.text));
  const fraction =
    engine === "elevenlabs"
      ? Math.min(1, time / (duration || 1))
      : mainEnded
        ? 1
        : (appSegment +
            Math.min(
              1,
              (lastApp.current.wordIndex + 1) / Math.max(1, appWords.length),
            )) /
          segments.length;
  const headline =
    story?.title ||
    (mainEnded
      ? "L’essentiel, en quelques minutes."
      : engine === "elevenlabs" && !version?.script.includes(digest.headline)
        ? "Votre édition audio"
        : digest.headline);
  const upgradedImage = story && imageAssets[story.sourceUrl];
  const image =
    upgradedImage && !failedImages.includes(upgradedImage.url)
      ? upgradedImage.url
      : story?.imageUrl && !failedImages.includes(story.imageUrl)
        ? story.imageUrl
        : null;
  const imageWidth = image
    ? naturalWidths[image] ||
      (upgradedImage?.url === image
        ? upgradedImage.width
        : newsImageDimensions(image).width)
    : undefined;
  const jumpMain = (index: number) => {
    if (engine === "app") onChapter(index);
    else {
      const chapter = chapters.find(
        (item) => item.sourceIndex === digest.sections[index]?.sourceIndex,
      );
      if (chapter) onSeek(chapter.start);
    }
  };
  const allowedTexts = useMemo(
    () => easyNewsDailyDigestSpeechSegments(digest),
    [digest],
  );
  const closingRange = useMemo(
    () => newsWordRange(digest.closing, recordedWords),
    [digest, recordedWords],
  );
  const programme = useNewsProgramme({
    engine,
    voiceId: version?.settings.voiceId,
    fresh:
      engine === "elevenlabs"
        ? time <= 0.05 && !active
        : !defaultPlaying && !activeText,
    active,
    ended: mainEnded,
    closing:
      engine === "app"
        ? activeText === digest.closing
        : !!closingRange && time >= recordedWords[closingRange.first].start,
    report: sectionIndex,
    time,
    allowedTexts,
    onStart: (skip) => {
      if (skip && digest.sections.length) {
        jumpMain(0);
        if (engine === "elevenlabs" && !active) onToggle();
      } else if (!active) onToggle();
    },
    onToggle,
    onStop,
    onRestart,
  });
  const ended = mainEnded || programme.complete;
  const showStory =
    programme.phase === "bulletin" && !programme.complete ? story : undefined;
  const subtitle = programme.identityText
    ? newsSubtitle(programme.identityText.words, programme.elapsed)
    : mainSubtitle;
  const isTalking = programme.identityText
    ? programme.playing
    : programme.phase === "bulletin" && mainTalking;
  const soundId = useId();
  const jump = (index: number) => {
    programme.interrupt();
    jumpMain(index);
  };
  const seek = (value: number) => {
    programme.interrupt();
    onSeek(value);
  };
  return (
    <section
      className={s.broadcast}
      aria-label="Journal télévisé"
      data-playing={programme.playing}
      data-ended={ended}
      data-programme-phase={programme.phase}
      onKeyDown={(event) => {
        if (event.code === "Space" && event.target === event.currentTarget) {
          event.preventDefault();
          ended ? programme.restart() : programme.toggle();
        }
      }}
      tabIndex={-1}
      data-autofocus
    >
      <header className={s.header}>
        <div className={s.brand}>
          <Radio size={19} />
          <span>
            <Brand variant="logo" size="sm" tone="dark" />
            <span>LE JOURNAL</span>
          </span>
          <b>FR</b>
        </div>
        <time dateTime={dateKey}>
          {new Intl.DateTimeFormat("fr-FR", {
            day: "numeric",
            month: "long",
            year: "numeric",
          }).format(new Date(`${dateKey}T12:00:00`))}
        </time>
        <ControlGroup aria-label="Ambiance du journal">
          <ControlButton
            variant="icon"
            tooltip="Ambiance du journal"
            popoverTarget={soundId}
          >
            <Music2 size={17} />
          </ControlButton>
        </ControlGroup>
        <div
          id={soundId}
          popover="auto"
          data-news-sound-settings
          className={s.soundSettings}
        >
          <h3>L’ambiance du journal</h3>
          <p>Votre préférence est conservée pour les prochaines éditions.</p>
          <div>
            {(
              [
                ["voice", "Voix seule"],
                ["journal", "Journal"],
                ["immersive", "Immersif"],
              ] as const
            ).map(([value, label]) => (
              <ControlButton
                key={value}
                aria-pressed={programme.style === value}
                onClick={() => programme.setStyle(value)}
              >
                {label}
              </ControlButton>
            ))}
          </div>
          <label>
            Volume de la musique{" "}
            <span>{Math.round(programme.volume * 100)} %</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(programme.volume * 100)}
              aria-label="Volume de la musique"
              onChange={(event) =>
                programme.setVolume(Number(event.target.value) / 100)
              }
            />
          </label>
          <small>
            La musique s’efface sous la voix. Les sons sont réutilisés, sans
            nouvelle génération.
          </small>
        </div>
        <ControlButton
          size="row"
          icon={<BackIcon size={15} />}
          tooltip="Revenir au texte"
          onClick={onExit}
        >
          Revenir au texte
        </ControlButton>
      </header>
      <div
        className={s.screen}
        data-presenter-only={!showStory}
        data-signature={programme.phase === "opening"}
        data-ending={programme.complete}
      >
        <div className={s.studioLines} aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <div className={s.status}>
          <span />
          {error
            ? "Lecture interrompue"
            : ended
              ? "Fin du journal"
              : programme.phase === "opening"
                ? "Le journal commence"
                : programme.playing
                  ? "En lecture"
                  : defaultPlaying
                    ? "Chargement / pause"
                    : "En pause"}
        </div>
        <div className={s.presenter}>
          <div className={s.portrait}>
            <ListeningAvatar
              seed={`news:${engine === "elevenlabs" ? version?.settings.voiceId : voice.name}`}
              gender={voice.gender}
              outfit="presenter"
              speaking={isTalking}
            />
          </div>
          <div className={s.desk} aria-hidden="true">
            <Radio size={24} />
            <span>LE JOURNAL</span>
          </div>
          <div className={s.presenterName}>
            <span>{voice.name.split(/\s[-–·]\s/u)[0]}</span>
            <small>
              {voice.gender === "female"
                ? "Votre présentatrice"
                : "Votre présentateur"}
            </small>
            <div
              className={s.wave}
              aria-hidden="true"
              data-speaking={isTalking}
            >
              {Array.from({ length: 7 }, (_, i) => (
                <i key={i} style={{ animationDelay: `${i * -0.11}s` }} />
              ))}
            </div>
          </div>
        </div>
        {showStory ? (
          <div
            className={s.report}
            key={story?.sourceIndex || (ended ? "end" : "headlines")}
          >
            {image ? (
              <img
                className={s.image}
                data-small={!!imageWidth && imageWidth < 800}
                src={image}
                decoding="async"
                alt={story?.title || ""}
                onError={() => setFailedImages((old) => [...old, image])}
                onLoad={(event) => {
                  const width = event.currentTarget.naturalWidth;
                  if (width)
                    setNaturalWidths((old) => ({ ...old, [image]: width }));
                }}
              />
            ) : (
              <div className={s.titleVisual}>
                <div className={s.orbit} aria-hidden="true" />
                <Radio size={40} />
                <span>
                  {ended
                    ? "Merci de votre attention"
                    : "L’actualité, simplement."}
                </span>
                <small>FRANÇAIS FACILE · A2–B1</small>
              </div>
            )}
            <div className={s.imageShade} />
            <div className={s.reportMeta}>
              <span>
                {story?.category || (ended ? "À retenir" : "Les titres")}
              </span>
              {story && (
                <span>
                  {String(sectionIndex + 1).padStart(2, "0")} /{" "}
                  {String(digest.sections.length).padStart(2, "0")}
                </span>
              )}
            </div>
            <div className={s.lowerThird}>
              <div className={s.category}>
                <EasyNewsCategoryIcon
                  category={story?.category || "Actualité générale"}
                  size={15}
                />
                <span>
                  {story?.category || "Le journal en français facile"}
                </span>
              </div>
              <h2 id="news-broadcast-title">{headline}</h2>
              {story && (
                <a
                  href={story.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Source : ${story.source} (nouvel onglet)`}
                >
                  {story.source}
                  <ExternalLink size={11} />
                </a>
              )}
            </div>
          </div>
        ) : programme.complete ? (
          <div className={s.endScreen}>
            <span>À votre rythme</span>
            <h2 id="news-broadcast-title">L’essentiel est entre vos mains.</h2>
            <p>Reprenez un sujet ou gardez un mot pour la suite.</p>
            <div className={s.endActions}>
              <ControlButton variant="primary" onClick={programme.restart}>
                <RestartIcon size={15} /> Revoir le journal
              </ControlButton>
              <ControlButton onClick={onReviewWords}>
                <BookOpen size={15} /> Mes mots
              </ControlButton>
            </div>
            <div className={s.endStories}>
              {digest.sections.map((section) => {
                const source = sources[section.sourceIndex - 1];
                return source ? (
                  <ControlButton
                    key={section.sourceIndex}
                    onClick={() => onReadSource(source.sourceUrl)}
                  >
                    <EasyNewsCategoryIcon
                      category={source.category}
                      size={16}
                    />
                    <span>
                      {section.headline || source.title}
                      <small>{source.source}</small>
                    </span>
                    <ContinueIcon size={15} />
                  </ControlButton>
                ) : null;
              })}
            </div>
          </div>
        ) : (
          <div className={s.anchorIntro}>
            <span>
              {programme.phase === "opening"
                ? "Votre rendez-vous en français"
                : ended
                  ? "Fin du journal"
                  : navigationIndex >= 0
                    ? "Pour conclure"
                    : "Ouverture du journal"}
            </span>
            <h2 id="news-broadcast-title">
              {programme.phase === "opening" ? (
                <>
                  Le journal<span className={s.signatureDot}>.</span>
                </>
              ) : (
                headline
              )}
            </h2>
            <p>
              {ended
                ? "Merci de votre attention."
                : "L’actualité en français facile"}
            </p>
          </div>
        )}
      </div>
      <div
        className={s.captions}
        aria-label="Sous-titres du journal"
        role="region"
        lang="fr"
        data-hidden={!captions}
      >
        {captions && programme.phase === "opening" ? (
          <p className={s.openingCaption}>
            Quelques instants pour comprendre le monde.
          </p>
        ) : (
          captions && (
            <p
              key={`${engine}:${subtitle.first}:${engine === "app" ? lastApp.current.text : version?.id}`}
            >
              {subtitle.words.map((word, index) => (
                <span key={index} data-current={index === subtitle.active}>
                  {word.text}{" "}
                </span>
              ))}
            </p>
          )
        )}
      </div>
      <footer className={s.footer}>
        {error && (
          <p role="alert" className={s.error}>
            {error}
          </p>
        )}
        <div className={s.transport}>
          <ControlGroup aria-label="Lecture du journal télévisé">
            <ControlButton
              variant="icon"
              tooltip="Recommencer le journal"
              onClick={programme.restart}
            >
              <RestartIcon size={17} />
            </ControlButton>
            <ControlButton
              variant="icon"
              className={s.play}
              tooltip={
                ended
                  ? "Relancer la lecture"
                  : programme.playing
                    ? "Mettre le journal en pause"
                    : "Lire le journal"
              }
              onClick={ended ? programme.restart : programme.toggle}
            >
              {programme.playing && !ended ? (
                <PauseIcon size={19} />
              ) : (
                <PlayIcon size={19} />
              )}
            </ControlButton>
            <ControlButton
              variant="icon"
              tooltip="Afficher les sous-titres"
              aria-pressed={captions}
              onClick={() => setCaptions((value) => !value)}
            >
              <Captions size={18} />
            </ControlButton>
          </ControlGroup>
          <div className={s.progress}>
            {engine === "elevenlabs" ? (
              <input
                type="range"
                min={0}
                max={duration || 1}
                step={0.05}
                value={Math.min(time, duration || 1)}
                aria-label="Position dans le journal télévisé"
                onChange={(event) => seek(Number(event.target.value))}
              />
            ) : (
              <div
                role="progressbar"
                aria-label="Progression du journal"
                aria-valuenow={Math.round(fraction * 100)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <span style={{ width: `${fraction * 100}%` }} />
              </div>
            )}
            <span>
              {engine === "elevenlabs"
                ? `${clock(time)} / ${clock(duration)}`
                : ended
                  ? "Journal terminé"
                  : "Français facile"}
            </span>
          </div>
          <ControlGroup aria-label="Navigation entre les sujets">
            <ControlButton
              variant="icon"
              tooltip="Sujet précédent"
              disabled={navigationIndex <= 0}
              onClick={() => jump(navigationIndex - 1)}
            >
              <ChevronLeft size={18} />
            </ControlButton>
            <ControlButton
              variant="icon"
              tooltip="Sujet suivant"
              disabled={
                navigationIndex >= digest.sections.length - 1 ||
                (engine === "elevenlabs" &&
                  !chapters.some(
                    (item) =>
                      item.sourceIndex ===
                      digest.sections[navigationIndex + 1]?.sourceIndex,
                  ))
              }
              onClick={() => jump(navigationIndex + 1)}
            >
              <ChevronRight size={18} />
            </ControlButton>
          </ControlGroup>
        </div>
        <nav className={s.chapters} aria-label="Sujets du journal">
          {digest.sections.map((section, index) => (
            <ControlButton
              key={section.sourceIndex}
              aria-pressed={index === sectionIndex}
              disabled={
                engine === "elevenlabs" &&
                !chapters.some(
                  (item) => item.sourceIndex === section.sourceIndex,
                )
              }
              onClick={() => jump(index)}
            >
              <span>
                {(
                  engine === "elevenlabs"
                    ? chapters.some(
                        (chapter) =>
                          chapter.sourceIndex === section.sourceIndex &&
                          chapter.end <= time,
                      )
                    : index < sectionIndex ||
                      lastApp.current.text === digest.closing
                ) ? (
                  <CorrectIcon size={12} />
                ) : (
                  String(index + 1).padStart(2, "0")
                )}
              </span>
              {section.headline ||
                sources[section.sourceIndex - 1]?.title ||
                `Sujet ${index + 1}`}
            </ControlButton>
          ))}
        </nav>
      </footer>
    </section>
  );
}
