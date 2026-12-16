// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { GRAMMAR_TOPICS } from "../grammar-topics";

const CEFR_HOURS: Record<string, number> = {
  "A1→A2": 120,
  "A2→B1": 160,
  "B1→B2": 240,
  "B2→C1": 300,
};
const LEVELS = ["A1", "A2", "B1", "B2", "C1"];
export type SubLevel = "start" | "mid" | "full";

export interface ScheduleConfig {
  track: "learning" | "exam";
  currentLevel: string;
  currentSubLevel?: SubLevel;
  targetLevel: string;
  targetSubLevel?: SubLevel;
  hoursPerDay: number;
  startDate: string;
  endDate?: string;
  totalDays: number;
  examType?: string;
  priorityFocus?:
    "oral" | "listening" | "writing" | "grammar" | "vocabulary" | "balanced";
  weeklyRhythm?: number;
  thematicFocus?: string[];
}

export function estimateHours(
  from: string,
  to: string,
  fromSub?: SubLevel,
  toSub?: SubLevel,
): number {
  const fromIdx = LEVELS.indexOf(from);
  const toIdx = LEVELS.indexOf(to);
  if (fromIdx < 0 || toIdx <= fromIdx)
    throw new Error("Parcours CECR non pris en charge.");
  // Sublevels describe the learner, never change the benchmark pool.
  let total = 0;
  for (let i = fromIdx; i < toIdx; i++) {
    if (LEVELS[i] === "A2" && toIdx >= LEVELS.indexOf("B2")) {
      total += 380;
      i++;
    } else total += CEFR_HOURS[`${LEVELS[i]}→${LEVELS[i + 1]}`];
  }
  return total;
}

export function overloadWarning(hours: number): string | null {
  if (hours <= 3.5) return null;
  return "Rythme intensif : pour éviter l'épuisement, votre séance est optimisée à 3h30 d'activités prioritaires. Prévoyez d'étendre votre échéance de quelques semaines pour couvrir l'intégralité du programme avec sérénité.";
}

export function calculateTimeline(config: {
  totalHours: number;
  planMode: "pace" | "goal";
  startDate: string;
  endDate?: string;
  hoursPerDay: number;
  weeklyRhythm: number;
}) {
  const start = Date.parse(config.startDate);
  if (
    !Number.isFinite(start) ||
    config.totalHours <= 0 ||
    config.weeklyRhythm < 1 ||
    config.weeklyRhythm > 7
  )
    throw new Error("Paramètres de calendrier invalides.");
  let calendarDays: number;
  let requiredHoursPerDay: number;
  if (config.planMode === "goal") {
    calendarDays = (Date.parse(config.endDate || "") - start) / 86400000;
    if (!Number.isFinite(calendarDays) || calendarDays <= 0)
      throw new Error("Choisissez une date de fin après la date de début.");
    requiredHoursPerDay =
      config.totalHours / ((calendarDays / 7) * config.weeklyRhythm);
  } else {
    if (!Number.isFinite(config.hoursPerDay) || config.hoursPerDay <= 0)
      throw new Error("Durée quotidienne invalide.");
    requiredHoursPerDay = config.hoursPerDay;
    calendarDays =
      (config.totalHours / requiredHoursPerDay / config.weeklyRhythm) * 7;
  }
  return {
    totalDays: Math.ceil(calendarDays),
    endDate: new Date(start + Math.ceil(calendarDays) * 86400000)
      .toISOString()
      .slice(0, 10),
    requiredHoursPerDay,
    scheduledHoursPerDay: Math.min(3.5, requiredHoursPerDay),
    warning: overloadWarning(requiredHoursPerDay),
  };
}

export function estimateDays(hours: number, hoursPerDay: number): number {
  return Math.ceil(hours / Math.max(0.5, hoursPerDay));
}

export interface PreviewRoadmapConfig {
  track: "learning" | "exam";
  currentLevel: string;
  currentSubLevel?: SubLevel;
  targetLevel: string;
  targetSubLevel?: SubLevel;
  hoursPerDay: number;
  planMode: "pace" | "goal";
  startDate?: string;
  endDate?: string;
  targetDate?: string;
  examType?: string;
  priorityFocus?:
    "oral" | "listening" | "writing" | "grammar" | "vocabulary" | "balanced";
  weeklyRhythm?: number;
  thematicFocus?: string[];
}

export interface RoadmapPillar {
  icon:
    | "mic"
    | "headphones"
    | "book-open"
    | "spell-check"
    | "languages"
    | "sparkles";
  title: string;
  desc: string;
}

export interface RoadmapPhase {
  phaseNumber: number;
  name: string;
  durationWeeks: number;
  focus: string;
}

export interface RoadmapRecommendation {
  title: string;
  desc: string;
  appLink: string;
}

export interface GeneratedRoadmapPreview {
  title: string;
  diagnostic: string;
  totalHours: number;
  feasibility: {
    tag: "light" | "optimal" | "intense" | "extreme";
    label: string;
    advice: string;
  };
  pillars: RoadmapPillar[];
  phases: RoadmapPhase[];
  recommendations: RoadmapRecommendation[];
}

export function previewRoadmapPrompt(config: PreviewRoadmapConfig): string {
  const totalHours = estimateHours(
    config.currentLevel,
    config.targetLevel,
    config.currentSubLevel,
    config.targetSubLevel,
  );

  const subLevelLabels: Record<SubLevel, string> = {
    start: "démarrage / début de palier",
    mid: "en cours d'acquisition",
    full: "consolidé / fin de cycle",
  };

  const fromLabel = `${config.currentLevel} (${subLevelLabels[config.currentSubLevel || "mid"]})`;
  const toLabel = `${config.targetLevel} (${subLevelLabels[config.targetSubLevel || "full"]})`;

  return `You are a pedagogical expert and language learning architect for FrenchPace.
Create a personalized, AI-generated strategic roadmap for a French student.

STUDENT PROFILE:
- Trajectory: ${fromLabel} → ${toLabel}
- Track: ${config.track === "exam" ? `Exam preparation (${(config.examType || "tcf").toUpperCase()})` : "General mastery & natural immersion"}
- Priority focus / weakness: ${config.priorityFocus || "balanced"}
- Daily commitment: ${config.hoursPerDay}h/day (${config.planMode === "pace" ? "Pace mode" : `Goal mode deadline: ${config.endDate || "specified"}`})
- Weekly study rhythm: ${config.weeklyRhythm || 6} days/week
- Thematic interests: ${(config.thematicFocus || ["Société", "Culture"]).join(", ")}
- Estimated volume: ~${totalHours} guided hours

CRITICAL REQUIREMENTS:
- Strict French text only.
- ZERO emojis (no emojis at all).
- Provide a concrete, highly personalized diagnostic sentence explaining the trajectory and why this strategy works.
- Generate 4 customized pedagogical pillars (not generic bullets) with appropriate icon names ("mic", "headphones", "book-open", "spell-check", "languages", "sparkles").
- Structure 3 progressive phases with realistic week durations and focal points.
- Provide 3 tailored FrenchPace feature recommendations.

Return ONLY valid JSON with this exact schema:
{
  "title": "Titre clair et motivant de la stratégie",
  "diagnostic": "2-3 phrases d'analyse pédagogique personnalisée expliquant les forces et le chemin critique de cette trajectoire spécifique.",
  "totalHours": ${totalHours},
  "feasibility": {
    "tag": "${config.hoursPerDay <= 1.2 ? "light" : config.hoursPerDay <= 2.5 ? "optimal" : config.hoursPerDay <= 3.5 ? "intense" : "extreme"}",
    "label": "Rythme optimal & équilibré",
    "advice": "Conseil d'organisation concret pour tenir la cadence sans surcharge."
  },
  "pillars": [
    { "icon": "mic", "title": "Titre du pilier 1", "desc": "Description opérationnelle avec temps et méthodologie." },
    { "icon": "headphones", "title": "Titre du pilier 2", "desc": "Description opérationnelle avec supports et immersion." },
    { "icon": "spell-check", "title": "Titre du pilier 3", "desc": "Description du travail grammatical et lexical." },
    { "icon": "sparkles", "title": "Titre du pilier 4", "desc": "Pratique interactive et intégration quotidienne." }
  ],
  "phases": [
    { "phaseNumber": 1, "name": "Nom de la Phase 1", "durationWeeks": 2, "focus": "Objectif principal de la phase initiale." },
    { "phaseNumber": 2, "name": "Nom de la Phase 2", "durationWeeks": 4, "focus": "Expansion et pratique approfondie." },
    { "phaseNumber": 3, "name": "Nom de la Phase 3", "durationWeeks": 3, "focus": "Consolidation, aisance et autonomie finale." }
  ],
  "recommendations": [
    { "title": "Atelier d'expression orale", "desc": "Pratique quotidienne sur les thèmes sociétaux", "appLink": "/speaking" },
    { "title": "Compréhension audio", "desc": "Écoute de podcasts natifs transcrits", "appLink": "/listening" },
    { "title": "Grammaire ciblée", "desc": "Consolidation des structures clés", "appLink": "/grammar" }
  ]
}`;
}

export function generateRoadmapHeuristic(
  config: PreviewRoadmapConfig,
): GeneratedRoadmapPreview {
  const totalHours = estimateHours(
    config.currentLevel,
    config.targetLevel,
    config.currentSubLevel,
    config.targetSubLevel,
  );

  const subLabels: Record<SubLevel, string> = {
    start: "Initial",
    mid: "En cours",
    full: "Consolidé",
  };
  const fromName = `${config.currentLevel} ${subLabels[config.currentSubLevel || "mid"]}`;
  const toName = `${config.targetLevel} ${subLabels[config.targetSubLevel || "full"]}`;

  let feasibilityTag: "light" | "optimal" | "intense" | "extreme" = "optimal";
  let feasibilityLabel = "Rythme optimal & équilibré";
  let feasibilityAdvice =
    "Une régularité quotidienne permet d'ancrer le vocabulaire sans saturation cognitive.";

  if (config.hoursPerDay <= 1) {
    feasibilityTag = "light";
    feasibilityLabel = "Rythme doux & constant";
    feasibilityAdvice =
      "Idéal pour progresser sur la durée en préservant le plaisir d'apprendre.";
  } else if (config.hoursPerDay <= 2.5) {
    feasibilityTag = "optimal";
    feasibilityLabel = "Rythme optimal & équilibré";
    feasibilityAdvice =
      "Alternance recommandée : 50% de compréhension passive/active et 50% de production.";
  } else if (config.hoursPerDay <= 3.5) {
    feasibilityTag = "intense";
    feasibilityLabel = "Rythme soutenu & accéléré";
    feasibilityAdvice =
      "Privilégiez des pauses régulières pour maintenir une concentration maximale.";
  } else {
    feasibilityTag = "extreme";
    feasibilityLabel = "Sprint intensif (>3h30/jour)";
    feasibilityAdvice =
      "Volume exigeant : veillez à bien respecter votre journée de repos hebdomadaire.";
  }

  const focus = config.priorityFocus || "balanced";
  const isExam = config.track === "exam";
  const examName = (config.examType || "tcf").toUpperCase();

  // Dynamic Pillars based on priority focus and track
  const pillars: RoadmapPillar[] = [];

  if (isExam) {
    pillars.push({
      icon: "headphones",
      title: `Épreuves Chronométrées ${examName}`,
      desc: `Entraînement régulier sur des séries officielles en temps limité pour automatiser le décodage audio et écrit.`,
    });
    pillars.push({
      icon: "spell-check",
      title: "Syntaxe & Grilles d'Évaluation",
      desc: `Maîtrise des connecteurs logiques et structures syntaxiques valorisées au niveau ${config.targetLevel}.`,
    });
    pillars.push({
      icon: "mic",
      title: "Expression Orale & Argumentation",
      desc: `Simulation des sections orales d'examen avec respect des temps de parole et structuration des idées.`,
    });
    pillars.push({
      icon: "sparkles",
      title: "Détection des Pièges & Stratégie",
      desc: `Techniques d'élimination des distracteurs et optimisation de la gestion du temps en salle d'examen.`,
    });
  } else {
    // Learning / Immersion track
    if (focus === "oral") {
      pillars.push({
        icon: "mic",
        title: "Priorité Expression Spontanée",
        desc: `30 à 45 min de production orale quotidienne (répliques guidées, répétition à voix haute, jeu de scène) pour vaincre les hésitations.`,
      });
      pillars.push({
        icon: "headphones",
        title: "Bain Linguistique Natif",
        desc: `Écoute active de podcasts français réels (InnerFrench, Hugo Décrypte) avec analyse des liaisons.`,
      });
    } else if (focus === "listening") {
      pillars.push({
        icon: "headphones",
        title: "Priorité Décodage Auditif",
        desc: `Entraînement à la vitesse réelle des locuteurs natifs avec transcriptions interactives et exercices d'écoute fine.`,
      });
      pillars.push({
        icon: "mic",
        title: "Répétition & Mimétisme",
        desc: `Pratique du shadowing audio pour calquer son intonation et son rythme sur des natifs.`,
      });
    } else if (focus === "writing") {
      pillars.push({
        icon: "book-open",
        title: "Priorité Rédaction & Fluidité Écrite",
        desc: `Pratique quotidienne d'écriture guidée avec correction immédiate des accords et des structures complexes.`,
      });
      pillars.push({
        icon: "spell-check",
        title: "Grammaire Structurante",
        desc: `Consolidation des modes (subjonctif, conditionnel) et des connecteurs logiques de liaison.`,
      });
    } else {
      pillars.push({
        icon: "headphones",
        title: "Immersion Quotidienne & Médias",
        desc: `Exposition diversifiée à des contenus authentiques adaptés au palier ${config.targetLevel}.`,
      });
      pillars.push({
        icon: "mic",
        title: "Pratique Orale Régulière",
        desc: `Exercices d'expression guidée et simulation de dialogue sans crainte de faire des fautes.`,
      });
    }

    pillars.push({
      icon: "spell-check",
      title: "Grammaire en Contexte d'Action",
      desc: `Étude des règles clés au service de la communication immédiate, sans rabâchage théorique inutile.`,
    });

    pillars.push({
      icon: "languages",
      title: "Enrichissement Lexical Actif",
      desc: `Mémorisation espacée du vocabulaire essentiel avec réemploi immédiat dans des phrases concrètes.`,
    });
  }

  // Calculate realistic phase durations
  const totalWeeks = Math.max(
    3,
    Math.ceil(totalHours / config.hoursPerDay / (config.weeklyRhythm || 6)),
  );
  const w1 = Math.max(1, Math.round(totalWeeks * 0.25));
  const w2 = Math.max(1, Math.round(totalWeeks * 0.5));
  const w3 = Math.max(1, totalWeeks - w1 - w2);

  const phases: RoadmapPhase[] = [
    {
      phaseNumber: 1,
      name: isExam
        ? "Phase 1 : Diagnostic & Fondations"
        : "Phase 1 : Déblocage & Automatismes",
      durationWeeks: w1,
      focus: isExam
        ? `Évaluation des lacunes sur le format ${examName} et consolidation des bases grammaticales du niveau.`
        : `Réactivation des réflexes fondamentaux de ${fromName} et levée des blocages d'expression.`,
    },
    {
      phaseNumber: 2,
      name: isExam
        ? "Phase 2 : Entraînement Chronométré"
        : "Phase 2 : Expansion & Pratique Active",
      durationWeeks: w2,
      focus: isExam
        ? `Séries intensives sur les épreuves clés (CO, CE, EE) et acquisition de la rapidité d'exécution.`
        : `Enrichissement lexical thématique, argumentation fluide et prise de parole spontanée.`,
    },
    {
      phaseNumber: 3,
      name: isExam
        ? "Phase 3 : Simulations & Sprint Final"
        : "Phase 3 : Consolidation & Aisance",
      durationWeeks: w3,
      focus: isExam
        ? `Examens blancs en conditions réelles d'épreuve et élimination des dernières erreurs récurrentes.`
        : `Consolidation définitive du palier ${toName} et autonomie totale dans les situations ciblées.`,
    },
  ];

  const recommendations: RoadmapRecommendation[] = isExam
    ? [
        {
          title: `Drills Compréhension ${examName}`,
          desc: "Entraînement audio et lecture au format d'examen",
          appLink: "/listening",
        },
        {
          title: "Atelier d'Écriture avec Score CECR",
          desc: "Correction de vos rédactions selon la grille officielle",
          appLink: "/writing",
        },
        {
          title: "Simulations d'Oral",
          desc: "Pratique guidée des tâches orales d'examen",
          appLink: "/speaking",
        },
      ]
    : [
        {
          title: "Écoute Active & Podcasts",
          desc: "Contenus natifs transcrits avec audio haute fidélité",
          appLink: "/listening",
        },
        {
          title: "Conversations Quotidiennes",
          desc: "Mises en situation pratiques et réemploi du vocabulaire",
          appLink: "/daily-french",
        },
        {
          title: "Leçons de Grammaire Interactive",
          desc: "Explications claires et exercices ciblés",
          appLink: "/grammar",
        },
      ];

  const diagnostic = isExam
    ? `Votre transition de ${fromName} vers ${toName} pour le ${examName} nécessite un volume total estimé à environ ${totalHours} heures. À raison de ${config.hoursPerDay}h par jour, votre programme met l'accent sur les critères exacts de la grille d'évaluation et l'efficacité sous contrainte de temps.`
    : `En partant de ${fromName} pour atteindre ${toName}, vous franchissez une étape décisive nécessitant environ ${totalHours} heures d'assimilation. Votre rythme de ${config.hoursPerDay}h par jour avec un focus ${focus === "oral" ? "oral" : focus === "listening" ? "d'écoute" : "équilibré"} vous permettra d'automatiser vos réflexes sans sensation de blocage.`;

  return {
    title: isExam
      ? `Stratégie Personnalisée : ${examName} ${config.targetLevel} (${fromName} → ${toName})`
      : `Feuille de Route Ciblée : ${fromName} → ${toName}`,
    diagnostic,
    totalHours,
    feasibility: {
      tag: feasibilityTag,
      label: feasibilityLabel,
      advice: feasibilityAdvice,
    },
    pillars,
    phases,
    recommendations,
  };
}

/** Legacy prompt helper retained for external callers; generation uses engine-owned batch slots. */
export function schedulePrompt(config: ScheduleConfig): string {
  return `Create a progressive French ${config.track === "exam" ? "exam preparation" : "communication and immersion"} curriculum from ${config.currentLevel} to ${config.targetLevel}.
Use six competencies: listening, reading, grammar, vocabulary, writing, speaking. Respect selected study weekdays and exact daily budgets up to 210 minutes. Use distinct 20–40 minute activities with 5–15 minute recall/correction. Introduce concepts once, then recognition, application, correction and recalls approximately 2, 7 and 21 days later. Follow current-to-target CEFR progression; do not start everything at the target level.
Exam: ${config.examType || "general"}. Priority: ${config.priorityFocus || "balanced"}. Interests: ${(config.thematicFocus || []).join(", ")}. Plan every session across ${config.totalDays} days, ${config.startDate} to ${config.endDate || "completion"}; never extend a deadline silently. Return concrete assignments for engine-owned slots in batches of at most two weeks, never a seven-day sample expanded into repeating templates. Grammar uses catalog IDs, vocabulary actual subsets, production full situational prompts. Everyday French belongs to the six competencies. No emojis.`;
}
