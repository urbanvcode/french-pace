// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Aide's guides: one per space of the menu and one per feature that works across the app.
 * Every line describes what the screen really shows; check it against the screen when it changes.
 * Questions, troubleshooting, the glossary and the shortcuts live in help-reference.ts.
 */
import type { HelpLang } from "./help-content";

export type Text = Record<HelpLang, string>;
const T = (fr: string, en: string): Text => ({ fr, en });

export type GuideTone =
  | "flag-1"
  | "flag-3"
  | "listening"
  | "reading"
  | "writing"
  | "speaking"
  | "vocabulary"
  | "grammar";

export type Guide = {
  slug: string;
  kind: "space" | "feature";
  /** The key of its mark in PLACE_ICONS (help/space-icons.ts). */
  mark: string;
  tone: GuideTone;
  name: Text;
  /** One line for its tile. */
  line: Text;
  /** The screen it explains, opened from the guide; features may have none. */
  href?: string;
  /** Routes whose « ? » opens this guide (prefixes); `href` counts already. */
  paths?: string[];
  what: Text;
  steps: Text[];
  tips: Text[];
  problems: { q: Text; a: Text }[];
  related: string[];
};

export const guides: Guide[] = [
  // ─── Spaces ────────────────────────────────────────────────────────────────
  {
    slug: "tableau-de-bord",
    kind: "space",
    mark: "/",
    tone: "flag-1",
    href: "/",
    name: T("Tableau de bord", "Dashboard"),
    line: T("Votre journée en un coup d'œil", "Your day at a glance"),
    what: T(
      "La page d'accueil. Elle réunit le mot du jour, le programme d'aujourd'hui, les actualités, les mots à revoir, la dernière conversation à reprendre et vos totaux.",
      "The home page. It brings together the word of the day, today's plan, the news, the words to review, the last conversation to resume and your totals.",
    ),
    steps: [
      T(
        "Lisez le mot du jour : sens, exemple traduit, sens proches et opposés. « Ouvrir la fiche » ouvre sa fiche complète.",
        "Read the word of the day: meaning, translated example, similar and opposite words. « Ouvrir la fiche » opens its full card.",
      ),
      T(
        "Dans « Aujourd'hui », la prochaine activité est en tête : « Commencer » l'ouvre. Les suivantes sont listées avec leur durée.",
        "In « Aujourd'hui », the next activity leads: « Commencer » opens it. The others follow with their length.",
      ),
      T(
        "« Voir le planning complet » mène au Planifier ; « Créer » en haut lance une activité, une leçon ou une série à la demande.",
        "« Voir le planning complet » goes to Planifier; « Créer » at the top starts an activity, lesson or series on demand.",
      ),
      T(
        "« À la une » montre les dernières actualités ; « Vocabulaire » le nombre de mots à revoir avec « Réviser ».",
        "« À la une » shows the latest news; « Vocabulaire » the number of words to review, with « Réviser ».",
      ),
      T(
        "En bas, « Mes progrès » résume vos séances et vos derniers travaux.",
        "Below, « Mes progrès » sums up your sessions and recent work.",
      ),
    ],
    tips: [
      T(
        "Au premier passage de la journée, un accueil montre votre série, le temps prévu et les mots d'hier.",
        "On the day's first visit, a welcome shows your streak, today's planned time and yesterday's words.",
      ),
      T(
        "Survolez le mot du jour ou son exemple : comme partout, chaque mot français a son aperçu.",
        "Hover the word of the day or its example: as everywhere, each French word has its preview.",
      ),
    ],
    problems: [
      {
        q: T("« Aujourd'hui » est vide.", "« Aujourd'hui » is empty."),
        a: T(
          "Vous n'avez pas encore de programme, ou c'est un jour de repos. Créez votre programme dans Planifier, ou lancez une activité à la demande avec « Créer ».",
          "You have no plan yet, or it's a rest day. Create your plan in Planifier, or start an activity on demand with « Créer ».",
        ),
      },
      {
        q: T(
          "Le mot du jour ne change pas.",
          "The word of the day doesn't change.",
        ),
        a: T(
          "Il change chaque jour à minuit, heure de votre ordinateur. Rechargez la page si l'application est restée ouverte.",
          "It changes daily at midnight, your computer's time. Reload the page if the app stayed open.",
        ),
      },
    ],
    related: ["planifier", "fiche-du-mot", "serie"],
  },
  {
    slug: "planifier",
    kind: "space",
    mark: "/schedule",
    tone: "flag-3",
    href: "/schedule",
    name: T("Planifier", "Planner"),
    line: T("Votre programme, jour par jour", "Your plan, day by day"),
    what: T(
      "Votre programme d'étude : un parcours d'un niveau à un autre (par exemple B1 → B2), avec un objectif, une date et des activités prévues chaque jour. Il compte le temps validé.",
      "Your study plan: a path from one level to another (for example B1 → B2), with a goal, a date and activities planned each day. It counts the time you validate.",
    ),
    steps: [
      T(
        "Première fois : créez votre programme. L'assistant demande votre niveau, votre objectif (TCF, TEF ou français général), votre date et votre temps par jour, et montre « Votre parcours en direct ».",
        "First time: create your plan. The wizard asks your level, goal (TCF, TEF or general French), date and daily time, and shows « Votre parcours en direct ».",
      ),
      T(
        "Choisissez une vue : Aujourd'hui, Semaine, Mois ou Liste. « À rattraper » regroupe ce qui a été manqué.",
        "Pick a view: Aujourd'hui (today), Semaine (week), Mois (month) or Liste. « À rattraper » gathers what was missed.",
      ),
      T(
        "Chaque jour est une carte : le fil du jour, les mots du jour, le point de grammaire, puis les activités numérotées dans la couleur de leur compétence.",
        "Each day is a card: the day's story, the words of the day, the grammar point, then the numbered activities in their skill's colour.",
      ),
      T(
        "Faites les activités dans l'ordre, puis « Valider la journée ». Les minutes des activités cochées comptent pour votre parcours et votre série.",
        "Do the activities in order, then « Valider la journée ». Minutes of ticked activities count toward your path and streak.",
      ),
      T(
        "Si votre rythme change, « Recalculer mon parcours » refait le plan en gardant les heures déjà validées, et garde l'ancien dans « Vos programmes ».",
        "If your pace changes, « Recalculer mon parcours » rebuilds the plan, keeps the hours already validated, and keeps the old one in « Vos programmes ».",
      ),
    ],
    tips: [
      T(
        "Les activités du jour sont préparées à l'avance en arrière-plan quand votre IA est connectée : elles s'ouvrent sans attendre.",
        "Today's activities are prepared ahead in the background when your AI is connected, so they open without waiting.",
      ),
      T(
        "« Notes personnelles » garde vos notes du jour. Les pauses ne comptent pas comme temps d'étude.",
        "« Notes personnelles » keeps your notes for the day. Breaks don't count as study time.",
      ),
      T(
        "Le badge de série avec la flamme ouvre « Ma série ».",
        "The streak badge with the flame opens « Ma série ».",
      ),
    ],
    problems: [
      {
        q: T(
          "J'ai manqué une journée : tout est décalé ?",
          "I missed a day: is everything shifted?",
        ),
        a: T(
          "Non. Vos jours prévus ne bougent pas. Les activités manquées attendent dans « À rattraper » jusqu'à la fin de leur semaine ; ajoutez-les à aujourd'hui quand vous voulez.",
          "No. Your planned days stay put. Missed activities wait in « À rattraper » until the end of their week; add them to today when you like.",
        ),
      },
      {
        q: T(
          "La préparation du programme s'est arrêtée.",
          "Plan preparation stopped.",
        ),
        a: T(
          "Utilisez « Reprendre la préparation » : elle continue à partir des jours déjà prêts, même après un rechargement. « Arrêter » laisse le programme actuel tel quel.",
          "Use « Reprendre la préparation »: it continues from the days already prepared, even after a reload. « Arrêter » leaves the current plan as it is.",
        ),
      },
      {
        q: T(
          "J'ai atteint mon objectif. Et maintenant ?",
          "I reached my goal. What now?",
        ),
        a: T(
          "« Et maintenant ? » propose « Prolonger », « Niveau suivant » ou « Pratique continue ». Le temps validé avant reste compté.",
          "« Et maintenant ? » offers « Prolonger », « Niveau suivant » or « Pratique continue ». Time validated before stays counted.",
        ),
      },
    ],
    related: ["activites", "serie", "francais-libre"],
  },
  {
    slug: "activites",
    kind: "space",
    mark: "/flashcards",
    tone: "flag-1",
    href: "/flashcards",
    name: T("Activités & révision", "Activities & review"),
    line: T("Créer, reprendre, revoir", "Create, resume, review"),
    what: T(
      "Toutes vos activités, celles du programme et celles créées à la demande, et la révision de vos mots. Un interrupteur passe d'« Activités du jour » à « Révision ».",
      "All your activities, from the plan and made on demand, and the review of your words. A switch moves between « Activités du jour » and « Révision ».",
    ),
    steps: [
      T(
        "Filtrez par moment (Aujourd'hui, À rattraper, À venir, Validées, Tout parcourir) et par compétence (Grammaire, Vocabulaire, Lecture, Écriture, Parole, Écoute).",
        "Filter by time (Aujourd'hui, À rattraper, À venir, Validées, Tout parcourir) and by skill (Grammar, Vocabulary, Reading, Writing, Speaking, Listening).",
      ),
      T(
        "Affichez en « Cartes » ou en « Liste » triable. Le bouton rond d'une carte lance l'activité.",
        "Show as « Cartes » or a sortable « Liste ». A card's round button starts the activity.",
      ),
      T(
        "« Créer une activité » pose une question à la fois (compétence, sujet, niveau, durée) avec un résumé de la séance.",
        "« Créer une activité » asks one question at a time (skill, topic, level, length) with a running summary.",
      ),
      T(
        "Passez sur « Révision » pour réviser vos mots : choisissez les sources (mots à revoir, séries enregistrées, mélange) et lancez la séance.",
        "Switch to « Révision » to review your words: choose the sources (due words, saved series, a mix) and start the session.",
      ),
    ],
    tips: [
      T(
        "Le signet d'une activité l'enregistre dans « Activités enregistrées », pour la refaire plus tard.",
        "An activity's bookmark saves it in « Activités enregistrées », to do it again later.",
      ),
      T(
        "Une activité terminée peut être refaite dans une nouvelle version, qui change les questions.",
        "A finished activity can be redone in a new version, with different questions.",
      ),
      T(
        "La révision suit un calendrier espacé (SM-2) : un mot réussi revient de plus en plus tard, un mot manqué revient vite.",
        "Review follows a spaced schedule (SM-2): a word you get right comes back later and later, a missed word comes back soon.",
      ),
    ],
    problems: [
      {
        q: T(
          "Une activité reste en « Préparation ».",
          "An activity stays in « Préparation ».",
        ),
        a: T(
          "Elle est faite par votre IA. Ouvrez la file des travaux (en bas) pour voir son étape. Si elle a échoué, « Réessayer » la relance ; voir aussi Dépannage.",
          "Your AI is making it. Open the jobs queue (bottom row) to see its step. If it failed, « Réessayer » runs it again; see also Troubleshooting.",
        ),
      },
      {
        q: T(
          "Je ne trouve plus une ancienne activité.",
          "I can't find an old activity.",
        ),
        a: T(
          "Choisissez « Tout parcourir », ou cherchez-la dans Mes leçons, qui réunit tout ce que vous avez fait.",
          "Choose « Tout parcourir », or look for it in Mes leçons, which gathers everything you did.",
        ),
      },
    ],
    related: ["ateliers", "quiz", "planifier", "revanche"],
  },
  {
    slug: "mes-lecons",
    kind: "space",
    mark: "/lessons",
    tone: "flag-3",
    href: "/lessons",
    paths: ["/new", "/import"],
    name: T("Mes leçons", "My lessons"),
    line: T("Tout ce que vous avez créé", "Everything you made"),
    what: T(
      "La bibliothèque de tout ce que vous avez créé ou pratiqué : activités, leçons, séries de mots, grammaire, écriture, conversations et examens.",
      "The library of everything you made or practised: activities, lessons, word series, grammar, writing, conversations and exams.",
    ),
    steps: [
      T(
        "Choisissez un onglet de genre (Activités, Leçons, Séries, Grammaire, Écriture, Conversations, Examens) ou « Tout ».",
        "Pick a kind tab (Activities, Lessons, Series, Grammar, Writing, Conversations, Exams) or « Tout ».",
      ),
      T(
        "Triez par titre, genre, niveau, suivi ou date en touchant l'en-tête d'une colonne ; filtrez avec les filtres.",
        "Sort by title, kind, level, status or date by touching a column header; narrow with the filters.",
      ),
      T(
        "« Nouvelle leçon » crée une leçon à partir d'un lien (RFI, YouTube), d'un fichier audio ou d'un texte collé.",
        "« Nouvelle leçon » makes a lesson from a link (RFI, YouTube), an audio file or pasted text.",
      ),
      T(
        "Pour supprimer plusieurs éléments, sélectionnez-les puis utilisez l'action de suppression ; une confirmation est toujours demandée.",
        "To delete several items, select them then use the delete action; you are always asked to confirm.",
      ),
    ],
    tips: [
      T(
        "Une leçon de lien s'ouvre tout de suite et se remplit pendant que ses questions sont préparées.",
        "A link lesson opens at once and fills in while its questions are prepared.",
      ),
    ],
    problems: [
      {
        q: T("Une vidéo YouTube est refusée.", "A YouTube video is refused."),
        a: T(
          "YouTube demande yt-dlp et FFmpeg installés, une seule vidéo de moins de 30 minutes, et de préférence des sous-titres français. Sinon, collez le texte ou importez l'audio.",
          "YouTube needs yt-dlp and FFmpeg installed, a single video under 30 minutes, and ideally French captions. Otherwise paste the text or upload the audio.",
        ),
      },
    ],
    related: ["activites", "ecoute", "lecture"],
  },
  {
    slug: "revanche",
    kind: "space",
    mark: "/revanche",
    tone: "flag-1",
    href: "/revanche",
    name: T("La Revanche", "La Revanche"),
    line: T(
      "Vos erreurs, battues pour de bon",
      "Your mistakes, beaten for good",
    ),
    what: T(
      "Un espace hors calendrier pour corriger vos erreurs. Ce que vous manquez dans les activités revient ici dans de nouvelles phrases. Un point est battu après des réussites sur trois jours différents.",
      "A space outside the calendar to fix your mistakes. What you miss in activities comes back here in new sentences. A point is beaten after wins on three different days.",
    ),
    steps: [
      T(
        "La page montre les trois erreurs du jour : votre réponse et ce qu'il fallait. Un bouton lance la manche.",
        "The page shows the day's three mistakes: your answer and what was right. One button starts the round.",
      ),
      T(
        "Chaque réponse est corrigée tout de suite. Vos réponses sont gardées : « Continuer » reprend une manche commencée.",
        "Each answer is marked at once. Your answers are kept: « Continuer » resumes a started round.",
      ),
      T(
        "« Toutes mes erreurs » déplie la liste complète.",
        "« Toutes mes erreurs » unfolds the full list.",
      ),
    ],
    tips: [
      T(
        "« Chercher dans mes anciens quiz » la remplit avec vos erreurs passées, sans les questions dont la correction était douteuse.",
        "« Chercher dans mes anciens quiz » fills it from past quizzes, leaving out questions whose key was doubtful.",
      ),
    ],
    problems: [
      {
        q: T("La Revanche est vide.", "La Revanche is empty."),
        a: T(
          "C'est bon signe, ou vous n'avez pas encore fait d'activités corrigées. Essayez « Chercher dans mes anciens quiz ».",
          "That's a good sign, or you haven't done marked activities yet. Try « Chercher dans mes anciens quiz ».",
        ),
      },
    ],
    related: ["quiz", "activites"],
  },
  {
    slug: "progres",
    kind: "space",
    mark: "/progress",
    tone: "flag-1",
    href: "/progress",
    name: T("Mes progrès", "My progress"),
    line: T("Séances, compétences et totaux", "Sessions, skills and totals"),
    what: T(
      "Vos progrès sur huit semaines : les séances terminées par compétence, le temps validé dans votre programme, vos totaux et vos dernières séances avec leurs notes.",
      "Your progress over eight weeks: sessions finished per skill, time validated in your plan, your totals and recent sessions with their scores.",
    ),
    steps: [
      T(
        "« Vos compétences » met les six compétences côte à côte, avec le temps validé sur le temps prévu.",
        "« Vos compétences » puts the six skills side by side, with time validated against time planned.",
      ),
      T(
        "« Au total » montre votre série, vos mots, activités, conversations et écrits.",
        "« Au total » shows your streak, words, activities, conversations and writing.",
      ),
      T(
        "« Dernières séances » ouvre chaque séance récente.",
        "« Dernières séances » opens each recent session.",
      ),
    ],
    tips: [
      T(
        "Pour l'analyse d'une activité précise, ouvrez son résultat puis « Mes tendances ».",
        "For one activity's analysis, open its result then « Mes tendances ».",
      ),
    ],
    problems: [],
    related: ["serie", "quiz", "examens"],
  },
  {
    slug: "serie",
    kind: "space",
    mark: "serie",
    tone: "flag-3",
    href: "/serie",
    name: T("Ma série, défis et badges", "Streak, challenges and badges"),
    line: T("Votre régularité, en jeu", "Your regularity, as a game"),
    what: T(
      "Votre série de jours d'étude, vos Boucliers, l'objectif de la semaine, le Défi du jour et vos badges. On l'ouvre depuis la flamme dans Planifier.",
      "Your run of study days, your Shields, the weekly goal, the daily challenge and your badges. Open it from the flame in Planifier.",
    ),
    steps: [
      T(
        "Un jour compte quand l'objectif du jour est atteint, ou 20 minutes de français, ou le Défi du jour. Les jours de repos ne cassent jamais la série.",
        "A day counts when the daily goal is met, or 20 minutes of French, or the daily challenge. Rest days never break the streak.",
      ),
      T(
        "Les Boucliers protègent un jour manqué ou en réservent un à l'avance : 5 offerts chaque mois, plus un gagné tous les 7 jours de série (2 au plus).",
        "Shields protect a missed day or book one ahead: 5 free each month, plus one earned every 7 days of streak (2 at most).",
      ),
      T(
        "Dans le calendrier, touchez un jour manqué pour le protéger, ou un jour à venir pour le réserver. « Protéger automatiquement » le fait pour vous.",
        "In the calendar, touch a missed day to protect it, or a future day to book it. « Protéger automatiquement » does it for you.",
      ),
      T(
        "« Faire le défi du jour » lance un petit jeu ; les badges sont rangés par familles.",
        "« Faire le défi du jour » starts a small game; badges are grouped by family.",
      ),
    ],
    tips: [
      T(
        "« Série assurée ! » s'affiche au moment où aujourd'hui commence à compter, où que vous soyez dans l'application.",
        "« Série assurée ! » shows the moment today starts to count, wherever you are in the app.",
      ),
    ],
    problems: [
      {
        q: T("Ma série est retombée à zéro.", "My streak dropped to zero."),
        a: T(
          "Un jour a été manqué sans Bouclier. Activez « Protéger automatiquement » pour que les Boucliers servent tout seuls la prochaine fois.",
          "A day was missed without a Shield. Turn on « Protéger automatiquement » so Shields are used by themselves next time.",
        ),
      },
    ],
    related: ["defi-du-jour", "francais-libre", "planifier"],
  },
  {
    slug: "actualites",
    kind: "space",
    mark: "/easy-news",
    tone: "flag-3",
    href: "/easy-news",
    name: T("Actualités faciles", "Easy news"),
    line: T("L'actualité à votre niveau", "The news at your level"),
    what: T(
      "L'édition du jour, avec des articles de RFI et franceinfo classés par rubrique. Chaque article peut être simplifié à votre niveau et étudié : vocabulaire, grammaire et questions.",
      "The day's edition, with RFI and franceinfo articles sorted by section. Each article can be simplified to your level and studied: vocabulary, grammar and questions.",
    ),
    steps: [
      T(
        "« Le résumé du jour » donne l'essentiel en français facile (A2–B1), à lire ou à écouter comme un journal radio.",
        "« Le résumé du jour » gives the essentials in easy French (A2–B1), to read or listen to like a radio bulletin.",
      ),
      T(
        "Filtrez par rubrique (International, Politique, Société…) ou par « À découvrir » / « Déjà étudiés ».",
        "Filter by section (International, Politics, Society…) or by « À découvrir » / « Déjà étudiés ».",
      ),
      T(
        "« Lire » ouvre un article ; choisissez la version originale ou simplifiée, et étudiez ses mots et questions.",
        "« Lire » opens an article; choose the original or simplified version, and study its words and questions.",
      ),
    ],
    tips: [
      T(
        "Les articles et leurs liens d'origine restent la propriété de leurs médias : ouvrez la source pour la version complète.",
        "Articles and their source links belong to their publishers: open the source for the full version.",
      ),
    ],
    problems: [
      {
        q: T("Pas d'édition aujourd'hui.", "No edition today."),
        a: T(
          "L'édition se charge depuis Internet. Vérifiez votre connexion, puis rechargez la page. Les éditions passées restent consultables.",
          "The edition loads from the internet. Check your connection, then reload. Past editions stay available.",
        ),
      },
    ],
    related: ["lecture", "carte-son", "survol-des-mots"],
  },
  {
    slug: "tuteur",
    kind: "space",
    mark: "/tutor",
    tone: "flag-1",
    href: "/tutor",
    name: T("Tuteur IA", "AI tutor"),
    line: T("Une question ? Demandez", "A question? Ask"),
    what: T(
      "Un tuteur de français qui connaît ce que vous étudiez : votre plan du jour, vos erreurs récentes, vos mots et votre dernier écrit. En pleine page ou dans la bulle en bas, sur n'importe quelle page.",
      "A French tutor that knows what you study: today's plan, recent mistakes, your words and your last writing. Full page or in the bubble at the bottom, on any page.",
    ),
    steps: [
      T(
        "Écrivez votre question, en français ou en anglais, ou touchez une suggestion (« Revoyons mes 3 dernières erreurs de quiz »…).",
        "Write your question, in French or English, or touch a suggestion (« Revoyons mes 3 dernières erreurs de quiz »…).",
      ),
      T(
        "Les pastilles au-dessus montrent ce que le tuteur sait déjà ; touchez-en une pour l'utiliser.",
        "The chips above show what the tutor already knows; touch one to use it.",
      ),
      T(
        "Après chaque réponse, des boutons proposent la suite : un exemple, un test, plus simple, une réponse A, B ou C, l'ajouter à votre plan.",
        "After each reply, buttons offer next steps: an example, a test, simpler, an answer A, B or C, add it to your plan.",
      ),
      T(
        "Rapide, Normal ou Détaillé règle la longueur des réponses.",
        "Rapide, Normal or Détaillé sets how long replies are.",
      ),
    ],
    tips: [
      T(
        "Si vous écrivez en anglais, la version française vient d'abord, dans sa propre case, prête à écouter.",
        "If you write in English, the French version comes first, in its own box, ready to hear.",
      ),
      T(
        "Les réponses peuvent contenir des mini-exercices, des tableaux de conjugaison, un plan d'écrit ou une scène à jouer.",
        "Replies can hold mini exercises, conjugation tables, a writing plan or a scene to play.",
      ),
    ],
    problems: [
      {
        q: T("Le tuteur ne répond pas.", "The tutor doesn't answer."),
        a: T(
          "Il utilise votre IA. Vérifiez Réglages › IA et connexions › « Tester la connexion ». Voir Dépannage.",
          "It uses your AI. Check Réglages › IA et connexions › « Tester la connexion ». See Troubleshooting.",
        ),
      },
    ],
    related: ["demander-au-tuteur", "connexion-ia"],
  },
  {
    slug: "daily-french",
    kind: "space",
    mark: "/daily-french",
    tone: "flag-3",
    href: "/daily-french",
    name: T("Daily French", "Daily French"),
    line: T("Des scènes de tous les jours", "Everyday scenes"),
    what: T(
      "Des conversations de la vie courante à jouer : logement, achats, travail, sorties… L'autre personne vous répond, vous choisissez votre réplique, avec un défi et un coup de pouce.",
      "Everyday conversations to play: housing, shopping, work, going out… The other person answers, you choose your line, with a challenge and a hint.",
    ),
    steps: [
      T(
        "Choisissez une situation parmi la collection (filtrez par thème) ou imaginez votre propre scène.",
        "Pick a situation from the collection (filter by theme) or imagine your own scene.",
      ),
      T(
        "Choisissez votre niveau, puis « Créer cette scène ». Chaque création donne un nouveau dialogue.",
        "Choose your level, then « Créer cette scène ». Each creation gives a new dialogue.",
      ),
      T(
        "Jouez : lisez ou écoutez la réplique, choisissez la vôtre, suivez « Votre défi » et utilisez « Un coup de pouce » si vous bloquez.",
        "Play: read or hear the line, choose yours, follow « Votre défi » and use « Un coup de pouce » if you get stuck.",
      ),
      T(
        "« Vos conversations » garde vos scènes pour les reprendre.",
        "« Vos conversations » keeps your scenes to resume.",
      ),
    ],
    tips: [],
    problems: [],
    related: ["oral", "tuteur"],
  },
  {
    slug: "vocabulaire",
    kind: "space",
    mark: "/vocabulary",
    tone: "vocabulary",
    href: "/vocabulary",
    name: T("Vocabulaire", "Vocabulary"),
    line: T("Dictionnaire et vos mots", "Dictionary and your words"),
    what: T(
      "Le dictionnaire, votre collection de mots, les séries thématiques, les expressions et les repères essentiels. Chaque mot enregistré devient une fiche à réviser.",
      "The dictionary, your word collection, theme series, expressions and essentials. Every saved word becomes a card to review.",
    ),
    steps: [
      T(
        "Cherchez un mot dans « Quel mot cherchez-vous ? » : une forme conjuguée ou une orthographe approximative marche aussi.",
        "Search in « Quel mot cherchez-vous ? »: a conjugated form or approximate spelling works too.",
      ),
      T(
        "« Vos fiches de vocabulaire » liste vos mots ; filtrez, triez et choisissez l'affichage (simplifié ou IPA).",
        "« Vos fiches de vocabulaire » lists your words; filter, sort and choose the display (simplified or IPA).",
      ),
      T(
        "« Créer une série » fait une série de mots sur un sujet ; « Expressions » et « Repères essentiels » donnent le français courant et les bases.",
        "« Créer une série » makes a word series on a topic; « Expressions » and « Repères essentiels » give everyday French and the basics.",
      ),
      T(
        "« Répertoire fréquent » parcourt les 5 000 mots les plus courants.",
        "« Répertoire fréquent » browses the 5,000 most common words.",
      ),
    ],
    tips: [
      T(
        "Le plus rapide pour enregistrer un mot : le toucher dans n'importe quel texte, puis l'enregistrer depuis son menu.",
        "The quickest way to save a word: touch it in any text, then save it from its menu.",
      ),
      T(
        "« Exporter ma collection » (dans Vocabulaire) télécharge vos fiches pour Anki, en CSV.",
        "« Exporter ma collection » (in Vocabulary) downloads your cards for Anki, as CSV.",
      ),
    ],
    problems: [
      {
        q: T("Un mot n'a pas de fiche complète.", "A word has no full card."),
        a: T(
          "La fiche se prépare avec votre IA. « Compléter la fiche » la termine ; si elle échoue, « Réessayer ».",
          "The card is prepared with your AI. « Compléter la fiche » finishes it; if it fails, « Réessayer ».",
        ),
      },
    ],
    related: ["fiche-du-mot", "menu-du-mot", "ateliers"],
  },
  {
    slug: "grammaire",
    kind: "space",
    mark: "/grammar",
    tone: "grammar",
    href: "/grammar",
    paths: ["/grammar-lab"],
    name: T("Grammaire", "Grammar"),
    line: T("Leçons, exemples, exercices", "Lessons, examples, exercises"),
    what: T(
      "Des leçons de grammaire claires, du A1 au C2 : explications, exemples, erreurs fréquentes et exercices. Un catalogue d'environ cent notions, ou votre propre sujet.",
      "Clear grammar lessons from A1 to C2: explanations, examples, common mistakes and exercises. A catalogue of about a hundred topics, or your own.",
    ),
    steps: [
      T(
        "Répondez à « Que souhaitez-vous éclaircir ? » en choisissant un niveau et une notion, ou en décrivant votre besoin.",
        "Answer « Que souhaitez-vous éclaircir ? » by choosing a level and a topic, or describing your need.",
      ),
      T(
        "« Explorer les notions » filtre le catalogue : Temps, Modes, Verbes, Pronoms, Accords, Phrases.",
        "« Explorer les notions » filters the catalogue: tenses, moods, verbs, pronouns, agreement, sentences.",
      ),
      T(
        "Si une leçon existe déjà sur ce sujet, elle s'ouvre au lieu d'en refaire une. Sinon « Créer ma leçon ».",
        "If a lesson already exists on that topic, it opens instead of making a new one. Otherwise « Créer ma leçon ».",
      ),
      T(
        "Une leçon se lit étape par étape (Apprendre), puis se pratique (Exercices).",
        "A lesson is read step by step (Apprendre), then practised (Exercices).",
      ),
    ],
    tips: [
      T(
        "Dans les textes, certaines formes de grammaire sont marquées : survolez-les pour une courte explication.",
        "In texts, some grammar forms are marked: hover them for a short explanation.",
      ),
    ],
    problems: [],
    related: ["ateliers", "tuteur"],
  },
  {
    slug: "analyse-de-texte",
    kind: "space",
    mark: "/text-analysis",
    tone: "flag-1",
    href: "/text-analysis",
    paths: ["/analyser"],
    name: T("Analyse de texte", "Text analysis"),
    line: T(
      "Comprendre un texte, écrire librement",
      "Understand a text, write freely",
    ),
    what: T(
      "Collez un texte français (jusqu'à 3 000 mots) pour le comprendre, l'observer et en retenir le vocabulaire. Ou passez à l'écriture libre avec de l'aide en français ou en anglais.",
      "Paste a French text (up to 3,000 words) to understand it, look at how it works and keep its vocabulary. Or switch to free writing with help in French or English.",
    ),
    steps: [
      T(
        "Choisissez « Comprendre un texte », « Écriture libre », « Aide en anglais » ou « Aide en français ».",
        "Choose « Comprendre un texte », « Écriture libre », « Aide en anglais » or « Aide en français ».",
      ),
      T(
        "Collez ou tapez votre texte ; les touches d'accents sont sous la zone. Le brouillon est gardé sur cet appareil.",
        "Paste or type your text; accent keys sit under the box. The draft is kept on this device.",
      ),
      T(
        "« Analyser le texte » donne trois volets : Comprendre (sens et traduction), Observer (mots, structures, liens), Retenir (vocabulaire à garder).",
        "« Analyser le texte » gives three parts: Comprendre (meaning and translation), Observer (words, structures, links), Retenir (vocabulary to keep).",
      ),
    ],
    tips: [],
    problems: [],
    related: ["aide-a-l-ecriture", "selection"],
  },
  {
    slug: "ecoute",
    kind: "space",
    mark: "/listening",
    tone: "listening",
    href: "/listening",
    name: T("Compréhension orale", "Listening"),
    line: T(
      "Écouter des scènes et des documents",
      "Listen to scenes and documents",
    ),
    what: T(
      "Des écoutes à votre niveau : conversations avec des personnages, documents à une voix, leçons à partir d'un lien ou d'un fichier, et épreuves TCF ou TEF.",
      "Listening at your level: conversations with characters, single-voice documents, lessons from a link or a file, and TCF or TEF tests.",
    ),
    steps: [
      T(
        "« Ensuite » propose la prochaine écoute ; « Créer une séance » en prépare une nouvelle (conversation ou document, objectifs d'écoute).",
        "« Ensuite » suggests the next listening; « Créer une séance » prepares a new one (conversation or document, listening goals).",
      ),
      T(
        "« Commencer autre chose » : un lien RFI ou YouTube (transcription, quiz et correction), un fichier MP3, WAV ou M4A, ou une épreuve TCF ou TEF.",
        "« Commencer autre chose »: an RFI or YouTube link (transcript, quiz and correction), an MP3, WAV or M4A file, or a TCF or TEF test.",
      ),
      T(
        "Pendant l'écoute, la barre du lecteur reste en haut et allume la personne qui parle. Répondez aux questions en dessous.",
        "While listening, the player bar stays at the top and lights up whoever is speaking. Answer the questions below.",
      ),
      T(
        "« Bibliothèque » garde vos écoutes : À faire, Faites, Tout.",
        "« Bibliothèque » keeps your listening: to do, done, all.",
      ),
    ],
    tips: [
      T(
        "Vitesse, retour de 10 secondes, transcription minutée et Karaoké sont dans le lecteur.",
        "Speed, 10-second skip back, timed transcript and Karaoke are in the player.",
      ),
      T(
        "Les enregistrements préparés sont gardés : rouvrir une écoute ne la refait pas.",
        "Prepared recordings are kept: reopening a listening doesn't make it again.",
      ),
    ],
    problems: [
      {
        q: T("Pas de son.", "No sound."),
        a: T(
          "Voir « Pas de son » dans Dépannage.",
          "See « No sound » in Troubleshooting.",
        ),
      },
    ],
    related: ["carte-son", "voix-premium", "examens"],
  },
  {
    slug: "lecture",
    kind: "space",
    mark: "/reading",
    tone: "reading",
    href: "/reading",
    name: T("Compréhension écrite", "Reading"),
    line: T("Lire et comprendre", "Read and understand"),
    what: T(
      "Des textes à votre niveau : lectures du programme, lectures approfondies paragraphe par paragraphe, formats d'examen et articles importés.",
      "Texts at your level: plan readings, deep readings paragraph by paragraph, exam formats and imported articles.",
    ),
    steps: [
      T(
        "« Créer une lecture » prépare un texte ; « Commencer autre chose » propose une lecture approfondie, un format examen ou un article importé (lien ou texte collé).",
        "« Créer une lecture » prepares a text; « Commencer autre chose » offers a deep reading, an exam format or an imported article (link or pasted text).",
      ),
      T(
        "Le texte s'ouvre à gauche comme une page, la question à droite. Sur un écran étroit, ils s'empilent.",
        "The text opens on the left like a page, the question on the right. On a narrow screen they stack.",
      ),
      T(
        "Les petits onglets Mots, Liens, Analyse et Notes accompagnent les lectures longues.",
        "The small tabs Mots, Liens, Analyse and Notes come with long readings.",
      ),
    ],
    tips: [
      T(
        "Touchez un mot pour son menu, sélectionnez une phrase pour l'écouter, l'expliquer ou la traduire.",
        "Touch a word for its menu, select a sentence to hear, explain or translate it.",
      ),
    ],
    problems: [],
    related: ["survol-des-mots", "selection", "quiz"],
  },
  {
    slug: "ecriture",
    kind: "space",
    mark: "/writing",
    tone: "writing",
    href: "/writing",
    name: T("Expression écrite", "Writing"),
    line: T("Écrire, être corrigé, progresser", "Write, get marked, improve"),
    what: T(
      "Des sujets d'écriture : tâches TCF Canada (1, 2 et 3), sections TEF Canada (A et B), ou sujet libre (courriel, opinion, synthèse). Vos textes sont évalués et corrigés.",
      "Writing tasks: TCF Canada tasks (1, 2 and 3), TEF Canada sections (A and B), or a free topic (email, opinion, summary). Your texts are assessed and corrected.",
    ),
    steps: [
      T(
        "« Reprendre où vous en étiez » rouvre votre brouillon ; « Créer un exercice » ou « Commencer autre chose » en lance un nouveau.",
        "« Reprendre où vous en étiez » reopens your draft; « Créer un exercice » or « Commencer autre chose » starts a new one.",
      ),
      T(
        "Écrivez dans l'éditeur : le nombre de mots attendu est affiché, les touches d'accents sont sous le texte.",
        "Write in the editor: the expected word count is shown, accent keys sit under the text.",
      ),
      T(
        "L'aide propose Idées, Plan, Formules et Exemple, un élément à la fois.",
        "The help offers Idées, Plan, Formules and Exemple, one item at a time.",
      ),
      T(
        "Envoyez pour l'évaluation : « Mon évaluation » montre le niveau estimé, la note par critère et votre copie corrigée avec les explications.",
        "Submit for assessment: « Mon évaluation » shows the estimated level, the score per criterion and your marked copy with explanations.",
      ),
    ],
    tips: [
      T(
        "Les suggestions de mots, d'expressions et de grammaire se règlent dans Réglages › Apprentissage. Il n'y en a jamais pendant un examen.",
        "Word, phrase and grammar suggestions are set in Réglages › Apprentissage. There are never any during an exam.",
      ),
      T(
        "Vos erreurs récurrentes apparaissent dans « Analyser » et « Mes tendances ».",
        "Your recurring mistakes show up in « Analyser » and « Mes tendances ».",
      ),
    ],
    problems: [
      {
        q: T(
          "Mon texte hors sujet a une note basse.",
          "My off-topic text got a low score.",
        ),
        a: T(
          "C'est voulu, comme à l'examen : un texte qui ne traite pas la consigne est noté bas même s'il est bien écrit.",
          "That's intended, as in the exam: a text that doesn't answer the task scores low even if well written.",
        ),
      },
    ],
    related: ["aide-a-l-ecriture", "examens"],
  },
  {
    slug: "oral",
    kind: "space",
    mark: "/speaking",
    tone: "speaking",
    href: "/speaking",
    name: T("Expression orale", "Speaking"),
    line: T("Préparer, converser, simuler", "Prepare, converse, simulate"),
    what: T(
      "Trois façons de pratiquer l'oral : préparer ce que vous dites (sans enregistrement), converser librement, ou s'entraîner aux épreuves TCF et TEF avec minuteur et consigne.",
      "Three ways to practise speaking: prepare what you'll say (no recording), converse freely, or train for TCF and TEF tasks with a timer and instructions.",
    ),
    steps: [
      T(
        "« Préparer ce que je dis » : Apprendre (quoi dire et ce que cela veut dire), Répéter à voix haute, Jouer la scène, puis Simuler l'épreuve.",
        "« Préparer ce que je dis »: Apprendre (what to say and what it means), Répéter aloud, Jouer la scène, then Simuler the test.",
      ),
      T(
        "« Conversation libre » : parlez de ce que vous voulez ; l'application suit votre aisance et vos connecteurs.",
        "« Conversation libre »: talk about anything; the app follows your fluency and linking words.",
      ),
      T(
        "« Leçons et épreuves » : mises en situation d'examen avec minuteur de préparation, consigne de l'examinateur et grille d'évaluation.",
        "« Leçons et épreuves »: exam situations with a preparation timer, the examiner's instructions and a marking grid.",
      ),
      T(
        "« Changer de rôle » (dans Apprendre, Répéter et Jouer la scène) vous fait jouer l'autre personne, comme en TCF Tâche 2 ou TEF Section A.",
        "« Changer de rôle » (in Apprendre, Répéter and Jouer la scène) lets you play the other person, as in TCF Task 2 or TEF Section A.",
      ),
    ],
    tips: [
      T(
        "En Jouer la scène et Simuler, l'examinateur peut vous interrompre ; « Si vous bloquez » donne des phrases pour repartir.",
        "In Jouer la scène and Simuler, the examiner may interrupt; « Si vous bloquez » gives lines to get going again.",
      ),
      T(
        "L'application ne juge pas votre prononciation par IA : elle vous aide à préparer et à pratiquer.",
        "The app doesn't judge your pronunciation with AI: it helps you prepare and practise.",
      ),
    ],
    problems: [
      {
        q: T("Le micro ne marche pas.", "The microphone doesn't work."),
        a: T(
          "Autorisez le micro pour 127.0.0.1 dans votre navigateur (icône à gauche de l'adresse), puis rechargez. La reconnaissance dépend de votre configuration vocale (Réglages › Audio et voix).",
          "Allow the microphone for 127.0.0.1 in your browser (icon left of the address), then reload. Recognition depends on your speech setup (Réglages › Audio et voix).",
        ),
      },
    ],
    related: ["daily-french", "examens"],
  },
  {
    slug: "examens",
    kind: "space",
    mark: "/exams",
    tone: "flag-1",
    href: "/exams",
    name: T("Examens", "Exams"),
    line: T("TCF et TEF Canada", "TCF and TEF Canada"),
    what: T(
      "Des entraînements TCF Canada et TEF Canada : séries courtes ou examens complets, avec vos niveaux estimés (CECR et NCLC) et chaque tentative. On y arrive depuis chaque compétence.",
      "TCF Canada and TEF Canada practice: short series or full exams, with your estimated levels (CEFR and NCLC) and every attempt. Reach it from each skill.",
    ),
    steps: [
      T(
        "« Où vous en êtes » : choisissez TCF ou TEF, et voyez votre dernier niveau par compétence ; « Voir le bilan » l'ouvre.",
        "« Où vous en êtes »: choose TCF or TEF, and see your last level per skill; « Voir le bilan » opens it.",
      ),
      T(
        "« Nouvelle série » prépare une série ou un examen complet ; « À reprendre » garde ce qui est commencé.",
        "« Nouvelle série » prepares a series or a full exam; « À reprendre » keeps what you started.",
      ),
      T(
        "Lecture et écoute se passent sur une feuille d'examen ; l'écrit utilise la page d'écriture ; l'oral prépare avec un minuteur puis se déroule comme une conversation.",
        "Reading and listening run on an exam sheet; writing uses the writing page; speaking prepares with a timer then runs as a conversation.",
      ),
      T(
        "Le bilan montre votre résultat, « Analyser mes réponses », chaque question avec son document et la preuve surlignée, et quoi faire ensuite.",
        "The report shows your result, « Analyser mes réponses », each question with its document and the evidence highlighted, and what to do next.",
      ),
    ],
    tips: [
      T(
        "Une simulation chronométrée ne peut pas être mise en pause, comme le vrai examen.",
        "A timed simulation can't be paused, like the real exam.",
      ),
    ],
    problems: [
      {
        q: T(
          "Mon niveau estimé est-il officiel ?",
          "Is my estimated level official?",
        ),
        a: T(
          "Non. FrenchPrep n'est lié ni à France Éducation International ni à la CCI Paris Île-de-France. Les niveaux sont des estimations d'entraînement, pas des résultats certifiés.",
          "No. FrenchPrep isn't linked to France Éducation International or CCI Paris Île-de-France. Levels are practice estimates, not certified results.",
        ),
      },
      {
        q: T(
          "La correction s'est arrêtée en cours.",
          "Marking stopped part-way.",
        ),
        a: T(
          "« Réessayer » corrige seulement ce qui reste.",
          "« Réessayer » marks only what is left.",
        ),
      },
    ],
    related: ["quiz", "ecriture", "oral"],
  },
  {
    slug: "reglages",
    kind: "space",
    mark: "settings",
    tone: "flag-3",
    href: "/settings",
    name: T("Réglages", "Settings"),
    line: T("Apparence, IA, voix, données", "Appearance, AI, voices, data"),
    what: T(
      "Tous les réglages, en onglets : Apparence, Apprentissage, IA et connexions, Audio et voix, Données, Guides, Expérimental et Diagnostic. Le choix FR / EN en haut traduit cette page.",
      "All settings, in tabs: Apparence, Apprentissage, IA et connexions, Audio et voix, Données, Guides, Expérimental and Diagnostic. The FR / EN choice at the top translates this page.",
    ),
    steps: [
      T(
        "Apparence : thème clair, sombre ou système, couleur d'accent, verre et voile de couleur, menu complet ou compact, place des boutons du bas.",
        "Apparence: light, dark or system theme, accent colour, glass and colour wash, full or compact menu, where the bottom buttons sit.",
      ),
      T(
        "Apprentissage : niveau par défaut, aide à l'écriture, taille du texte, réduire les animations, aides en anglais, lecture audio automatique, sources du Français libre.",
        "Apprentissage: default level, writing help, text size, reduce motion, English helps, autoplay, Français libre sources.",
      ),
      T(
        "IA et connexions : choisissez votre IA (Codex recommandé), testez-la, ou ajoutez une clé API.",
        "IA et connexions: choose your AI (Codex recommended), test it, or add an API key.",
      ),
      T(
        "Audio et voix : la voix gratuite ou premium, le moteur de synthèse, la reconnaissance vocale et le stockage audio.",
        "Audio et voix: free or premium voice, speech engine, speech recognition and audio storage.",
      ),
      T(
        "Données : télécharger ou restaurer une sauvegarde, voir ce qui est enregistré, réinitialiser une rubrique ou tout.",
        "Données: download or restore a backup, see what's stored, reset one area or everything.",
      ),
      T(
        "Diagnostic : les détails techniques quand quelque chose ne marche pas, à joindre à un rapport.",
        "Diagnostic: technical details when something fails, to add to a report.",
      ),
    ],
    tips: [
      T(
        "Le profil (rond en bas à droite) garde les réglages rapides : thème, menu, sauvegarde et « Report a problem ».",
        "The profile (round button at the bottom) holds quick settings: theme, menu, backup and « Report a problem ».",
      ),
    ],
    problems: [],
    related: ["connexion-ia", "sauvegarde", "voix-premium"],
  },

  // ─── Features ──────────────────────────────────────────────────────────────
  {
    slug: "survol-des-mots",
    kind: "feature",
    mark: "hover",
    tone: "vocabulary",
    name: T("Le survol des mots", "Word hover"),
    line: T(
      "Le sens de chaque mot, sans cliquer",
      "Every word's meaning, without clicking",
    ),
    what: T(
      "Dans les textes, gardez le pointeur sur un mot français : un aperçu montre son sens, sa nature et sa forme, lus dans la phrase où il est. Cela marche dans les lectures, les écoutes, les activités, les actualités et les leçons.",
      "In texts, rest the pointer on a French word: a preview shows its meaning, kind and form, read in the sentence it sits in. It works in readings, listening, activities, news and lessons.",
    ),
    steps: [
      T(
        "Posez le pointeur sur un mot et attendez un instant : l'aperçu s'ouvre (en environ un quart de seconde).",
        "Rest the pointer on a word for a moment: the preview opens (in about a quarter of a second).",
      ),
      T(
        "Il distingue les cas difficiles : article ou pronom, « en » et « y », temps et personne d'un verbe, expressions figées, noms propres.",
        "It tells hard cases apart: article or pronoun, « en » and « y », a verb's tense and person, fixed expressions, proper nouns.",
      ),
      T(
        "Un mot déjà enregistré le dit ; sinon l'aperçu indique « Pas encore dans votre dictionnaire ».",
        "A word you saved says so; otherwise the preview says « Pas encore dans votre dictionnaire ».",
      ),
      T(
        "Passez d'un mot à l'autre : l'aperçu suit, sans clignoter.",
        "Move from word to word: the preview follows, without blinking.",
      ),
    ],
    tips: [
      T(
        "Les mots du jour et les formes de grammaire étudiées sont teintés dans les textes.",
        "Words of the day and grammar forms you study are tinted in texts.",
      ),
      T(
        "L'aspect des aides de lecture se règle dans Réglages › Apparence › « Mots et lecture ».",
        "Reading helps' look is set in Réglages › Apparence › « Mots et lecture ».",
      ),
    ],
    problems: [
      {
        q: T(
          "Le survol ne marche pas sur une tablette.",
          "Hover doesn't work on a tablet.",
        ),
        a: T(
          "Sans souris, touchez le mot : son menu s'ouvre avec les mêmes informations.",
          "Without a mouse, touch the word: its menu opens with the same information.",
        ),
      },
    ],
    related: ["menu-du-mot", "fiche-du-mot", "selection"],
  },
  {
    slug: "menu-du-mot",
    kind: "feature",
    mark: "wordMenu",
    tone: "vocabulary",
    name: T("Le menu du mot", "The word menu"),
    line: T("Écouter, enregistrer, demander", "Hear, save, ask"),
    what: T(
      "Touchez (cliquez) un mot dans un texte pour ouvrir son menu : prononciation, sens en anglais et en français, étiquettes, et les actions sur ce mot.",
      "Touch (click) a word in a text to open its menu: pronunciation, meaning in English and French, labels, and the actions on that word.",
    ),
    steps: [
      T(
        "Touchez le mot. Le menu s'ouvre à côté, sans quitter la page.",
        "Touch the word. The menu opens beside it, without leaving the page.",
      ),
      T(
        "Écoutez la prononciation, lisez le sens et les étiquettes (niveau, nature, registre).",
        "Hear the pronunciation, read the meaning and labels (level, kind, register).",
      ),
      T(
        "Actions : « Exemples » (nouvelles phrases), « Ouvrir la fiche », « Consulter la fiche », « Vérifier le sens » dans cette phrase, et « Demander au tuteur ».",
        "Actions: « Exemples » (new sentences), « Ouvrir la fiche », « Consulter la fiche », « Vérifier le sens » in this sentence, and « Demander au tuteur ».",
      ),
      T(
        "« Enregistrer le mot » l'ajoute à votre dictionnaire ; il entre dans vos révisions.",
        "« Enregistrer le mot » adds it to your dictionary; it joins your reviews.",
      ),
    ],
    tips: [
      T(
        "Au clavier, les mots d'un texte sont accessibles avec Tab dans les pages de lecture.",
        "With the keyboard, a text's words can be reached with Tab on reading pages.",
      ),
    ],
    problems: [],
    related: ["survol-des-mots", "fiche-du-mot", "demander-au-tuteur"],
  },
  {
    slug: "selection",
    kind: "feature",
    mark: "selection",
    tone: "flag-1",
    name: T("Sélectionner plusieurs mots", "Selecting several words"),
    line: T(
      "Écouter, expliquer, traduire un passage",
      "Hear, explain, translate a passage",
    ),
    what: T(
      "Sélectionnez un groupe de mots ou une phrase entière, comme pour copier : une petite barre apparaît avec Écouter, Expliquer et Traduire.",
      "Select a group of words or a whole sentence, as you would to copy: a small bar appears with Écouter, Expliquer and Traduire.",
    ),
    steps: [
      T(
        "Faites glisser le pointeur sur les mots (ou double-cliquez puis étendez la sélection).",
        "Drag the pointer across the words (or double-click then extend the selection).",
      ),
      T(
        "La barre reste à l'écran : « Écouter » lit le passage, « Expliquer » l'explique dans son contexte, « Traduire » le traduit.",
        "The bar stays on screen: « Écouter » reads the passage, « Expliquer » explains it in context, « Traduire » translates it.",
      ),
      T(
        "Depuis l'explication, « Demander au tuteur » poursuit avec le passage joint.",
        "From the explanation, « Demander au tuteur » goes on with the passage attached.",
      ),
    ],
    tips: [
      T(
        "Dans les listes (Mes leçons, Examens, vos mots), « Sélectionner » permet de choisir plusieurs éléments pour les supprimer ou les regrouper.",
        "In lists (Mes leçons, Exams, your words), « Sélectionner » lets you pick several items to delete or group them.",
      ),
    ],
    problems: [],
    related: ["survol-des-mots", "demander-au-tuteur"],
  },
  {
    slug: "fiche-du-mot",
    kind: "feature",
    mark: "wordCard",
    tone: "vocabulary",
    name: T("La fiche du mot", "The word card"),
    line: T(
      "Tout sur un mot, au-dessus de la page",
      "All about a word, over the page",
    ),
    what: T(
      "La fiche complète d'un mot s'ouvre au-dessus de la page en cours : votre activité, vos réponses et votre position restent dessous.",
      "A word's full card opens over the current page: your activity, answers and scroll position stay underneath.",
    ),
    steps: [
      T(
        "Ouvrez-la depuis le menu du mot, le mot du jour ou vos fiches de vocabulaire.",
        "Open it from the word menu, the word of the day or your vocabulary cards.",
      ),
      T(
        "Onglets : Sens (définition, exemple en contexte, piège à éviter), Exemples (avec cinq nouvelles phrases à la demande), Relations (famille, synonymes, contraires), Grammaire ou conjugaison (un temps à la fois, à écouter) et Pratiquer (un quiz).",
        "Tabs: Sens (definition, example in context, trap to avoid), Exemples (with five new sentences on demand), Relations (family, synonyms, opposites), Grammar or conjugation (one tense at a time, to listen) and Pratiquer (a quiz).",
      ),
      T(
        "Le statut montre où en est le mot dans vos révisions.",
        "The status shows where the word stands in your reviews.",
      ),
    ],
    tips: [],
    problems: [],
    related: ["menu-du-mot", "vocabulaire"],
  },
  {
    slug: "demander-au-tuteur",
    kind: "feature",
    mark: "askTutor",
    tone: "flag-1",
    name: T("Demander au tuteur", "Ask the tutor"),
    line: T(
      "Le tuteur, avec ce que vous regardez",
      "The tutor, with what you're looking at",
    ),
    what: T(
      "Partout où vous voyez « Demander au tuteur » (menu du mot, barre de sélection, réponse fausse d'un quiz), le tuteur s'ouvre à côté de la page avec l'élément joint. Pas besoin de recopier.",
      "Wherever you see « Demander au tuteur » (word menu, selection bar, a wrong quiz answer), the tutor opens beside the page with the item attached. No copying needed.",
    ),
    steps: [
      T(
        "Touchez « Demander au tuteur » : la bulle du tuteur s'ouvre, l'élément est déjà joint.",
        "Touch « Demander au tuteur »: the tutor bubble opens with the item already attached.",
      ),
      T(
        "Posez votre question (« Pourquoi pas le subjonctif ? »). La leçon reste lisible à côté.",
        "Ask your question (« Pourquoi pas le subjonctif ? »). The lesson stays readable beside it.",
      ),
      T(
        "L'icône d'agrandissement ouvre la conversation en pleine page.",
        "The expand icon opens the conversation full page.",
      ),
    ],
    tips: [],
    problems: [],
    related: ["tuteur", "menu-du-mot", "selection"],
  },
  {
    slug: "recherche",
    kind: "feature",
    mark: "search",
    tone: "flag-3",
    name: T("La recherche universelle", "Universal search"),
    line: T("Ctrl + K, depuis n'importe où", "Ctrl + K, from anywhere"),
    what: T(
      "Une recherche qui retrouve vos mots, la grammaire, les activités, les leçons, les séries, les listes, les conversations et les actualités, et peut lancer une création. Elle est encore expérimentale.",
      "A search that finds your words, grammar, activities, lessons, series, lists, conversations and news, and can start something new. It's still experimental.",
    ),
    steps: [
      T(
        "Appuyez sur Ctrl + K (⌘ + K sur Mac) sur n'importe quelle page.",
        "Press Ctrl + K (⌘ + K on Mac) on any page.",
      ),
      T(
        "Tapez un mot, ou un préfixe : « grammaire: passé composé », « mot: prévues », « > réglages ». Une phrase comme « créer une activité sur les pronoms » propose la création.",
        "Type a word, or a prefix: « grammaire: passé composé », « mot: prévues », « > réglages ». A phrase like « créer une activité sur les pronoms » offers to create it.",
      ),
      T(
        "Les fiches de mots s'ouvrent au-dessus de la page en cours.",
        "Word cards open over the current page.",
      ),
    ],
    tips: [
      T(
        "Réglages › Expérimental l'active ou la désactive, change le raccourci, et peut afficher un bouton de recherche.",
        "Réglages › Expérimental turns it on or off, changes the shortcut, and can show a search button.",
      ),
    ],
    problems: [
      {
        q: T("Ctrl + K ne fait rien.", "Ctrl + K does nothing."),
        a: T(
          "Vérifiez qu'elle est activée dans Réglages › Expérimental, et qu'un autre outil n'utilise pas ce raccourci ; choisissez-en un autre au besoin.",
          "Check it's on in Réglages › Expérimental, and that another tool doesn't use that shortcut; pick another if needed.",
        ),
      },
    ],
    related: ["demander-au-tuteur", "fiche-du-mot"],
  },
  {
    slug: "file-des-travaux",
    kind: "feature",
    mark: "jobs",
    tone: "flag-1",
    name: T("La file des travaux", "The jobs queue"),
    line: T("Tout ce que l'IA prépare", "Everything the AI is preparing"),
    what: T(
      "Tout ce que votre IA prépare (activités, leçons, fiches, corrections, audio) passe par une seule file, visible dans la rangée de boutons en bas. Vous voyez chaque étape, le temps écoulé et le résultat.",
      "Everything your AI prepares (activities, lessons, cards, marking, audio) goes through one queue, shown in the row of buttons at the bottom. You see each step, the time taken and the result.",
    ),
    steps: [
      T(
        "Quand quelque chose se prépare, la file apparaît en bas ; touchez-la pour la déplier.",
        "When something is being prepared, the queue appears at the bottom; touch it to unfold it.",
      ),
      T(
        "Chaque travail montre ses étapes et son temps. Un travail fini est à un clic de son résultat.",
        "Each job shows its steps and time. A finished job is one click from its result.",
      ),
      T(
        "En attente : « Lancer ensuite » ou « Monter d'une place » change l'ordre. « Tout arrêter » arrête aussi la préparation en arrière-plan.",
        "Waiting: « Lancer ensuite » or « Monter d'une place » changes the order. « Tout arrêter » also stops background preparation.",
      ),
      T(
        "Un échec dit pourquoi en une phrase, avec « Réessayer » et « Report this problem ».",
        "A failure says why in one sentence, with « Réessayer » and « Report this problem ».",
      ),
    ],
    tips: [
      T(
        "Appuyer deux fois ou réessayer ne lance jamais un second appel payant.",
        "Pressing twice or retrying never starts a second paid call.",
      ),
    ],
    problems: [],
    related: ["connexion-ia", "notifications"],
  },
  {
    slug: "pendant-une-preparation",
    kind: "feature",
    mark: "preparing",
    tone: "flag-3",
    name: T("Pendant une préparation", "While something is prepared"),
    line: T(
      "Pourquoi cela prend quelques minutes",
      "Why it takes a few minutes",
    ),
    what: T(
      "Une activité n'est pas écrite d'un seul coup. Votre IA prépare un plan, rédige le texte et les questions, puis un second lecteur relit chaque question : une seule bonne réponse, un piège juste, le bon niveau. Ce qu'il signale est corrigé avant que vous ne voyiez rien. Ces vérifications prennent du temps, et c'est voulu : elles évitent les questions fausses.",
      "An activity isn't written in one go. Your AI makes a plan, writes the text and questions, then a second reader checks each question: one right answer, a fair trap, the right level. Anything it flags is fixed before you see a thing. These checks take time, on purpose: they keep wrong questions out.",
    ),
    steps: [
      T(
        "Plan : le sujet, le niveau et ce que l'activité doit entraîner.",
        "Plan: the topic, the level and what the activity should train.",
      ),
      T(
        "Rédaction : le texte, le dialogue ou la leçon, puis les questions.",
        "Writing: the text, dialogue or lesson, then the questions.",
      ),
      T(
        "Vérification : un second lecteur relit chaque question et chaque réponse ; ce qui ne va pas est réécrit.",
        "Checking: a second reader goes over each question and answer; whatever is wrong is rewritten.",
      ),
      T(
        "Audio, si besoin : chaque réplique est enregistrée avec sa voix.",
        "Audio, if needed: each line is recorded in its voice.",
      ),
      T(
        "Prêt : la cloche vous prévient, et la file en bas ouvre le résultat.",
        "Ready: the bell tells you, and the queue at the bottom opens the result.",
      ),
    ],
    tips: [
      T(
        "Temps habituels : une fiche de mot environ 30 secondes à 1 minute, un atelier moins d'une minute, une activité 1 à 3 minutes, une leçon complète du Studio de grammaire plusieurs minutes. Cela dépend de votre IA et de son affluence.",
        "Usual times: a word card about 30 seconds to 1 minute, a workshop under a minute, an activity 1 to 3 minutes, a full Grammar Studio lesson several minutes. It depends on your AI and how busy it is.",
      ),
      T(
        "Vous n'avez pas à attendre devant l'écran : continuez à étudier, la préparation se poursuit et la cloche vous prévient.",
        "You don't have to wait in front of the screen: keep studying, the preparation goes on and the bell tells you.",
      ),
      T(
        "Quand votre IA est connectée, les activités du jour se préparent à l'avance en arrière-plan : elles s'ouvrent souvent sans attendre.",
        "When your AI is connected, today's activities are prepared ahead in the background: they often open without waiting.",
      ),
    ],
    problems: [
      {
        q: T(
          "Une préparation dure bien plus que d'habitude.",
          "A preparation takes much longer than usual.",
        ),
        a: T(
          "Regardez l'étape dans la file : si elle avance, tout va bien. Si votre fournisseur limite les appels, FrenchPrep ralentit de lui-même et reprend ensuite. Si rien ne bouge depuis longtemps, voyez « Une préparation tourne sans fin » dans le Dépannage.",
          "Check the step in the queue: if it moves on, all is well. If your provider limits calls, FrenchPrep slows down by itself and picks up again later. If nothing has moved for a long time, see « A preparation spins forever » in Troubleshooting.",
        ),
      },
    ],
    related: ["file-des-travaux", "notifications", "connexion-ia"],
  },
  {
    slug: "carte-son",
    kind: "feature",
    mark: "sound",
    tone: "listening",
    name: T("Le son et le lecteur", "Sound and the player"),
    line: T("Vitesse, karaoké, retour arrière", "Speed, karaoke, skip back"),
    what: T(
      "Tout ce qui se lit à voix haute passe par la carte son en bas : ce qui joue, une barre à faire glisser, la phrase en cours, 10 secondes en arrière ou en avant, et la vitesse.",
      "Everything read aloud goes through the sound card at the bottom: what's playing, a bar to drag, the current sentence, 10 seconds back or forward, and speed.",
    ),
    steps: [
      T(
        "Lancez un audio (un mot, une phrase, un article, une écoute) : le bouton son en bas s'anime.",
        "Play any audio (a word, a sentence, an article, a listening): the sound button at the bottom comes alive.",
      ),
      T(
        "Touchez-le pour la carte son : pause, barre, 10 s en arrière ou en avant, vitesse.",
        "Touch it for the sound card: pause, bar, 10 s back or forward, speed.",
      ),
      T(
        "Dans les écoutes et leçons, le lecteur ajoute la transcription minutée et le Karaoké, qui suit les mots lus.",
        "In listening and lessons, the player adds the timed transcript and Karaoke, which follows the words read.",
      ),
    ],
    tips: [
      T(
        "La vitesse choisie est gardée partout où elle peut changer.",
        "The speed you pick is kept wherever it can be changed.",
      ),
      T(
        "Un long article ou le résumé du jour se lit comme un seul son.",
        "A long article or the day's summary plays as one sound.",
      ),
    ],
    problems: [],
    related: ["ecoute", "voix-premium"],
  },
  {
    slug: "ateliers",
    kind: "feature",
    mark: "workshop",
    tone: "grammar",
    name: T(
      "Les ateliers de grammaire et de vocabulaire",
      "Grammar and vocabulary workshops",
    ),
    line: T("Découvrir, jouer, utiliser", "Discover, play, use"),
    what: T(
      "Les activités de grammaire et de vocabulaire sont de courts ateliers (15 à 20 minutes) en trois manches : Découvrir, Jouer, puis Utiliser. Une quinzaine de jeux se relaient.",
      "Grammar and vocabulary activities are short workshops (15 to 20 minutes) in three rounds: Découvrir, Jouer, then Utiliser. About fifteen games take turns.",
    ),
    steps: [
      T(
        "Découvrir : trouvez la règle, ou voyez quels mots vous connaissez déjà. « La règle » est une fiche mémo avec « Vérifiez-vous ».",
        "Découvrir: find the rule, or see which words you already know. « La règle » is a cheat sheet with « Vérifiez-vous ».",
      ),
      T(
        "Jouer : touchez une option pour répondre, la correction vient tout de suite. Les flèches à côté de « 1 sur 6 » naviguent.",
        "Jouer: touch an option to answer, marked at once. The arrows beside « 1 sur 6 » move between questions.",
      ),
      T(
        "Utiliser : « De mémoire » (choisissez dans la banque de mots ; un mot peut revenir, certains ne servent pas), puis écrivez vos propres phrases.",
        "Utiliser: « De mémoire » (choose from the word bank; a word can come back, some aren't used), then write your own sentences.",
      ),
      T(
        "À la fin, le bilan montre les points à travailler ; « Revoir le paquet » rouvre chaque manche en lecture seule.",
        "At the end, the report shows points to work on; « Revoir le paquet » reopens each round read-only.",
      ),
    ],
    tips: [
      T(
        "Les touches chiffrées choisissent une option ; Entrée confirme quand une validation est demandée.",
        "Number keys pick an option; Enter confirms when a check is asked.",
      ),
      T(
        "Ce que vous manquez revient dans La Revanche.",
        "What you miss comes back in La Revanche.",
      ),
    ],
    problems: [],
    related: ["quiz", "revanche", "activites"],
  },
  {
    slug: "quiz",
    kind: "feature",
    mark: "quiz",
    tone: "flag-3",
    name: T(
      "Quiz, corrections et analyses",
      "Quizzes, corrections and analysis",
    ),
    line: T(
      "Répondre en touchant, comprendre ses erreurs",
      "Answer by touching, understand mistakes",
    ),
    what: T(
      "Les questions se font sans taper : choisir, ordonner, classer, associer, compléter un trou, construire une phrase. Après la correction, des outils expliquent vos erreurs.",
      "Questions need no typing: choose, order, sort, match, fill a gap, build a sentence. After marking, tools explain your mistakes.",
    ),
    steps: [
      T(
        "Répondez sur la carte ; votre réponse apparaît à côté de la bonne, avec l'explication.",
        "Answer on the card; your answer appears beside the right one, with the explanation.",
      ),
      T(
        "« Revoir le paquet » : un point par question, « Les erreurs | Tout », et des flèches sur la carte.",
        "« Revoir le paquet »: a dot per question, « Les erreurs | Tout », and arrows on the card.",
      ),
      T(
        "« Analyser mes réponses » reprend chaque question avec le passage source, et peut garder une analyse IA.",
        "« Analyser mes réponses » goes through each question with the source passage, and can keep an AI analysis.",
      ),
      T(
        "« Mes tendances » trace vos résultats sur plusieurs tentatives et dit quoi revoir.",
        "« Mes tendances » charts your results over several attempts and says what to review.",
      ),
    ],
    tips: [
      T(
        "Chaque question est vérifiée par un second lecteur avant que vous la voyiez : une question à deux bonnes réponses est réécrite.",
        "Each question is checked by a second reader before you see it: one with two right answers is rewritten.",
      ),
    ],
    problems: [
      {
        q: T(
          "Je pense qu'une correction est fausse.",
          "I think a correction is wrong.",
        ),
        a: T(
          "Cela peut arriver avec du contenu généré. Demandez au tuteur depuis la réponse, et signalez-le avec « Report a problem » si besoin.",
          "It can happen with generated content. Ask the tutor from the answer, and report it with « Report a problem » if needed.",
        ),
      },
    ],
    related: ["ateliers", "revanche", "examens"],
  },
  {
    slug: "aide-a-l-ecriture",
    kind: "feature",
    mark: "writingAid",
    tone: "writing",
    name: T("L'aide à l'écriture", "Writing help"),
    line: T(
      "Accents, suggestions, idées, plan",
      "Accents, suggestions, ideas, plan",
    ),
    what: T(
      "Les éditeurs d'écriture offrent des touches d'accents, des suggestions locales de mots, d'expressions et de grammaire, et une aide Idées, Plan, Formules et Exemple.",
      "Writing editors offer accent keys, local word, phrase and grammar suggestions, and help with Idées, Plan, Formules and Exemple.",
    ),
    steps: [
      T(
        "Touches d'accents sous le texte : à, â, ç, é, è, ê, ë, î, ï, ô, œ, ù, û, ü, ÿ.",
        "Accent keys under the text: à, â, ç, é, è, ê, ë, î, ï, ô, œ, ù, û, ü, ÿ.",
      ),
      T(
        "Les suggestions apparaissent pendant que vous tapez ; elles ne s'insèrent que si vous les acceptez. Elles suivent l'accord, le temps et la personne.",
        "Suggestions appear as you type; they're only inserted when you accept them. They follow agreement, tense and person.",
      ),
      T(
        "L'aide : Idées, Plan, Formules (avec des trous à remplir) et Exemple (« Voir un exemple »).",
        "The help: Idées, Plan, Formules (with blanks to fill) and Exemple (« Voir un exemple »).",
      ),
    ],
    tips: [
      T(
        "Réglages › Apprentissage › « Aide à l'écriture » règle les suggestions pour tous les éditeurs ; chaque éditeur peut aussi les changer.",
        "Réglages › Apprentissage › « Aide à l'écriture » sets suggestions for all editors; each editor can change them too.",
      ),
    ],
    problems: [],
    related: ["ecriture", "analyse-de-texte"],
  },
  {
    slug: "francais-libre",
    kind: "feature",
    mark: "freeFrench",
    tone: "flag-3",
    name: T("Français libre", "Français libre"),
    line: T(
      "Le français hors programme compte aussi",
      "French outside the plan counts too",
    ),
    what: T(
      "Le français que vous choisissez en dehors du programme : écouter, regarder, lire ou parler. FrenchPrep propose une idée du jour depuis vos sources, et vos minutes comptent pour la série.",
      "French you choose outside the plan: listen, watch, read or speak. FrenchPrep suggests an idea a day from your sources, and your minutes count for the streak.",
    ),
    steps: [
      T(
        "Dans Planifier, ouvrez « Français libre » : Écouter, Regarder, Lire ou Parler.",
        "In Planifier, open « Français libre »: Écouter, Regarder, Lire or Parler.",
      ),
      T(
        "Ouvrez une suggestion, ou faites votre propre activité, puis « J'ai terminé » pour compter les minutes.",
        "Open a suggestion, or do your own thing, then « J'ai terminé » to count the minutes.",
      ),
      T(
        "Réglages › Apprentissage › « Sources du Français libre » gère les podcasts, chaînes YouTube et pages utilisés.",
        "Réglages › Apprentissage › « Sources du Français libre » manages the podcasts, YouTube channels and pages used.",
      ),
    ],
    tips: [
      T(
        "Une suggestion ne revient pas avant deux semaines.",
        "A suggestion doesn't come back within two weeks.",
      ),
    ],
    problems: [],
    related: ["serie", "planifier"],
  },
  {
    slug: "defi-du-jour",
    kind: "feature",
    mark: "challenge",
    tone: "flag-1",
    name: T("Le Défi du jour", "The daily challenge"),
    line: T("Un petit jeu avec vos mots", "A small game with your words"),
    what: T(
      "Un jeu court fait de vos propres mots : points, combos jusqu'à × 3, trois vies, une question finale et des manches comme Paires, Vrai ou faux et Dans l'ordre. Il compte pour la série.",
      "A short game made of your own words: points, combos up to × 3, three lives, a boss question and rounds such as Paires, Vrai ou faux and Dans l'ordre. It counts for the streak.",
    ),
    steps: [
      T(
        "Ouvrez « Ma série » puis « Faire le défi du jour ».",
        "Open « Ma série » then « Faire le défi du jour ».",
      ),
      T(
        "Enchaînez les bonnes réponses pour monter le combo ; trois erreurs et la partie s'arrête.",
        "Chain right answers to raise the combo; three mistakes and the game ends.",
      ),
      T(
        "Les jours passés peuvent être rejoués pour s'entraîner, et leurs résultats revus.",
        "Past days can be replayed for practice, and their results reviewed.",
      ),
    ],
    tips: [],
    problems: [],
    related: ["serie"],
  },
  {
    slug: "notifications",
    kind: "feature",
    mark: "bell",
    tone: "flag-3",
    name: T(
      "Notifications et rangée du bas",
      "Notifications and the bottom row",
    ),
    line: T(
      "Cloche, messages, profil, tuteur, son",
      "Bell, messages, profile, tutor, sound",
    ),
    what: T(
      "La rangée de boutons ronds en bas de la fenêtre (une bande en haut sur téléphone) : tuteur, travaux, son, notifications, messages et profil. Elle reste utilisable au-dessus des fenêtres ouvertes.",
      "The row of round buttons at the bottom of the window (a strip at the top on a phone): tutor, jobs, sound, notifications, messages and profile. It stays usable above open windows.",
    ),
    steps: [
      T(
        "La cloche : ce qui est prêt ou a échoué, le programme du jour, les rappels de série, le récapitulatif de la semaine, les étapes franchies et les nouvelles versions.",
        "The bell: what's ready or failed, today's plan, streak reminders, the weekly recap, milestones and new versions.",
      ),
      T(
        "Messages : une place réservée, à venir.",
        "Messages: a place kept for later.",
      ),
      T(
        "Profil : votre nom et photo, thème, menu, sauvegarde et « Report a problem ».",
        "Profile: your name and picture, theme, menu, backup and « Report a problem ».",
      ),
    ],
    tips: [
      T(
        "Réglages › Apparence › « Boutons en bas » place la rangée à gauche, au centre ou à droite.",
        "Réglages › Apparence › « Boutons en bas » puts the row left, centre or right.",
      ),
    ],
    problems: [],
    related: ["file-des-travaux", "carte-son", "reglages"],
  },
  {
    slug: "connexion-ia",
    kind: "feature",
    mark: "ai",
    tone: "flag-1",
    name: T("Connecter votre IA", "Connecting your AI"),
    line: T("Codex sur Luna, recommandé", "Codex on Luna, recommended"),
    what: T(
      "FrenchPrep n'inclut aucun compte IA : il utilise le vôtre. Le plus simple et le plus efficace est votre compte ChatGPT via l'outil Codex, sur le modèle Luna. Gemini CLI ou une clé API marchent aussi.",
      "FrenchPrep includes no AI account: it uses yours. The simplest and most efficient is your ChatGPT account through the Codex tool, on the Luna model. Gemini CLI or an API key work too.",
    ),
    steps: [
      T(
        "Installez Codex : dans un terminal, npm install -g @openai/codex.",
        "Install Codex: in a terminal, npm install -g @openai/codex.",
      ),
      T(
        "Connectez-vous une fois : codex login (une page s'ouvre dans votre navigateur).",
        "Sign in once: codex login (a page opens in your browser).",
      ),
      T(
        "Réglages › IA et connexions : choisissez Codex, puis « Tester la connexion ». Luna est le modèle par défaut.",
        "Réglages › IA et connexions: choose Codex, then « Tester la connexion ». Luna is the default model.",
      ),
      T(
        "Autre choix : une clé API (Gemini, Anthropic, OpenAI, OpenRouter), payée à l'usage chez le fournisseur.",
        "Other choice: an API key (Gemini, Anthropic, OpenAI, OpenRouter), paid per use to the provider.",
      ),
    ],
    tips: [
      T(
        "Un agent comme Codex ou Claude Code peut tout installer pour vous : voir INSTALL-WITH-AN-AGENT.md sur GitHub.",
        "An agent like Codex or Claude Code can set it all up for you: see INSTALL-WITH-AN-AGENT.md on GitHub.",
      ),
      T(
        "FrenchPrep ne passe jamais tout seul à un fournisseur payant.",
        "FrenchPrep never switches to a paid provider by itself.",
      ),
    ],
    problems: [
      {
        q: T("« Codex introuvable ».", "« Codex not found »."),
        a: T(
          "Voir « Codex ou Claude ne répond pas » dans Dépannage.",
          "See « Codex or Claude doesn't answer » in Troubleshooting.",
        ),
      },
    ],
    related: ["file-des-travaux", "tuteur", "reglages"],
  },
  {
    slug: "voix-premium",
    kind: "feature",
    mark: "premiumVoice",
    tone: "listening",
    name: T("Voix gratuite et voix premium", "Free and premium voices"),
    line: T(
      "Edge gratuit, ElevenLabs avec votre clé",
      "Free Edge, ElevenLabs with your key",
    ),
    what: T(
      "La voix gratuite (voix Microsoft Edge) lit tout sans compte. La voix premium (ElevenLabs) est plus expressive, mais payante : elle demande votre propre clé ElevenLabs, et rien n'est dépensé sans votre accord.",
      "The free voice (Microsoft Edge voices) reads everything without an account. The premium voice (ElevenLabs) is more expressive but paid: it needs your own ElevenLabs key, and nothing is spent without your consent.",
    ),
    steps: [
      T(
        "Réglages › Audio et voix › « Voix proposée en premier » : gratuite ou premium.",
        "Réglages › Audio et voix › « Voix proposée en premier »: free or premium.",
      ),
      T(
        "Pour la premium, ajoutez votre clé ElevenLabs dans Réglages › IA et connexions. Votre solde de crédits s'affiche.",
        "For premium, add your ElevenLabs key in Réglages › IA et connexions. Your credit balance shows.",
      ),
      T(
        "Avant chaque enregistrement premium, le coût en crédits s'affiche en toutes lettres ; vous confirmez ce montant exact.",
        "Before each premium recording, the credit cost is shown in full; you confirm that exact amount.",
      ),
      T(
        "Un bloc terminé est gardé et n'est jamais payé deux fois ; une reprise dit d'abord ce qu'elle coûterait.",
        "A finished block is kept and never paid twice; a resume first says what it would cost.",
      ),
    ],
    tips: [
      T(
        "« Atelier de comparaison des voix » (Audio et voix) fait écouter les voix côte à côte avant de choisir.",
        "« Atelier de comparaison des voix » (Audio et voix) lets you hear voices side by side before choosing.",
      ),
      T(
        "Un même personnage garde sa voix d'une activité à l'autre ; une voix choisie par vous gagne toujours.",
        "The same character keeps its voice across activities; a voice you pick always wins.",
      ),
    ],
    problems: [],
    related: ["carte-son", "ecoute"],
  },
  {
    slug: "sauvegarde",
    kind: "feature",
    mark: "backup",
    tone: "flag-3",
    name: T("Sauvegarder et restaurer", "Backing up and restoring"),
    line: T(
      "Un fichier à garder où vous voulez",
      "One file to keep wherever you like",
    ),
    what: T(
      "Une sauvegarde portable réunit tout votre apprentissage et vos plans dans un fichier .frenchprep, sans les clés API. Les mises à jour font aussi une copie de la base avant de la changer.",
      "A portable backup puts all your learning and plans in one .frenchprep file, without API keys. Updates also copy the database before changing it.",
    ),
    steps: [
      T(
        "Réglages › Données › « Télécharger la sauvegarde » (ou Profil › Sauvegarde).",
        "Réglages › Données › « Télécharger la sauvegarde » (or Profile › Sauvegarde).",
      ),
      T(
        "Gardez le fichier ailleurs : clé USB, cloud, autre disque.",
        "Keep the file elsewhere: USB stick, cloud, another drive.",
      ),
      T(
        "Pour revenir en arrière ou changer d'ordinateur : « Restaurer une sauvegarde », puis choisissez le fichier. Une confirmation est demandée.",
        "To go back or move to another computer: « Restaurer une sauvegarde », then choose the file. You're asked to confirm.",
      ),
    ],
    tips: [
      T(
        "Vos clés API ne sont jamais dans la sauvegarde : ajoutez-les de nouveau après une restauration sur un autre ordinateur.",
        "Your API keys are never in the backup: add them again after restoring on another computer.",
      ),
      T(
        "« Réinitialiser par rubrique » efface une seule partie (par exemple Examens) ; « Tout réinitialiser » garde les connexions IA.",
        "« Réinitialiser par rubrique » erases one part (for example Exams); « Tout réinitialiser » keeps AI connections.",
      ),
    ],
    problems: [],
    related: ["reglages"],
  },
];

export const guideBySlug = (slug: string) =>
  guides.find((g) => g.slug === slug);

/** The guide for a route, for the « ? » in the top bar: its own screen, or the closest prefix. */
export function guideForPath(path: string): Guide | undefined {
  if (path.startsWith("/aide")) return undefined;
  let best: Guide | undefined;
  let bestLength = -1;
  for (const guide of guides) {
    for (const route of [guide.href, ...(guide.paths ?? [])]) {
      if (!route) continue;
      const hit =
        route === "/"
          ? path === "/"
          : path === route ||
            path.startsWith(`${route}/`) ||
            path.startsWith(`${route}?`);
      if (hit && route.length > bestLength) {
        best = guide;
        bestLength = route.length;
      }
    }
  }
  return best;
}
