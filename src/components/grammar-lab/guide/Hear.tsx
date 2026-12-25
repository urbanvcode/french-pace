// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState } from "react";
import TooltipButton from "@/components/ui/TooltipButton";
import { ListenIcon, iconSize } from "@/components/ui/icons";
import { playFrenchAudio } from "@/lib/audioSettings";
import { bare } from "@/lib/grammar-guide/format";
import s from "./Guide.module.css";

/** Says a French sentence with the learner's own voice settings. */
export function Hear({ text, large }: { text: string; /** For a sentence there is to hear before anything else. */ large?: boolean }) {
  const [on, setOn] = useState(false);
  return <TooltipButton tooltip="Écouter" aria-label={`Écouter : ${bare(text)}`} className={s.hear} data-large={large || undefined} data-playing={on || undefined} onClick={async () => { setOn(true); try { await playFrenchAudio(bare(text), { source: { title: "Leçon" } }); } catch { /* the sentence is still there to read */ } finally { setOn(false); } }}><ListenIcon size={large ? iconSize.xl : iconSize.lg} aria-hidden="true" /></TooltipButton>;
}
