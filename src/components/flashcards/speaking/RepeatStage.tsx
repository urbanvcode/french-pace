"use client";

import { useState, type CSSProperties } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from "lucide-react";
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
  { id: 0, label: "Texte complet" },
  { id: 1, label: "Mots clés" },
  { id: 2, label: "Intention seule" },
] as const;

/** At « Mots clés » only the moment's key expression stays readable. */
function KeyWordsOnly({ text, keep }: { text: string; keep?: string }) {
  const at = keep
    ? text.toLocaleLowerCase("fr").indexOf(keep.toLocaleLowerCase("fr"))
    : -1;
  if (!keep || at < 0)
    return (
      <span className={s.hidden} aria-hidden="true">
        {text}
      </span>
    );
  return (
    <>
      <span className={s.hidden} aria-hidden="true">
        {text.slice(0, at)}
      </span>
      <FrenchWords text={text.slice(at, at + keep.length)} />
      <span className={s.hidden} aria-hidden="true">
        {text.slice(at + keep.length)}
      </span>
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
  onDone,
}: {
  exercise: PublicSpeakingExercise;
  script: SpeakingScriptLine[];
  audio: ReturnType<typeof useSpeakingAudio>;
  attemptId: string;
  partnerName: string;
  partnerGender: "female" | "male";
  onDone: () => void;
}) {
  const [line, setLine] = useState(0);
  const [fade, setFade] = useState(0);
  const [gap, setGap] = useState(1.4);
  const [shown, setShown] = useState<number[]>([]);
  const [finished, setFinished] = useState(false);
  const running = audio.playing;

  async function start(from = line) {
    const reached = await audio.run(from, script.length - 1, {
      gap,
      onLine: setLine,
    });
    if (reached) {
      setLine(0);
      setFinished(true);
    }
  }

  return (
    <>
      <div className={s.body}>
        <div className={s.toolbar}>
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
              variant="primary"
              onClick={() => (running ? audio.stop() : void start())}
            >
              {running ? <Pause size={15} /> : <Play size={15} />}
              {running ? "Pause" : line ? "Reprendre" : "Écouter et répéter"}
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
          <ControlGroup aria-label="Vitesse">
            <span className={s.groupLabel}>Vitesse</span>
            {[0.75, 1].map((value) => (
              <ControlButton
                key={value}
                aria-pressed={audio.speed === value}
                onClick={() => audio.setSpeed(value)}
              >
                {value === 1 ? "1×" : "0,75×"}
              </ControlButton>
            ))}
          </ControlGroup>
          <ControlGroup aria-label="Temps pour répéter">
            <span className={s.groupLabel}>Pause</span>
            {[
              { value: 1.4, label: "Courte" },
              { value: 2.2, label: "Longue" },
            ].map((item) => (
              <ControlButton
                key={item.value}
                aria-pressed={gap === item.value}
                onClick={() => setGap(item.value)}
              >
                {item.label}
              </ControlButton>
            ))}
          </ControlGroup>
        </div>
        <ControlGroup className={s.fade} aria-label="Aide à la lecture">
          {fadeLevels.map((level) => (
            <ControlButton
              key={level.id}
              aria-pressed={fade === level.id}
              onClick={() => {
                setFade(level.id);
                setShown([]);
              }}
            >
              {level.label}
            </ControlButton>
          ))}
        </ControlGroup>

        <div className={s.script} aria-label="Votre script">
          {script.map((item, index) => {
            const turn = exercise.turns[item.turn];
            const isYou = item.speakerId === "you";
            const hide = isYou && fade > 0 && !shown.includes(index);
            const waiting = audio.waiting?.line === index;
            const active = audio.active === index || line === index;
            return (
              <div
                key={index}
                className={`${s.line} ${active ? s.lineActive : ""}`}
                aria-current={active ? "true" : undefined}
              >
                {isYou ? (
                  <div className={s.youRow}>
                    <div className={`${s.bubble} ${s.youBubble}`}>
                      <span className={s.sender}>Vous · {item.intent}</span>
                      {hide && fade === 2 ? (
                        <div className={s.cueOnly}>
                          <strong>{item.intent}</strong>
                          <span lang="en">{item.cue}</span>
                        </div>
                      ) : hide ? (
                        <ConversationText
                          text={item.text}
                          english={item.english}
                          speaker="Vous"
                          label={`votre ligne ${index + 1}`}
                        >
                          <KeyWordsOnly
                            text={item.text}
                            keep={turn.keyPhrase?.french}
                          />
                        </ConversationText>
                      ) : (
                        <ConversationText
                          text={item.text}
                          english={item.english}
                          speaker="Vous"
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
                          À vous : répétez à voix haute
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
                        speaker={partnerName}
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
        </span>
        <ControlButton variant="primary" onClick={onDone}>
          Jouer la scène <ArrowRight size={16} />
        </ControlButton>
      </div>
    </>
  );
}
