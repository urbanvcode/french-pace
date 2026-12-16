// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { ClipIcon, ExamIcon, QuestionsIcon, TranscriptIcon, iconSize } from "@/components/ui/icons";
import TextField from "@/components/ui/TextField";
import t from "@/components/ui/Type.module.css";
import { commonThemes } from "./catalog";
import { facts } from "./draft";
import {
  Option,
  Options,
  depthQuestion,
  examQuestion,
  levelQuestion,
  originQuestion,
  sourceQuestion,
  themeQuestion,
  type Question,
  type SetupContext,
} from "./SkillSetup";
import s from "./LessonCreator.module.css";

/** Compréhension orale: audios made in an exam format, or a document to listen to. */
export function listeningSetup(ctx: SetupContext): Question[] {
  const { draft: d } = ctx;
  const f = facts(d);
  const questions: Question[] = [
    examQuestion(ctx),
    originQuestion(ctx, { name: "Créé pour vous", hint: "Des audios variés au format de l’examen" }),
  ];
  if (!f.ai) questions.push(sourceQuestion(ctx));
  if (f.ai && d.exam !== "general") {
    const full = d.listeningScope === "full";
    const total = d.exam === "tcf" ? 39 : 40;
    questions.push({
      id: "scope",
      title: "Quel format ?",
      name: "Format",
      answer: full ? "Examen complet" : "Série courte",
      detail: full ? `${total} questions · ${d.exam === "tcf" ? 35 : 40} min · niveaux progressifs` : "12 questions · 15 min · audios variés",
      mark: full ? <ExamIcon size={iconSize.md} aria-hidden="true" /> : <QuestionsIcon size={iconSize.md} aria-hidden="true" />,
      body: (
        <Options label="Format de la séance" columns={2}>
          <Option icon={QuestionsIcon} name="Série courte" hint="12 questions · pratique avec audios variés" selected={!full} onClick={() => ctx.pick({ listeningScope: "short" })} />
          <Option
            icon={ExamIcon}
            name="Examen complet"
            hint={`${total} questions · ${d.exam === "tcf" ? 35 : 40} min · niveaux progressifs`}
            selected={full}
            onClick={() => ctx.pick({ listeningScope: "full" })}
          />
        </Options>
      ),
    });
  }
  if (!f.ai && d.source === "rfi" && d.exam !== "general") {
    const clip = d.useSourceClip;
    const length = d.clipEnd - d.clipStart;
    questions.push({
      id: "clip",
      title: "Comment travailler ce journal ?",
      name: "Format d’écoute",
      answer: clip ? "Extrait · questions d’examen" : "Étude du journal",
      detail: clip ? `De ${d.clipStart} à ${d.clipEnd} secondes · deux questions sur l’audio choisi` : "Transcription, vocabulaire et quiz du document",
      mark: clip ? <ClipIcon size={iconSize.md} aria-hidden="true" /> : <TranscriptIcon size={iconSize.md} aria-hidden="true" />,
      ready: !clip || (length >= 1 && length <= 180),
      body: (
        <div className={s.stack}>
          <Options label="Format d’écoute" columns={2}>
            <Option icon={TranscriptIcon} name="Étude du journal" hint="Transcription, vocabulaire et quiz du document" selected={!clip} onClick={() => ctx.pick({ useSourceClip: false })} />
            <Option
              icon={ClipIcon}
              name="Extrait · questions d’examen"
              hint="Deux questions sur l’audio choisi, écoute unique en simulation"
              selected={clip}
              onClick={() => ctx.set({ useSourceClip: true })}
            />
          </Options>
          {clip && (
            <div className={`${s.clip} motion-fade-in`}>
              <TextField
                label="Début · secondes"
                inputMode="numeric"
                value={String(d.clipStart)}
                onChange={(event) => ctx.set({ clipStart: Number(event.target.value.replace(/\D/g, "")) || 0 })}
              />
              <TextField
                label="Fin · secondes"
                inputMode="numeric"
                value={String(d.clipEnd)}
                onChange={(event) => ctx.set({ clipEnd: Number(event.target.value.replace(/\D/g, "")) || 0 })}
              />
              <span className={`${t.meta} ${s.clipNote}`}>
                De 1 à 180 secondes. Les questions utilisent la transcription de cet extrait audio. Un extrait sert à s’entraîner ; un
                examen complet couvre plusieurs types de supports et niveaux.
              </span>
            </div>
          )}
        </div>
      ),
    });
  }
  if (!f.fullExam) questions.push(levelQuestion(ctx));
  if (f.ai && !f.fullExam) questions.push(themeQuestion(ctx, commonThemes.listening));
  if (f.quizShown) questions.push(depthQuestion(ctx));
  return questions;
}
