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
import type { SpeakingScriptLine } from "@/lib/schedule/speaking-content";
import ListeningAvatar from "../ListeningAvatar";
import type { useSpeakingAudio } from "./useSpeakingAudio";
import s from "./Speaking.module.css";

type Phase = "ready" | "listen" | "speak" | "compare" | "follow" | "followDone";
type FollowUp = {
  french: string;
  english: string;
  answerFrench: string;
  answerEnglish: string;
};

/** Time to answer: enough to say the model line calmly, plus thinking time. */
function answerSeconds(text: string) {
  const words = text.split(/\s+/u).filter(Boolean).length;
  return Math.min(25, Math.max(6, Math.round(words * 0.7 + 4)));
}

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
    if (partner >= 0) {
      setPhase("listen");
      await audio.playOne(partner).catch(() => {});
      if (request !== run.current) return;
    }
    setPhase("speak");
  }

  useEffect(() => {
    if (phase !== "speak" && phase !== "follow") return;
    if (left <= 0) {
      setPhase(phase === "speak" ? "compare" : "followDone");
      return;
    }
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [phase, left]);

  useEffect(() => () => {
    run.current++;
  }, []);

  function compare() {
    const request = ++run.current;
    setPhase("compare");
    void (async () => {
      if (youLine >= 0) await audio.playOne(youLine).catch(() => {});
      if (moment === turns - 1 && !followUps[moment] && closingLine >= 0 && request === run.current)
        await audio.playOne(closingLine).catch(() => {});
    })();
  }
  const followUp = followUps[moment];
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
                  <span className={s.sender}>{partnerName} · relance</span>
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
                  <RecordIcon size={12} aria-hidden="true" /> Relance imprévue
                </span>
                <h3>Répondez librement</h3>
                <p>Comme à l’examen, la question n’était pas prévue : répondez avec vos mots.</p>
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
            {last && closingLine >= 0 && ((phase === "compare" && !followUp) || phase === "followDone") && (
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
        {phase === "compare" && followUp ? (
          <ControlButton variant="primary" size="row" icon={<ContinueIcon size={iconSize.md} />} onClick={() => void askFollowUp()}>
            {partnerName} relance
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
