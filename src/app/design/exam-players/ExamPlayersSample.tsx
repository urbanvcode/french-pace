// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useRouter } from "next/navigation";
import PageWash from "@/components/ui/PageWash";
import Surface from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import t from "@/components/ui/Type.module.css";
import { ComprehensionIcon, ExpressionIcon, iconSize } from "@/components/ui/icons";
import type { SkillId } from "@/lib/skill-appearance";
import { CompStart, ListeningAfter, ListeningPlayer, ReadingPlayer, type ListenPhase, type Variant } from "./Comprehension";
import { ExpressionAfter, SpeakingPlayer, WritingPlayer } from "./Expression";
import s from "./exam-players.module.css";

export type Screen = "comprehension" | "expression";
export type Params = {
  screen: Screen;
  v: Variant;
  skill: SkillId;
  state: string;
  mode: "practice" | "simulation";
};

const notes: Record<Screen, Record<Variant, { idea: string; real: string; notReal: string }>> = {
  comprehension: {
    a: {
      idea: "A · Garder la disposition, la restyler. Le document à gauche, la question à droite, la carte des questions en bas, comme aujourd’hui ; le compteur, le temps, le repère et la liste des questions passent dans la capsule du quiz partagé.",
      real: "Le quiz partagé en mode épreuve (QuizShell), ses touches (1 à 4, flèches, Entrée), le repère, la fenêtre de fin, la correction partagée après la fin, le survol des mots, les vrais composants.",
      notReal: "Les questions et le temps sont des exemples ; la carte du bas suit la question mais ses numéros ne déplacent pas encore ; l’écoute ne joue aucun son.",
    },
    b: {
      idea: "B · Repenser. Une seule colonne comme une feuille d’examen : le document, puis sa question, sous une barre fixe (compteur, temps, repère, liste). Pour l’écoute, une scène avec les trois temps (lire les choix, écouter, répondre) et un anneau pour le temps de l’étape.",
      real: "Le même quiz partagé et les mêmes touches que A, la correction partagée, la preuve surlignée dans le document pendant la relecture, le survol des mots.",
      notReal: "Contenu d’exemple ; l’anneau et les étapes de l’écoute ne bougent qu’avec le choix d’étape ci-dessus ; pas de son.",
    },
  },
  expression: {
    a: {
      idea: "A · Garder la disposition, la restyler. Bandeau de la tâche avec le temps, numéros des tâches, consigne à gauche, réponse à droite (nombre de mots, accents, texte) ; à l’oral, l’échange à gauche et l’enregistreur à droite.",
      real: "Les vrais composants (capsule de temps, boutons ronds, onglets), le survol des mots dans la consigne et l’échange, le décompte des mots.",
      notReal: "Rien n’est enregistré ni envoyé : le micro, l’interlocuteur et l’évaluation sont des exemples, comme l’échec et « Réessayer ».",
    },
    b: {
      idea: "B · Repenser. Écrit : un bureau d’écriture, les tâches en onglets dans la barre, la consigne au-dessus, une jauge de mots, et « Écrire / Relire » (la relecture garde le survol des mots). Oral : une préparation plein cadre avec son anneau, puis l’échange comme une conversation avec un grand bouton micro.",
      real: "Les mêmes composants que A, la jauge de mots, la relecture avec survol des mots.",
      notReal: "Rien n’est enregistré ni envoyé : le micro, l’interlocuteur et l’évaluation sont des exemples, comme l’échec et « Réessayer ».",
    },
  },
};

export default function ExamPlayersSample(params: Params) {
  const router = useRouter();
  const go = (next: Partial<Params>) => {
    const merged = { ...params, ...next };
    if (next.screen) {
      merged.skill = next.screen === "comprehension" ? "reading" : "writing";
      merged.state = "player";
    }
    if (next.skill) merged.state = "player";
    router.replace(`/design/exam-players?${new URLSearchParams(merged as Record<string, string>)}`, { scroll: false });
  };
  const { screen, v, skill, state, mode } = params;
  const note = notes[screen][v];
  const states =
    screen === "comprehension"
      ? skill === "listening"
        ? [
            { id: "start", label: "Préparer" },
            { id: "ready", label: "Prêt" },
            { id: "preview", label: "Lire les choix" },
            { id: "audio", label: "Écoute" },
            { id: "response", label: "Réponse" },
            { id: "after", label: "Après" },
          ]
        : [
            { id: "start", label: "Préparer" },
            { id: "player", label: "Pendant" },
            { id: "after", label: "Après" },
          ]
      : skill === "speaking"
        ? [
            { id: "prep", label: "Préparation" },
            { id: "player", label: "Échange" },
            { id: "recording", label: "Enregistrement" },
          ]
        : [
            { id: "player", label: "Pendant" },
            { id: "after", label: "Évaluée" },
            { id: "failed", label: "Échec et reprise" },
          ];

  let body;
  if (screen === "comprehension") {
    if (state === "start") body = <CompStart variant={v} skill={skill} />;
    else if (skill === "reading") body = <ReadingPlayer variant={v} finished={state === "after"} mode={mode} />;
    else if (state === "after") body = <ListeningAfter variant={v} />;
    else body = <ListeningPlayer variant={v} phase={(state === "player" ? "ready" : state) as ListenPhase} mode={mode} />;
  } else if (skill === "speaking") body = <SpeakingPlayer variant={v} state={state as "prep" | "player" | "recording"} />;
  else if (state === "after" || state === "failed") body = <ExpressionAfter variant={v} failed={state === "failed"} />;
  else body = <WritingPlayer variant={v} />;

  return (
    <div className={s.sampleRoot} data-sample={`${screen}-${v}`}>
      <PageWash skill={skill} />
      <Surface as="section" material="panel" padding="none" className={`${s.panel} ${s.picker}`} data-conformance-skip aria-label="Choisir l’échantillon">
        <span className={t.label}>Échantillon · pas l’application · chunks 13.7 et 13.8</span>
        <div className={s.pickerRow}>
          <Tabs
            label="Écran"
            value={screen}
            onChange={(next) => go({ screen: next })}
            size="row"
            items={[
              { id: "comprehension", label: "Compréhension (13.7)", icon: <ComprehensionIcon size={iconSize.sm} /> },
              { id: "expression", label: "Expression (13.8)", icon: <ExpressionIcon size={iconSize.sm} /> },
            ]}
          />
          <Tabs
            label="Version"
            value={v}
            onChange={(next) => go({ v: next })}
            size="row"
            items={[
              { id: "a", label: "A · restyler" },
              { id: "b", label: "B · repenser" },
            ]}
          />
        </div>
        <div className={s.pickerRow}>
          <Tabs
            label="Compétence"
            value={skill}
            onChange={(next) => go({ skill: next })}
            size="row"
            items={
              screen === "comprehension"
                ? [
                    { id: "reading", label: "Lecture" },
                    { id: "listening", label: "Écoute" },
                  ]
                : [
                    { id: "writing", label: "Écrit" },
                    { id: "speaking", label: "Oral" },
                  ]
            }
          />
          <Tabs label="État" value={state} onChange={(next) => go({ state: next })} size="row" items={states} />
          {screen === "comprehension" && (
            <Tabs
              label="Session"
              value={mode}
              onChange={(next) => go({ mode: next })}
              size="row"
              items={[
                { id: "practice", label: "Pratique" },
                { id: "simulation", label: "Simulation" },
              ]}
            />
          )}
        </div>
        <p className={t.body}>{note.idea}</p>
        <p className={t.meta}>
          <b>Réel :</b> {note.real}
        </p>
        <p className={t.meta}>
          <b>Pas réel :</b> {note.notReal}
        </p>
      </Surface>
      {body}
    </div>
  );
}
