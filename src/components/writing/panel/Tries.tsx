// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState } from "react";
import Popover, { MenuItem } from "@/components/ui/Popover";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { AiIcon, CompareIcon, DeleteIcon, HistoryIcon, MoreActionsIcon, RefreshIcon, RestartIcon, iconSize } from "@/components/ui/icons";
import { criterionKeys, criterionLabels, evaluationScore, readEvaluation, textDiff } from "@/lib/writing/evaluation";
import type { Attempt } from "../WritingEditor";
import { Act, Choice, Dot, Section, Why } from "./parts";
import s from "./panel.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const;
export const when = (value: string) => new Date(value).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const scoreOf = (attempt: Attempt) => { const result = readEvaluation(attempt.feedbackJson); return result ? evaluationScore(result) : null; };

/** What changed between two tries: the marks, then the words taken out and put in. Worked out here, without AI. */
function Change({ before, after }: { before: Attempt; after: Attempt }) {
  const old = readEvaluation(before.feedbackJson)?.criteria, now = readEvaluation(after.feedbackJson)?.criteria;
  const words = after.wordCount - before.wordCount;
  return (
    <div className={`${s.read} ${s.change} motion-unfold`} role="group" aria-label="Ce qui a changé">
      <small>{when(before.submittedAt)} → {when(after.submittedAt)} · {words >= 0 ? "+" : ""}{words} mots</small>
      {old && now
        ? <ul className={s.gains}>{criterionKeys.map((key) => { const by = now[key].score - old[key].score; return <li key={key}><b>{by > 0 ? "+" : ""}{by}</b>{criterionLabels[key]}</li>; })}</ul>
        : <p>Les notes des anciens et des nouveaux barèmes ne se comparent pas directement.</p>}
      <p lang="fr" className={s.whole}>{textDiff(before.userText, after.userText).map((part, index) => part.kind === "removed" ? <del key={index}>{part.text}</del> : part.kind === "added" ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>)}</p>
    </div>
  );
}
type Props = {
  attempts: Attempt[]; total: number; current: string; busy: boolean; loading: boolean;
  onShow: (attempt: Attempt) => void; onUse: (text: string) => void; onDelete: (attempt: Attempt) => void; onMore: () => void; onRefresh: () => void; onAgain: () => void;
};
/** Every try of this exercise: open one, take its text again, compare two, or ask for a new reading of the same text. */
export default function Tries({ attempts, total, current, busy, loading, onShow, onUse, onDelete, onMore, onRefresh, onAgain }: Props) {
  const [other, setOther] = useState<string | null>(null);
  const shown = attempts.find((one) => one.id === current) ?? attempts[0];
  const rest = attempts.filter((one) => one.id !== shown?.id);
  const compared = rest.find((one) => one.id === other);
  const [last, previous] = attempts.map(scoreOf);
  const gain = typeof last === "number" && typeof previous === "number" ? last - previous : null;
  const pair = compared && shown ? [compared, shown].sort((a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime()) : null;
  return (
    <Section title={gain !== null && gain > 0 ? `+${gain} point${gain > 1 ? "s" : ""}` : `${total} essai${total > 1 ? "s" : ""}`} menuName="Actualiser" menu={(close) => <MenuItem icon={<RefreshIcon {...md} />} disabled={loading} onClick={() => { close(); onRefresh(); }}>Actualiser les essais</MenuItem>}>
      <ul className={s.tries}>
        {attempts.map((one, index) => {
          const score = scoreOf(one), number = total - index;
          return (
            <li key={one.id} data-shown={one.id === shown?.id || undefined}>
              <SurfaceButton aria-current={one.id === shown?.id ? "true" : undefined} aria-label={`Voir l’essai ${number}`} onClick={() => { onShow(one); setOther(null); }}>
                <strong>{score ?? "—"}</strong><span><b>{when(one.submittedAt)}</b><small>{one.estimatedCefr} · {one.wordCount} mots</small></span>
              </SurfaceButton>
              <Popover kind="menu" label={`Essai ${number}`} trigger={(props) => <Dot {...props} tip={`Reprendre ou supprimer l’essai ${number}`} icon={<MoreActionsIcon {...md} />} />}>
                {(close) => <><MenuItem icon={<RestartIcon {...md} />} disabled={busy} onClick={() => { close(); onUse(one.userText); }}>Reprendre ce texte</MenuItem><MenuItem danger icon={<DeleteIcon {...md} />} disabled={busy} onClick={() => { close(); onDelete(one); }}>Supprimer</MenuItem></>}
              </Popover>
            </li>
          );
        })}
      </ul>
      {rest.length > 1 && compared && <Choice label="Comparer avec" value={compared.id} onPick={setOther} items={rest.map((one) => ({ id: one.id, name: when(one.submittedAt) }))} />}
      {pair && <Change before={pair[0]} after={pair[1]} />}
      <div className={s.line}>
        {rest.length > 0 && <Act icon={<CompareIcon {...md} />} pressed={!!compared} onClick={() => setOther(compared ? null : (attempts[attempts.indexOf(shown!) + 1] ?? rest[0]).id)}>Comparer</Act>}
        <Act icon={<AiIcon {...md} />} disabled={busy} onClick={onAgain}>{busy ? "Lecture…" : "Réévaluer"}</Act>
        {attempts.length < total && <Act icon={<HistoryIcon {...md} />} disabled={loading} onClick={onMore}>{loading ? "Chargement…" : `Essais d’avant (${total - attempts.length})`}</Act>}
      </div>
      <Why>« Réévaluer » relit ce même texte avec votre IA. L’évaluation d’avant reste gardée.</Why>
    </Section>
  );
}
