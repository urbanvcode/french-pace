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
    starts: Array<{ icon: LucideIcon; name: string; meta: string }>;
  }
> = {
  listening: {
    title: "Compréhension orale",
    create: "Créer une séance",
    unit: ["séance", "séances"],
    empty: "Importez un lien RFI ou YouTube, ou un fichier audio : la transcription et le quiz se préparent pour vous.",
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
    starts: [
      { icon: EditIcon, name: "Une tâche TCF Canada", meta: "Tâches 1, 2 et 3" },
      { icon: EditIcon, name: "Une section TEF Canada", meta: "Sections A et B" },
      { icon: NoteIcon, name: "Un sujet libre", meta: "Courriel, opinion ou synthèse" },
    ],
  },
};

export const directionNotes = {
  a: {
    name: "Reprendre d’abord",
    lines: [
      "La page s’ouvre sur ce qui vous attend : un brouillon en cours, sinon la séance la plus récente pas encore faite, avec un seul bouton.",
      "À côté, les façons de commencer autre chose. La bibliothèque vient ensuite, rangée par où vous en êtes : à faire, en cours, faites.",
      "Compromis : très direct au quotidien. Quand la bibliothèque grandit, retrouver une épreuve précise passe par la recherche et les filtres.",
    ],
  },
  b: {
    name: "Par examen",
    lines: [
      "La bibliothèque mène, rangée comme vos examens : TCF Canada, TEF Canada, français général, puis par niveau.",
      "Reprendre reste à un clic dans l’en-tête, et un panneau à côté dit où vous en êtes et filtre d’un geste.",
      "Compromis : idéal pour préparer une épreuve précise et pour une grande bibliothèque. Moins guidé quand on veut juste continuer, et avec peu de contenu les rayons paraissent vides.",
    ],
  },
} as const;
