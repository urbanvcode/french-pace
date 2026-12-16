// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import {
  Eye,
} from "lucide-react";
import {
  BackIcon,
  ContinueIcon,
  RecordIcon,
  PlayIcon,
  RestartIcon,
  ListenIcon,
  iconSize,
} from "@/components/ui/icons";
import ControlButton from "@/components/ui/ControlButton";
import ConversationText from "@/components/daily-french/ConversationText";
import QuotedText from "@/components/ui/QuotedText";
import type { SpeakingPressureKind, SpeakingScriptLine } from "@/lib/schedule/speaking-content";
import ListeningAvatar from "../ListeningAvatar";
import type { useSpeakingAudio } from "./useSpeakingAudio";
import s from "./Speaking.module.css";

/** « cut »: the other person interrupts in the middle of the learner's line, and the learner
 * answers; « resume »: back to the point, on what was left of the clock. */
type Phase = "ready" | "listen" | "speak" | "cut" | "resume" | "compare" | "follow" | "followDone";
type FollowUp = {
  kind?: SpeakingPressureKind;
  french: string;
  english: string;
  answerFrench: string;
  answerEnglish: string;
  recoveryFrench?: string;
  recoveryEnglish?: string;
};

/** Time to answer: enough to say the model line calmly, plus thinking time. A long, developed
 * line gets the time it takes to say it. */
export function answerSeconds(text: string) {
  const words = text.split(/\s+/u).filter(Boolean).length;
  if (words <= 30) return Math.min(25, Math.max(6, Math.round(words * 0.7 + 4)));
  return Math.min(90, Math.round(words * 0.6 + 6));
}

/** How each kind of pressure is named on the screen. */
export const pressureWords: Record<
  SpeakingPressureKind,
  { sender: string; eyebrow: string; title: string; hint: string; action: string }
> = {
  question: {
    sender: "relance",
    eyebrow: "Relance imprévue",
    title: "Répondez librement",
    hint: "Comme à l’examen, la question n’était pas prévue : répondez avec vos mots.",
    action: "relance",
  },
  interrupt: {
    sender: "vous coupe",
    eyebrow: "Interruption",
    title: "Répondez, puis reprenez votre fil",
    hint: "Répondez brièvement : vous reprendrez ensuite votre idée là où vous l’avez laissée.",
    action: "vous coupe",
  },
  pushback: {
    sender: "objection",
    eyebrow: "Objection",
    title: "Défendez votre point de vue",
    hint: "Reconnaissez une partie, puis défendez votre idée : « C’est vrai que…, mais… ».",
    action: "objecte",
  },
  clarify: {
    sender: "demande de précision",
    eyebrow: "Demande de précision",
    title: "Dites-le autrement",
    hint: "Expliquez avec d’autres mots : « Autrement dit, je veux dire que… ».",
    action: "demande une précision",
  },
};

export function Ring({
  value,
  total,
  label,
  className = "",
}: {
  value: number;
  total: number;
  label: string;
  className?: string;
}) {
  const radius = 44;
  const length = 2 * Math.PI * radius;
  return (
    <div className={`${s.ring} ${className}`} role="timer" aria-label={label}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className={s.ringTrack} cx="50" cy="50" r={radius} />
        <circle
          className={s.ringValue}
          cx="50"
          cy="50"
          r={radius}
          strokeDasharray={length}
          strokeDashoffset={length * (1 - (total ? value / total : 0))}
        />
      </svg>
      <span>
        {value >= 60
          ? `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`
          : value}
      </span>
    </div>
  );
}

export default function SceneStage({
  script,
  turns,
  followUps = [],
  audio,
  attemptId,
  partnerName,
  partnerGender,
  learnerSide = "you",
  onDone,
}: {
  script: SpeakingScriptLine[];
  turns: number;
  /** Unscripted questions the partner may add after some moments. */
  followUps?: (FollowUp | undefined)[];
  audio: ReturnType<typeof useSpeakingAudio>;
  attemptId: string;
  partnerName: string;
  partnerGender: "female" | "male";
  /** The side the learner plays; « partner » when roles are swapped. Lines keep their recorded voices. */
  learnerSide?: SpeakingScriptLine["speakerId"];
  onDone: () => void;
}) {
  const [moment, setMoment] = useState(0);
  const [phase, setPhase] = useState<Phase>("ready");
  const otherSide = learnerSide === "you" ? "partner" : "you";
  const voiceOf = (line: SpeakingScriptLine) => (line.speakerId === "you" ? "Vous" : partnerName);
  const partnerLine = script.findIndex(
    (line) => line.turn === moment && line.speakerId === otherSide,
  );
  const youLine = script.findIndex(
    (line) => line.turn === moment && line.speakerId === learnerSide,
  );
  // Swapped, the other person has the last word, after the final moment.
  const closingLine = script.findIndex((line) => line.turn === turns);
  const mine = script[youLine];
  const total = answerSeconds(mine?.text || "");
  const [left, setLeft] = useState(total);
  const run = useRef(0);
  const followUp = followUps[moment];
  const kind = followUp?.kind ?? "question";
  const words = pressureWords[kind];
  // An interruption cuts in halfway through the line; the rest of the clock waits for the answer.
  const interrupts = kind === "interrupt" && !!followUp?.recoveryFrench;
  const [cutSpeaking, setCutSpeaking] = useState(false);
  const [interrupted, setInterrupted] = useState(false);
  const remaining = useRef(0);

  async function begin(index = moment) {
    const request = ++run.current;
    setMoment(index);
    const partner = script.findIndex(
      (line) => line.turn === index && line.speakerId === otherSide,
    );
    const own = script.find(
      (line) => line.turn === index && line.speakerId === learnerSide,
    );
    setLeft(answerSeconds(own?.text || ""));
    setInterrupted(false);
    setCutSpeaking(false);
    if (partner >= 0) {
      setPhase("listen");
      await audio.playOne(partner).catch(() => {});
      if (request !== run.current) return;
    }
    setPhase("speak");
  }

  useEffect(() => {
    const counting =
      phase === "speak" || phase === "follow" || phase === "resume" || (phase === "cut" && !cutSpeaking);
    if (!counting) return;
    if (phase === "speak" && interrupts && !interrupted && left <= Math.round(total / 2)) {
      void cutIn();
      return;
    }
    if (left <= 0) {
      setPhase(phase === "follow" ? "followDone" : phase === "cut" ? "resume" : "compare");
      if (phase === "cut") setLeft(remaining.current);
      return;
    }
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
    // cutIn is redefined each render; the phase and clock decide when it runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, left, cutSpeaking]);

  async function cutIn() {
    if (!followUp) return;
    const request = ++run.current;
    remaining.current = left;
    setInterrupted(true);
    setCutSpeaking(true);
    setLeft(answerSeconds(followUp.answerFrench));
    setPhase("cut");
    await audio.sayFree(followUp.french, otherSide).catch(() => {});
    if (request === run.current) setCutSpeaking(false);
  }
  function resume() {
    run.current++;
    audio.stop();
    setCutSpeaking(false);
    setLeft(remaining.current);
    setPhase("resume");
  }

  useEffect(() => () => {
    run.current++;
  }, []);

  function compare() {
    const request = ++run.current;
    setPhase("compare");
    void (async () => {
      if (youLine >= 0) await audio.playOne(youLine).catch(() => {});
      if (moment === turns - 1 && !after && closingLine >= 0 && request === run.current)
        await audio.playOne(closingLine).catch(() => {});
    })();
  }
  /** A pressure that comes once the moment is said; an interruption has already happened. */
  const after = followUp && !interrupts ? followUp : undefined;
  async function askFollowUp() {
    if (!followUp) return;
    const request = ++run.current;
    setLeft(answerSeconds(followUp.answerFrench));
    setPhase("follow");
    await audio.sayFree(followUp.french, otherSide).catch(() => {});
    if (request !== run.current) return;
  }
  function go(index: number) {
    run.current++;
    audio.stop();
    void begin(index);
  }

  const last = moment === turns - 1;
  return (
    <>
      <div className={s.progress} aria-hidden="true">
        <span>Moment {String(moment + 1).padStart(2, "0")}</span>
        <div className={s.progressTrack}>
          <span style={{ width: `${((moment + (phase === "compare" ? 1 : 0)) / turns) * 100}%` }} />
        </div>
        <span>
          {moment + 1} / {turns}
        </span>
      </div>
      <div className={`${s.body} ${s.stage}`}>
        {phase === "ready" ? (
          <div className={s.yourTurn}>
            <span className={s.eyebrow}>Sans le texte</span>
            <h3>Jouez la scène de mémoire</h3>
            <p>
              {learnerSide === "partner"
                ? `Vous jouez ${partnerName}. À chaque tour, vous voyez seulement ce que vous voulez dire : dites la réplique à voix haute, puis comparez.`
                : partnerLine >= 0 || script.some((line) => line.speakerId === "partner")
                ? `${partnerName} vous parle. À chaque tour, vous voyez seulement votre intention : répondez à voix haute, puis comparez avec votre réplique.`
                : "Vous voyez seulement l’intention de chaque partie : dites-la à voix haute, puis comparez avec votre script."}
            </p>
            <ControlButton variant="primary" onClick={() => void begin(0)}>
              <PlayIcon size={15} /> Commencer la scène
            </ControlButton>
          </div>
        ) : (
          <>
            {partnerLine >= 0 && (
              <div className={s.partnerRow} key={`partner-${moment}`}>
                <span className={s.portrait}>
                  <ListeningAvatar
                    small
                    seed={`${attemptId}:partner`}
                    gender={partnerGender}
                    speaking={phase === "listen"}
                  />
                </span>
                <div className={`${s.bubble} ${s.partnerBubble}`}>
                  <span className={s.sender}>{partnerName}</span>
                  <ConversationText
                    text={script[partnerLine].text}
                    english={script[partnerLine].english}
                    speaker={voiceOf(script[partnerLine])}
                    label={`${partnerName}, moment ${moment + 1}`}
                  />
                </div>
              </div>
            )}
            {phase === "listen" && (
              <span className={s.status} role="status">
                {partnerName} parle…
              </span>
            )}
            {(phase === "cut" || phase === "resume") && followUp && (
              <div className={s.partnerRow} key={`cut-${moment}`}>
                <span className={s.portrait}>
                  <ListeningAvatar
                    small
                    seed={`${attemptId}:partner`}
                    gender={partnerGender}
                    speaking={cutSpeaking}
                  />
                </span>
                <div className={`${s.bubble} ${s.partnerBubble}`}>
                  <span className={s.sender}>
                    {partnerName} · {words.sender}
                  </span>
                  <ConversationText
                    text={followUp.french}
                    english={followUp.english}
                    speaker={otherSide === "you" ? "Vous" : partnerName}
                    label={`interruption, moment ${moment + 1}`}
                  />
                </div>
              </div>
            )}
            {phase === "cut" && followUp && (
              <div className={s.yourTurn} key={`cut-turn-${moment}`}>
                <span className={s.eyebrow}>
                  <RecordIcon size={12} aria-hidden="true" /> {words.eyebrow}
                </span>
                <h3>{words.title}</h3>
                <p>{words.hint}</p>
                <Ring
                  className={s.pulse}
                  value={left}
                  total={answerSeconds(followUp.answerFrench)}
                  label={`${left} secondes pour répondre`}
                />
                <ControlButton onClick={resume}>
                  <ContinueIcon size={15} /> J’ai répondu, je reprends
                </ControlButton>
              </div>
            )}
            {phase === "resume" && followUp?.recoveryFrench && mine && (
              <div className={s.yourTurn} key={`resume-${moment}`}>
                <span className={s.eyebrow}>
                  <RecordIcon size={12} aria-hidden="true" /> Reprenez votre fil
                </span>
                <div className={s.recovery}>
                  <ConversationText
                    text={followUp.recoveryFrench}
                    english={followUp.recoveryEnglish}
                    speaker={voiceOf(mine)}
                    label="phrase pour reprendre"
                  />
                </div>
                <p lang="en">{mine.cue}</p>
                <Ring
                  className={s.pulse}
                  value={left}
                  total={total}
                  label={`${left} secondes pour finir votre réplique`}
                />
                <ControlButton onClick={compare}>
                  <Eye size={15} /> Comparer maintenant
                </ControlButton>
              </div>
            )}
            {phase === "speak" && mine && (
              <div className={s.yourTurn} key={`speak-${moment}`}>
                <span className={s.eyebrow}>
                  <RecordIcon size={12} aria-hidden="true" /> À vous
                </span>
                <h3>
                  <QuotedText text={mine.intent || "Dites la réplique en français"} />
                </h3>
                <p lang="en">{mine.cue}</p>
                <Ring
                  className={s.pulse}
                  value={left}
                  total={total}
                  label={`${left} secondes pour répondre`}
                />
                <div className={s.row}>
                  <ControlButton onClick={compare}>
                    <Eye size={15} /> Comparer maintenant
                  </ControlButton>
                  {partnerLine >= 0 && (
                    <ControlButton
                      variant="icon"
                      tooltip={`Réécouter ${partnerName}`}
                      onClick={() => void audio.playOne(partnerLine).catch(() => {})}
                    >
                      <ListenIcon size={15} />
                    </ControlButton>
                  )}
                </div>
              </div>
            )}
            {(phase === "compare" || phase === "follow" || phase === "followDone") && interrupted && followUp && (
              <div className={s.youRow} key={`cut-answer-${moment}`}>
                <div className={`${s.bubble} ${s.youBubble}`}>
                  <span className={s.sender}>Réponse possible à l’interruption</span>
                  <ConversationText
                    text={followUp.answerFrench}
                    english={followUp.answerEnglish}
                    speaker={learnerSide === "you" ? "Vous" : partnerName}
                    label={`réponse possible à l’interruption, moment ${moment + 1}`}
                  />
                </div>
              </div>
            )}
            {(phase === "compare" || phase === "follow" || phase === "followDone") && mine && (
              <div className={s.youRow} key={`mine-${moment}`}>
                <div className={`${s.bubble} ${s.youBubble}`}>
                  <span className={s.sender}>
                    {mine.intent ? `Votre réplique · ${mine.intent}` : "Votre réplique"}
                  </span>
                  <ConversationText
                    text={mine.text}
                    english={mine.english}
                    speaker={voiceOf(mine)}
                    label={`votre réplique, moment ${moment + 1}`}
                  />
                </div>
              </div>
            )}
            {(phase === "follow" || phase === "followDone") && followUp && (
              <div className={s.partnerRow} key={`follow-${moment}`}>
                <span className={s.portrait}>
                  <ListeningAvatar
                    small
                    seed={`${attemptId}:partner`}
                    gender={partnerGender}
                  />
                </span>
                <div className={`${s.bubble} ${s.partnerBubble}`}>
                  <span className={s.sender}>
                    {partnerName} · {words.sender}
                  </span>
                  <ConversationText
                    text={followUp.french}
                    english={followUp.english}
                    speaker={otherSide === "you" ? "Vous" : partnerName}
                    label={`relance, moment ${moment + 1}`}
                  />
                </div>
              </div>
            )}
            {phase === "follow" && followUp && (
              <div className={s.yourTurn} key={`follow-turn-${moment}`}>
                <span className={s.eyebrow}>
                  <RecordIcon size={12} aria-hidden="true" /> {words.eyebrow}
                </span>
                <h3>{words.title}</h3>
                <p>{words.hint}</p>
                <Ring
                  className={s.pulse}
                  value={left}
                  total={answerSeconds(followUp.answerFrench)}
                  label={`${left} secondes pour répondre`}
                />
                <ControlButton onClick={() => setPhase("followDone")}>
                  <Eye size={15} /> Voir une réponse possible
                </ControlButton>
              </div>
            )}
            {phase === "followDone" && followUp && (
              <div className={s.youRow} key={`follow-answer-${moment}`}>
                <div className={`${s.bubble} ${s.youBubble}`}>
                  <span className={s.sender}>Une réponse possible</span>
                  <ConversationText
                    text={followUp.answerFrench}
                    english={followUp.answerEnglish}
                    speaker={learnerSide === "you" ? "Vous" : partnerName}
                    label={`réponse possible, moment ${moment + 1}`}
                  />
                </div>
              </div>
            )}
            {last && closingLine >= 0 && ((phase === "compare" && !after) || phase === "followDone") && (
              <div className={s.partnerRow} key="closing">
                <span className={s.portrait}>
                  <ListeningAvatar small seed={`${attemptId}:partner`} gender={partnerGender} />
                </span>
                <div className={`${s.bubble} ${s.partnerBubble}`}>
                  <span className={s.sender}>{partnerName} · pour finir</span>
                  <ConversationText
                    text={script[closingLine].text}
                    english={script[closingLine].english}
                    speaker={voiceOf(script[closingLine])}
                    label={`${partnerName}, fin de la scène`}
                  />
                </div>
              </div>
            )}
          </>
        )}
      </div>
      <div className={s.foot}>
        <ControlButton
          variant="icon"
          size="row"
          tooltip="Moment précédent"
          disabled={phase === "ready" || moment === 0}
          onClick={() => go(moment - 1)}
        >
          <BackIcon size={16} />
        </ControlButton>
        <ControlButton
          variant="icon"
          size="row"
          tooltip="Rejouer ce moment"
          disabled={phase === "ready"}
          onClick={() => go(moment)}
        >
          <RestartIcon size={15} />
        </ControlButton>
        <span>Dites votre réplique avant de la voir.</span>
        {phase === "compare" && after ? (
          <ControlButton variant="primary" size="row" icon={<ContinueIcon size={iconSize.md} />} onClick={() => void askFollowUp()}>
            {partnerName} {words.action}
          </ControlButton>
        ) : (phase === "compare" || phase === "followDone") && last ? (
          <ControlButton variant="primary" size="row" icon={<ContinueIcon size={iconSize.md} />} onClick={onDone}>
            Passer à la simulation
          </ControlButton>
        ) : (
          <ControlButton
            variant="primary"
            size="row"
            icon={<ContinueIcon size={iconSize.md} />}
            disabled={phase !== "compare" && phase !== "followDone"}
            onClick={() => go(moment + 1)}
          >
            Moment suivant
          </ControlButton>
        )}
      </div>
    </>
  );
}
