// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { ConfirmIcon, ConnectorIcon, ConstructionIcon, CopyIcon, CorrectIcon, EditIcon, HintIcon, PhrasesIcon, SequenceIcon, TaskIcon, WordIcon, iconSize } from "@/components/ui/icons";
import { criterionKeys, criterionLabels, evaluationScore, type Evaluation } from "@/lib/writing/evaluation";
import { Act, Said, Section, Steps, Why, toned, type Icon } from "./parts";
import p from "./panel.module.css";
import s from "./Report.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const;
const sm = { size: iconSize.sm, "aria-hidden": true } as const;
export const ERROR_TONE = "var(--tint-flag-b)", IDEA_TONE = "var(--tint-flag-a)";
export const kindName = (kind?: string) => (kind === "suggestion" ? "Une idée, si vous voulez" : kind === "error" ? "À corriger" : "À revoir · ancien bilan");
const SIGNS: Record<string, Icon> = { task: TaskIcon, register: PhrasesIcon, coherence: SequenceIcon, vocabulary: WordIcon, accuracy: ConstructionIcon, Grammaire: ConstructionIcon, Vocabulaire: WordIcon, Cohérence: SequenceIcon };

function notesOf(result: Evaluation, freeWriting: boolean) {
  if (result.criteria) return criterionKeys.map((key) => ({ id: key as string, name: criterionLabels[key], score: result.criteria![key].score, max: 20, why: result.criteria![key].explanation, proof: result.criteria![key].evidence }));
  const why = freeWriting ? "Une dimension de votre écriture." : "Évaluation enregistrée avec l’ancien barème.";
  return ([["Grammaire", result.scoreGrammar], ["Vocabulaire", result.scoreVocabulary], ["Cohérence", result.scoreCoherence]] as const).map(([name, score]) => ({ id: name as string, name: name as string, score, max: 100, why, proof: "" }));
}
/** The mark, very large, then the marks it is made of; one press on each says why. */
export function Score({ result, freeWriting }: { result: Evaluation; freeWriting: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const score = evaluationScore(result), errors = result.corrections.filter((one) => one.kind !== "suggestion").length, ideas = result.corrections.length - errors;
  const length = result.length;
  const gap = result.judgement?.offTopicNote ?? result.targetGap?.line ?? (freeWriting ? "Moyenne des trois dimensions." : result.schemaVersion === 2 ? "" : "Ancien barème.");
  return (
    <div className={p.stack}>
      <div className={s.score} aria-label={`${score} sur 100, niveau estimé ${result.estimatedCefr}`} role="group"><strong>{score}</strong><p><b>Niveau estimé {result.estimatedCefr}</b>{gap}</p><i style={{ "--fill": score / 100 } as CSSProperties} /></div>
      <p className={p.read}><InteractiveText text={result.summary} /></p>
      <ul className={p.facts}>
        {length && <li><EditIcon {...sm} />{length.count} mots, {length.status === "short" ? "trop court" : length.status === "long" ? "trop long" : length.min ? "longueur respectée" : "longueur libre"}{length.min && length.status !== "within" ? ` (${length.min}${length.max ? ` à ${length.max}` : " au moins"})` : ""}</li>}
        <li><ConstructionIcon {...sm} />{errors} erreur{errors > 1 ? "s" : ""}</li>
        <li><HintIcon {...sm} />{ideas} idée{ideas > 1 ? "s" : ""}</li>
      </ul>
      <ul className={s.notes}>
        {notesOf(result, freeWriting).map((one) => {
          const Sign = SIGNS[one.id] ?? TaskIcon, on = open === one.id;
          return (
            <li key={one.id} style={{ "--fill": one.score / one.max } as CSSProperties}>
              <SurfaceButton aria-expanded={on} aria-label={`${one.name} : ${one.score} sur ${one.max}. Voir pourquoi`} onClick={() => setOpen(on ? null : one.id)}><i><Sign {...md} /></i><span>{one.name}<em /></span><b>{one.score}</b></SurfaceButton>
              {on && <div className={`${p.read} motion-unfold`}><p><InteractiveText text={one.why} /></p>{one.proof && <Said>{one.proof}</Said>}</div>}
            </li>
          );
        })}
      </ul>
      <Why>Résultat pédagogique, non officiel.</Why>
    </div>
  );
}
/** Every correction in sight; the open one is large, with its reason and the button that applies it. */
export function Fixes({ result, at, go, applied, can, onApply, repeated }: { result: Evaluation; at: number; go: (next: number) => void; applied: number[]; can: (index: number) => boolean; onApply: (index: number) => void; /** Its words stand more than once in the text. */ repeated: (index: number) => boolean }) {
  const count = result.corrections.length;
  if (!count) return <Section title="Rien à corriger"><Why icon={CorrectIcon}>Aucune erreur précise relevée. « Consigne » dit quoi travailler la prochaine fois.</Why></Section>;
  return (
    <Section title={`${count} point${count > 1 ? "s" : ""} à revoir`}>
      <ol className={s.fixes} aria-label="Les corrections">
        {result.corrections.map((one, index) => {
          const done = applied.includes(index), on = index === at;
          return (
            <li key={index} data-open={on || undefined} style={toned(one.kind === "suggestion" ? IDEA_TONE : ERROR_TONE)}>
              <SurfaceButton aria-expanded={on} aria-label={`Voir la correction ${index + 1}`} onClick={() => go(index)}>{on ? <small>{kindName(one.kind)}</small> : <span lang="fr"><del>{one.original}</del> {one.corrected}</span>}{done && <CorrectIcon {...md} />}</SurfaceButton>
              {on && (
                <div className="motion-unfold">
                  <del lang="fr"><InteractiveText text={one.original} /></del>
                  <strong lang="fr" data-long={one.corrected.length > 42 || undefined}><InteractiveText text={one.corrected} /></strong>
                  <p><InteractiveText text={one.explanation} /></p>
                  <Act disabled={done || !can(index)} icon={done ? <CorrectIcon {...md} /> : <EditIcon {...md} />} onClick={() => onApply(index)}>{done ? "Corrigé" : "Corriger"}</Act>
                  {!done && repeated(index) && <small>Ces mots reviennent plusieurs fois : corrigez vous-même le bon passage avec « Réécrire ».</small>}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </Section>
  );
}
/** The same text, better said: what it adds is lit. */
export function Better({ result, source, busy, onUse }: { result: Evaluation; source: string; busy: boolean; onUse: (text: string) => void }) {
  const [copied, setCopied] = useState(false);
  const words = (text: string) => text.toLocaleLowerCase("fr").match(/[\p{L}\p{M}]+/gu) ?? [];
  const known = new Set(words(source));
  return (
    <Section title="Mieux dit">
      <p>Votre texte, retravaillé. Les mots nouveaux sont en couleur : étudiez-les, puis reprenez-les à votre façon.</p>
      <div className={`${p.read} ${p.model}`} lang="fr">{result.rewrite.split(/(\s+)/).map((piece, index) => { const own = words(piece); return own.length && own.some((one) => !known.has(one)) ? <mark key={index}><InteractiveText text={piece} contextText={result.rewrite} /></mark> : <InteractiveText key={index} text={piece} contextText={result.rewrite} />; })}</div>
      <div className={p.line}>
        <Act icon={<EditIcon {...md} />} disabled={busy} onClick={() => onUse(result.rewrite)}>Partir de ce texte</Act>
        <Act icon={copied ? <ConfirmIcon {...md} /> : <CopyIcon {...md} />} onClick={() => void navigator.clipboard.writeText(result.rewrite).then(() => setCopied(true), () => setCopied(false))}>{copied ? "Copié" : "Copier"}</Act>
      </div>
    </Section>
  );
}
/** What was asked, point by point with its proof; then how the text holds together, and what to work on next. */
export function Asked({ result, freeWriting }: { result: Evaluation; freeWriting: boolean }) {
  const met = result.requirements?.filter((one) => one.status === "met").length ?? 0;
  return (
    <div className={p.stack}>
      <Section title={freeWriting ? "Votre intention" : result.requirements ? `${met} point${met > 1 ? "s" : ""} sur ${result.requirements.length}` : "La consigne"}>
        {result.requirements
          ? <Steps line items={result.requirements.map((one) => ({ title: one.requirement, state: one.status === "missing" ? undefined : one.status, note: `${one.status === "met" ? "" : one.status === "partial" ? "À compléter. " : "Manque. "}${one.evidence}` }))} />
          : <p className={p.read}><InteractiveText text={result.taskAchievement} /></p>}
        <Why name="Vos liens." icon={ConnectorIcon}>{result.connectorAudit}</Why>
      </Section>
      <Section title="La prochaine fois"><ol className={s.next}>{result.nextSteps.slice(0, 3).map((line, index) => <li key={index} className={p.read}><InteractiveText text={line} /></li>)}</ol></Section>
    </div>
  );
}
