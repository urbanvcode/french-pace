// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AudioVoices } from "@/components/audio/AudioCard";
import { post } from "@/components/ui";
import ControlButton from "@/components/ui/ControlButton";
import Popover from "@/components/ui/Popover";
import SoundBars from "@/components/ui/SoundBars";
import { ListenIcon, LoadingIcon, iconSize } from "@/components/ui/icons";
import type { SetAudio } from "@/lib/server/listening-set-audio";
import { useAIProvider } from "@/lib/use-ai-provider";
import s from "./ActivitySetPlayer.module.css";

const url = "/api/scheduled-activities/audio/versions";
const md = { size: iconSize.md, "aria-hidden": true } as const;
const FREE = ["local-natural", "standard"] as const;

/** Every recording of a long listening made in one go, with a voice that costs nothing. A premium one is chosen for each, in its studio. */
export default function ListeningSetAudio({ attemptId, onReady, onError }: { attemptId: string; /** These recordings have just been finished. */ onReady: (indexes: number[]) => void; onError: (message: string) => void }) {
  const { provider } = useAIProvider(), [audios, setAudios] = useState<SetAudio[] | null>(null), [asking, setAsking] = useState(false);
  const known = useRef<SetAudio[] | null>(null), tell = useRef(onReady);
  tell.current = onReady;
  const receive = useCallback((next: SetAudio[]) => {
    const fresh = next.flatMap(({ state }, index) => (state === "ready" && known.current && known.current[index]?.state !== "ready" ? [index] : []));
    known.current = next;
    setAudios(next);
    if (fresh.length) tell.current(fresh);
  }, []);
  const working = audios?.some(({ state }) => state === "working") ?? false, ready = audios?.filter(({ state }) => state === "ready").length ?? 0;
  useEffect(() => {
    let on = true;
    // What is recorded is only told here: the player and its studio report their own troubles.
    const look = () => void fetch(`${url}?audios=1&attemptId=${encodeURIComponent(attemptId)}`, { cache: "no-store" }).then((reply) => (reply.ok ? reply.json() : null)).then((reply) => { if (on && reply?.audios) receive(reply.audios); }).catch(() => {});
    look();
    // Slower when nothing is being made: a studio may have begun one meanwhile.
    const timer = setInterval(look, working ? 2500 : 12_000);
    return () => { on = false; clearInterval(timer); };
  }, [attemptId, working, receive]);
  if (!audios || ready === audios.length) return null;
  if (working) return <span className={s.making} role="status"><SoundBars />{ready} audio{ready > 1 ? "s" : ""} prêt{ready > 1 ? "s" : ""} sur {audios.length}</span>;
  const make = async (voice: (typeof FREE)[number]) => {
    setAsking(true);
    onError("");
    try { receive((await post<{ audios: SetAudio[] }>(url, { action: "all", attemptId, provider: voice, aiProvider: provider })).audios); } catch (cause) { onError(cause instanceof Error ? cause.message : "Les audios n’ont pas pu être préparés. Réessayez."); }
    finally { setAsking(false); }
  };
  const left = audios.length - ready;
  return (
    <Popover label="Choisir la voix" trigger={(trigger) => <ControlButton size="row" variant="primary" icon={asking ? <LoadingIcon {...md} className="motion-turn" /> : <ListenIcon {...md} />} disabled={asking} {...trigger}>{asking ? "Un instant…" : left === 1 ? "Préparer l’audio qui manque" : `Préparer les ${left} audios`}</ControlButton>}>
      {(close) => <div className={s.voices}><AudioVoices ids={FREE} value={"" as (typeof FREE)[number]} onPick={(voice) => { close(); void make(voice); }} /><small>Sans crédit. Une voix premium se choisit audio par audio.</small></div>}
    </Popover>
  );
}
