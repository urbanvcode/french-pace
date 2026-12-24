// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef } from "react";
import { ErrorMessage } from "@/components/ui";
import PracticeFormatIcon from "@/components/PracticeFormatIcon";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { AiIcon, BackIcon, CloseIcon, HistoryIcon, LoadingIcon, iconSize } from "@/components/ui/icons";
import ExerciseQuiz from "../ExerciseQuiz";
import { Main, Tool } from "./Bits";
import { FAMILIES, LEVELS, useExercises } from "./useExercises";
import s from "./Words.module.css";
import m from "./Series.module.css";

/** Practising with words or expressions: all the choices on one screen, then the exercise in their place. */
export default function ExercisePanel({ source = "saved", setId, expressionCategory, target = "", onClose }: { source?: string; setId?: string; expressionCategory?: string; target?: string; onClose?: () => void }) {
  const x = useExercises({ source, setId, expressionCategory, target });
  const top = useRef<HTMLElement>(null);
  const summoned = !!onClose;
  useEffect(() => { if (summoned) top.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [summoned]);
  const sources = [...(setId ? [["set", "Ces mots"]] : []), ["expression", expressionCategory && expressionCategory !== "Tous" ? expressionCategory : "Expressions"], ["saved", "Mes mots"], ["due", "À réviser"], ["theme", "Un thème"]];
  const { analysed, recognised, produced, toWork } = x.counts;
  return (
    <section ref={top} className={`${s.sheet} ${m.practice}`} aria-label="S’entraîner">
      {x.item ? (
        <div className={s.panelBody}>
          <div><Tool icon={<BackIcon size={iconSize.md} />} onClick={x.leave}>Les exercices</Tool></div>
          <ExerciseQuiz key={x.shown} exercise={x.item} provider={x.provider} englishAtStart={x.english} busy={x.busy} onCorrected={x.corrected} onSimilar={() => void x.create(true)} onNew={() => void x.create()} />
          <ErrorMessage message={x.error} report="Vocabulary: exercises" />
        </div>
      ) : (
        <>
          <div className={s.panelBody}>
            <h2>Comment voulez-vous vous entraîner ?</h2>
            {FAMILIES.map(([family, items]) => (
              <div key={family} className={s.filterRow} role="group" aria-label={family}>
                <h3>{family}</h3>
                <div>{items.map(([id, label]) => <SurfaceButton key={id} aria-pressed={x.formats.includes(id)} onClick={() => x.flip(id)}><PracticeFormatIcon format={id} />{label}</SurfaceButton>)}</div>
              </div>
            ))}
            <div className={s.filterRow} role="group" aria-label="Avec">
              <h3>Avec</h3>
              <div>
                {sources.map(([id, label]) => <SurfaceButton key={id} aria-pressed={x.source === id} onClick={() => x.setSource(id)}><PracticeFormatIcon format={id} />{label}</SurfaceButton>)}
                {x.source === "theme" && <input className={m.field} autoFocus value={x.theme} aria-label="Thème" placeholder="Ex. logement, travail" onChange={(event) => x.setTheme(event.target.value)} />}
              </div>
            </div>
            <div className={s.filterRow} role="group" aria-label="Niveau">
              <h3>Niveau</h3>
              <div>{LEVELS.map((item) => <SurfaceButton key={item} aria-pressed={x.level === item} onClick={() => x.setLevel(item as typeof x.level)}>{item}</SurfaceButton>)}</div>
            </div>
            <div className={s.filterRow} role="group" aria-label="Précisions">
              <h3>Précisions</h3>
              <div className={m.fields}>
                <input className={m.field} value={x.word} maxLength={100} aria-label="Mot ou expression ciblé" placeholder="Un mot ou une expression" onChange={(event) => x.setWord(event.target.value)} />
                <input className={m.field} value={x.focus} maxLength={600} aria-label="Point à travailler" placeholder="Un point à travailler : la négation, le registre…" onChange={(event) => x.setFocus(event.target.value)} />
              </div>
            </div>
            <ErrorMessage message={x.error} report="Vocabulary: exercises" />
          </div>
          <footer className={s.foot}>
            {onClose && <Tool icon={<CloseIcon size={iconSize.md} />} onClick={onClose}>Fermer</Tool>}
            {x.last && <Tool icon={<HistoryIcon size={iconSize.md} />} disabled={x.busy} onClick={x.resume}>Reprendre le dernier</Tool>}
            <small role="status">{x.busy ? "On prépare votre exercice" : x.formats.length > 1 ? `${x.formats.length} exercices, à tour de rôle` : analysed ? `${analysed} réponses · ${recognised + produced} réussies, dont ${produced} écrites · ${toWork} à revoir` : ""}</small>
            <Main icon={x.busy ? <LoadingIcon size={iconSize.lg} className="motion-turn" /> : <AiIcon size={iconSize.lg} />} disabled={x.busy || !x.ready} onClick={() => void x.create()}>Créer l’exercice</Main>
          </footer>
        </>
      )}
    </section>
  );
}
