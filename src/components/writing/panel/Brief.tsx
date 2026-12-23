// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useState } from "react";
import type { WritingPrompt } from "@prisma/client-frenchprep-v4";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { MenuItem } from "@/components/ui/Popover";
import { CorrectIcon, EditIcon, LessonIcon, RatingIcon, StoryTaskIcon, TaskIcon, TranslateIcon, WordIcon, iconSize } from "@/components/ui/icons";
import { readBrief, uses } from "@/lib/writing/brief";
import { splitWritingDocuments, type WritingDocument } from "@/lib/writing/documents";
import { Section, Steps } from "./parts";
import s from "./panel.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const;
const sm = { size: iconSize.sm, "aria-hidden": true } as const;
/** What is ticked here is numbered from 100, after the points of the consigne. */
const CHECKS = ["Le ton convient au destinataire", "La longueur est respectée", "Accords et orthographe relus"];
const LENGTHS = /\s*(?:un |de )?(?:message |texte )?de \d+ à \d+ mots/i;

/** The learner's own ticks on the consigne, kept in the browser for this exercise. */
export function useTicks(promptId: string) {
  const key = `frenchprep:writing-ticks:${promptId}`;
  const [ticks, setTicks] = useState<number[]>([]);
  useEffect(() => {
    let kept: number[] = [];
    try {
      const value = JSON.parse(localStorage.getItem(key) || "[]");
      if (Array.isArray(value)) kept = value.filter((one) => Number.isInteger(one));
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- readable only once the page is there
    setTicks(kept);
  }, [key]);
  const tick = (index: number) => {
    const next = ticks.includes(index) ? ticks.filter((one) => one !== index) : [...ticks, index];
    setTicks(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* it lasts until the page is left */ }
  };
  return { ticks, tick };
}
export const useBrief = (task: WritingPrompt, documents?: WritingDocument[]) => useMemo(() => {
  const split = splitWritingDocuments(task.instructions);
  return { ...readBrief(split.instructions), instructions: split.instructions, documents: documents?.length ? documents : split.documents };
}, [task.instructions, documents]);

/** The consigne: who it is for, what to do point by point, the documents, the words to reuse and the last checks. */
export default function Brief({ task, brief, text, ticks, tick }: { task: WritingPrompt; brief: ReturnType<typeof useBrief>; text: string } & ReturnType<typeof useTicks>) {
  const [look, setLook] = useState<"" | "english" | "whole">("");
  const { to, scene, points, words, documents } = brief;
  const pick = (next: typeof look, close: () => void) => () => { close(); setLook(look === next ? "" : next); };
  const least = task.minWords ?? task.suggestedWords, most = task.maxWords;
  return (
    <Section title={to ? `Écrire à ${to}` : "La consigne"} menuName={task.englishInstructions ? "En anglais, texte complet" : "Texte complet"} menu={(close) => <>
      {task.englishInstructions && <MenuItem icon={<TranslateIcon {...md} />} onClick={pick("english", close)}>{look === "english" ? "En français" : "En anglais"}</MenuItem>}
      <MenuItem icon={<StoryTaskIcon {...md} />} onClick={pick("whole", close)}>{look === "whole" ? "Point par point" : "Texte complet"}</MenuItem>
    </>}>
      {look === "english" ? <p className={`${s.read} ${s.whole}`} lang="en">{task.englishInstructions}</p>
        : look === "whole" || !points.length ? <p className={`${s.read} ${s.whole}`} lang="fr"><InteractiveText text={brief.instructions} /></p>
          : scene && <p className={s.read} lang="fr"><InteractiveText text={scene.replace(LENGTHS, "")} /></p>}
      <ul className={s.facts}>
        <li><EditIcon {...sm} />{task.minWords ? `${least}${most ? ` à ${most}` : " au moins"}` : `Environ ${least}`} mots</li>
        {points.length > 0 && <li><TaskIcon {...sm} />{points.length} point{points.length > 1 ? "s" : ""}</li>}
        <li><RatingIcon {...sm} />Niveau {task.targetCefr}</li>
      </ul>
      {!look && points.length > 0 && <Steps name="Les points à traiter" items={points.map((title, index) => ({ title, state: ticks.includes(index) ? "met" : undefined }))} onTick={tick} line />}
      {documents.map((document, index) => (
        <article key={index} className={`${s.read} ${s.document}`} aria-label={`Document ${index + 1}`}>
          <h3><LessonIcon {...md} /> <InteractiveText text={document.title || `Document ${index + 1}`} /></h3>
          {document.text.split(/\n+/).map((line, at) => <p key={at} lang="fr"><InteractiveText text={line} /></p>)}
        </article>
      ))}
      {!look && words.length > 0 && <div className={s.reuse}><h3>Mots à réutiliser</h3><ul>{words.map((word) => { const used = uses(text, word); return <li key={word} data-used={used || undefined}>{used ? <CorrectIcon {...sm} /> : <WordIcon {...sm} />}<InteractiveText text={word} /></li>; })}</ul></div>}
      {!look && <div className={s.reuse}><h3>Avant d’envoyer</h3><Steps name="À vérifier avant l’envoi" items={CHECKS.map((title, index) => ({ title, state: ticks.includes(100 + index) ? "met" : undefined }))} onTick={(index) => tick(100 + index)} /></div>}
    </Section>
  );
}
