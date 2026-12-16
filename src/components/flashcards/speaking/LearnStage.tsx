// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
} from "lucide-react";
import {
  BackIcon,
  ContinueIcon,
  CorrectIcon,
  RecordIcon,
  RestartIcon,
  CloseIcon,
} from "@/components/ui/icons";
import ControlButton from "@/components/ui/ControlButton";
import ConversationText, {
  FrenchWords,
} from "@/components/daily-french/ConversationText";
import QuotedText from "@/components/ui/QuotedText";
import {
  chosenOption,
  normalizeSpeakingPhrase,
  secondOf,
  secondPhraseDone,
  speakingTiles,
  type PublicSpeakingExercise,
  type SpeakingAnswer,
  type SpeakingKeyPhrase,
} from "@/lib/schedule/speaking-content";
import { momentReady } from "@/lib/schedule/speaking-swap";
import ListeningAvatar from "../ListeningAvatar";
import { practiceSpeaker } from "./useSpeakingAudio";
import s from "./Speaking.module.css";

type Turn = PublicSpeakingExercise["turns"][number];

function settled(turn: Turn, answer: SpeakingAnswer) {
  return (
    chosenOption(turn, answer) !== null &&
    (answer.tilesChecked || answer.revealed) &&
    secondPhraseDone(turn, answer)
  );
}

type PhraseSlot = { tiles: number[]; tilesChecked: boolean; revealed: boolean };

/** Rebuilt right, or shown: the expression is learnt for this moment. */
function phraseDone(phrase: SpeakingKeyPhrase | undefined, slot: PhraseSlot) {
  if (!phrase) return true;
  if (slot.revealed) return true;
  const words = [...phrase.tiles, ...phrase.distractors];
  return (
    slot.tilesChecked &&
    normalizeSpeakingPhrase(slot.tiles.map((id) => words[id]).join(" ")) ===
      normalizeSpeakingPhrase(phrase.french)
  );
}

export default function LearnStage({
  exercise,
  answers,
  index,
  onIndex,
  onAnswer,
  onDone,
  attemptId,
  partnerName,
  partnerGender,
  speaking,
  locked,
  pending,
  swapped = false,
  closing = null,
}: {
  exercise: PublicSpeakingExercise;
  answers: SpeakingAnswer[];
  index: number;
  onIndex: (index: number) => void;
  onAnswer: (index: number, patch: Partial<SpeakingAnswer>) => void;
  onDone: () => void;
  attemptId: string;
  partnerName: string;
  partnerGender: "female" | "male";
  speaking: boolean;
  locked: boolean;
  pending: boolean;
  /** The learner plays the partner: lines keep their recorded voices, and a moment may hold one line
   * as written (no ways to choose, nothing to rebuild). */
  swapped?: boolean;
  /** The other person's last line, after the final moment. */
  closing?: { french: string; english: string } | null;
}) {
  const isReady = (item: Turn, value: SpeakingAnswer) =>
    swapped ? momentReady(item, value) : settled(item, value);
  // Voices follow the recording: the partner's lines in the partner's voice, whoever says them now.
  const otherVoice = swapped ? "Vous" : partnerName;
  const ownVoice = swapped ? partnerName : "Vous";
  const turn = exercise.turns[index];
  const answer = answers[index];
  const chosen = chosenOption(turn, answer);
  const ready = isReady(turn, answer);
  const linesOnly = turn.options.length === 1 && !turn.keyPhrase;
  const ownLine = (item: Turn, value: SpeakingAnswer) =>
    item.options.length === 1 && !item.keyPhrase
      ? item.options[0]
      : item.options[chosenOption(item, value) ?? -1];
  // While a key expression is rebuilt from memory, the replies stay hidden:
  // copying from them would empty the exercise.
  const firstDone = phraseDone(turn.keyPhrase, answer);
  const secondDone = phraseDone(turn.keyPhrase2, secondOf(answer));
  const recalling =
    !locked &&
    chosen !== null &&
    !!turn.keyPhrase &&
    (!firstDone || !secondDone);
  const last = index === exercise.turns.length - 1;
  const [showEarlier, setShowEarlier] = useState(false);
  const momentRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    momentRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [index]);

  const earlier = exercise.turns
    .slice(0, index)
    .map((item, position) => ({
      item,
      option: ownLine(item, answers[position]),
      position,
    }));
  const visibleEarlier = showEarlier ? earlier : earlier.slice(-1);

  function choose(option: number) {
    if (locked || pending || chosen !== null || answer.tried.includes(option))
      return;
    onAnswer(index, { tried: [...answer.tried, option] });
  }

  return (
    <>
      <div className={s.progress} aria-hidden="true">
        <span>Moment {String(index + 1).padStart(2, "0")}</span>
        <div className={s.progressTrack}>
          <span
            style={{
              width: `${(answers.filter((value, position) => isReady(exercise.turns[position], value)).length / exercise.turns.length) * 100}%`,
            }}
          />
        </div>
        <span>
          {index + 1} / {exercise.turns.length}
        </span>
      </div>
      <div className={s.body}>
        {earlier.length > 0 && (
          <div className={s.earlier} aria-label="Échange déjà préparé">
            {earlier.length > 1 && (
              <ControlButton
                variant="quiet"
                className={s.earlierToggle}
                aria-expanded={showEarlier}
                icon={
                  showEarlier ? (
                    <ChevronUp size={14} />
                  ) : (
                    <ChevronDown size={14} />
                  )
                }
                onClick={() => setShowEarlier(!showEarlier)}
              >
                {showEarlier
                  ? "Masquer le début de l’échange"
                  : `Revoir les ${earlier.length - 1} moments précédents`}
              </ControlButton>
            )}
            {visibleEarlier.map(({ item, option, position }) => (
              <div key={position} className={s.thread}>
                {item.partnerFrench && (
                  <div className={s.partnerRow}>
                    <span className={s.portrait}>
                      <ListeningAvatar
                        small
                        seed={`${attemptId}:partner`}
                        gender={partnerGender}
                      />
                    </span>
                    <div className={`${s.bubble} ${s.partnerBubble}`}>
                      <span className={s.sender}>{partnerName}</span>
                      <ConversationText
                        text={item.partnerFrench}
                        english={item.partnerEnglish}
                        speaker={otherVoice}
                        label={`${partnerName}, moment ${position + 1}`}
                      />
                    </div>
                  </div>
                )}
                {option && (
                  <div className={s.youRow}>
                    <div className={`${s.bubble} ${s.youBubble}`}>
                      <span className={s.sender}>
                        Vous <CorrectIcon size={11} aria-hidden="true" />
                      </span>
                      <ConversationText
                        text={option.french}
                        english={option.english}
                        speaker={ownVoice}
                        label={`votre réplique, moment ${position + 1}`}
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {turn.partnerFrench && (
          <div className={s.partnerRow} key={`partner-${index}`}>
            <span className={s.portrait}>
              <ListeningAvatar
                small
                seed={`${attemptId}:partner`}
                gender={partnerGender}
                speaking={speaking}
              />
            </span>
            <div className={`${s.bubble} ${s.partnerBubble}`}>
              <span className={s.sender}>{partnerName}</span>
              <ConversationText
                text={turn.partnerFrench}
                english={turn.partnerEnglish}
                speaker={otherVoice}
                label={`${partnerName}, moment ${index + 1}`}
              />
            </div>
          </div>
        )}

        <div className={s.moment} ref={momentRef} key={`moment-${index}`}>
          <div className={s.intent}>
            <span className={s.eyebrow}>
              <RecordIcon size={12} aria-hidden="true" /> À vous · Moment {index + 1}
            </span>
            <h3>
              <QuotedText text={turn.intent || `Dites la réplique de ${partnerName}`} />
            </h3>
            {!linesOnly && <p lang="en">{turn.cueEnglish}</p>}
          </div>

          {linesOnly ? (
            <div className={s.youRow}>
              <div className={`${s.bubble} ${s.youBubble}`}>
                <span className={s.sender}>Vous</span>
                <ConversationText
                  text={turn.options[0].french}
                  english={turn.options[0].english}
                  speaker={ownVoice}
                  label={`votre réplique, moment ${index + 1}`}
                />
              </div>
            </div>
          ) : recalling ? (
            <p className={s.waysHidden} role="status">
              <EyeOff size={14} aria-hidden="true" />
              Votre façon de le dire est masquée le temps de reconstruire
              l’expression de mémoire.
            </p>
          ) : (
          <div
            className={s.ways}
            role="group"
            aria-label="Comment le dire ?"
          >
            <span className={s.eyebrow}>Comment le dire ?</span>
            {turn.options.map((option, position) => {
              const tried = answer.tried.includes(position);
              const isChosen = chosen === position;
              const trap = tried && option.fits === false;
              const lockedWay = locked || chosen !== null || tried;
              return (
                <div
                  key={`${index}-${position}`}
                  className={`${s.way} ${isChosen || (chosen !== null && option.fits) ? s.wayFits : ""} ${trap ? s.wayTrap : ""} ${lockedWay ? s.wayLocked : ""}`}
                  onClick={(event) => {
                    if (
                      (event.target as Element).closest(
                        "button, a, [role=button], [role=dialog], .interactive-word, mark",
                      )
                    )
                      return;
                    choose(position);
                  }}
                >
                  <ControlButton
                    variant="icon"
                    className={s.wayMark}
                    tooltip={
                      isChosen
                        ? "Votre façon de le dire"
                        : trap
                          ? "Ne convient pas ici"
                          : `Dire de cette façon (${position + 1})`
                    }
                    aria-pressed={isChosen}
                    disabled={lockedWay || pending}
                    onClick={() => choose(position)}
                  >
                    {isChosen ? (
                      <CorrectIcon size={14} />
                    ) : trap ? (
                      <CloseIcon size={14} />
                    ) : (
                      position + 1
                    )}
                  </ControlButton>
                  <ConversationText
                    text={option.french}
                    english={option.english}
                    speaker={practiceSpeaker}
                    label={`façon ${position + 1}`}
                  >
                    {/* Highlighting before the choice would point at the answer, and so would
                        the steps: they show once the way is chosen. */}
                    {chosen !== null && option.parts && option.parts.length > 1 ? (
                      <span className={s.parts}>
                        {option.parts.map((part, at) => (
                          <span className={s.part} key={at}>
                            <span className={s.partRole}>{part.role}</span>
                            <span>
                              <FrenchWords text={part.french} context={option.french} />
                            </span>
                          </span>
                        ))}
                      </span>
                    ) : (
                      <FrenchWords
                        text={option.french}
                        english={option.english}
                        highlight={chosen !== null}
                      />
                    )}
                  </ConversationText>
                  {option.note && (tried || chosen !== null) && (
                    <p className={s.wayNote} role={tried ? "status" : undefined}>
                      <strong>
                        {option.fits
                          ? isChosen
                            ? "Bien dit"
                            : "Aussi naturel"
                          : "Piège"}
                      </strong>
                      <QuotedText text={option.note} />
                    </p>
                  )}
                </div>
              );
            })}
            {pending && chosen === null && (
              <span className={s.status} role="status">
                Vérification…
              </span>
            )}
            {chosen === null && answer.tried.length > 0 && !pending && (
              <span className={s.status} role="status">
                Ce n’est pas la bonne intention ici. Essayez une autre façon.
              </span>
            )}
          </div>
          )}

          {chosen !== null && turn.keyPhrase && (
            <KeyPhrase
              key={`tiles-${index}`}
              phrase={turn.keyPhrase}
              seed={index}
              slot={answer}
              title={turn.keyPhrase2 ? "Retenir la première expression" : "Retenir l’expression"}
              locked={locked}
              onAnswer={(patch) => onAnswer(index, patch)}
            />
          )}
          {chosen !== null && turn.keyPhrase2 && firstDone && (
            <KeyPhrase
              key={`tiles2-${index}`}
              phrase={turn.keyPhrase2}
              seed={index + 100}
              slot={secondOf(answer)}
              title="Retenir la deuxième expression"
              locked={locked}
              onAnswer={(patch) => onAnswer(index, { second: { ...secondOf(answer), ...patch } })}
            />
          )}

          {ready && (turn.keyPhrase || linesOnly) && (
            <section className={s.section} aria-label="Dites-le à voix haute">
              <div className={s.sectionHead}>
                <div>
                  <span className={s.eyebrow}>Dites-le à voix haute</span>
                  <p>
                    Écoutez, puis répétez deux ou trois fois. Rien n’est
                    enregistré.
                  </p>
                </div>
              </div>
              {turn.sayIt && (
                <p className={s.tip}>
                  <AudioLines size={16} aria-hidden="true" />
                  <QuotedText text={turn.sayIt} />
                </p>
              )}
              <div className={s.row}>
                <ControlButton
                  aria-pressed={answer.spoken}
                  disabled={locked}
                  onClick={() => onAnswer(index, { spoken: !answer.spoken })}
                >
                  {answer.spoken ? <CorrectIcon size={14} /> : <RecordIcon size={14} />}
                  {answer.spoken
                    ? "Dit à voix haute"
                    : "Je l’ai dit à voix haute"}
                </ControlButton>
              </div>
            </section>
          )}
        </div>
        {last && ready && closing && (
          <div className={s.partnerRow}>
            <span className={s.portrait}>
              <ListeningAvatar small seed={`${attemptId}:partner`} gender={partnerGender} />
            </span>
            <div className={`${s.bubble} ${s.partnerBubble}`}>
              <span className={s.sender}>{partnerName} · pour finir</span>
              <ConversationText
                text={closing.french}
                english={closing.english}
                speaker={otherVoice}
                label={`${partnerName}, fin de la scène`}
              />
            </div>
          </div>
        )}
      </div>
      <div className={s.foot}>
        <ControlButton
          variant="icon"
          tooltip="Moment précédent"
          disabled={index === 0}
          onClick={() => onIndex(index - 1)}
        >
          <BackIcon size={16} />
        </ControlButton>
        <span>
          {index + 1} / {exercise.turns.length}
        </span>
        <ControlButton
          variant="primary"
          disabled={!ready}
          onClick={() => (last ? onDone() : onIndex(index + 1))}
        >
          {last ? "Passer à la répétition" : "Moment suivant"}
          <ContinueIcon size={16} />
        </ControlButton>
      </div>
    </>
  );
}

function KeyPhrase({
  phrase,
  seed,
  slot: answer,
  title,
  locked,
  onAnswer,
}: {
  phrase: SpeakingKeyPhrase;
  seed: number;
  slot: PhraseSlot;
  title: string;
  locked: boolean;
  onAnswer: (patch: Partial<PhraseSlot>) => void;
}) {
  const bank = speakingTiles(phrase, seed);
  const words = [...phrase.tiles, ...phrase.distractors];
  const built = answer.tiles.map((id) => words[id]).join(" ");
  const right =
    normalizeSpeakingPhrase(built) === normalizeSpeakingPhrase(phrase.french);
  const done = answer.revealed || (answer.tilesChecked && right);
  const frozen = locked || done;
  return (
    <section className={s.section} aria-label={title}>
      <div className={s.sectionHead}>
        <div>
          <span className={s.eyebrow}>{title}</span>
          <p>
            {done
              ? phrase.english || "L’expression à réutiliser."
              : `Reconstruisez de mémoire : ${(phrase.english || "l’expression clé de votre réplique").replace(/[.!?]*$/u, "")}`}
          </p>
        </div>
      </div>
      {done ? (
        <div className={s.keyPhrase}>
          <ConversationText
            text={phrase.french}
            english={phrase.english}
            speaker={practiceSpeaker}
            label="expression à retenir"
            showTranslate={false}
          >
            <FrenchWords text={phrase.french} english={phrase.english} />
          </ConversationText>
        </div>
      ) : (
        <>
          <div
            className={s.answerSlot}
            aria-label="Votre expression"
            data-empty="Touchez les mots dans l’ordre"
            data-state={
              answer.tilesChecked ? (right ? "right" : "wrong") : undefined
            }
          >
            {answer.tiles.map((id, position) => (
              <ControlButton
                key={id}
                className={s.tile}
                disabled={frozen}
                aria-label={`Retirer ${words[id]}`}
                onClick={() =>
                  onAnswer({
                    tiles: answer.tiles.filter((_, at) => at !== position),
                    tilesChecked: false,
                  })
                }
              >
                {words[id]}
              </ControlButton>
            ))}
          </div>
          <div className={s.bank} aria-label="Mots disponibles">
            {bank.map((tile) => (
              <ControlButton
                key={tile.id}
                className={`${s.tile} ${answer.tiles.includes(tile.id) ? s.tileUsed : ""}`}
                disabled={frozen || answer.tiles.includes(tile.id)}
                onClick={() =>
                  onAnswer({
                    tiles: [...answer.tiles, tile.id],
                    tilesChecked: false,
                  })
                }
              >
                {tile.text}
              </ControlButton>
            ))}
          </div>
          <div className={s.row}>
            <ControlButton
              variant="primary"
              disabled={frozen || answer.tiles.length === 0}
              onClick={() => onAnswer({ tilesChecked: true })}
            >
              <CorrectIcon size={15} /> Vérifier
            </ControlButton>
            <ControlButton
              variant="icon"
              tooltip="Recommencer l’expression"
              disabled={frozen || answer.tiles.length === 0}
              onClick={() => onAnswer({ tiles: [], tilesChecked: false })}
            >
              <RestartIcon size={15} />
            </ControlButton>
            <ControlButton
              variant="icon"
              tooltip="Voir l’expression"
              disabled={frozen}
              onClick={() => onAnswer({ revealed: true })}
            >
              <Eye size={15} />
            </ControlButton>
            {answer.tilesChecked && !right && (
              <span className={s.status} role="status">
                Pas tout à fait. Retirez un mot et réessayez.
              </span>
            )}
          </div>
        </>
      )}
    </section>
  );
}
