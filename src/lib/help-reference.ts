// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Aide's reference: questions by topic, troubleshooting (symptom → what to do), the glossary
 * and the keyboard shortcuts. Each answer is short and points to the place in the app.
 */
import type { Text } from "./help-guides";

const T = (fr: string, en: string): Text => ({ fr, en });

export type Question = { id: string; q: Text; a: Text };
export type Topic = { id: string; name: Text; questions: Question[] };

export const topics: Topic[] = [
  {
    id: "start",
    name: T("Démarrer", "Getting started"),
    questions: [
      {
        id: "what",
        q: T("Qu'est-ce que FrenchPace ?", "What is FrenchPace?"),
        a: T(
          "Une application pour apprendre le français du A1 au C2, qui tourne sur votre ordinateur et s'ouvre dans votre navigateur. Elle réunit un programme d'étude, des activités dans les quatre compétences, un dictionnaire personnel, un tuteur et des entraînements TCF et TEF Canada.",
          "An app to learn French from A1 to C2 that runs on your computer and opens in your browser. It brings together a study plan, activities in all four skills, a personal dictionary, a tutor and TCF and TEF Canada practice.",
        ),
      },
      {
        id: "first-day",
        q: T("Par où commencer ?", "Where do I start?"),
        a: T(
          "Trois étapes : connectez votre IA (Réglages › IA et connexions), créez votre programme dans Planifier, puis faites les activités du jour depuis le Tableau de bord. La visite guidée montre chaque espace en une minute.",
          "Three steps: connect your AI (Réglages › IA et connexions), create your plan in Planifier, then do today's activities from the Dashboard. The guided tour shows each space in a minute.",
        ),
      },
      {
        id: "level",
        q: T("Je ne connais pas mon niveau.", "I don't know my level."),
        a: T(
          "Choisissez le niveau où vous comprenez la plupart des phrases simples (souvent A2 ou B1), puis ajustez : chaque activité peut changer de niveau, et Réglages › Apprentissage règle le niveau par défaut. Un examen d'entraînement dans Examens donne aussi une estimation.",
          "Pick the level where you understand most simple sentences (often A2 or B1), then adjust: each activity can change its level, and Réglages › Apprentissage sets the default. A practice exam in Exams also gives an estimate.",
        ),
      },
      {
        id: "time",
        q: T("Combien de temps par jour ?", "How much time per day?"),
        a: T(
          "Vous le choisissez en créant votre programme. Même 20 minutes de français par jour font compter la journée pour votre série.",
          "You choose it when creating your plan. Even 20 minutes of French a day counts the day for your streak.",
        ),
      },
      {
        id: "language",
        q: T("L'application est-elle en anglais ?", "Is the app in English?"),
        a: T(
          "L'application parle français, pour vous immerger. L'accueil, la visite, l'Aide et Réglages existent en anglais (choix FR / EN), et le tuteur répond à vos questions en anglais.",
          "The app speaks French, to immerse you. The welcome, the tour, Aide and Settings exist in English (FR / EN switch), and the tutor answers questions asked in English.",
        ),
      },
      {
        id: "phone",
        q: T(
          "Puis-je l'utiliser sur mon téléphone ?",
          "Can I use it on my phone?",
        ),
        a: T(
          "FrenchPace tourne sur un ordinateur. Les écrans s'adaptent aux petites largeurs, mais l'application ne s'ouvre que sur l'ordinateur où elle est installée, pour protéger vos données.",
          "FrenchPace runs on a computer. Screens adapt to narrow widths, but the app only opens on the computer it's installed on, to protect your data.",
        ),
      },
      {
        id: "menu-compact",
        q: T(
          "Comment changer de thème ou de menu ?",
          "How do I change the theme or the menu?",
        ),
        a: T(
          "Le rond Profil en bas garde les réglages rapides : thème clair, sombre ou système, et menu complet ou compact. Tout le reste est dans Réglages › Apparence.",
          "The Profil circle at the bottom keeps the quick settings: light, dark or system theme, and full or compact menu. Everything else is in Réglages › Apparence.",
        ),
      },
      {
        id: "tour-again",
        q: T(
          "Comment revoir la visite guidée ?",
          "How do I see the guided tour again?",
        ),
        a: T(
          "Aide › « Commencer la visite ». Le « ? » en haut de chaque écran ouvre aussi son guide.",
          "Aide › « Commencer la visite ». The « ? » at the top of each screen also opens its guide.",
        ),
      },
    ],
  },
  {
    id: "ai",
    name: T("IA et coûts", "AI and costs"),
    questions: [
      {
        id: "cost",
        q: T("Est-ce que je dois payer ?", "Do I have to pay?"),
        a: T(
          "Non, FrenchPace est gratuit. Vous utilisez votre propre IA : un abonnement ChatGPT avec Codex suffit. Les clés API et ElevenLabs sont facultatives, et payées par vous à leur fournisseur.",
          "No, FrenchPace is free. You use your own AI: a ChatGPT subscription with Codex is enough. API keys and ElevenLabs are optional, and you pay their provider.",
        ),
      },
      {
        id: "why-ai",
        q: T("Pourquoi faut-il une IA ?", "Why is an AI needed?"),
        a: T(
          "Elle prépare vos activités, leçons, fiches de mots et corrections, à votre niveau et sur vos sujets. FrenchPace ne fournit aucun compte : vous gardez le contrôle de votre IA et de ce qu'elle coûte.",
          "It prepares your activities, lessons, word cards and marking, at your level and on your topics. FrenchPace provides no account: you stay in control of your AI and what it costs.",
        ),
      },
      {
        id: "which-ai",
        q: T("Quelle IA choisir ?", "Which AI should I choose?"),
        a: T(
          "Le plus simple et le plus efficace : votre compte ChatGPT via l'outil Codex, sur le modèle Luna. Le Gemini CLI marche aussi. Une clé API (Gemini, Anthropic, OpenAI, OpenRouter) est payée à l'usage.",
          "The simplest and most efficient: your ChatGPT account through the Codex tool, on the Luna model. The Gemini CLI works too. An API key (Gemini, Anthropic, OpenAI, OpenRouter) is paid per use.",
        ),
      },
      {
        id: "offline",
        q: T("Qu'est-ce qui marche sans IA ?", "What works without AI?"),
        a: T(
          "Vos mots, vos leçons enregistrées, les révisions, le dictionnaire, le mot du jour, les actualités et vos progrès. Créer du nouveau, corriger un écrit et le tuteur demandent une IA.",
          "Your words, saved lessons, reviews, the dictionary, the word of the day, the news and your progress. Creating new things, marking writing and the tutor need an AI.",
        ),
      },
      {
        id: "quota",
        q: T(
          "J'ai atteint la limite de mon compte IA.",
          "I hit my AI account's limit.",
        ),
        a: T(
          "Les limites viennent de votre fournisseur, pas de FrenchPace. Attendez la remise à zéro indiquée par votre fournisseur, ou choisissez une autre connexion dans Réglages › IA et connexions. Les travaux en attente reprendront avec « Réessayer ».",
          "Limits come from your provider, not FrenchPace. Wait for your provider's reset, or pick another connection in Réglages › IA et connexions. Waiting jobs resume with « Réessayer ».",
        ),
      },
      {
        id: "elevenlabs-cost",
        q: T(
          "La voix premium peut-elle dépenser sans moi ?",
          "Can the premium voice spend without me?",
        ),
        a: T(
          "Non. Chaque enregistrement premium montre son coût en crédits et attend que vous confirmiez ce montant exact. Il n'y a pas de nouvelle tentative payante automatique, et un bloc terminé n'est jamais payé deux fois.",
          "No. Each premium recording shows its credit cost and waits for you to confirm that exact amount. There are no automatic paid retries, and a finished block is never paid twice.",
        ),
      },
      {
        id: "generated-errors",
        q: T(
          "Le contenu généré peut-il contenir des erreurs ?",
          "Can generated content have mistakes?",
        ),
        a: T(
          "Oui, rarement. Chaque question est vérifiée par un second lecteur, et les contenus factuels gardent leurs sources. Si quelque chose vous semble faux, demandez au tuteur et signalez-le.",
          "Yes, rarely. Each question is checked by a second reader, and factual content keeps its sources. If something seems wrong, ask the tutor and report it.",
        ),
      },
    ],
  },
  {
    id: "wait",
    name: T("Temps de préparation", "Preparation time"),
    questions: [
      {
        id: "why-long",
        q: T(
          "Pourquoi une préparation prend-elle plusieurs minutes ?",
          "Why does a preparation take several minutes?",
        ),
        a: T(
          "Parce qu'elle est vérifiée. Votre IA fait un plan, rédige, puis un second lecteur relit chaque question et chaque réponse ; ce qui ne va pas est réécrit avant que vous ne le voyiez. Une activité passe ainsi par plusieurs étapes, chacune un vrai travail de l'IA.",
          "Because it is checked. Your AI makes a plan, writes, then a second reader goes over each question and answer; whatever is wrong is rewritten before you see it. So an activity goes through several steps, each real work for the AI.",
        ),
      },
      {
        id: "how-long",
        q: T(
          "Combien de temps faut-il attendre ?",
          "How long do I have to wait?",
        ),
        a: T(
          "Le plus souvent : une fiche de mot 30 secondes à 1 minute, un atelier moins d'une minute, une correction d'écrit moins d'une minute, une activité 1 à 3 minutes, une leçon complète du Studio de grammaire plusieurs minutes. Cela dépend de votre IA et de son affluence du moment.",
          "Most often: a word card 30 seconds to 1 minute, a workshop under a minute, writing marked in under a minute, an activity 1 to 3 minutes, a full Grammar Studio lesson several minutes. It depends on your AI and how busy it is at the time.",
        ),
      },
      {
        id: "what-checked",
        q: T("Qu'est-ce qui est vérifié ?", "What gets checked?"),
        a: T(
          "Que chaque question a une seule bonne réponse, que les pièges sont justes, que la réponse se trouve bien dans le texte ou l'audio, et que le niveau correspond au vôtre. Les contenus factuels gardent leurs sources.",
          "That each question has exactly one right answer, that the traps are fair, that the answer really is in the text or audio, and that the level matches yours. Factual content keeps its sources.",
        ),
      },
      {
        id: "keep-studying",
        q: T(
          "Puis-je faire autre chose pendant ce temps ?",
          "Can I do something else meanwhile?",
        ),
        a: T(
          "Oui. Changez de page ou continuez une autre activité : la préparation continue, la file en bas montre où elle en est, et la cloche vous prévient quand elle est prête.",
          "Yes. Change page or carry on with another activity: the preparation goes on, the queue at the bottom shows where it is, and the bell tells you when it's ready.",
        ),
      },
      {
        id: "close-app",
        q: T(
          "Puis-je fermer le navigateur ou FrenchPace ?",
          "Can I close the browser or FrenchPace?",
        ),
        a: T(
          "Fermer l'onglet ne l'arrête pas : la préparation tourne dans FrenchPace. Quitter FrenchPace l'interrompt ; au prochain lancement, « Réessayer » reprend sans refaire ce qui était fini.",
          "Closing the tab doesn't stop it: the preparation runs inside FrenchPace. Quitting FrenchPace interrupts it; next time, « Réessayer » resumes without redoing what was finished.",
        ),
      },
      {
        id: "cost-more",
        q: T(
          "Une longue attente coûte-t-elle plus cher ?",
          "Does a long wait cost more?",
        ),
        a: T(
          "Non. Le temps d'attente ne compte pas. Avec un abonnement (Codex), vous restez dans votre forfait ; avec une clé API, seuls les appels faits comptent, et appuyer deux fois ou réessayer ne lance jamais un second appel payant.",
          "No. Waiting time doesn't count. With a subscription (Codex) you stay within your plan; with an API key only the calls made count, and pressing twice or retrying never starts a second paid call.",
        ),
      },
      {
        id: "faster",
        q: T("Comment attendre moins ?", "How can I wait less?"),
        a: T(
          "Gardez votre IA connectée : les activités du jour se préparent alors à l'avance et s'ouvrent souvent sans attendre. Lancez une création avant d'en avoir besoin, et utilisez « Lancer ensuite » dans la file pour passer ce qui presse en premier.",
          "Keep your AI connected: today's activities are then prepared ahead and often open without waiting. Start a creation before you need it, and use « Lancer ensuite » in the queue to put what's urgent first.",
        ),
      },
      {
        id: "retry-faster",
        q: T(
          "Pourquoi « Réessayer » va-t-il plus vite ?",
          "Why is « Réessayer » faster?",
        ),
        a: T(
          "Les étapes déjà réussies sont gardées : seule la partie qui a échoué est refaite.",
          "Steps that already worked are kept: only the part that failed is redone.",
        ),
      },
      {
        id: "slowdown",
        q: T(
          "Pourquoi tout ralentit-il parfois ?",
          "Why does everything sometimes slow down?",
        ),
        a: T(
          "Si votre fournisseur d'IA signale une limite, FrenchPace envoie moins d'appels à la fois pendant un moment, puis remonte peu à peu. Cela évite d'épuiser votre compte et les échecs en série.",
          "If your AI provider signals a limit, FrenchPace sends fewer calls at once for a while, then builds back up. This avoids draining your account and a run of failures.",
        ),
      },
    ],
  },
  {
    id: "study",
    name: T("Programme et activités", "Plan and activities"),
    questions: [
      {
        id: "missed",
        q: T("J'ai manqué une journée", "I missed a day"),
        a: T(
          "Rien n'est perdu : vos jours prévus ne bougent pas, et les activités manquées attendent dans « À rattraper ». Un Bouclier peut protéger votre série. Après une longue pause, « Reprendre en douceur » propose une journée allégée.",
          "Nothing is lost: your planned days stay put, and missed activities wait in « À rattraper ». A Shield can protect your streak. After a long break, « Reprendre en douceur » offers a lighter day.",
        ),
      },
      {
        id: "change-plan",
        q: T("Comment changer mon programme ?", "How do I change my plan?"),
        a: T(
          "Planifier › « Recalculer mon parcours » : changez l'objectif, la date ou le temps par jour. Les heures déjà validées restent comptées et l'ancien programme reste dans « Vos programmes ».",
          "Planifier › « Recalculer mon parcours »: change the goal, date or daily time. Hours already validated stay counted and the old plan stays in « Vos programmes ».",
        ),
      },
      {
        id: "outside-plan",
        q: T(
          "Puis-je faire une activité hors programme ?",
          "Can I do an activity outside the plan?",
        ),
        a: T(
          "Oui. « Créer » sur le Tableau de bord, « Créer une activité » dans Activités & révision, ou le bouton de création de chaque compétence. Ces activités sont indépendantes du programme.",
          "Yes. « Créer » on the Dashboard, « Créer une activité » in Activities & review, or each skill's create button. These activities are independent of the plan.",
        ),
      },
      {
        id: "redo",
        q: T("Puis-je refaire une activité ?", "Can I redo an activity?"),
        a: T(
          "Oui : rouvrez-la depuis Activités & révision ou Mes leçons. Une nouvelle version change les questions ; le signet garde celle que vous aimez.",
          "Yes: reopen it from Activities & review or Mes leçons. A new version changes the questions; the bookmark keeps the one you like.",
        ),
      },
      {
        id: "typing",
        q: T(
          "Pourquoi ne puis-je pas taper mes réponses ?",
          "Why can't I type my answers?",
        ),
        a: T(
          "Les questions se font en touchant (choisir, ordonner, associer, compléter), comme dans les examens. Vous écrivez librement dans les activités d'écriture et vos propres phrases.",
          "Questions are answered by touching (choose, order, match, fill in), as in the exams. You write freely in writing activities and your own sentences.",
        ),
      },
      {
        id: "streak",
        q: T("Comment marche la série ?", "How does the streak work?"),
        a: T(
          "Un jour compte quand l'objectif du jour est atteint, ou après 20 minutes de français (Français libre compris), ou le Défi du jour. Les jours de repos ne la cassent pas, et les Boucliers protègent un jour manqué.",
          "A day counts when the daily goal is met, after 20 minutes of French (Français libre included), or the daily challenge. Rest days don't break it, and Shields protect a missed day.",
        ),
      },
      {
        id: "minutes",
        q: T("Comment le temps est-il compté ?", "How is time counted?"),
        a: T(
          "Les minutes des activités cochées et validées comptent pour votre parcours. Les pauses ne comptent pas.",
          "Minutes of ticked and validated activities count toward your path. Breaks don't count.",
        ),
      },
      {
        id: "revanche",
        q: T("À quoi sert La Revanche ?", "What is La Revanche for?"),
        a: T(
          "Vos erreurs de quiz reviennent, trois par jour, jusqu'à être battues trois jours différents. « Chercher dans mes anciens quiz » y ajoute vos erreurs passées.",
          "Your quiz mistakes come back, three a day, until beaten on three different days. « Chercher dans mes anciens quiz » adds your past mistakes.",
        ),
      },
      {
        id: "shields",
        q: T("Comment marchent les Boucliers ?", "How do Shields work?"),
        a: T(
          "5 sont offerts chaque mois, plus un gagné tous les 7 jours de série (2 au plus). Touchez un jour manqué pour le protéger, ou un jour à venir pour le réserver ; « Protéger automatiquement » le fait pour vous.",
          "5 are given each month, plus one earned every 7 days of streak (2 at most). Touch a missed day to protect it, or a coming day to book it; « Protéger automatiquement » does it for you.",
        ),
      },
      {
        id: "tutor-english",
        q: T(
          "Puis-je parler au tuteur en anglais ?",
          "Can I talk to the tutor in English?",
        ),
        a: T(
          "Oui. Il répond avec la version française d'abord, dans sa propre case, prête à écouter. Rapide, Normal ou Détaillé règle la longueur de ses réponses.",
          "Yes. It answers with the French version first, in its own box, ready to listen to. Rapide, Normal or Détaillé sets how long its answers are.",
        ),
      },
      {
        id: "pronunciation",
        q: T(
          "L'application note-t-elle ma prononciation ?",
          "Does the app grade my pronunciation?",
        ),
        a: T(
          "Non. L'oral vous aide à préparer et à pratiquer (apprendre, répéter, jouer la scène, simuler l'épreuve), sans juger votre prononciation par IA.",
          "No. Speaking helps you prepare and practise (learn, repeat, play the scene, simulate the test), without AI judging your pronunciation.",
        ),
      },
    ],
  },
  {
    id: "words",
    name: T("Mots et révision", "Words and review"),
    questions: [
      {
        id: "save-word",
        q: T("Comment enregistrer un mot ?", "How do I save a word?"),
        a: T(
          "Touchez-le dans n'importe quel texte, puis « Enregistrer le mot » dans son menu. Ou cherchez-le dans Vocabulaire. Il entre ensuite dans vos révisions.",
          "Touch it in any text, then « Enregistrer le mot » in its menu. Or search for it in Vocabulary. It then joins your reviews.",
        ),
      },
      {
        id: "review-when",
        q: T("Quand un mot revient-il ?", "When does a word come back?"),
        a: T(
          "Selon un calendrier espacé : « À revoir » le fait revenir une dizaine de minutes plus tard, puis un jour, six jours et des intervalles de plus en plus longs. Un mot retrouvé de mémoire revient plus tard qu'un mot reconnu avec de l'aide.",
          "On a spaced schedule: « À revoir » brings it back about ten minutes later, then one day, six days and longer and longer gaps. A word recalled from memory comes back later than one recognised with help.",
        ),
      },
      {
        id: "too-many",
        q: T("J'ai trop de mots à revoir.", "I have too many words to review."),
        a: T(
          "Révisez un peu chaque jour : choisissez une source (une série, les plus anciens) dans Révision. Le nombre baisse vite avec des séances courtes et régulières.",
          "Review a little each day: choose one source (a series, the oldest) in Révision. The number drops fast with short regular sessions.",
        ),
      },
      {
        id: "anki",
        q: T("Puis-je exporter vers Anki ?", "Can I export to Anki?"),
        a: T(
          "Oui, en CSV UTF-8 (français, anglais, contexte, notes, étiquettes) avec « Exporter ma collection » dans Vocabulaire. L'export APKG n'existe pas.",
          "Yes, as UTF-8 CSV (French, English, context, notes, tags) with « Exporter ma collection » in Vocabulary. APKG export isn't available.",
        ),
      },
      {
        id: "tinted",
        q: T(
          "Pourquoi certains mots sont-ils colorés dans les textes ?",
          "Why are some words coloured in texts?",
        ),
        a: T(
          "Les mots du jour et les formes de grammaire que vous étudiez sont teintés, pour les repérer. Réglez leur style dans Réglages › Apparence › « Mots et lecture ».",
          "Words of the day and grammar forms you're studying are tinted so you spot them. Set their look in Réglages › Apparence › « Mots et lecture ».",
        ),
      },
      {
        id: "misspelled",
        q: T(
          "Je ne sais pas écrire le mot que je cherche.",
          "I don't know how to spell the word I'm looking for.",
        ),
        a: T(
          "Cherchez-le quand même dans Vocabulaire : une forme conjuguée ou une orthographe approximative marche aussi.",
          "Search for it in Vocabulary anyway: a conjugated form or an approximate spelling works too.",
        ),
      },
      {
        id: "series",
        q: T(
          "Comment apprendre les mots d'un thème ?",
          "How do I learn the words of a topic?",
        ),
        a: T(
          "Vocabulaire › « Créer une série » : choisissez le thème, la situation et le nombre de mots ; gardez ceux que vous voulez. « Répertoire fréquent » parcourt aussi les 5 000 mots les plus courants.",
          "Vocabulary › « Créer une série »: pick the topic, situation and number of words; keep the ones you want. « Répertoire fréquent » also walks through the 5,000 most common words.",
        ),
      },
    ],
  },
  {
    id: "audio",
    name: T("Audio et voix", "Audio and voices"),
    questions: [
      {
        id: "voices-free",
        q: T("Les voix sont-elles gratuites ?", "Are the voices free?"),
        a: T(
          "Oui, la voix par défaut (voix Microsoft Edge) est gratuite et ne demande aucun compte ; elle passe par Internet. Les moteurs locaux (Kokoro, Piper…) sont facultatifs. Seule la voix premium ElevenLabs est payante, avec votre clé.",
          "Yes, the default voice (Microsoft Edge voices) is free and needs no account; it goes through the internet. Local engines (Kokoro, Piper…) are optional. Only the ElevenLabs premium voice is paid, with your key.",
        ),
      },
      {
        id: "voice-owner",
        q: T("À qui appartiennent les voix ?", "Who owns the voices?"),
        a: T(
          "Pas à FrenchPace. Chaque voix, modèle et service appartient à son auteur et garde sa propre licence et ses conditions (voir « Licences des autres »).",
          "Not FrenchPace. Each voice, model and service belongs to its maker and keeps its own licence and terms (see « Licences des autres »).",
        ),
      },
      {
        id: "youtube",
        q: T(
          "Comment étudier une vidéo YouTube ?",
          "How do I study a YouTube video?",
        ),
        a: T(
          "Collez son lien dans une nouvelle leçon (Mes leçons ou Compréhension orale). Il faut yt-dlp et FFmpeg installés, une vidéo de moins de 30 minutes, et de préférence des sous-titres français.",
          "Paste its link into a new lesson (Mes leçons or Listening). It needs yt-dlp and FFmpeg installed, a video under 30 minutes, and ideally French captions.",
        ),
      },
      {
        id: "upload",
        q: T(
          "Puis-je importer mes propres fichiers audio ?",
          "Can I import my own audio files?",
        ),
        a: T(
          "Oui : MP3, WAV ou M4A jusqu'à 25 Mo, depuis Compréhension orale › « Un fichier audio ». Collez le texte s'il existe ; sinon une transcription peut être demandée.",
          "Yes: MP3, WAV or M4A up to 25 MB, from Listening › « Un fichier audio ». Paste the text if you have it; otherwise a transcript can be requested.",
        ),
      },
      {
        id: "speed",
        q: T("Comment ralentir l'audio ?", "How do I slow the audio down?"),
        a: T(
          "Touchez le bouton son en bas pour la carte son : vitesse, 10 secondes en arrière ou en avant. Dans les écoutes, le lecteur ajoute la transcription minutée et le Karaoké.",
          "Touch the sound button at the bottom for the sound card: speed, 10 seconds back or forward. In listening, the player adds the timed transcript and Karaoke.",
        ),
      },
      {
        id: "replay-free",
        q: T(
          "Réécouter une écoute la refait-elle ?",
          "Does replaying a listening make it again?",
        ),
        a: T(
          "Non. Les enregistrements préparés sont gardés : rouvrir une écoute ne la refait pas et ne coûte rien.",
          "No. Prepared recordings are kept: reopening a listening doesn't remake it and costs nothing.",
        ),
      },
    ],
  },
  {
    id: "exams",
    name: T("Examens", "Exams"),
    questions: [
      {
        id: "official",
        q: T("Les résultats sont-ils officiels ?", "Are the results official?"),
        a: T(
          "Non. FrenchPace est indépendant de France Éducation International (TCF) et de la CCI Paris Île-de-France (TEF). Les niveaux CECR et NCLC sont des estimations d'entraînement, pas des résultats certifiés ni un avis d'immigration.",
          "No. FrenchPace is independent of France Éducation International (TCF) and CCI Paris Île-de-France (TEF). CEFR and NCLC levels are practice estimates, not certified results or immigration advice.",
        ),
      },
      {
        id: "tcf-tef",
        q: T("TCF ou TEF : lequel choisir ?", "TCF or TEF: which one?"),
        a: T(
          "Les deux sont acceptés pour beaucoup de démarches canadiennes ; vérifiez celui que demande votre démarche. FrenchPace entraîne les deux, avec leurs tâches et leurs barèmes.",
          "Both are accepted for many Canadian procedures; check which one yours asks for. FrenchPace trains both, with their tasks and scales.",
        ),
      },
      {
        id: "pause",
        q: T("Puis-je mettre un examen en pause ?", "Can I pause an exam?"),
        a: T(
          "Une simulation chronométrée, non, comme le vrai examen. Une pratique accompagnée, oui : elle reste dans « À reprendre », et le temps est gardé avec la tentative.",
          "A timed simulation, no, like the real exam. Guided practice, yes: it stays in « À reprendre », and the time is kept with the attempt.",
        ),
      },
      {
        id: "off-topic",
        q: T(
          "Pourquoi mon texte bien écrit a-t-il une note basse ?",
          "Why did my well-written text get a low mark?",
        ),
        a: T(
          "S'il ne traite pas la consigne, il est noté bas, comme à l'examen. « Mon évaluation » montre la note par critère et votre copie corrigée.",
          "If it doesn't answer the task, it's marked low, as in the exam. « Mon évaluation » shows the mark per criterion and your corrected copy.",
        ),
      },
      {
        id: "evidence",
        q: T(
          "Comment comprendre mes erreurs d'examen ?",
          "How do I understand my exam mistakes?",
        ),
        a: T(
          "Le bilan montre chaque question avec son document et la preuve surlignée, plus « Analyser mes réponses » et quoi travailler ensuite.",
          "The results show each question with its document and the evidence highlighted, plus « Analyser mes réponses » and what to work on next.",
        ),
      },
    ],
  },
  {
    id: "data",
    name: T("Données et vie privée", "Data and privacy"),
    questions: [
      {
        id: "data",
        q: T("Où sont mes données ?", "Where is my data?"),
        a: T(
          "Sur votre ordinateur, nulle part ailleurs : dans le dossier de données de FrenchPace (l'icône de la zone de notification › « Open data folder »). Seul ce que vous demandez à une IA ou à un service vocal lui est envoyé.",
          "On your computer, nowhere else: in FrenchPace's data folder (the notification-area icon › « Open data folder »). Only what you ask an AI or a voice service is sent to it.",
        ),
      },
      {
        id: "what-leaves",
        q: T(
          "Qu'est-ce qui quitte mon ordinateur ?",
          "What leaves my computer?",
        ),
        a: T(
          "Ce que vous envoyez à votre IA pour une création ou une correction, le texte lu par une voix en ligne, le chargement des actualités, la vérification des mises à jour une fois par jour (que vous pouvez couper), et un rapport de problème seulement si vous l'envoyez. Le détail est dans PRIVACY.md.",
          "What you send your AI to create or mark something, text read by an online voice, loading the news, the once-a-day update check (which you can turn off), and a problem report only if you submit it. Details are in PRIVACY.md.",
        ),
      },
      {
        id: "backup",
        q: T("Comment sauvegarder ?", "How do I back up?"),
        a: T(
          "Réglages › Données › « Télécharger la sauvegarde » : un fichier .frenchpace à garder où vous voulez. Chaque mise à jour fait aussi une copie avant de changer quoi que ce soit.",
          "Réglages › Données › « Télécharger la sauvegarde »: a .frenchpace file to keep wherever you like. Each update also makes a copy before changing anything.",
        ),
      },
      {
        id: "move-pc",
        q: T(
          "Comment passer à un autre ordinateur ?",
          "How do I move to another computer?",
        ),
        a: T(
          "Téléchargez une sauvegarde, installez FrenchPace sur le nouvel ordinateur, puis « Restaurer une sauvegarde ». Ajoutez de nouveau vos clés API : elles ne sont pas dans la sauvegarde.",
          "Download a backup, install FrenchPace on the new computer, then « Restaurer une sauvegarde ». Add your API keys again: they aren't in the backup.",
        ),
      },
      {
        id: "keys-safe",
        q: T("Mes clés API sont-elles protégées ?", "Are my API keys safe?"),
        a: T(
          "Elles restent sur votre ordinateur, ne sont jamais renvoyées au navigateur, ni mises dans les sauvegardes ou les rapports de problème.",
          "They stay on your computer, are never sent back to the browser, and never go into backups or problem reports.",
        ),
      },
      {
        id: "delete",
        q: T("Comment tout effacer ?", "How do I erase everything?"),
        a: T(
          "Réglages › Données › « Tout réinitialiser » (les connexions IA restent). Pour tout retirer de l'ordinateur, désinstallez FrenchPace puis supprimez son dossier de données.",
          "Réglages › Données › « Tout réinitialiser » (AI connections stay). To remove everything from the computer, uninstall FrenchPace then delete its data folder.",
        ),
      },
    ],
  },
  {
    id: "updates",
    name: T("Installation et mises à jour", "Install and updates"),
    questions: [
      {
        id: "update",
        q: T("Comment mettre à jour ?", "How do I update?"),
        a: T(
          "FrenchPace vérifie une fois par jour s'il existe une nouvelle version (la cloche vous prévient). Lancez le nouvel installateur, ou la même commande d'installation : vos données sont gardées et la base est copiée d'abord.",
          "FrenchPace checks once a day for a new version (the bell tells you). Run the new installer, or the same install command again: your data is kept and the database is copied first.",
        ),
      },
      {
        id: "smartscreen",
        q: T(
          "Windows dit que l'application n'est pas reconnue.",
          "Windows says the app isn't recognised.",
        ),
        a: T(
          "L'installateur est gratuit et pas encore signé, alors SmartScreen prévient. Ce n'est pas un virus détecté. Téléchargez uniquement depuis la page Releases du projet, puis « Informations complémentaires » › « Exécuter quand même ».",
          "The installer is free and not signed yet, so SmartScreen warns. No virus was found. Download only from the project's Releases page, then « More info » › « Run anyway ».",
        ),
      },
      {
        id: "official-build",
        q: T(
          "Comment savoir si ma copie est officielle ?",
          "How do I know my copy is official?",
        ),
        a: T(
          "En bas de chaque page, « officielle » apparaît seulement pour les versions publiées sur la page GitHub du projet. Une copie construite depuis le code ou modifiée affiche « non officielle ».",
          "At the bottom of each page, « officielle » shows only for versions published on the project's GitHub page. A copy built from source or changed shows « non officielle ».",
        ),
      },
      {
        id: "start-again",
        q: T(
          "Comment relancer FrenchPace ?",
          "How do I start FrenchPace again?",
        ),
        a: T(
          "Avec le raccourci FrenchPace du menu Démarrer ou du bureau. Pour l'arrêter, clic droit sur son icône près de l'horloge › Quit.",
          "With the FrenchPace shortcut in the Start menu or on the desktop. To stop it, right-click its icon by the clock › Quit.",
        ),
      },
    ],
  },
  {
    id: "licence",
    name: T("Licence et projet", "Licence and project"),
    questions: [
      {
        id: "commercial",
        q: T(
          "Puis-je l'utiliser dans mon école ou mon entreprise ?",
          "Can I use it in my school or company?",
        ),
        a: T(
          "Pour étudier, enseigner ou dans une école, une bibliothèque ou une association, oui, sans but commercial. Le vendre, en faire un service payant ou l'utiliser pour gagner de l'argent demande l'accord écrit d'urbanvcode.",
          "For study, teaching, or in a school, library or charity, yes, without commercial aim. Selling it, making it a paid service or using it to make money needs urbanvcode's written permission.",
        ),
      },
      {
        id: "contribute",
        q: T("Comment aider le projet ?", "How can I help the project?"),
        a: T(
          "Signalez les problèmes avec « Report a problem », proposez des idées avec « Suggest an idea », ou contribuez au code (voir CONTRIBUTING.md).",
          "Report problems with « Report a problem », suggest ideas with « Suggest an idea », or contribute code (see CONTRIBUTING.md).",
        ),
      },
      {
        id: "suggest-idea",
        q: T(
          "Comment proposer une fonction ou une amélioration ?",
          "How do I suggest a feature or an improvement?",
        ),
        a: T(
          "Dans Profil ou en haut de l'Aide, « Suggest an idea » ouvre un formulaire GitHub avec la version déjà remplie. Décrivez une idée par formulaire et ce qu'elle vous aiderait à faire. Un 👍 sur une idée déjà proposée compte aussi.",
          "In Profil or at the top of Aide, « Suggest an idea » opens a GitHub form with the version already filled in. Describe one idea per form and what it would help you do. A 👍 on an idea already posted counts too.",
        ),
      },
      {
        id: "demo-pack",
        q: T(
          "Que sont les contenus marqués « Démo » et « Voix premium » ?",
          "What are the items marked « Démo » and « Voix premium »?",
        ),
        a: T(
          "Le pack de démo : 18 activités prêtes (A2, B1 et B2), trois leçons de grammaire, une leçon de lecture, une série TCF et une scène Daily French, pour essayer l'app sans IA. « Voix premium » signale un audio enregistré avec des voix ElevenLabs ; l'écouter ne coûte rien. Réglages › Données retire ou ajoute le pack.",
          "The demo pack: 18 ready activities (A2, B1 and B2), three grammar lessons, a reading lesson, a TCF series and a Daily French scene, to try the app with no AI. « Voix premium » marks audio recorded with ElevenLabs voices; playing it costs nothing. Réglages › Données removes or adds the pack.",
        ),
      },
    ],
  },
];

export type Fix = { id: string; symptom: Text; steps: Text[] };

export const troubleshooting: Fix[] = [
  {
    id: "generation-failed",
    symptom: T("Une génération a échoué", "A generation failed"),
    steps: [
      T(
        "Ouvrez la file des travaux en bas : la raison est écrite en une phrase.",
        "Open the jobs queue at the bottom: the reason is written in one sentence.",
      ),
      T(
        "Touchez « Réessayer » : le travail déjà fait est gardé, seul le reste est refait.",
        "Touch « Réessayer »: work already done is kept, only the rest is redone.",
      ),
      T(
        "Si l'IA est en cause, testez-la : Réglages › IA et connexions › « Tester la connexion ».",
        "If the AI is the cause, test it: Réglages › IA et connexions › « Tester la connexion ».",
      ),
      T(
        "Si cela recommence, « Report this problem » sur le travail prépare un rapport avec les détails.",
        "If it happens again, « Report this problem » on the job prepares a report with the details.",
      ),
    ],
  },
  {
    id: "very-long",
    symptom: T(
      "Une préparation est très longue",
      "A preparation takes very long",
    ),
    steps: [
      T(
        "C'est souvent normal : chaque activité est rédigée puis relue question par question. Comptez 1 à 3 minutes pour une activité, plusieurs pour une leçon complète.",
        "It's often normal: each activity is written then checked question by question. Allow 1 to 3 minutes for an activity, several for a full lesson.",
      ),
      T(
        "Dans la file en bas, regardez l'étape : si elle change, la préparation avance.",
        "In the queue at the bottom, check the step: if it changes, the preparation is moving.",
      ),
      T(
        "Quand plusieurs travaux attendent, « Lancer ensuite » fait passer le vôtre en premier.",
        "When several jobs are waiting, « Lancer ensuite » puts yours first.",
      ),
      T(
        "Si l'étape ne bouge plus depuis plus de 10 minutes, voyez « Une préparation tourne sans fin ».",
        "If the step hasn't moved for more than 10 minutes, see « A preparation spins forever ».",
      ),
    ],
  },
  {
    id: "stuck",
    symptom: T(
      "Une préparation tourne sans fin",
      "A preparation spins forever",
    ),
    steps: [
      T(
        "Regardez l'étape et le temps dans la file des travaux : certaines analyses prennent quelques minutes.",
        "Check the step and time in the jobs queue: some analyses take a few minutes.",
      ),
      T(
        "Après un redémarrage, un travail interrompu propose « Réessayer » tout de suite.",
        "After a restart, an interrupted job offers « Réessayer » at once.",
      ),
      T(
        "Toujours bloqué : « Tout arrêter » dans la file, puis relancez le travail.",
        "Still stuck: « Tout arrêter » in the queue, then start the job again.",
      ),
    ],
  },
  {
    id: "signin",
    symptom: T(
      "Codex ou Claude ne répond pas",
      "Codex or Claude doesn't answer",
    ),
    steps: [
      T(
        "Dans un terminal, vérifiez que l'outil est installé : codex --version.",
        "In a terminal, check the tool is installed: codex --version.",
      ),
      T(
        "Reconnectez-vous : codex login. Votre abonnement doit être actif.",
        "Sign in again: codex login. Your subscription must be active.",
      ),
      T(
        "Quittez FrenchPace (icône près de l'horloge › Quit) et relancez-le, puis « Tester la connexion ».",
        "Quit FrenchPace (icon by the clock › Quit) and start it again, then « Tester la connexion ».",
      ),
      T(
        "Si FrenchPace ne trouve pas Codex, la variable CODEX_CLI_PATH peut indiquer son chemin complet.",
        "If FrenchPace can't find Codex, the CODEX_CLI_PATH variable can give its full path.",
      ),
    ],
  },
  {
    id: "no-sound",
    symptom: T("Pas de son", "No sound"),
    steps: [
      T(
        "Vérifiez le volume de l'ordinateur et de l'onglet du navigateur (onglet en sourdine ?).",
        "Check the computer's volume and the browser tab (is the tab muted?).",
      ),
      T(
        "La voix gratuite passe par Internet : vérifiez votre connexion.",
        "The free voice goes through the internet: check your connection.",
      ),
      T(
        "Réglages › Audio et voix : essayez un autre moteur, ou « Atelier de comparaison des voix » pour tester.",
        "Réglages › Audio et voix: try another engine, or « Atelier de comparaison des voix » to test.",
      ),
      T(
        "Le navigateur peut bloquer la lecture automatique : touchez le bouton lecture une fois.",
        "The browser may block autoplay: touch the play button once.",
      ),
    ],
  },
  {
    id: "mic",
    symptom: T("Le micro n'est pas entendu", "The microphone isn't heard"),
    steps: [
      T(
        "Autorisez le micro pour 127.0.0.1 : icône à gauche de l'adresse du navigateur.",
        "Allow the microphone for 127.0.0.1: icon left of the browser's address.",
      ),
      T(
        "Vérifiez dans Windows › Paramètres › Confidentialité › Microphone que le navigateur y a accès.",
        "Check in Windows › Settings › Privacy › Microphone that the browser has access.",
      ),
      T("Rechargez la page.", "Reload the page."),
    ],
  },
  {
    id: "wont-start",
    symptom: T("FrenchPace ne s'ouvre pas", "FrenchPace won't open"),
    steps: [
      T(
        "Attendez une minute après le premier lancement ou une mise à jour : la base se prépare.",
        "Wait a minute after the first start or an update: the database is being prepared.",
      ),
      T(
        "Si l'icône FrenchPace est près de l'horloge, clic droit › Open FrenchPace.",
        "If the FrenchPace icon is by the clock, right-click › Open FrenchPace.",
      ),
      T(
        "Sinon, regardez le journal : dossier de données › logs › server.log, et joignez-le à un rapport sur GitHub (sans vos clés).",
        "Otherwise, check the log: data folder › logs › server.log, and attach it to a GitHub report (without your keys).",
      ),
    ],
  },
  {
    id: "update-failed",
    symptom: T("Une mise à jour a échoué", "An update failed"),
    steps: [
      T(
        "Vos données ne sont pas perdues : la base est copiée avant chaque mise à jour et remise en place en cas d'échec.",
        "Your data isn't lost: the database is copied before each update and put back on failure.",
      ),
      T(
        "Quittez FrenchPace, puis relancez l'installateur ou la commande d'installation.",
        "Quit FrenchPace, then run the installer or install command again.",
      ),
      T(
        "Si cela recommence, signalez-le avec le journal logs › server.log.",
        "If it happens again, report it with the log logs › server.log.",
      ),
    ],
  },
  {
    id: "news",
    symptom: T("Les actualités ne se chargent pas", "The news doesn't load"),
    steps: [
      T(
        "Vérifiez votre connexion Internet.",
        "Check your internet connection.",
      ),
      T(
        "Rechargez la page plus tard : les sources peuvent être momentanément indisponibles.",
        "Reload later: the sources may be briefly unavailable.",
      ),
    ],
  },
  {
    id: "youtube",
    symptom: T(
      "Une vidéo YouTube ne s'importe pas",
      "A YouTube video won't import",
    ),
    steps: [
      T(
        "Installez yt-dlp et FFmpeg (Réglages › Guides montre comment).",
        "Install yt-dlp and FFmpeg (Réglages › Guides shows how).",
      ),
      T(
        "Une seule vidéo, moins de 30 minutes, sans restriction d'âge ou de pays.",
        "A single video, under 30 minutes, with no age or country restriction.",
      ),
      T(
        "Sinon, collez le texte ou importez l'audio.",
        "Otherwise paste the text or upload the audio.",
      ),
    ],
  },
  {
    id: "slow",
    symptom: T("L'application est lente", "The app is slow"),
    steps: [
      T(
        "Les préparations de l'IA prennent du temps, mais les écrans eux-mêmes doivent répondre vite.",
        "AI preparations take time, but the screens themselves should respond quickly.",
      ),
      T(
        "Réglages › Apparence : baissez le verre ou désactivez « Verre et voile de couleur » sur un ordinateur ancien ; Réglages › Apprentissage : « Réduire les animations ».",
        "Réglages › Apparence: lower the glass or turn off « Verre et voile de couleur » on an older computer; Réglages › Apprentissage: « Réduire les animations ».",
      ),
      T(
        "Fermez les autres onglets lourds, puis relancez FrenchPace.",
        "Close other heavy tabs, then restart FrenchPace.",
      ),
    ],
  },
  {
    id: "lost-progress",
    symptom: T("Mes progrès ont disparu", "My progress disappeared"),
    steps: [
      T(
        "Vérifiez que vous ouvrez la même copie de FrenchPace (installée ou portable) : chacune a son propre dossier de données.",
        "Check you open the same FrenchPace copy (installed or portable): each has its own data folder.",
      ),
      T(
        "Restaurez votre dernière sauvegarde : Réglages › Données › « Restaurer une sauvegarde ».",
        "Restore your latest backup: Réglages › Données › « Restaurer une sauvegarde ».",
      ),
    ],
  },
];

export type Term = { term: string; def: Text };

export const glossary: Term[] = [
  {
    term: "CECR (A1 → C2)",
    def: T(
      "Le Cadre européen commun de référence : six niveaux, de A1 (débutant) à C2 (maîtrise).",
      "The Common European Framework of Reference: six levels, from A1 (beginner) to C2 (mastery).",
    ),
  },
  {
    term: "NCLC",
    def: T(
      "Niveaux de compétence linguistique canadiens, de 1 à 12, utilisés pour l'immigration au Canada. Les examens les estiment à partir de votre score.",
      "Canadian Language Benchmarks levels, 1 to 12, used for Canadian immigration. Exams estimate them from your score.",
    ),
  },
  {
    term: "TCF Canada",
    def: T(
      "Test de connaissance du français, par France Éducation International : compréhension orale et écrite, expression écrite (3 tâches) et orale.",
      "Test de connaissance du français, by France Éducation International: listening, reading, writing (3 tasks) and speaking.",
    ),
  },
  {
    term: "TEF Canada",
    def: T(
      "Test d'évaluation de français, par la CCI Paris Île-de-France : expression écrite en sections A et B, expression orale en sections A et B.",
      "Test d'évaluation de français, by CCI Paris Île-de-France: writing in sections A and B, speaking in sections A and B.",
    ),
  },
  {
    term: "Parcours / programme",
    def: T(
      "Votre plan d'étude dans Planifier, d'un niveau à un autre, avec un volume d'heures.",
      "Your study plan in Planifier, from one level to another, with a number of hours.",
    ),
  },
  {
    term: "Validée",
    def: T(
      "Une activité terminée et cochée : ses minutes comptent pour votre parcours.",
      "A finished, ticked activity: its minutes count toward your path.",
    ),
  },
  {
    term: "À rattraper",
    def: T(
      "Les activités manquées, qui attendent jusqu'à la fin de leur semaine.",
      "Missed activities, waiting until the end of their week.",
    ),
  },
  {
    term: "Série",
    def: T(
      "Selon le contexte : votre suite de jours d'étude (Ma série), ou une série de mots sur un thème (Vocabulaire), ou une série de questions d'examen.",
      "Depending on context: your run of study days (Ma série), a word series on a theme (Vocabulary), or a set of exam questions.",
    ),
  },
  {
    term: "Bouclier",
    def: T(
      "Protège un jour manqué de votre série, ou réserve un jour à l'avance.",
      "Protects a missed day of your streak, or books a day ahead.",
    ),
  },
  {
    term: "Défi du jour",
    def: T(
      "Un petit jeu avec vos mots, qui compte pour la série.",
      "A small game with your words, which counts for the streak.",
    ),
  },
  {
    term: "Français libre",
    def: T(
      "Le français fait hors programme (écouter, regarder, lire, parler), compté pour la série.",
      "French done outside the plan (listen, watch, read, speak), counted for the streak.",
    ),
  },
  {
    term: "Atelier",
    def: T(
      "Une activité de grammaire ou de vocabulaire en trois manches : Découvrir, Jouer, Utiliser.",
      "A grammar or vocabulary activity in three rounds: Découvrir, Jouer, Utiliser.",
    ),
  },
  {
    term: "La Revanche",
    def: T(
      "L'espace où vos erreurs reviennent jusqu'à être battues trois jours différents.",
      "The space where your mistakes come back until beaten on three different days.",
    ),
  },
  {
    term: "Fiche",
    def: T(
      "La carte complète d'un mot : sens, exemples, relations, grammaire et pratique.",
      "A word's full card: meaning, examples, relations, grammar and practice.",
    ),
  },
  {
    term: "Révision espacée (SM-2)",
    def: T(
      "Un mot revient juste avant d'être oublié, à des intervalles de plus en plus longs.",
      "A word comes back just before you'd forget it, at longer and longer gaps.",
    ),
  },
  {
    term: "Bilan",
    def: T(
      "Le résultat détaillé d'un examen ou d'un atelier, avec quoi travailler ensuite.",
      "The detailed result of an exam or workshop, with what to work on next.",
    ),
  },
  {
    term: "Codex, Luna",
    def: T(
      "Codex est l'outil en ligne de commande d'OpenAI qui utilise votre compte ChatGPT ; Luna est le modèle recommandé, utilisé par défaut.",
      "Codex is OpenAI's command-line tool that uses your ChatGPT account; Luna is the recommended model, used by default.",
    ),
  },
  {
    term: "Clé API",
    def: T(
      "Un code secret d'un fournisseur d'IA ou de voix, payé à l'usage. Facultatif dans FrenchPace.",
      "A secret code from an AI or voice provider, paid per use. Optional in FrenchPace.",
    ),
  },
  {
    term: "Crédits",
    def: T(
      "L'unité de paiement de la voix premium ElevenLabs, sur votre propre compte.",
      "The payment unit of the ElevenLabs premium voice, on your own account.",
    ),
  },
  {
    term: "Travail (file)",
    def: T(
      "Une tâche que l'IA prépare : activité, fiche, correction, audio. Visible dans la file en bas.",
      "A task the AI prepares: activity, card, marking, audio. Shown in the queue at the bottom.",
    ),
  },
  {
    term: "Officielle / non officielle",
    def: T(
      "Dans le pied de page : une version publiée par le projet, ou une copie construite ou modifiée.",
      "In the footer: a version published by the project, or a copy built or changed.",
    ),
  },
];

export type Shortcut = { keys: string; what: Text };

export const shortcuts: Shortcut[] = [
  {
    keys: "Ctrl / ⌘ + K",
    what: T(
      "Ouvrir la recherche universelle (si elle est activée dans Réglages › Expérimental).",
      "Open universal search (when it's on in Réglages › Expérimental).",
    ),
  },
  {
    keys: "Échap",
    what: T(
      "Fermer une fenêtre, un menu, la fiche d'un mot ou la visite guidée.",
      "Close a window, a menu, a word card or the guided tour.",
    ),
  },
  {
    keys: "1, 2, 3, 4",
    what: T(
      "Dans un atelier, choisir l'option de ce numéro.",
      "In a workshop, pick the option with that number.",
    ),
  },
  {
    keys: "Entrée",
    what: T(
      "Confirmer un choix quand une validation est demandée ; ouvrir le menu d'un mot sélectionné au clavier.",
      "Confirm a choice when a check is asked; open the menu of a word reached with the keyboard.",
    ),
  },
  {
    keys: "← →",
    what: T(
      "Passer à l'étape précédente ou suivante : visite guidée, leçons de grammaire, onglets.",
      "Go to the previous or next step: guided tour, grammar lessons, tabs.",
    ),
  },
  {
    keys: "Tab / Maj + Tab",
    what: T(
      "Aller d'un bouton ou d'un mot à l'autre ; le contour de focus montre où vous êtes.",
      "Move from one button or word to the next; the focus ring shows where you are.",
    ),
  },
  {
    keys: "/",
    what: T(
      "Dans Mes leçons, aller directement à la recherche.",
      "In Mes leçons, jump straight to the search box.",
    ),
  },
  {
    keys: "Espace",
    what: T(
      "Activer le bouton ou le mot qui a le focus.",
      "Press the focused button or word.",
    ),
  },
];
