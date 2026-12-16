// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { LucideIcon } from "lucide-react";
import {
  ActivityListIcon,
  AudioFileIcon,
  EditIcon,
  LessonIcon,
  LinkIcon,
  NoteIcon,
} from "@/components/ui/icons";
import type { LandingSkill } from "@/lib/server/skill-landing";

/** Each landing's own words: what it is called and the ways to start something new. */
export const landingCopy: Record<
  LandingSkill,
  {
    title: string;
    create: string;
    unit: [string, string];
    empty: string;
    first: string;
    allDone: string;
    starts: Array<{ icon: LucideIcon; name: string; meta: string }>;
  }
> = {
  listening: {
    title: "Compréhension orale",
    create: "Créer une séance",
    unit: ["séance", "séances"],
    empty: "Importez un lien RFI ou YouTube, ou un fichier audio : la transcription et le quiz se préparent pour vous.",
    first: "Votre première séance d’écoute",
    allDone: "Toutes vos séances sont faites. Une nouvelle source vous attend juste dessous.",
    starts: [
      { icon: LinkIcon, name: "Un lien RFI ou YouTube", meta: "Transcription, quiz et correction" },
      { icon: AudioFileIcon, name: "Un fichier audio", meta: "MP3, WAV ou M4A" },
      { icon: ActivityListIcon, name: "Une épreuve TCF ou TEF", meta: "Une série ou un examen complet" },
    ],
  },
  reading: {
    title: "Compréhension écrite",
    create: "Créer une lecture",
    unit: ["texte", "textes"],
    empty: "Créez une lecture approfondie, une série au format examen, ou importez un article français.",
    first: "Votre premier texte",
    allDone: "Tous vos textes sont lus. Un nouveau texte vous attend juste dessous.",
    starts: [
      { icon: LessonIcon, name: "Une lecture approfondie", meta: "Un texte long, paragraphe par paragraphe" },
      { icon: ActivityListIcon, name: "Un format examen", meta: "Des documents variés et des tâches ciblées" },
      { icon: LinkIcon, name: "Un article importé", meta: "Un lien ou un texte collé" },
    ],
  },
  writing: {
    title: "Expression écrite",
    create: "Créer un exercice",
    unit: ["exercice", "exercices"],
    empty: "Créez une consigne TCF, TEF ou générale : votre brouillon et vos corrections seront gardés ici.",
    first: "Votre premier exercice",
    allDone: "Tous vos exercices sont corrigés. Une nouvelle consigne vous attend juste dessous.",
    starts: [
      { icon: EditIcon, name: "Une tâche TCF Canada", meta: "Tâches 1, 2 et 3" },
      { icon: EditIcon, name: "Une section TEF Canada", meta: "Sections A et B" },
      { icon: NoteIcon, name: "Un sujet libre", meta: "Courriel, opinion ou synthèse" },
    ],
  },
};
