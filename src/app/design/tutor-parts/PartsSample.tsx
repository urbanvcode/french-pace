// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import ReplyParts, { type OnTutorAction } from "@/components/tutor/parts";
import { runTutorAction, type TutorActionResult } from "@/lib/tutor/actions";
import type { TutorAction, TutorPart } from "@/lib/tutor/parts";
import s from "./sample.module.css";

const samples: { id: string; title: string; parts: TutorPart[] }[] = [
  {
    id: "text",
    title: "Texte et correction",
    parts: [
      { kind: "correction", wrong: "j'ai", right: "j'aie", why: "« Bien que » demande le subjonctif." },
      {
        kind: "text",
        text: "Très bien, parlons de votre soirée ! Avec « bien que », le verbe passe au subjonctif : c'est le seul changement à retenir ici.",
      },
    ],
  },
  {
    id: "word",
    title: "Mot et exemple",
    parts: [
      {
        kind: "word",
        word: "néanmoins",
        grammar: "adverbe",
        register: "soutenu",
        meaning: "Malgré cela. Sert à opposer une idée à ce qui précède.",
        near: ["pourtant", "cependant", "toutefois"],
      },
      {
        kind: "example",
        french: "Le projet est risqué ; néanmoins, il mérite d'être tenté.",
        note: "Placé après le point-virgule, il annonce l'opposition.",
      },
    ],
  },
  {
    id: "rule",
    title: "Règle, piège et conseil",
    parts: [
      {
        kind: "rule",
        title: "Exprimer une concession",
        lines: [
          { use: "« bien que » + subjonctif", sample: "Bien qu'il pleuve, nous sortons." },
          { use: "« même si » + indicatif", sample: "Même s'il pleut, nous sortons." },
        ],
      },
      {
        kind: "trap",
        title: "« Malgré que »",
        text: "Cette tournure est critiquée à l'écrit. Préférez « bien que » dans une lettre ou un examen.",
      },
      {
        kind: "tip",
        title: "À l'écrit",
        text: "Une seule concession par paragraphe suffit : votre argument reste plus clair.",
      },
    ],
  },
  {
    id: "quiz",
    title: "Quiz",
    parts: [
      {
        kind: "quiz",
        question: "Quel mot complète la phrase ?",
        sentence: "Hier, elles ___ arrivées en retard.",
        options: ["sont", "ont", "a"],
        answer: 0,
        why: "« Arriver » se conjugue avec « être », et le participe s'accorde avec « elles ».",
      },
    ],
  },
  {
    id: "exercise",
    title: "Exercice",
    parts: [{ kind: "exercise", title: "Les connecteurs de concession", skill: "grammar", minutes: 10, questions: 8 }],
  },
  {
    id: "actions",
    title: "Boutons d'action",
    parts: [
      {
        kind: "actions",
        items: [
          { type: "start-activity", label: "Lancer une dictée", skill: "listening", topic: "La vie en ville", minutes: 10 },
          { type: "open-lesson", label: "Ouvrir la leçon sur le subjonctif", ref: "plan-1", href: "/grammar" },
          { type: "add-to-plan", label: "Ajouter une révision au plan", title: "Réviser le subjonctif", skill: "grammar", minutes: 15 },
          { type: "save-note", label: "Garder en note", text: "Bien que + subjonctif ; même si + indicatif." },
        ],
      },
    ],
  },
];

const shown: Record<TutorAction["type"], TutorActionResult> = {
  "start-activity": { status: "done", message: "Ouvert dans Activités" },
  "open-lesson": { status: "done", message: "Leçon ouverte" },
  "add-to-plan": { status: "done", message: "Ajouté au plan d’aujourd’hui" },
  "save-note": { status: "done", message: "Note gardée" },
};

/**
 * Each part of a tutor reply on fixed sample French. No AI call. Buttons only show their result here
 * unless `live` is set, for the browser tests, which run on their own database.
 */
export default function PartsSample({ live, blocked }: { live: boolean; blocked: boolean }) {
  const onAction: OnTutorAction = live
    ? (action) => runTutorAction(action, { level: "B1" })
    : (action) =>
        blocked && action.type === "add-to-plan"
          ? {
              status: "blocked",
              message: "Vous n’avez pas encore de plan. Créez-en un dans Planifier, puis réessayez.",
              href: "/schedule",
            }
          : shown[action.type];
  return (
    <main className={s.page} data-parts-sample>
      <h1 className={s.title}>Parts d’une réponse du tuteur</h1>
      {samples.map((sample) => (
        <section key={sample.id} className={s.section} data-sample={sample.id}>
          <h2 className={s.heading}>{sample.title}</h2>
          <ReplyParts parts={sample.parts} onAction={onAction} />
        </section>
      ))}
    </main>
  );
}
