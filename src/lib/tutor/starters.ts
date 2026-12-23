// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { SkillId } from "../skill-appearance";
import type { ContextPack } from "./context";

/** A first message to offer. Built from what's already known: opening the tutor spends no AI call. */
export type TutorStarter = { id: string; skill: SkillId; group: string; text: string };

/** The fallback list the user chose, for whatever the plan and the open screen don't fill. */
export const FIXED_STARTERS: readonly TutorStarter[] = [
  { id: "grammaire", skill: "grammar", group: "Grammaire", text: "Expliquez-moi la différence entre « bien que » et « même si »." },
  { id: "mots", skill: "vocabulary", group: "Vocabulaire", text: "Donnez-moi cinq connecteurs utiles pour un texte argumenté." },
  { id: "ecrit", skill: "writing", group: "Écrit", text: "Aidez-moi à préparer une lettre de réclamation." },
  { id: "oral", skill: "speaking", group: "Oral", text: "Faisons une courte conversation sur mon travail." },
];

/** The questions the tutor's window offers once a skill is picked. */
export const SKILL_STARTERS: Record<SkillId, readonly string[]> = {
  grammar: ["Quand utilise-t-on « il faut que » ?", "Imparfait ou passé composé ?", "Un exercice sur les pronoms"],
  vocabulary: ["La différence entre « an » et « année »", "Cinq mots pour parler du travail", "Un synonyme de « très »"],
  speaking: ["Je suis au café, parlez-moi", "Comment ouvrir une conversation ?", "Préparer l’oral du TCF"],
  writing: ["Corrigez ma phrase sans donner la réponse", "Un plan pour une lettre formelle", "Des connecteurs pour nuancer"],
  reading: ["Résumez cet article avec moi", "Comment trouver l’idée principale ?", "Un texte court à mon niveau"],
  listening: ["Pourquoi je n’entends pas le « ne » ?", "Les liaisons les plus fréquentes", "Comprendre un accent québécois"],
};

/** What the screen in front of the learner suggests. */
export function screenStarters(pack: ContextPack | null | undefined): TutorStarter[] {
  switch (pack?.kind) {
    case "screen":
      return [
        { id: "ecran-resume", skill: "reading", group: "Cette page", text: "Résumez cette page en quelques phrases." },
        { id: "ecran-mots", skill: "vocabulary", group: "Cette page", text: "Quels mots de cette page devrais-je retenir ?" },
      ];
    case "selection":
    case "lesson-sentence":
      return [
        { id: "phrase-explique", skill: "reading", group: "Votre passage", text: "Expliquez-moi ce passage." },
        { id: "phrase-grammaire", skill: "grammar", group: "Votre passage", text: "Quelle règle de grammaire voyez-vous ici ?" },
      ];
    case "word":
      return [{ id: "mot-exemples", skill: "vocabulary", group: "Ce mot", text: "Donnez-moi trois exemples avec ce mot." }];
    case "quiz-question":
      return [{ id: "quiz-pourquoi", skill: "grammar", group: "Cette question", text: "Pourquoi ma réponse est-elle fausse ?" }];
    case "activity":
      return [{ id: "activite-aide", skill: "reading", group: "Cette activité", text: "Aidez-moi à comprendre cette activité." }];
    default:
      return [];
  }
}

/** The open screen first, then the learner's work, then the fixed list, with no repeats. */
export function composeStarters(
  pack: ContextPack | null | undefined,
  study: readonly TutorStarter[],
  max: number,
): TutorStarter[] {
  const seen = new Set<string>();
  const list: TutorStarter[] = [];
  for (const starter of [...screenStarters(pack), ...study, ...FIXED_STARTERS]) {
    if (seen.has(starter.id)) continue;
    seen.add(starter.id);
    list.push(starter);
    if (list.length === max) break;
  }
  return list;
}
