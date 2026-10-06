import { vocabularyDraftFor, vocabularyLaunchLink } from "./vocabulary-draft";
import { GRAMMAR_TOPICS, type GrammarTopic } from "../grammar-topics";
import type { DayActivity } from "../ai/curriculum-generator";

export type LessonDraft = { skill: "listening" | "reading" | "writing" | "speaking"; theme: string; instructions?: string; level: string; exam: string };
export type CurriculumWeek = { week: number; theme: string; vocabulary: string[]; grammarTopicId: string; inputTopics: string[]; writingPrompts: string[]; speakingPrompts: string[] };
type Context = { curriculum?: CurriculumWeek; theme?: string; vocabulary?: string; grammarTopic?: GrammarTopic; exam?: string };
export const activityOutcomes: Record<string, string> = {
  listening: "Un quiz corrigé et trois informations justifiées par l’audio.",
  reading: "Un quiz corrigé et un résumé de deux phrases avec les idées essentielles.",
  grammar: "Cinq phrases personnelles corrigées et une règle reformulée avec vos mots.",
  vocabulary: "Six expressions comprises et réutilisées dans des phrases personnelles.",
  writing: "Un texte complet, une correction expliquée et une version révisée.",
  speaking: "Un enregistrement, un point à améliorer et une seconde prise corrigée.",
};
const situations = [
  ["Travail et télétravail", "un salarié, les horaires flexibles, une réunion à distance, le trajet domicile-travail, se reconvertir, concilier", "Votre entreprise envisage deux jours de télétravail. Écrivez à votre responsable pour proposer une organisation, expliquer deux avantages et anticiper une difficulté."],
  ["Environnement et mobilité", "les transports en commun, les embouteillages, une piste cyclable, réduire les émissions, le covoiturage, un déplacement", "Votre mairie souhaite réduire la circulation automobile. Présentez votre avis, une conséquence pour les habitants et une solution concrète."],
  ["Technologies et médias", "une source fiable, vérifier une information, les données personnelles, un réseau social, diffuser, la désinformation", "Un proche partage une information douteuse sur un réseau social. Écrivez-lui pour expliquer comment la vérifier et proposer deux précautions."],
  ["Culture et francophonie", "une exposition, le patrimoine, une œuvre, une séance, réserver une place, découvrir", "Proposez une sortie culturelle à un groupe d’amis : présentez l’activité, organisez la journée et expliquez votre choix."],
  ["Études et formation", "une inscription, les frais de scolarité, une bourse, un stage, acquérir une compétence, se former", "Vous souhaitez suivre une formation. Écrivez à l’établissement pour présenter votre projet et demander des précisions sur les horaires, le coût et l’inscription."],
  ["Santé et alimentation", "prendre rendez-vous, la prévention, une alimentation équilibrée, les soins, une habitude, le bien-être", "Votre association prépare une campagne sur les habitudes de vie. Proposez deux actions accessibles et expliquez leurs bénéfices."],
  ["Consommation et achats", "le pouvoir d’achat, un remboursement, un produit local, les circuits courts, réparer, le gaspillage", "Un appareil acheté récemment ne fonctionne plus. Rédigez une réclamation précise, décrivez le problème et demandez une solution."],
  ["Solidarité et vie citoyenne", "le bénévolat, une association, l’entraide, l’égalité des chances, s’engager, soutenir", "Votre quartier cherche des bénévoles. Présentez une action solidaire et convainquez les habitants d’y participer avec un exemple concret."],
] as const;

const spokenSituations = [
  "Vous proposez deux jours de télétravail à votre responsable. Expliquez votre organisation, répondez à une objection et négociez un essai.",
  "Vous discutez du trajet domicile-travail avec un collègue. Convainquez-le d’essayer le covoiturage et répondez à ses questions.",
  "Un proche partage une information douteuse. Expliquez comment vérifier sa source et défendez votre point de vue avec un exemple.",
  "Vous organisez une sortie culturelle avec un ami. Présentez deux possibilités, comparez les prix et proposez un programme.",
  "Vous appelez un centre de formation. Posez des questions sur les horaires, le prix, les prérequis et les débouchés.",
  "Votre association prépare une action sur la santé. Présentez deux habitudes accessibles et discutez des difficultés pour les adopter.",
  "Vous retournez un appareil défectueux au magasin. Expliquez le problème, demandez les conditions de garantie et négociez une solution.",
  "Vous cherchez des bénévoles pour une action de quartier. Présentez le projet et répondez aux objections d’un voisin.",
];
const text = (value: unknown) => typeof value === "string" ? value.trim().slice(0, 4000) : "";

export function sustainableActivities(seeds: DayActivity[], hours: number, level: string, day: number, priorityFocus = "balanced", context: Context = {}): DayActivity[] {
  const budget = Math.min(210, Math.max(1, Math.round(hours * 60)));
  const situation = situations[Math.floor((day - 1) / 7) % situations.length];
  const week = context.curriculum;
  const pick = (values: unknown): string => Array.isArray(values) ? text(values[(day - 1) % values.length]) : "";
  const theme = text(week?.theme) || context.theme || situation[0];
  const topics = GRAMMAR_TOPICS.filter((topic) => topic.level === level);
  const grammar = GRAMMAR_TOPICS.find((topic) => topic.id === week?.grammarTopicId) || context.grammarTopic || topics[Math.floor((day - 1) / 2) % Math.max(1, topics.length)] || GRAMMAR_TOPICS[0];
  const oral = priorityFocus === "oral" || (priorityFocus !== "writing" && day % 2 === 0);
  const reading = priorityFocus !== "listening" && day % 2 === 0;
  const useGrammar = priorityFocus === "grammar" || (priorityFocus !== "vocabulary" && day % 2 === 0);
  const subject = pick(oral ? week?.speakingPrompts : week?.writingPrompts) || (oral ? spokenSituations[Math.floor((day - 1) / 7) % spokenSituations.length] : day % 3 === 0 ? `Sur le thème « ${theme} », comparez deux solutions au problème suivant : ${situation[2]} Terminez par une recommandation justifiée.` : situation[2]);
  const defaults = [
    { skill: reading ? "reading" : "listening", title: `${reading ? "Lire" : "Écouter"} · ${pick(week?.inputTopics) || theme}`, guidance: reading ? `Dans Compréhension écrite, créez un texte sur « ${theme} » et répondez au quiz. En complément, cherchez un article du Monde, de Courrier International ou de 20 Minutes sur ce sujet.` : `Dans Compréhension orale, importez un audio RFI sur « ${theme} » pour travailler la transcription et le quiz. Cherchez un extrait du Journal en français facile ou entraînez-vous avec TV5MONDE, Série TCF.`, steps: ["Repérez le sujet et le point de vue principal sans dictionnaire.", "Répondez aux questions et justifiez trois réponses avec le document.", "Reprenez les erreurs et relevez trois expressions à réutiliser."] },
    { skill: useGrammar ? "grammar" : "vocabulary", title: useGrammar ? grammar.title : `Vocabulaire · ${theme}`, guidance: useGrammar ? `${grammar.concept}. ${grammar.description} Appliquez cette notion au thème « ${theme} ».` : `À apprendre et réutiliser : ${Array.isArray(week?.vocabulary) && week.vocabulary.length ? week.vocabulary.filter((word) => typeof word === "string").join(", ") : situation[1]}. ${context.vocabulary ? `Élargissement : ${context.vocabulary}.` : ""} Préparez une série dans Vocabulaire, puis révisez les cartes enregistrées dans Révision du jour.`, steps: useGrammar ? ["Ouvrez la notion indiquée et consultez ou créez sa leçon.", "Faites les exercices puis expliquez vos erreurs avec le Tuteur IA.", `Écrivez cinq phrases sur « ${theme} » en utilisant cette structure.`] : ["Créez une série avec les mots indiqués et enregistrez les fiches utiles.", "Rappelez leur sens sans regarder les réponses, puis révisez les cartes dues.", "Réutilisez cinq expressions dans une situation personnelle."] },
    { skill: oral ? "speaking" : "writing", title: `${oral ? "Prendre la parole" : "Rédiger"} · ${theme}`, guidance: subject, steps: [oral ? "Préparez votre prise de parole avec une position, deux arguments et un exemple." : "Identifiez le destinataire, le but et les informations demandées ; préparez votre plan.", oral ? "Créez le sujet dans Expression orale, puis enregistrez votre réponse dans le studio." : "Créez la consigne dans Expression écrite, puis rédigez dans l’éditeur avec un chronomètre.", oral ? "Réécoutez et demandez un retour sur la clarté, la grammaire et la fluidité." : "Demandez la correction, puis réécrivez les passages à améliorer. Le Tuteur IA peut expliquer une erreur."] },
  ];
  const groups = [["listening", "reading"], ["grammar", "vocabulary"], ["speaking", "writing"]];
  const validSeeds = seeds.filter((seed) => seed && text(seed.title) && text(seed.guidance));
  const durations = [Math.round(budget * .38), Math.round(budget * .31)];
  durations.push(budget - durations[0] - durations[1]);
  return defaults.map((fallback, index) => {
    const seed = validSeeds.find((candidate) => groups[index].includes(candidate.skill));
    const skill = (seed?.skill || fallback.skill) as DayActivity["skill"];
    const title = text(seed?.title) || fallback.title;
    const guidance = text(seed?.guidance) || fallback.guidance;
    const chosenGrammar = GRAMMAR_TOPICS.find((topic) => topic.id === seed?.grammarTopicId || topic.title === title);
    const steps = Array.isArray(seed?.steps) ? seed.steps.filter((step) => text(step)).slice(0, 4) : [];
    const appLink = skill === "grammar" ? seed && !chosenGrammar ? `/grammar?q=${encodeURIComponent(title)}` : `/grammar?topic=${encodeURIComponent((chosenGrammar || grammar).id)}` : skill === "vocabulary" ? `/vocabulary?mode=daily&theme=${encodeURIComponent(title.slice(0, 150))}&instructions=${encodeURIComponent(guidance)}` : `/${skill}`;
    const lessonDraft = ["reading", "listening", "writing", "speaking"].includes(skill) ? { skill: skill as LessonDraft["skill"], theme: title.slice(0, 180), instructions: guidance, level, exam: ["tcf", "tef"].includes(context.exam || "") ? context.exam! : "general" } : undefined;
    const focusItems = Array.isArray(seed?.focusItems) ? seed.focusItems.filter((item) => typeof item === "string" && item.trim()).slice(0, 10) : !seed && skill === "vocabulary" ? (Array.isArray(week?.vocabulary) && week.vocabulary.length ? week.vocabulary : situation[1].split(", ")) : [];
    const vocabularyDraft = skill === "vocabulary" ? vocabularyDraftFor({ title, minutes: durations[index], focusItems, vocabularyDraft: seed?.vocabularyDraft }) : undefined;
    return { vocabularyDraft, deliverable: text(seed?.deliverable) || activityOutcomes[skill], focusItems, id: `act-${day}-${index + 1}`, skill, title, guidance, steps: steps.length ? steps : seed && skill !== fallback.skill ? [guidance, "Réalisez la consigne dans le module indiqué.", "Vérifiez les réponses et reprenez les erreurs avec une explication."] : fallback.steps, minutes: durations[index], cefrLevel: level, category: ["input", "structure", "production"][index], appLink: skill === "vocabulary" ? vocabularyLaunchLink({ title, minutes: durations[index], guidance, focusItems, vocabularyDraft }) : appLink, appLinkLabel: skill === "grammar" ? "Ouvrir cette notion" : skill === "vocabulary" ? "Préparer cette série" : "Préparer cette activité", lessonDraft, checked: false };
  });
}
