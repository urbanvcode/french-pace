// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  AlignLeft,
  Highlighter,
  Hourglass,
  Rows3,
  Snail,
  Eye,
  Headphones,
  EyeOff,
  SkipBack,
  SkipForward,
} from "lucide-react";
import {
  ContinueIcon,
  HintIcon,
  MuteIcon,
  PauseIcon,
  PlayIcon,
} from "@/components/ui/icons";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import ConversationText, {
  FrenchWords,
} from "@/components/daily-french/ConversationText";
import type {
  PublicSpeakingExercise,
  SpeakingScriptLine,
} from "@/lib/schedule/speaking-content";
import ListeningAvatar from "../ListeningAvatar";
import type { useSpeakingAudio } from "./useSpeakingAudio";
import s from "./Speaking.module.css";

const fadeLevels = [
  { id: 0, label: "Texte complet", Icon: AlignLeft },
  { id: 1, label: "Mots clés", Icon: Highlighter },
  { id: 2, label: "Intention seule", Icon: HintIcon },
  { id: 3, label: "Sans texte", Icon: EyeOff },
] as const;

/** At « Mots clés » only the moment's key expressions stay readable. */
function KeyWordsOnly({ text, keep }: { text: string; keep: (string | undefined)[] }) {
  const lower = text.toLocaleLowerCase("fr");
  const spans = keep
    .flatMap((phrase) => {
      const at = phrase ? lower.indexOf(phrase.toLocaleLowerCase("fr")) : -1;
      return phrase && at >= 0 ? [{ at, end: at + phrase.length }] : [];
    })
    .sort((a, b) => a.at - b.at)
    .filter((span, position, list) => position === 0 || span.at >= list[position - 1].end);
  const pieces: { text: string; shown: boolean }[] = [];
  let from = 0;
  for (const span of spans) {
    pieces.push({ text: text.slice(from, span.at), shown: false }, { text: text.slice(span.at, span.end), shown: true });
    from = span.end;
  }
  pieces.push({ text: text.slice(from), shown: false });
  return (
    <>
      {pieces.map((piece, at) =>
        piece.shown ? (
          <FrenchWords key={at} text={piece.text} />
        ) : (
          <span key={at} className={s.hidden} aria-hidden="true">
            {piece.text}
          </span>
        ),
      )}
    </>
  );
}

/** A long line shown in its pieces, the one being repeated standing out. */
function Pieces({ chunks, current, line }: { chunks: string[]; current: number | null; line: string }) {
  return (
    <>
      {chunks.map((chunk, at) => (
        <span
          key={at}
          className={`${s.piece} ${current === null ? "" : current === at ? s.pieceActive : s.pieceQuiet}`}
        >
          <FrenchWords text={chunk} context={line} />
          {at < chunks.length - 1 ? " " : ""}
        </span>
      ))}
    </>
  );
}

export default function RepeatStage({
  exercise,
  script,
  audio,
  attemptId,
  partnerName,
  partnerGender,
  swapped = false,
  onDone,
}: {
  exercise: PublicSpeakingExercise;
  script: SpeakingScriptLine[];
  audio: ReturnType<typeof useSpeakingAudio>;
  attemptId: string;
  partnerName: string;
  partnerGender: "female" | "male";
  /** The learner plays the partner: their lines move to the right as « Vous ». The audio stays as recorded. */
  swapped?: boolean;
  onDone: () => void;
}) {
  const learnerSide = swapped ? "partner" : "you";
  const [line, setLine] = useState(0);
  const [fade, setFade] = useState(0);
  const [gap, setGap] = useState(1.4);
  const [muteMine, setMuteMine] = useState(false);
  // Off: a long line plays whole, then one pause for all of it.
  const [byPiece, setByPiece] = useState(true);
  // Just listening: the whole speech straight through, no pause to repeat.
  const [straight, setStraight] = useState(false);
  const [shown, setShown] = useState<number[]>([]);
  const [finished, setFinished] = useState(false);
  const running = audio.playing;
  // While it plays, the page follows the line being said or waited for.
  const scriptRef = useRef<HTMLDivElement>(null);
  const following = running ? (audio.waiting?.line ?? audio.active) : null;
  useEffect(() => {
    if (following === null) return;
    const row = scriptRef.current?.children[following];
    if (!(row instanceof HTMLElement)) return;
    const box = row.getBoundingClientRect();
    // Lines already comfortably in view stay put, so the page doesn't twitch.
    if (box.top >= window.innerHeight * 0.2 && box.bottom <= window.innerHeight * 0.8) return;
    row.scrollIntoView({
      block: "center",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }, [following]);

  async function start(from = line) {
    const reached = await audio.run(from, script.length - 1, {
      gap,
      onLine: setLine,
      muteMine,
      learnerSide,
      byPiece,
      straight,
    });
    if (reached) {
      setLine(0);
      setFinished(true);
    }
  }

  return (
    <>
      <div className={s.body}>
        {/* One bar: playback, then settings and text levels as icons. Only
            play is dark; selected icons take the speaking colour. */}
        <div className={s.repeatBar}>
          <ControlGroup aria-label="Lecture du script">
            <ControlButton
              variant="icon"
              tooltip="Ligne précédente"
              disabled={line === 0}
              onClick={() => {
                const next = Math.max(0, line - 1);
                setLine(next);
                if (running) void start(next);
              }}
            >
              <SkipBack size={15} />
            </ControlButton>
            <ControlButton
              variant="icon"
              className={s.playButton}
              tooltip={running ? "Pause" : line ? "Reprendre" : "Écouter et répéter"}
              onClick={() => (running ? audio.stop() : void start())}
            >
              {running ? <PauseIcon size={17} /> : <PlayIcon size={17} />}
            </ControlButton>
            <ControlButton
              variant="icon"
              tooltip="Ligne suivante"
              disabled={line >= script.length - 1}
              onClick={() => {
                const next = Math.min(script.length - 1, line + 1);
                setLine(next);
                if (running) void start(next);
              }}
            >
              <SkipForward size={15} />
            </ControlButton>
          </ControlGroup>
          <ControlGroup className={s.toggles} aria-label="Réglages de l’entraînement">
            <ControlButton
              variant="icon"
              tooltip={straight ? "Revenir aux pauses pour répéter" : "Écouter tout d’un trait, sans pause"}
              aria-pressed={straight}
              onClick={() => {
                setStraight(!straight);
                audio.stop();
              }}
            >
              <Headphones size={16} />
            </ControlButton>
            <ControlButton
              variant="icon"
              tooltip={audio.speed < 1 ? "Vitesse normale" : "Ralentir (0,75×)"}
              aria-pressed={audio.speed < 1}
              onClick={() => audio.setSpeed(audio.speed < 1 ? 1 : 0.75)}
            >
              <Snail size={16} />
            </ControlButton>
            <ControlButton
              variant="icon"
              tooltip={gap > 1.4 ? "Pause courte pour répéter" : "Pause longue pour répéter"}
              aria-pressed={gap > 1.4}
              disabled={straight}
              onClick={() => setGap(gap > 1.4 ? 1.4 : 2.2)}
            >
              <Hourglass size={16} />
            </ControlButton>
            <ControlButton
              variant="icon"
              tooltip={byPiece ? "Réplique entière, puis une seule pause" : "Phrase par phrase, une pause après chacune"}
              aria-pressed={byPiece}
              disabled={straight}
              onClick={() => {
                setByPiece(!byPiece);
                audio.stop();
              }}
            >
              <Rows3 size={16} />
            </ControlButton>
            <ControlButton
              variant="icon"
              tooltip={muteMine ? "Entendre mes répliques" : "Couper mes répliques : je les dis seul"}
              aria-pressed={muteMine}
              disabled={straight}
              onClick={() => {
                setMuteMine(!muteMine);
                audio.stop();
              }}
            >
              <MuteIcon size={16} />
            </ControlButton>
          </ControlGroup>
          <ControlGroup className={s.toggles} aria-label="Aide à la lecture">
            {fadeLevels.map((level) => (
              <ControlButton
                key={level.id}
                variant="icon"
                tooltip={level.label}
                aria-pressed={fade === level.id}
                onClick={() => {
                  setFade(level.id);
                  setShown([]);
                }}
              >
                <level.Icon size={16} />
              </ControlButton>
            ))}
          </ControlGroup>
        </div>
        <small className={s.status}>
          {fadeLevels[fade].label} · {audio.speed < 1 ? "0,75×" : "1×"}
          {straight
            ? " · écoute sans pause"
            : ` · pause ${gap > 1.4 ? "longue" : "courte"}${byPiece ? " · phrase par phrase" : " · réplique entière"}${muteMine ? " · vos répliques à dire seul" : ""}`}
          {swapped ? ` · vous jouez ${partnerName}` : ""}. Touchez une
          réplique pour reprendre à partir d’elle.
        </small>

        <div ref={scriptRef} className={s.script} aria-label="Votre script">
          {script.map((item, index) => {
            const turn = exercise.turns[item.turn];
            const isYou = item.speakerId === learnerSide;
            // Each line keeps its recorded voice, whoever plays it now.
            const voice = item.speakerId === "you" ? "Vous" : partnerName;
            // Swapped without the AI adaptation, a line names no moment: the English stands for it.
            const intent = item.intent;
            const hide = isYou && fade > 0 && !shown.includes(index);
            const waiting = audio.waiting?.line === index;
            const active = audio.active === index || line === index;
            return (
              <div
                key={index}
                className={`${s.line} ${active ? s.lineActive : ""}`}
                aria-current={active ? "true" : undefined}
                onClick={(event) => {
                  // Words, tools and reveal keep their own behaviour.
                  if (
                    (event.target as Element).closest(
                      "button, a, mark, [role=button], [role=dialog], .interactive-word",
                    )
                  )
                    return;
                  setLine(index);
                  void start(index);
                }}
              >
                {isYou ? (
                  <div className={s.youRow}>
                    <div className={`${s.bubble} ${s.youBubble}`}>
                      <span className={s.sender}>
                        {(hide && fade === 3) || !intent ? "Vous" : `Vous · ${intent}`}
                      </span>
                      {hide && fade === 3 ? (
                        <div className={s.cueOnly}>
                          <strong>À vous</strong>
                          <span>Retrouvez la réplique sans aide.</span>
                        </div>
                      ) : hide && fade === 2 ? (
                        <div className={s.cueOnly}>
                          <strong>{intent || "À vous"}</strong>
                          <span lang="en">{item.cue}</span>
                        </div>
                      ) : hide ? (
                        <ConversationText
                          text={item.text}
                          english={item.english}
                          speaker={voice}
                          label={`votre ligne ${index + 1}`}
                        >
                          <KeyWordsOnly
                            text={item.text}
                            keep={[turn?.keyPhrase?.french, turn?.keyPhrase2?.french]}
                          />
                        </ConversationText>
                      ) : item.chunks.length > 1 ? (
                        <ConversationText
                          text={item.text}
                          english={item.english}
                          speaker={voice}
                          label={`votre ligne ${index + 1}`}
                        >
                          <Pieces
                            chunks={item.chunks}
                            line={item.text}
                            current={
                              audio.active === index || audio.waiting?.line === index
                                ? audio.chunk
                                : null
                            }
                          />
                        </ConversationText>
                      ) : (
                        <ConversationText
                          text={item.text}
                          english={item.english}
                          speaker={voice}
                          label={`votre ligne ${index + 1}`}
                        />
                      )}
                      {fade > 0 && (
                        <div className={s.lineMeta}>
                          <ControlButton
                            variant="icon"
                            tooltip={hide ? "Vérifier la ligne" : "Masquer la ligne"}
                            onClick={() =>
                              setShown(
                                hide
                                  ? [...shown, index]
                                  : shown.filter((value) => value !== index),
                              )
                            }
                          >
                            {hide ? <Eye size={14} /> : <EyeOff size={14} />}
                          </ControlButton>
                        </div>
                      )}
                      {waiting && (
                        <div className={s.wait} role="status">
                          {item.chunks.length > 1 && audio.chunk !== null
                            ? `Phrase ${audio.chunk + 1} sur ${item.chunks.length} : ${muteMine ? "dites-la" : "répétez-la"} à voix haute`
                            : item.chunks.length > 1
                              ? muteMine
                                ? "À vous : dites toute la réplique"
                                : "À vous : toute la réplique, d’un trait"
                              : muteMine
                                ? "À vous : dites votre réplique"
                                : "À vous : répétez à voix haute"}
                          <span
                            className={s.waitTrack}
                            style={{ "--wait": `${audio.waiting!.ms}ms` } as CSSProperties}
                          >
                            <span />
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className={s.partnerRow}>
                    <span className={s.portrait}>
                      <ListeningAvatar
                        small
                        seed={`${attemptId}:partner`}
                        gender={partnerGender}
                        speaking={audio.active === index}
                      />
                    </span>
                    <div className={`${s.bubble} ${s.partnerBubble}`}>
                      <span className={s.sender}>{partnerName}</span>
                      <ConversationText
                        text={item.text}
                        english={item.english}
                        speaker={voice}
                        label={`${partnerName}, ligne ${index + 1}`}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div className={s.foot}>
        <span>
          {finished
            ? "Script parcouru. Recommencez avec moins d’aide."
            : "Écoutez une ligne, puis redites-la pendant la pause."}
          {!finished && (byPiece
            ? " Une longue réplique se répète phrase par phrase, puis en entier."
            : " Une longue réplique se lit en entier, puis une seule pause.")}
        </span>
        <ControlButton variant="primary" onClick={onDone}>
          Jouer la scène <ContinueIcon size={16} />
        </ControlButton>
      </div>
    </>
  );
}
