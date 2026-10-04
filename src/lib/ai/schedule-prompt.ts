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

  return `You are a pedagogical expert and language learning architect for FrenchPrep.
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
- Provide 3 tailored FrenchPrep feature recommendations.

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
        desc: `30 à 45 min de production orale quotidienne (enregistrement, réponses guidées, shadowing) pour vaincre les hésitations.`,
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

export function schedulePrompt(config: ScheduleConfig): string {
  const fromIdx = LEVELS.indexOf(config.currentLevel);
  const toIdx = LEVELS.indexOf(config.targetLevel);
  const totalHours = estimateHours(
    config.currentLevel,
    config.targetLevel,
    config.currentSubLevel,
    config.targetSubLevel,
  );

  const relevantTopics = GRAMMAR_TOPICS.filter((t) => {
    const idx = LEVELS.indexOf(t.level);
    return idx >= fromIdx && idx <= toIdx;
  }).map((t) => `${t.id} (${t.level}): ${t.title} — ${t.description}`);

  if (config.track === "exam") {
    return buildExamPrompt(config, totalHours, relevantTopics);
  }
  return buildLearningPrompt(config, totalHours, relevantTopics);
}

function buildLearningPrompt(
  config: ScheduleConfig,
  totalHours: number,
  topics: string[],
): string {
  const daysToPlan = Math.min(7, Math.max(1, config.totalDays));
  const weeksToPlan = Math.ceil(daysToPlan / 7);

  return `You are a French language learning coach creating a personalized, immersion-based study schedule.

STUDENT: ${config.currentLevel}${config.currentSubLevel ? ` (${config.currentSubLevel})` : ""} → ${config.targetLevel}${config.targetSubLevel ? ` (${config.targetSubLevel})` : ""}
AVAILABLE: ${Math.min(3.5, config.hoursPerDay)}h/day
DAILY SESSION RULE: every study day has exactly 3 consolidated deep-work blocks in this order: comprehension/input (35–40% of total time), structure/language (30–35%), production/feedback (30–35%). The three block durations must add up exactly to the daily budget, capped at 210 minutes. Never split a block into micro-tasks or use placeholder titles. Block 1 pairs the in-app comprehension module with authentic French media (TV5MONDE Série TCF or RFI for listening; Le Monde, Courrier International or 20 Minutes for reading). Block 2 uses Grammaire or Vocabulaire/Révision du jour. Block 3 uses Expression orale/écrite or Tuteur IA feedback. Use exactly 2 or 3 blocks per study day; prefer exactly 3.
START: ${config.startDate}
TOTAL CURRICULUM: ~${config.totalDays} days (${Math.ceil(config.totalDays / 7)} weeks, ~${totalHours}h)
PRIORITY FOCUS: ${config.priorityFocus || "balanced"}
WEEKLY RHYTHM: ${config.weeklyRhythm || 6} study days per week

PHILOSOPHY — LANGUAGE LEARNING (not exam prep):
- Build real fluency through diverse, authentic exposure
- Grammar is a tool, not the goal — introduce it when needed in context
- Prioritize comprehension → then production
- Cultural immersion: podcasts (InnerFrench, Hugo Décrypte), films, articles, songs
- Speaking aloud: narrating actions, shadowing native audio
- Rest days (every 7th day): light relaxation / immersion without pressure

GRAMMAR TOPICS AVAILABLE:
${topics.slice(0, 35).join("\n")}

APP FEATURES (use in appLink when relevant):
- /grammar → Leçons de grammaire
- /flashcards → Répétition espacée
- /writing → Atelier d'écriture
- /reading → Lecture d'articles
- /listening → Écoute active
- /speaking → Pratique orale
- /vocabulary → Vocabulaire
- /daily-french → Conversations quotidiennes
- /tutor → Tuteur IA

INSTRUCTIONS:
Generate a detailed, day-by-day weekly schedule for the first ${daysToPlan} consecutive days (${weeksToPlan} complete weeks of 7 days each, starting on ${config.startDate}).
FULL PROGRAM: Also return a "curriculum" array covering ALL ${Math.ceil(config.totalDays / 7)} weeks. Each entry has {"week":1,"theme":"specific weekly topic","vocabulary":["6-10 actual words"],"grammarTopicId":"catalog ID","inputTopics":["three different concrete subjects"],"writingPrompts":["three full, distinct writing assignments"],"speakingPrompts":["three distinct spoken roleplays or questions"]}. Progress in difficulty, revisit prior language with new situations, and vary the subjects. These weekly assignments drive days beyond the initial detailed preview.
VOCABULARY FORM: For every vocabulary block provide vocabularyDraft: {"theme":"the subject only, without Flashcards or Vocabulaire prefixes","focus":"balanced|nouns|verbs|adjectives|adverbs|connectors|expressions","count":8}. Choose 1–20 words consistent with focusItems; mixed lists use balanced. These values prefill the actual vocabulary creator.
REQUIRED ACTIVITY FIELDS: Include deliverable (one observable result, at least 20 characters) and focusItems (6–10 actual French words for vocabulary; exact structures or constraints for other skills). Each guidance must be at least 60 characters; production guidance must be at least 120 characters and specify the situation, role, recipient, purpose and requested content. Include 3–4 specific steps of at least 10 characters. A theme or general tip alone is not an assignment. For example, "Écrit : récit au passé" is insufficient; instead ask the learner to write to a named type of recipient about a specific event, supplying the context and information to include. All weekly inputTopics need concrete subjects, and writingPrompts/speakingPrompts must be full assignments of at least 100 characters, with at least two alternatives each. Do not invent numbered official exam tasks in titles: describe the skill and situation; the lesson creator handles the exam format.
CONTENT QUALITY: Every activity must identify its actual subject in its title and guidance. Vocabulary: list 6–10 concrete French words/expressions to learn. Grammar: give the exact concept and a grammarTopicId from the supplied catalog. Writing: provide a complete situational prompt with audience, purpose and requested content. Speaking: provide the actual roleplay or debate question. Input: name the topic, what to listen/read for and an appropriate resource. Supply 3–4 actionable steps. Keep these topics connected across the day's three blocks. Avoid generic titles such as "production écrite", "vocabulaire thématique" or "choisissez un sujet". Never invent saved lesson IDs: grammar opens /grammar?topic=CATALOG_ID; vocabulary opens /vocabulary?mode=daily; the four skill modules prepare a lesson before practice. Tuteur IA is supplementary feedback.
CRITICAL: You MUST output all ${daysToPlan} day items in the "days" array (Jour 1 through Jour ${daysToPlan}). DO NOT skip or summarize any day.

Return ONLY valid JSON (no markdown):
{
  "title": "Programme d'immersion ${config.currentLevel} → ${config.targetLevel}",
  "summary": {
    "estimatedWeeks": ${Math.ceil(config.totalDays / 7)},
    "estimatedTotalHours": ${totalHours},
    "weeklyBreakdown": { "listening": 35, "reading": 20, "writing": 15, "speaking": 15, "grammar": 15 },
    "milestones": [
      { "week": 1, "label": "Diagnostic & immersion initiale", "description": "Évaluation du vocabulaire passif et mise en place de la routine." },
      { "week": 2, "label": "Fluidité & expression du passé", "description": "Maîtrise de l'imparfait et du passé composé en narration." },
      { "week": 4, "label": "Autonomie dans le débat", "description": "Capacité à exprimer une opinion nuancée et défendre un point de vue." }
    ],
    "aiNotes": "Conseils personnalisés de votre coach"
  },
  "days": [{
    "dateKey": "YYYY-MM-DD",
    "weekNumber": number,
    "dayLabel": "Jour N",
    "totalMinutes": number,
    "themeLabel": "string",
    "isRestDay": boolean,
    "activities": [{
      "id": "act-N",
      "skill": "grammar|reading|writing|listening|speaking|vocabulary",
      "title": "string",
      "grammarTopicId": "catalog ID for grammar, otherwise omit",
      "deliverable": "Observable result specific to this assignment",
      "focusItems": ["Actual words or structures to learn"],
      "steps": ["Specific action 1", "Specific action 2", "Specific action 3"],
      "guidance": "string — 2-3 phrases en français",
      "minutes": number,
      "cefrLevel": "${config.targetLevel}",
      "category": "immersion|practice|structure|vocabulary|review",
      "appLink": "string|null",
      "appLinkLabel": "string|null"
    }]
  }]
}`;
}

function buildExamPrompt(
  config: ScheduleConfig,
  totalHours: number,
  topics: string[],
): string {
  const examDetails: Record<string, string> = {
    tcf: "TCF Canada : CO (29 questions, 35 min), CE (29 questions, 45 min), EE (3 tâches, 60 min), EO (3 tâches, 12 min)",
    tef: "TEF Canada : CO (40 questions, 40 min), CE (50 questions, 60 min), EE (2 sections, 60 min), EO (2 sections, 15 min)",
    delf_b1:
      "DELF B1 : CO (25 min), CE (35 min), PE (45 min), PO (15 min) — seuil 50/100",
    delf_b2:
      "DELF B2 : CO (30 min), CE (60 min), PE (60 min), PO (20 min) — seuil 50/100",
  };
  const examInfo = examDetails[config.examType || "tcf"] || examDetails.tcf;
  const daysToPlan = Math.min(7, Math.max(1, config.totalDays));
  const weeksToPlan = Math.ceil(daysToPlan / 7);

  return `You are a French exam preparation specialist creating a rigorous, score-maximizing study schedule.

STUDENT: ${config.currentLevel}${config.currentSubLevel ? ` (${config.currentSubLevel})` : ""} → ${config.targetLevel}${config.targetSubLevel ? ` (${config.targetSubLevel})` : ""}
EXAM: ${(config.examType || "tcf").toUpperCase()} (${examInfo})
AVAILABLE: ${Math.min(3.5, config.hoursPerDay)}h/day
DAILY SESSION RULE: every study day has exactly 3 consolidated deep-work blocks in this order: comprehension/input (35–40% of total time), structure/language (30–35%), production/feedback (30–35%). The three block durations must add up exactly to the daily budget, capped at 210 minutes. Never split a block into micro-tasks or use placeholder titles. Block 1 pairs the in-app comprehension module with authentic French media (TV5MONDE Série TCF or RFI for listening; Le Monde, Courrier International or 20 Minutes for reading). Block 2 uses Grammaire or Vocabulaire/Révision du jour. Block 3 uses Expression orale/écrite or Tuteur IA feedback. Use exactly 2 or 3 blocks per study day; prefer exactly 3.
START: ${config.startDate}
${config.endDate ? `EXAM DATE: ${config.endDate}` : ""}
TOTAL CURRICULUM: ~${config.totalDays} days (${Math.ceil(config.totalDays / 7)} weeks, ~${totalHours}h)
PRIORITY FOCUS: ${config.priorityFocus || "balanced"}

PHILOSOPHY — EXAM PREPARATION:
- Every activity directly trains official test competencies (CO, CE, EE, EO)
- Phase 1: Diagnostic & identification des pièges récurrents
- Phase 2: Entraînement ciblé par épreuve chronométrée
- Phase 3: Simulations complètes et perfectionnement
- Grammar: structures attendues au niveau ${config.targetLevel}
- Thematic vocabulary: société, environnement, travail, nouvelles technologies
- Rest days (every 7th day): analyse des erreurs et consolidation

GRAMMAR STRUCTURES:
${topics.slice(0, 35).join("\n")}

APP FEATURES:
- /grammar → Leçons et exercices de grammaire
- /writing → Entraînement à l'expression écrite avec correction
- /listening → Écoute active
- /reading → Compréhension écrite
- /speaking → Expression orale
- /flashcards → Vocabulaire thématique
- /tutor → Tuteur IA pour les doutes

INSTRUCTIONS:
Generate a detailed, day-by-day weekly schedule for the first ${daysToPlan} consecutive days (${weeksToPlan} complete weeks of 7 days each, starting on ${config.startDate}).
FULL PROGRAM: Also return a "curriculum" array covering ALL ${Math.ceil(config.totalDays / 7)} weeks. Each entry has {"week":1,"theme":"specific weekly topic","vocabulary":["6-10 actual words"],"grammarTopicId":"catalog ID","inputTopics":["three different concrete subjects"],"writingPrompts":["three full, distinct writing assignments"],"speakingPrompts":["three distinct spoken roleplays or questions"]}. Progress in difficulty, revisit prior language with new situations, and vary the subjects. These weekly assignments drive days beyond the initial detailed preview.
VOCABULARY FORM: For every vocabulary block provide vocabularyDraft: {"theme":"the subject only, without Flashcards or Vocabulaire prefixes","focus":"balanced|nouns|verbs|adjectives|adverbs|connectors|expressions","count":8}. Choose 1–20 words consistent with focusItems; mixed lists use balanced. These values prefill the actual vocabulary creator.
REQUIRED ACTIVITY FIELDS: Include deliverable (one observable result, at least 20 characters) and focusItems (6–10 actual French words for vocabulary; exact structures or constraints for other skills). Each guidance must be at least 60 characters; production guidance must be at least 120 characters and specify the situation, role, recipient, purpose and requested content. Include 3–4 specific steps of at least 10 characters. A theme or general tip alone is not an assignment. For example, "Écrit : récit au passé" is insufficient; instead ask the learner to write to a named type of recipient about a specific event, supplying the context and information to include. All weekly inputTopics need concrete subjects, and writingPrompts/speakingPrompts must be full assignments of at least 100 characters, with at least two alternatives each. Do not invent numbered official exam tasks in titles: describe the skill and situation; the lesson creator handles the exam format.
CONTENT QUALITY: Every activity must identify its actual subject in its title and guidance. Vocabulary: list 6–10 concrete French words/expressions to learn. Grammar: give the exact concept and a grammarTopicId from the supplied catalog. Writing: provide a complete situational prompt with audience, purpose and requested content. Speaking: provide the actual roleplay or debate question. Input: name the topic, what to listen/read for and an appropriate resource. Supply 3–4 actionable steps. Keep these topics connected across the day's three blocks. Avoid generic titles such as "production écrite", "vocabulaire thématique" or "choisissez un sujet". Never invent saved lesson IDs: grammar opens /grammar?topic=CATALOG_ID; vocabulary opens /vocabulary?mode=daily; the four skill modules prepare a lesson before practice. Tuteur IA is supplementary feedback.
CRITICAL: You MUST output all ${daysToPlan} day items in the "days" array (Jour 1 through Jour ${daysToPlan}). DO NOT skip or summarize any day.

Return ONLY valid JSON (no markdown):
{
  "title": "Objectif ${(config.examType || "tcf").toUpperCase()} ${config.targetLevel} — ${config.totalDays} Jours",
  "summary": {
    "estimatedWeeks": ${Math.ceil(config.totalDays / 7)},
    "estimatedTotalHours": ${totalHours},
    "weeklyBreakdown": { "co": 30, "ce": 30, "ee": 20, "eo": 20 },
    "phases": [
      { "name": "Diagnostic & Fondations", "weeks": "1-2", "focus": "Bilan des acquis et élimination des pièges grammaticaux" },
      { "name": "Entraînement Chronométré", "weeks": "3-6", "focus": "Exercices types en temps limité par épreuve" },
      { "name": "Simulations & Stratégie", "weeks": "7+", "focus": "Examens blancs complets et optimisation du score" }
    ],
    "milestones": [
      { "week": 1, "label": "Bilan diagnostique CO & CE", "description": "Identifier les types de questions sources d'erreurs." },
      { "week": 2, "label": "Maîtrise de la structure d'essai", "description": "Rédiger une expression écrite en respectant le plan type." },
      { "week": 4, "label": "Première simulation complète", "description": "Passer un test blanc complet sous contrainte de temps." }
    ],
    "aiNotes": "Conseils tactiques pour réussir"
  },
  "days": [{
    "dateKey": "YYYY-MM-DD",
    "weekNumber": number,
    "dayLabel": "Jour N",
    "totalMinutes": number,
    "themeLabel": "string",
    "isRestDay": boolean,
    "activities": [{
      "id": "act-N",
      "skill": "grammar|reading|writing|listening|speaking|vocabulary",
      "title": "string",
      "grammarTopicId": "catalog ID for grammar, otherwise omit",
      "deliverable": "Observable result specific to this assignment",
      "focusItems": ["Actual words or structures to learn"],
      "steps": ["Specific action 1", "Specific action 2", "Specific action 3"],
      "guidance": "string — 2-3 phrases d'instruction précises",
      "minutes": number,
      "cefrLevel": "${config.targetLevel}",
      "category": "co_drill|ce_drill|ee_drill|eo_drill|grammar_drill|vocab_theme|mock_exam|strategy|review",
      "appLink": "string|null",
      "appLinkLabel": "string|null"
    }]
  }]
}`;
}
