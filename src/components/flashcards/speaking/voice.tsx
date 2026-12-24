// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { post } from "@/components/ui";
import SoundBars from "@/components/ui/SoundBars";
import TooltipButton from "@/components/ui/TooltipButton";
import { ConversationContext, FrenchWords } from "@/components/daily-french/ConversationText";
import { ListenIcon, LoadingIcon, TranslateIcon, iconSize } from "@/components/ui/icons";
import type { Speaker } from "./model";
import type { useSpeakingAudio } from "./useSpeakingAudio";
import s from "./Speaking.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const;
export type Voice = ReturnType<typeof useVoice>;

/** One line at a time. `key` names what is heard, so its own button and face can show it. */
export function useVoice(audio: ReturnType<typeof useSpeakingAudio>, onError: (message: string) => void) {
  const [now, setNow] = useState<{ key: string; loud: boolean } | null>(null), serial = useRef(0), latest = useRef(audio);
  useEffect(() => { latest.current = audio; });
  const stop = () => { serial.current++; latest.current.stop(); setNow(null); };
  /** Answers with the time it took, once the line is over or stopped. */
  const say = async (key: string, text: string, by: Speaker, piece?: number) => {
    const mine = ++serial.current;
    let took = 0;
    setNow({ key, loud: false });
    try {
      took = await latest.current.say(text, by.id, { piece, onStart: () => { if (mine === serial.current) setNow({ key, loud: true }); } });
    } catch (cause) {
      if (mine === serial.current) onError(cause instanceof Error ? cause.message : "Lecture audio impossible.");
    }
    if (mine === serial.current) setNow(null);
    return took;
  };
  return { now, stop, say, play: (key: string, text: string, by: Speaker) => void say(key, text, by) };
}

type MarksProps = { french: string; english?: string; /** Without its English yet, it is asked for once. */ translate?: boolean; by: Speaker; voice: Voice; id: string; open: boolean; onEnglish: () => void };
/** Listen and English, part of the line itself: two plain marks in its colour, that move while they work. */
export function Marks({ french, english, translate = false, by, voice, id, open, onEnglish }: MarksProps) {
  const on = voice.now?.key === id, hear = on ? "Arrêter" : "Écouter", tell = open ? "Masquer l’anglais" : "En anglais", about = french.slice(0, 60);
  return (
    <span className={s.marks}>
      <TooltipButton className={s.quiet} tooltip={hear} aria-label={`${hear} : ${about}`} aria-pressed={on} onClick={() => (on ? voice.stop() : voice.play(id, french, by))}>{on ? voice.now?.loud ? <SoundBars /> : <LoadingIcon {...md} className="motion-turn" /> : <ListenIcon {...md} />}</TooltipButton>
      {(english || translate) && <TooltipButton className={s.quiet} tooltip={tell} aria-label={`${tell} : ${about}`} aria-pressed={open} onClick={onEnglish}><TranslateIcon {...md} /></TooltipButton>}
    </span>
  );
}

/** A passage to read, with its sound and its English. An older one without English gets it when asked. */
export function Passage({ text, english, by, voice, id }: { text: string; english?: string; by: Speaker; voice: Voice; id: string }) {
  const context = useContext(ConversationContext)!, [open, setOpen] = useState(false), [told, setTold] = useState(english ?? context.translations.get(`${context.provider}:${text}`) ?? ""), [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  async function show() {
    setOpen(!open);
    if (open || told || state === "busy") return;
    setState("busy");
    try {
      const { translation } = await post<{ translation: string }>("/api/vocabulary/translate", { text, provider: context.provider === "manual" ? "gemini" : context.provider });
      if (!translation?.trim()) throw new Error();
      context.translations.set(`${context.provider}:${text}`, translation);
      setTold(translation);
      setState("idle");
    } catch {
      setState("failed");
    }
  }
  return (
    <div className={s.passage}>
      <p lang="fr"><FrenchWords text={text} /></p>
      <Marks id={id} french={text} english={told} translate by={by} voice={voice} open={open} onEnglish={() => void show()} />
      {open && (told ? <small lang="en" className="motion-unfold">{told}</small> : <small role={state === "failed" ? "alert" : "status"}>{state === "failed" ? "Traduction indisponible. Réessayez dans un moment." : "Traduction…"}</small>)}
    </div>
  );
}
