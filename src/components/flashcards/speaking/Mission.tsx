// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import ListeningAvatar from "../ListeningAvatar";
import { FrenchWords } from "@/components/daily-french/ConversationText";
import QuotedText from "@/components/ui/QuotedText";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { AiIcon, CorrectIcon, PlayIcon, PremiumVoiceIcon, iconSize } from "@/components/ui/icons";
import type { PublicSpeakingExercise } from "@/lib/schedule/speaking-content";
import { speakingTaskSpec } from "@/lib/schedule/speaking-task";
import { Prepare } from "./Help";
import type { Speaker } from "./model";
import { Main } from "./Turn";
import { Passage } from "./voice";
import VoicePanel, { versionInUse, type Voices } from "./VoicePanel";
import s from "./Speaking.module.css";

const tone = { "--tone": "var(--skill-speaking)" } as CSSProperties;
type Props = {
  /** The scene as it is played now: adapted to the other side when places are traded. */
  exercise: PublicSpeakingExercise;
  /** The role as first written, for the choice between the two. */
  ownRole?: string;
  level: string;
  partner: Speaker;
  you: Speaker;
  canSwap: boolean;
  swapped: boolean;
  onSwap: () => void;
  adapted: boolean;
  adapting: boolean;
  onAdapt: () => void;
  voices: Voices;
  /** How the next steps are shown. */
  look: ReactNode;
  /** The activity has begun, or is finished. */
  label: string;
  onStart: () => void;
};

/** Before the first line: what you want, who you are, and the voices you will hear. */
export default function Mission({ exercise, ownRole, level, partner, you, canSwap, swapped, onSwap, adapted, adapting, onAdapt, voices, look, label, onStart }: Props) {
  const { studio, voice, recorded, tab, onTab } = voices, spec = speakingTaskSpec(exercise.task), other = exercise.partner, loud = !!voice.now?.loud;
  const toMake = recorded && !versionInUse(voices) && !studio.active && !studio.estimating, ready = studio.ready && studio.aiReady && !studio.busy && !studio.active;
  // Once the recording has begun, it is followed among the versions.
  const was = useRef(studio.active);
  useEffect(() => {
    if (studio.active && !was.current) onTab("versions");
    was.current = studio.active;
  }, [studio.active, onTab]);
  const prepare = () => { onTab("voice"); void studio.estimate(); };
  const duration = `${Math.floor(spec.timeSec / 60)}:${String(spec.timeSec % 60).padStart(2, "0")}`;
  return (
    <div className={s.desk}>
      <section className={s.talk} data-free="" style={tone} aria-label="Votre mission">
        <div className={s.inside} data-door="mission">
          <p className={s.facts}>{spec.examLabel} · {spec.label} · {level}{other && ` · ${duration} de parole`}</p>
          <h2><FrenchWords text={exercise.goal || exercise.activityMission} highlight={false} /></h2>
          <Passage id="situation" text={exercise.situation} by={you} voice={voice} />
          {canSwap && other
            ? (
              <>
                <h3>Qui jouez-vous ?</h3>
                <div className={s.cast} role="radiogroup" aria-label="Qui jouez-vous ?">
                  {[{ on: !swapped, by: you, title: "Vous", text: ownRole }, { on: swapped, by: partner, title: other.name, text: other.role }].map((one) => <SurfaceButton key={one.title} role="radio" aria-checked={one.on} onClick={() => { if (!one.on) onSwap(); }}><ListeningAvatar small seed={one.by.seed} gender={one.by.gender} speaking={loud && (voice.now?.key === `cast-${one.by.id}` || (voice.now?.key === "extract" && one.by.id === "partner"))} /><b>{one.title}{one.on && <CorrectIcon size={iconSize.md} aria-hidden="true" />}</b>{one.text && <small><QuotedText text={one.text} /></small>}</SurfaceButton>)}
                </div>
                {swapped && !adapted && <Prepare icon={AiIcon} act={adapting ? "Adaptation…" : "Adapter avec l’IA"} busy={adapting} onAct={onAdapt}>Vous jouez {other.name} : vous dites ses répliques telles qu’elles sont écrites. Votre IA peut leur ajouter trois façons de les dire, un piège et une expression.</Prepare>}
              </>
            )
            : <><h3>{other ? "Votre rôle" : "Votre prise de parole"}</h3><div className={s.solo}><ListeningAvatar small seed={you.seed} gender={you.gender} speaking={loud} /><p>{!other && <strong>{duration}</strong>}{exercise.role ? <FrenchWords text={exercise.role} highlight={false} /> : null}</p></div></>}
          <h3>La consigne</h3>
          <Passage id="consigne" text={exercise.instructions} english={exercise.instructionsEnglish} by={you} voice={voice} />
        </div>
      </section>
      <section className={s.turn} data-start="" style={tone} aria-label="Choisissez la voix">
        <h2>Choisissez la voix</h2>
        <div className={s.voices}><VoicePanel {...voices} /></div>
        <footer className={s.foot}>
          {look}
          <div>
            {studio.quote && !studio.estimating && tab === "voice"
              ? <><SurfaceButton className={s.skip} onClick={() => studio.setQuote(null)}>Plus tard</SurfaceButton><Main icon={PremiumVoiceIcon} disabled={!ready} onClick={() => void studio.generate()}>Générer l’audio</Main></>
              : toMake
                ? <><SurfaceButton className={s.skip} onClick={onStart}>{label} sans attendre</SurfaceButton><Main icon={PremiumVoiceIcon} disabled={!ready} onClick={prepare}>Préparer l’audio</Main></>
                : <>{versionInUse(voices) && <SurfaceButton className={s.skip} disabled={!ready} onClick={prepare}>Nouvelle version</SurfaceButton>}<Main icon={PlayIcon} onClick={onStart}>{label}</Main></>}
          </div>
        </footer>
      </section>
      {studio.confirmDialog}
    </div>
  );
}
