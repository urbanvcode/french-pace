# Changelog

Published changes, grouped around what they make possible. Expand the development-history link for individual dated fixes and refinements.

## 1.7.20+6 — 2026-12-01 · Development

- README: the Planifier, streak, Activités, activity-creation and vocabulary-activity screenshots retaken after the new Planner toolbar, streak badge, Activités/Planifier shortcuts and matching rows; the Planifier image description names the new toolbar.

## 1.7.20+5 — 2026-12-01 · Development

- Activités & révision: the « Activités du jour / Révision » switch ends with a door to the Planner, a divider then a round calendar mark inside the same glass capsule; the second Planner button in the activity list's bar is gone.
- Planifier: the top row is one toolbar capsule: « Aujourd'hui », « Semaine » and « Mois » with their icons, a divider, « Liste » and « À rattraper » with its count in a round badge, then a door to Activités with the menu's icon.
- Planifier: the chosen view stands out from the toolbar in light and dark; on a phone the views show as icons only, so all of them fit without scrolling.
- Planifier: the streak is rebuilt to fit the row: the same height, surface, edge and shadow as the toolbar, the flame centred in a round mark, the count and « jours d'affilée » on one line, a divider, then the week's circles (smaller on a phone).
- Activité, « Série de vocabulaire »: redesigned so it reads without hovering: a soft panel in the vocabulary colour, the add and fold buttons in one capsule, each series as a tile with an arrow to open it, and the one in use marked « En cours ».
- Activité, « Pistes pour vous aider »: each hint's text is now centred on its number.
- Associations (« Les indices » / « Les mots »): a matched word glides onto its clue's row, so each pair reads across one line; the two columns share row heights, and a word taken apart goes back among the free ones.
- Le récit: every word of the day is marked in the story, a reflexive verb whole (« se former ») and a verb in its regular forms (« postuler » as « postulé »), not only the nouns.

## 1.7.20+4 — 2026-12-01 · Development

- README: every screenshot retaken from the 2.0 app (glass over the colour wash, compact menu), with alt text and wording describing what each screen now shows.
- README: new screenshots of the daily welcome, « Français libre » and the streak, the AI tutor, a Daily French scene, the TCF exam player and an exam report.
- README: the feature tour is now the full 2.0 film (2 min 39 s, electro swing with gypsy-jazz guitar), re-encoded under GitHub's 100 MB limit, with a new poster; the tour paragraph and `docs/media/README.md` describe its scenes and music.

## 1.7.20+2 — 2026-12-01 · Development

- Word hover no longer freezes for several seconds while a word card added with « Ajouter » is being prepared: reading your words no longer waits for the card to be saved (the study database now uses SQLite’s WAL mode).

## 1.7.20+1 — 2026-12-01 · Development

- Security: Next.js updated from 16.4.3 to 16.4.6, which ends the vulnerability warning shown when FrenchPrep starts.

## 1.7.19+3 — 2026-11-30 · Development

- Streak: a day counts when « Objectif du jour » is met or 20 minutes of any French are done, Français libre included; rest days never break it, and a joker earned every 7 days (2 at most) saves a missed day.
- Planifier: the streak is a badge with the flame mascot (asleep until today counts, then lit in the flag's reds, growing at 7, 30 and 100 days), the count and the week as small flames, and jokers held.
- Planifier, « Aujourd'hui »: « Français libre », French you choose outside the programme: Écouter, Regarder, Lire or Parler, options from your sources with the day's AI pick and why it fits, and « J'ai terminé » with the minutes (they count for the streak, not the programme).
- Réglages › Apprentissage: « Sources du Français libre » to switch off, remove or add a podcast feed, a YouTube channel or any page.
- The day's first screen opens with a welcome: greeting, streak, today, yesterday and an expression; a joker, a milestone (confetti), Sunday's week, or after a break « Reprendre en douceur » (today at half, missed work moved forward).
- Bell: the streak at risk in the evening, streak milestones, the week's recap on Sunday and Monday, and milestones such as 100 words saved, 10 h of listening or a first exam simulation.
- Planifier, « Vos compétences »: after a recalculation, the practice validated in earlier programmes stays counted for each competence (and in the total ring), so nothing looks reset to 0.
- « Série assurée ! »: the moment today starts to count, wherever it happened (an activity ticked in the Planifier, Activités or the home, or Français libre), the flame cheers in the middle of the screen over a big streak number that turns to today's, with confetti. Unticking below the rule takes the day back.
- Français libre: only French items are suggested (a learners' channel can also post about other languages), « Actualiser les suggestions » reads your sources again, and each « J'ai terminé » of the day is listed with « Retirer ce moment » to undo it.
- The flame's sleeping « z » are drawn, and it moves only on arrival, then rests; a streak number always settles on its new value, even when the page's animations are paused.
- The Planifier's streak badge and Français libre follow the same answer as « Série assurée ! », so they never show 0 while the day is celebrated, including after coming back from another screen.

## 1.7.19+2 — 2026-11-30 · Development

- Planifier: « Recalculer mon parcours » replaces Régénérer and « Adapter mon plan » in the header. It opens the programme wizard with your current answers filled in and starts a fresh programme from today with new activities; the old programme moves to « Vos programmes », where « Reprendre » switches back to it.
- Recalculer, step 1: « Où vous en êtes » shows the practice validated, the weeks with nothing validated, and your real rhythm over the last four weeks.
- Recalculer: the hours you already validated count toward the new volume by default (for example 240 h − 53 h 50 → 186 h), with a switch to plan the full volume instead. Credit carries over if you recalculate again.
- Recalculer, step 3: a before/after table compares the end date, time per study day, study days per week and the volume left, with each changed value marked.
- Programme wizard, routine step: your real time per study day over the last four weeks sits under the time choices, with a warning and « Commencer à … » when the chosen time is far above it.
- Programme wizard: « Une séance de rattrapage par semaine ». The week's last study day is half as long and shows « Rattrapage de la semaine » with that week's missed activities.
- Programme wizard: « Les jours manqués font glisser le parcours ». When you open the Planifier, work missed before this week moves forward from today in order (before today, without a catch-up slot), and the end date moves with it instead of piling up in « À rattraper ».
- Programme wizard: a third mode, « Sans date de fin », plans four weeks and adds two more whenever less than a week of sessions is left. « Arrêter la pratique continue » turns it off.
- Planifier: once a programme reaches its goal (its volume validated or its last session past), « Et maintenant ? » offers « Prolonger » (2, 4 or 8 more weeks in the same programme), « Niveau suivant » (the next level with your settings) and « Pratique continue ».
- Planifier: the path card shows the minutes validated across all your programmes, and « Vos programmes » marks a programme « Recalculé depuis … » or « Suite de … ».
- Choice cards everywhere: an option's icon sits in a soft circle of the screen's colour on the left, the round tick on the right, both centred on the title.
- Programme wizard, routine step: « Options du parcours » puts each option on its own row of one panel, with a short French line and a « ? » that explains it in English.
- Planifier: a « ? » beside « Pratique validée », « Parcours restant », « Semaine sélectionnée », « Dernière séance prévue », « À rattraper », « Où vous en êtes », the real rhythm, the before/after table and « Et maintenant ? » explains each in English on hover or focus.
- Dialogs share one scroll lock, so the page scrolls again when two dialogs close together (for example « Vos programmes » with « Régénérer » inside it).
- Programme wizard: the preparation bar no longer jumps back to 0 while a programme is being written, and step 3 asks the AI for its roadmap once per set of answers instead of after every batch.
- Programme wizard, preparation: a line shows how long the current batch has been running and about how many minutes are left, and a soft stretch on the bar grows while the AI writes, so a slow batch never looks stuck.
- Programme wizard, preparation: « Arrêter » stops at once and leaves your current programme unchanged; « Reprendre la préparation » continues from the days already prepared, even after a page reload, as long as the answers are the same.

## 1.7.19+1 — 2026-11-30 · Development

- New programme, side panel « Votre parcours en direct »: the levels are a ladder with your stretch lit, the study week is seven dots, time per day and the share planned are two rings, and the end date has its own tile. Each part glides or re-marks itself when a choice changes.
- New programme, step 3 « Vérifier mon programme »: the roadmap summary folds to two lines with « Lire la suite », the phases are a numbered stepper with their weeks and a line that draws itself, and the sample session opens with one bar split by competence and a small legend above the activity list.

## 1.7.18+38 — 2026-11-23 · Development

- Choice quiz sound controls stay above answer rows so they receive clicks, and keep their tinted icon visible on hover in light and dark themes.

## 1.7.18+37 — 2026-11-13 · Development

- The large-type word card sample (`/design/word-card/v3`) now does what the current card does, through the same routes: status, difficulty and the star are saved, a clicked word opens in the card with « Retour à … », and the footer has « Actualiser la fiche » and « Réviser ».
- Sample card, lists: a round button beside the star opens « Mes listes », to tick a list, create one, rename or delete it.
- Sample card, Exemples: « Nouvelles phrases » asks the AI for five more sentences, each with what to remember.
- Sample card, Relations: words open their card, the family's cards and « Compléter la famille » sit under Famille, and the themes are listed.
- Sample card, Conjugaison: a row of moods, then every tense of the chosen mood, with previous and next, listening to a tense or a single form, and the lexicon's other forms. Grammaire shows a noun's, adjective's, adverb's or connector's forms.
- Sample card, Pratiquer: the word's quiz and « Générer un nouveau quiz IA », the sentence workshop with its correction, and the interactive formats.

## 1.7.18+36 — 2026-11-13 · Development

- A sample of the word card in a large-type style, at `/design/word-card/v3` (development only): the word leads in very large type, its level, status, difficulty and favourite sit on one quiet row, and the five tabs are set big with the part that matters in the vocabulary colour. It opens any saved word, read only: nothing is saved or changed.
- In the sample's conjugation, a tense whose « tu » form the lexicon stores together with « je » now shows all six persons.

## 1.7.18+35 — 2026-11-13 · Development

- A finished quiz, and the reading and listening exam players, no longer sit in a second glass card around their own panels (no card in a card).
- The listening activity no longer draws its colour wash twice.
- Selecting a long passage, or one that starts below the screen, keeps the Écouter / Expliquer / Traduire bar on screen.
- « Mes leçons » rows no longer share the bottom row's marker, so the bottom row is found again by anything that looks for it.

## 1.7.18+34 — 2026-11-12 · Development

## 14.2a `globals.css` cleanup (changelog bullets, 12 Nov)

Nothing a learner sees changes; these are for the development entry.

- The global stylesheet is about a quarter of its old size (37,918 to 9,250 lines): 5,732 rules for screens and pieces that no longer exist are gone.
- Every colour the old screens still use now comes from the design system instead of being written into the stylesheet, with exactly the same values, so the app looks the same.
- The Planifier's and the grammar quiz's dialogs take their softer background blur from the shared materials, as before.
- The design check is now at zero in every category; the colours inside generated exam pictures are the one approved exception.

## 1.7.18+33 — 2026-11-12 · Development

- A Studio lesson's exercises are rethought: the open series sits on one glass bar with the usual pill buttons, and « Nouvelle série » is three numbered steps in one card: every exercise type as a tile with its icon, what it asks and a preview (all shown, none hidden), the number of questions, then an optional situation from chips or your own words, and a recap beside the white « Générer la série ».

## 1.7.18+32 — 2026-11-12 · Development

- A Studio lesson's « À vous » step: « Ouvrir les exercices » is now the white main button in a tinted note, the writing sits on a soft grammar card with its icon in a round mark, and the points to check are small white cards.

## 1.7.18+31 — 2026-11-12 · Development

- A Studio lesson's « Usage réel » step shows each use on a soft grammar card, side by side where there is room, with its icon in a round mark; the takeaway sits in a tinted note.

## 1.7.18+30 — 2026-11-12 · Development

- A Studio lesson's « Pièges » step puts each trap on a soft grammar card with a round number: the wrong form in a quiet clay well, the right one in a white well beside it, and why as a tinted note.

## 1.7.18+29 — 2026-11-12 · Development

- A Studio lesson's « Comparaison » step sits on one soft grammar card, a row per sentence with tinted dividers, and what each sentence expresses reads in full ink.

## 1.7.18+28 — 2026-11-12 · Development

- The « Repères » step is rethought as one card to scan: each clue on a tinted pill with its kind, an arrow, then what it tells you and its example.

## 1.7.18+27 — 2026-11-12 · Development

- A Studio lesson's « Repères » step joins the new family: each signal on its own soft grammar card, reading from its kind and name to why it helps and then its example, side by side where there is room; the caution sits in a tinted note.

## 1.7.18+26 — 2026-11-12 · Development

- The « Exemples » step is rethought: each example now reads top to bottom, its situation, the sentence large, then a strip of its parts under a thin line, instead of two columns side by side.

## 1.7.18+25 — 2026-11-12 · Development

- A Studio lesson's « Exemples » step joins the new family: each example on a soft grammar card with a round number, its parts as small white cards with darker explanations, and « Nouveaux exemples » as the usual pill button.

## 1.7.18+24 — 2026-11-12 · Development

- Construction step: the rule cards are back to one per row at full width, so each formula reads on a single line.

## 1.7.18+23 — 2026-11-12 · Development

- A Studio lesson's « Construction » step is redrawn in the new family: each rule on a soft grammar card, side by side where there is room, its parts as pills with the result in grammar's colour; the conjugation tables as cards with their verb inside; « Voir les formes et les sons » as a clear row that opens; « À savoir aussi » as a tinted note.

## 1.7.18+22 — 2026-11-12 · Development

- Beside a lesson's French sentences, « Voir la traduction » and « Écouter la phrase » are now the same small round buttons, and the English opens in the app's usual frosted popup instead of an old white box.

## 1.7.18+21 — 2026-11-12 · Development

- A Studio lesson's « Situation » step matches the new introduction: the dialogue sits on one soft card in grammar's tint with round speaker marks, and each point of « Ce que cette réponse nous dit » has a card of its own.

## 1.7.18+20 — 2026-11-12 · Development

- In a Studio lesson's introduction, « Ce que vous allez apprendre » has room above it, and its numbers line up with their text.

## 1.7.18+19 — 2026-11-12 · Development

- A Grammar Studio lesson's introduction reads in a clearer order: « Ce que vous allez apprendre » comes right under the opening line, the key ideas and goals sit on soft cards in grammar's tint, and « À revoir si besoin » closes the page.
- The lesson's bottom bar is calmer: no « 00 / 08 » counter, a clearer progress bar with the next step's name, and « Suivant » is the usual white button with its icon first.

## 1.7.18+18 — 2026-11-12 · Development

- A Grammar Studio lesson's step bar is calmer: each step is a small number and its name on one line, without icons or dots; steps already seen read darker and the current one sits on a white pill.

## 1.7.18+17 — 2026-11-12 · Development

- Grammar Studio: when a lesson on the chosen notion already exists, its card now offers « Ouvrir la leçon » first, and « Créer une version personnalisée » looks like a real button.

## 1.7.18+16 — 2026-11-12 · Development

- Removing a notification or a generation now slides it gently out instead of making it vanish, and the rows below glide up into its place (a short fade only under reduced motion).

## 1.7.18+15 — 2026-11-12 · Development

- Grammar Studio can now build a lesson on the passé simple: its conjugation table was refused before, so the lesson failed its checks every time.

## 1.7.18+14 — 2026-11-12 · Development

- In settings rows (the generations queue's Réglages and others), the explanation mark beside a setting's name is now the small « i » used elsewhere, set on the name's line, instead of a large round button.

## 1.7.18+13 — 2026-11-12 · Development

- In an activity's brief, « Leçon de référence », « Pistes pour vous aider » and the series row now share one look: rounder corners and a faint wash of the competence's colour; the programme's words sit on round pills.

## 1.7.18+12 — 2026-11-12 · Development

- The quiz sentence is easier to read: a size larger, more space around it, and the gap to fill is a small dashed slot in the competence's colour instead of a line.

## 1.7.18+11 — 2026-11-12 · Development

- The quiz sentence now has a faint wash of the competence's colour with rounder corners, instead of a grey box.

## 1.7.18+10 — 2026-11-12 · Development

- In a quiz, the sentence the question is about now sits on a soft background of its own, so it stands apart from the card.

## 1.7.18+9 — 2026-11-12 · Development

- In the Planifier, the bar above the activity cards is thin and even again, rest days show a full-height pale column, and today's name sits on a soft pill instead of a tall lane.

## 1.7.18+8 — 2026-11-12 · Development

- Every quiz now sits in one glass card (its count, question, answers and bottom row), and stays flat where it is already on a card such as an exam's panel.

## 1.7.18+7 — 2026-11-12 · Development

## 14.2 Remove old code (changelog bullets, 12 Nov)

Nothing a learner sees changes; these are for the development entry.

- Removed 55 files that no screen, route or the server start reached any more (about 18,000 lines): the old answer components, the old exam library and history, the old lesson library, the old reading and writing generators, the pronunciation lab and its two routes, the guided speaking lesson, the old dashboard and vocabulary pieces and their unused style files.
- Link lessons and the three exam generators now always run on the new engine: their switches back to the old path are gone, along with the old all-or-nothing link-lesson analysis. Pasting a manual reply still works as before.
- Removed about 2,800 lines of unused lesson-library and writing-page rules from the stylesheets.
- Old saved lessons, activity attempts, exam attempts and practice sessions still open: checked on a copy of the study data before and after, with the same counts.

## 1.7.18+6 — 2026-11-12 · Development

- While something is generating, the generations button in the bottom row now shows a turning ring instead of a still one.

## 1.7.18+5 — 2026-11-12 · Development

- The bar under a quiz's question (previous and next arrows, the keyboard hint and « Suivant ») now sits together in one glass card.

## 1.7.18+4 — 2026-11-12 · Development

- An open activity now washes the page in its competence's colour (a grammar activity in grammar's), instead of the flag colours of the activities list.

## 1.7.18+3 — 2026-11-12 · Development

- In « La semaine en un regard », today stands on a soft glass lane instead of an underline, and days without activities show a pale empty bar instead of nothing.

## 1.7.18+2 — 2026-11-12 · Development

- In the Planifier, clicking a coloured block in « La semaine en un regard » opens that day and rings its activity cards of that competence; clicking a segment of the day's bar above the cards rings that activity.

## 1.7.18+1 — 2026-11-12 · Development

- The selection toolbar now opens above or below the text you selected and no longer covers the selected line on a word card.

## 1.7.17+34 — 2026-11-11 · Development

- With the keyboard alone, the bell, messages and profile popups now take you inside them when they open, and leaving them with Tab or Escape brings you back to their button.
- Closing the generations queue with its « Fermer » button or Escape puts the keyboard back on the queue's summary instead of losing it at the top of the page.
- A word opened with Enter or Space now moves the keyboard into its menu (listen, check the meaning, add to your collection); Escape closes it and returns to the word.
- A screen reader now hears when a new notification arrives (« 1 notification non lue »), not only a silent change of the bell's count.
- Grammar lessons and the grammar studio no longer announce a second « main » region inside the page's own.
- Buttons that open a panel (search, filters, the creation menu, translations, the speaking lesson's brief, Réglages' tabs) no longer point a screen reader at a part that isn't on screen yet; the exam bilan's results section has its own name.
- In Firefox on a phone, opening Vocabulary's filters no longer makes the page scroll sideways.

## 1.7.17+33 — 2026-11-11 · Development

- 14.0 design walk: « Analyser mes réponses » and « Mes tendances » now sit on the flag colour wash like the other screens.
- 14.0 design walk: secondary grey text is slightly darker in light mode, so it reads at 4.5:1 or more on the plain page background.
- 14.0 design walk: the Planifier's activity board uses the shared controls and icons.
- 14.0 design walk: Daily French items take the flag colour instead of charcoal wherever the competence colour is shown.
- 14.0 design walk: the study desk, practice answers, word and sentence lookups, resource preview and activity popups use the shared buttons, icons and colour tokens (no visible layout change).
- 14.0 design walk: the drawn speakers' skin, hair and face colours now come from the shared tokens.
- 14.0 design walk, shell: choice cards, picture options and the accent keys now use the shared button and icon set, so their focus ring and states match every other screen.
- 14.0 design walk: font sizes, corner radii and animation times across the app now come from the shared scales, so the « Taille du texte » setting and reduced motion reach every screen; a few odd sizes round to the nearest step (8 to 10px badges read at 10px).
- 14.0 design walk: on phones, the grammar workshop's three reading modes take their own row, so « S'entraîner » no longer runs under the colour toggle.
- 14.0 design walk: the word frequency bars in word cards follow the theme's line colour.
- 14.0: a token swap test now checks every route follows the shared colour, radius, type, material and motion tokens.
- 14.0 design walk: the grammar studio, lab, lesson pages and word card use the shared buttons, icons and colour tokens; some lesson figure shades move to the nearest competence or tone colour.
- 14.0 design walk: « Anciennes leçons » and the original grammar lesson page get the violet wash; in dark mode their level and category badges and card borders are readable.
- 14.0 design walk: « Régénérer », « Supprimer », « Confirmer » and « Annuler » on old grammar lessons are labelled buttons with icons.
- 14.0 design walk: the vocabulary explanation's highlighted word uses the vocabulary rose instead of blue.
- 14.0 design walk: a grammar writing change was shown in green; it now uses the normal text colour (green stays for right answers).

## 1.7.17+32 — 2026-11-11 · Development

- « Mes leçons » is rethought as one library of everything you made or practised: activities, lessons, vocabulary series, grammar lessons, writing prompts, Daily French conversations and exams, in one list on the flag colours.
- The kinds sit at the top as icon tabs with their counts, in the flag's two colours; the selected one shows its name.
- The list has sortable columns (Titre, Genre, Niveau, Suivi, Date); on narrower screens the extra columns give way and the kind and level read under each title.
- One search row: the filters (Compétence, Niveau, Examen, and Étendue on the exams) wait behind a round button, in one row, instead of four rows of chips.
- Activities now appear in the library: the ones you made on demand, and planned ones you started or had corrected.
- Deleting asks first with the shared dialog; a round button turns on selection to delete several at once. Planned activities stay in the plan and can't be deleted from here.
- « / » jumps to the library's search; Ctrl K stays the app-wide search, which the old page's shortcut used to clash with.
- « Nouvelle leçon » is a white pill with its icon in the flag's blue, no longer a charcoal button.

## 1.7.17+31 — 2026-11-11 · Development

- After a restart, an activity that was being prepared no longer spins on « Votre progression s’enregistre » for up to 15 minutes: it offers « Réessayer » at once, and its row in « Vos générations » says the server interrupted it.
- « Réessayer » on an old failed row in « Vos générations » opens the activity already made since, instead of making a second version.
- When the AI connection can't be reached, activities say « Le service est injoignable pour le moment. Vérifiez votre connexion puis réessayez. » instead of a general failure.
- The tutor names a usage limit (« La limite d’utilisation de votre connexion est atteinte… ») instead of « très demandé, réessayez dans un instant ».
- A failed tutor reply keeps its reason in the queue's history instead of « [object Object] ».

## 1.7.17+30 — 2026-11-11 · Development

- Home, « Mes progrès »: the latest-sessions column keeps its place and name even before any session is saved.

## 1.7.17+29 — 2026-11-11 · Development

- Profil popup rethought: your picture (click it to change) and your name edited in place on top, then « Réglages rapides » with Thème (Clair, Sombre, Système) and Menu (Complet, Compact), and « Tous les réglages » and « Sauvegarde » at the foot.

## 1.7.17+28 — 2026-11-11 · Development

- Home, « Mes progrès » rethought: always open, the six totals as number tiles on the left (words and grammar open their pages), the last three sessions on the right with their activity's mark, and « Tout voir » for the full page.

## 1.7.17+27 — 2026-11-11 · Development

- Home, « Mes progrès »: « Dernières séances » is a quiet sub-heading again, sits closer to its list, and the link to the full page reads « Tout voir » like « À la une » instead of repeating « Mes progrès ».

## 1.7.17+26 — 2026-11-11 · Development

- In dark mode, an open word card no longer turns the page behind it solid dark: the soft frosted backdrop shows again, as in light mode.

## 1.7.17+25 — 2026-11-11 · Development

- In dark mode, the Vocabulaire word cards no longer sit inside a dark rectangle: the page's colour shows between them again.

## 1.7.17+24 — 2026-11-11 · Development

- Start FrenchPrep can no longer ask a question that could drop data: if a database change would lose anything, it stops, lists what would be lost and changes nothing.
- Stop FrenchPrep also finds the app when its port can't be seen, and stops only this folder's own processes.
- Behind the scenes: the switch to 2.0 was rehearsed on a copy of real data (every existing row identical afterwards), with tested backup and restore scripts and written steps for the switch and for going back.

## 1.7.17+23 — 2026-11-11 · Development

- The Planifier's list view opens and responds 3 to 4 times faster.
- Pages, tabs, dialogs and word cards were timed across the app on real data, and the slow ones fixed: Vocabulaire and its expressions, Flashcards, word cards and long tables respond faster.
- Nothing looks or behaves differently; activity generation is unchanged.

## 1.7.17+22 — 2026-11-11 · Development

- Reading and listening exams run on a new player laid out like an exam sheet: the document or the listening stage above each question, immediate correction in guided practice, and no answer shown before the end of a simulation.
- After an exam, each question opens again with its document or transcript and the evidence highlighted; each transcript line can be heard again.
- The writing exam uses the same writing page as the Écrire activity: the paper, accent keys, length ring and saved state, with « Écrire / Relire ».
- The speaking exam prepares on its own stage with a ring for the time left, then runs as a conversation with the microphone in front.
- If marking or an examiner's turn fails, the exam says so, offers « Réessayer » when it can, and shows the tasks already marked.
- The new bilan replaces the old results inside every exam player.

## 1.7.17+21 — 2026-11-11 · Development

- The tutor's reply now appears as it is written, in the full page and the mini window, on the Codex connection: the first words show after about 3 seconds instead of the whole reply after 6 to 13.
- Cards in a reply appear as each one is complete; a quiz still waits for its check. Cancel works while the reply is being written.
- Other connections keep the existing wait state.

## 1.7.17+20 — 2026-11-11 · Development

- The Examens page is rebuilt: « Où vous en êtes » leads with a TCF / TEF switch and, for each competence, your last score as a ring with its CECR and NCLC levels and a way to open the bilan or start.
- « À reprendre » lists the attempts you left open.
- Series and attempts share one collection with tabs, one search field and filters by competence, exam, scope and level; series are cards in the Activités style, and several can be deleted at once.
- A finished attempt opens on a new bilan: your result, « Analyser mes réponses », the questions to review with « Analyser » on each, your earlier attempts and what to do next.

## 1.7.17+19 — 2026-11-11 · Development

- Generations history and notifications group similar rows (by type, or by work session) with a count that opens.
- Each notification, history row or group can be taken off its list with a round button; « Vider les notifications » clears the bell. Dismissing never stops a job or deletes what it made.
- The bottom-row panels open as a compact popup or a long panel, with an expand button; the choice is remembered.
- The speaking activity's side panel no longer cuts off its text at wide widths; long badges end in an ellipsis and show their full text on hover.
- An activity already open no longer starts a new practice by itself, which closed the word menu.
- In dark mode the text-selection toolbar no longer shows a dark rectangle around it.

## 1.7.17+18 — 2026-11-11 · Development

- Round icon buttons follow the compact menu's style: a coloured line icon on a white circle (or a soft coloured circle, in Réglages › Apparence › « Boutons ronds »), in the competence's colour on its screens.
- Buttons that were black are now white: the main action is a white pill with a coloured icon; Envoyer and other main round actions are white circles.
- The bottom row (tutor, queue, sound, notifications, messages, profile) is a row of white circles with drawn marks that move on hover, on opening and when something arrives; the unread count is red.
- Play and pause are a new soft mark that folds from one into the other, in a white capsule.
- The compact menu's F circle keeps its liquid glass.
- Activity cards' play and validate circles are white with the competence's colour.
- Home's « Créer » menu is a solid card with coloured marks, no longer see-through.

## 1.7.17+17 — 2026-11-11 · Development

- New exam sets (reading, listening, writing and speaking, TCF and TEF) are now made by the new generation engine with its review step: in the measured runs every batch shipped on its first try, where the old path failed some. Existing sets are unchanged, and each exam kind can be switched back on its own.

## 1.7.17+16 — 2026-11-11 · Development

- If marking an exam's writing or speaking stops part-way, the tasks already marked are kept and « Réessayer » marks only what is left; your texts and recordings are never touched.
- Behind the scenes, exam reading, listening and expression sets can now be made by the new generation engine with its review step; it stays switched off until measured numbers are approved.

## 1.7.17+15 — 2026-11-11 · Development

- The word card that opens when you click a word has a cleaner look: coloured icons, a soft hover, a tinted « Ajouter » and a solid surface from its first frame.
- « Dans cette phrase », « Traduire » and « Exemples » open in a calmer panel with the word in bold in its sentence.
- The selection toolbar's actions have coloured icons and fill softly on hover.
- Word tiles on Vocabulaire and in series have a lighter look, and the word lights up while it is spoken.
- The full word card has a white top, clearer controls, examples in soft rows, five new AI sentences in the same rows, and conjugation shown one tense at a time with arrows and a listen button per line.
- The moving colours behind the full word card are gone, along with their switch in Réglages.
- The full word card no longer opens off-place on the vocabulary page, and no longer turns see-through while it opens.

## 1.7.17+14 — 2026-11-11 · Development

- On a phone, « Enregistrer et ouvrir » in an activity's word-series preview stays in view at the bottom instead of dropping below the word list.

## 1.7.17+13 — 2026-11-11 · Development

- « Créer une séance » asks one question at a time: each choice moves you on smoothly, your answers stay as chips at the top to change any of them, and the last step lists everything before « Créer la séance ».
- Every choice is a clear card with an icon that says what it is and a tick in the competence's colour; the foot always sums up your session (format, course, level, questions, time).
- From the planner the creator opens on its summary, ready to create; from home it first asks which competence.
- On a phone, popups now start below the top bar instead of under it.

## 1.7.17+12 — 2026-11-11 · Development

- Vocabulary opens much faster: every tab now shows up in about half a second instead of two or more.

## 1.7.17+11 — 2026-11-11 · Development

- The audio lab has the app's new look: glass panels over the flag colours, scenario and engine cards with icons that say what they are, and everything in French.
- Rate what you hear with stars that preview on hover, an accent switch and a notes field, and keep or set aside a sample with one tap.
- Samples play in the app's audio player, with sound bars on the sample and line playing.
- ElevenLabs voices show their accent in French, and the voice library is easier to browse.

## 1.7.17+10 — 2026-11-11 · Development

- Vocabulary has a new look in its rose colour: glass panels, a cleaner word search, and saved words with filters you can see and remove at a glance.
- The frequent-words list is easier to browse: a rank filter that works, categories as chips, and each word as a card with listen and add.
- Essentials is rethought: every topic stays in a list beside the one you're reading, so switching takes one click; the colour chart shows real shades.
- "Create a series" opens a calm window: pick a subject or an idea, set the size and word types, and see your series summed up before generating; your series cards are easier to read.
- Personal lists and saved series open in clean windows, and choosing words is one tap on a row.
- Word cards open full-size again from the vocabulary lists.

## 1.7.17+9 — 2026-11-11 · Development

- Grammaire has a new look: one panel asks « Que souhaitez-vous éclaircir ? » with the search, the levels and « Créer ma leçon » in one row, and the notion you choose stands out on its own card.
- The catalogue of notions shows every family, level and order at a glance, twelve notions at a time with « Voir plus ».
- « Mes leçons » is now an index of grammar concepts: pick one (l'imparfait, le pronom Y…) to read what it means and open the lessons that explain it.
- A notion you already have a lesson for offers to open it instead of making a new one. Old lessons are marked « À régénérer » and can be regenerated in one click.
- Grammar lessons are calmer: quiet styling so the colours mark the grammar, steps that are easy to follow on every screen, and clearer formulas.
- Studio lessons now show their concepts in the workshop list and open from it.

## 1.7.17+8 — 2026-11-11 · Development

- « Le résumé du jour » opens centred on the screen and then stays still while you read, even when you open the voice panel or move between subjects.

## 1.7.17+7 — 2026-11-11 · Development

- Traduire on a selected passage, clicked right after a page opens, now waits for your AI connection instead of saying none is set.

## 1.7.17+6 — 2026-11-11 · Development

- The tutor is now a chat screen: a calm column, your messages on the right, and a new chat that opens in the middle on the flag colours, which drift away as you send your first message.
- After each reply the tutor offers what to do next as buttons above the writing box: ask for an example, a test or a simpler explanation in one tap, answer its questions by picking A, B or C, or add something to your plan.
- Choose how the tutor answers: Rapide, Normal or Détaillé, beside the send button.
- The tutor can now give you mini exercises (put the words in order, match the pairs, find the mistake, rebuild a sentence you hear), conjugation tables that colour what changes, sentence formulas, a step-by-step plan with ready phrases for a letter or a text, a word's family, the same idea in three registers, and role-play scenes where you pick your next line; key words in its examples are highlighted.
- Write in English, or ask how to say something, and the French comes first in its own box, ready to listen to.
- Conversations get a short French name from your first message, and you can rename them yourself from the title or the history.

## 1.7.17+5 — 2026-11-11 · Development

- The generation queue's tabs (En cours, Historique, Réglages) fit on a small phone without scroll arrows.
- On a phone, Analyse de texte's two modes read « Comprendre » and « Écrire », and the page no longer scrolls sideways.
- In Actualités, the résumé du jour window opens centred in the screen.

## 1.7.17+4 — 2026-11-11 · Development

- Daily French has a new look on the flag colours: situation cards in their colour, a calmer « Une situation à essayer ? », and « Vos conversations » cards that show where you are, with one round button to go on.
- A Daily French conversation is cleaner: your replies in the scene's colour, and the person you talk to, your challenge and the coach on glass panels.
- Actualités opens on the day's edition: the date, « Le résumé du jour » with its headlines, the lead story, and the other articles as easy-to-scan rows.
- An article reads like a page: the photo as a banner, the text on its own, and Mots, Verbes, Grammaire, Connecteurs, Locutions and Questions opening beside it from a small rail.
- « Le résumé du jour » plays like a radio journal: the subject being heard with its photo, every subject listed beside it, and a player bar to move between them.
- Analyse de texte has a new look: your text on its own with its highlights and the explanation beside it, a cleaner place to paste a text, and a history you can search and tidy several at a time.

## 1.7.17+3 — 2026-11-11 · Development

- A saved speaking lesson has a new layout: speaking leads, and the instructions, preparation clock, outline and tips wait in a side panel whose sections open one at a time.
- The preparation clock is a purple ring that empties as it runs, and it stays in sight at the top of the lesson.
- The microphone is one large round purple button, with pause and cancel beside it, a clock, and a glow that follows your voice; the recorded length now comes through correctly.
- The conversation is redesigned: your attempts, the chat and the coach in three columns; the suggestions sit on their own panel, and you can click a whole suggestion to use it.
- Your message, the microphone and « Envoyer » sit in a floating bar under the chat.
- « Audio et voix » opens a cleaner popup for the partner's voice and the playback speed.

## 1.7.17+2 — 2026-11-11 · Development

- Listening lessons have a new player in the listening colour: a round play button, a seek bar with times, speeds as one row, and Karaoké as a pill.
- Listening activities have a new screen: the player is a slim bar with the people speaking, which stays at the top while you answer and unfolds to show the scene; the one speaking lights up in their colour.
- The listening questions are in the listening colour, with a tinted card for your choice, and the activity's settings, notes and transcript have a cleaner look.
- An open listening activity now has the listening colour behind it, and a finished one keeps the bar out of the way of your corrections.

## 1.7.17+1 — 2026-11-11 · Development

- The writing workshop has a new look: an orange wash and glass panels, a clear title, and the task panel's tools each named by their icon, with tiles that say which aids are ready.
- Each writing aid (ideas, plan, model answer, set phrases) shows one item at a time with numbered stops, and its extras open from rows that say what they reveal.
- The accent keys sit under your text, grouped by letter: type « e » then click « é » and it replaces the letter; a capitals switch is there too.
- « Mon évaluation » puts your marked copy first, with your score, level, criteria, corrections and priorities in a column beside it.
- The suggestions popup now holds every autocomplete setting for the editor: on or off, the types, the explanations and a link to all settings.

## 1.7.16+13 — 2026-11-10 · Development

- Expression orale has a new look in its purple: the three ways to practise as cards with one round button, and your library with what's left, what's done, search and filters, like the other competences.
- « Préparer ce que je dis » is cleaner: choose the exam, task, level and length with clear tabs and cards that show a check when chosen.
- Every activity opens on a compact head: its competence, title and stage on one line, with « Consigne » opening the instructions in place.
- A speaking activity shows its four stages as one bar, and its side panel brings together the person you talk to, your task and four sections you can open and close: mission, expressions, grammar and vocabulary.

## 1.7.16+12 — 2026-11-10 · Development

- Listening questions get two more automatic checks before you see them: a sorting question whose boxes are only steps (« D’abord », « Ensuite », « Enfin ») is rewritten as a proper order question, and a question may no longer name someone the recording never mentions.

## 1.7.16+11 — 2026-11-10 · Development

- A finished reading or exam series opens on a clearer « Votre bilan »: your score as a ring in the competence's colour, with how many answers were right, wrong or left blank, and the estimated CECR and NCLC beside it; a short animation marks the moment you hand in.
- Every quiz's results now lead with your score as a ring, with what to look at beside it; « Revoir les questions » is a calmer button.
- A lesson's quiz has the new look: a clean head without capital-letter labels, a glass panel while you answer, and results that sit on the page instead of in a box inside a box.
- « Vos tentatives de quiz » shows each try's score as a small ring, with coloured right and wrong counts when you open it.

## 1.7.16+10 — 2026-11-10 · Development

- The reading series has a new look in the reading colour: the start panel, the questions beside their text, answer cards with a letter tile, and a question map you can read at a glance; your attempts show their score as a ring.
- The exam clock now sits at the same height as the buttons beside it, with its pause button neatly inside.
- Reading a lesson is calmer: the text leads on its own, and Mots, Liens, Analyse and Notes open from a small rail beside it, right next to the text, with one scroll for the page.
- The lesson's words and links are easy-to-read rows that open in place; the analysis reads as one guide from the text's thread to the traps to watch.

## 1.7.16+9 — 2026-11-10 · Development

- Activités has a new look: each activity is a card in its competence's colour, showing its state (to do, in progress, being prepared, interrupted) with one round button to start it; finished activities step back quietly and come forward when you point at them.
- The list view is a real list: one compact row per activity, sortable, with the same states and buttons.
- Filters are easier: tap stages, levels and statuses (several at once) with counts, pick dates with quick ranges, and remove any filter from the summary line; « Activités du jour » and « Révision » sit in one clear switch.
- Creating an activity opens a cleaner window: the competences as one row, every option as the same card with a check when chosen, and your choice summed up at the bottom; when a preparation fails, the activity says so and offers « Réessayer ».
- The Planifier is back to the layout you know (today, week and month views, « À rattraper », « La semaine en un regard », « Vos compétences »), now in the app's new style, with gliding selections and bars that grow.
- Each day's activities are numbered cards in their competence's colour, with the details, start and tick in one place; the day's thread, goal, progress bar and notes sit where they always did.
- « Vos compétences » and your path show more at a glance: your total in the six colours, what's done this week and what's left for each competence, and today marked on your path.
- An activity's details are easier to read: a coloured head, clear word and grammar chips, numbered steps and the goal at the end.

## 1.7.16+8 — 2026-11-10 · Development

- Hovering a word now uses the sentence you're pointing at, not the first sentence where the same letters appear, and « Vérifier le sens » checks that sentence too.
- Hovering is quicker with a big dictionary: about a quarter of a second, instead of up to nearly a second.
- The grammar line under a word is decided by the sentence: articles against pronouns (« le » in « je le vois » and in « le chat »), « des, du, de », adjectives, adverbs, conjunctions, and a verb's tense and person.
- Object pronouns say what they are: direct or indirect object for « le, la, les, lui, leur, me, te, se, nous, vous », and « en » and « y » as adverbial pronouns with what they stand for.
- About 65 more fixed expressions are recognised as one, each labelled, and pronominal verbs such as « il s'agit » are looked up whole.
- Names such as « Lula » or « RN » are labelled as proper nouns instead of showing nothing.
- A word you haven't saved now says « Pas encore dans votre dictionnaire » and how to check or add it.
- The word popup is solid from its first frame, rises gently into place, and glides from word to word instead of blinking.
- « Vérifier le sens » stops with a clear message after 45 seconds, and a recheck says whether the sense changed.

## 1.7.16+7 — 2026-11-10 · Development

- Compréhension orale, Compréhension écrite and Expression écrite open on what to do next: your draft, or the newest session you haven't done, with one button to continue.
- Each competence has its own drawing that traces itself as the page opens: a sound wave, lines of a page, « Bonjour » written by hand.
- Your library shows where each item stands (to do, your score, your draft's words, how many corrections), in À faire, Faites and Tout, with filters that say what they filter: exam, level (with its badge and name, « B1 · Seuil »), task and format.
- A lesson still being prepared says so and updates by itself; one whose preparation stopped can be resumed from the list.

## 1.7.16+6 — 2026-11-10 · Development

- Your writing now gets one level, judged the same way in practice, free writing, activities and exams, and a practice task's level no longer changes the level you get.
- A text that doesn't answer the question gets a low mark and says so, and still tells you what level your French shows.
- Fewer corrections of things that weren't wrong: a comma choice is only a suggestion, and a form French accepts is left alone.
- Exam writing results keep the same five criteria and now hold corrections for each task; a mixed result shows a wider range.
- Your recurring writing mistakes now appear in Analyser and Mes tendances.

## 1.7.16+5 — 2026-11-10 · Development

- **12.10b, the audio lab's studio controls** (manager, 2026-11-08): the scenario tiles, engine rows, sample rows, star ratings and their raw buttons, the native checkbox and textarea in « Ce que vous entendez », the ElevenLabs panel and voice browser. This chunk gave the lab the wash, no eyebrows or uppercase, token type sizes and panel material only. Audit notes and shots: `12.10-data\audit\*-audio-lab.png`. Baseline still counts AudioLab, ElevenLabsLab, ElevenVoiceBrowser and ElevenVoicePreview.
- The mic test's `VoiceRecorder` is the speaking activities' legacy recorder (20 raw buttons); it shows only after « Commencer l’essai », so the conformance state doesn't open it. For 14.0.
- `liquid-bend:134` (row on the right, on home) fails here as on `6e4fb1db`; traced by 12.18, not this chunk.
- Not shot for the user: the review copy is the manager's.
- Réglages is rebuilt: each section is one calm panel with its settings as rows, the choice on the right, and every section in one row of tabs that scrolls instead of cutting a tab off.
- Switches, sliders and choices are the app's own everywhere in Réglages; resets and restores always ask first.
- Réglages reads fully in English when you choose English, confirmations included.
- The audio settings are split into voice, recognition and storage, the microphone test opens only when you start it, and the queue's settings panel no longer scrolls sideways.

## 1.7.16+4 — 2026-11-10 · Development

- Planifier: each part of the page has a small coloured icon on its heading, and « Vos compétences » leads with the time you've validated.
- Planifier: shorter helper text; the longer explanations are behind a small « i » you can hover or reach with the keyboard.
- Mes progrès: your latest sessions each show a small mark in their competence's colour, and the totals' numbers stand out.
- In an activity's details, « Votre mission », « La méthode » and « À la fin de l’activité » carry the activity's colour.

## 1.7.16+3 — 2026-11-10 · Development

- Home: each card's heading has a small coloured icon, headlines and sessions read as a name with a quieter detail beneath, and vocabulary cards carry a faint rose tint.
- Home: the Vocabulaire card leads with the count and shows the words waiting longest, each opening its card.
- Home: À la une shows the source's pictures again, and word chips are softer and easier to spot.

## 1.7.16+2 — 2026-11-10 · Development

- A missing page or a page that fails to load now shows a calm message in French with clear ways back: home, the Planifier, or your lessons, and « Réessayer » when something failed.
- « Rechercher partout » is cleaner: named filters you can read at a glance, results as simple rows you can click anywhere, and creating something asks for its level, competence and length with simple choices.
- Selecting text shows a compact floating bar (Écouter, Expliquer, Traduire, and more), with the quick translation just below it.
- Attaching an audio file to a new lesson uses one clear button, with the chosen file shown and easy to remove.
- The page footer is new, and a finished job's mark uses the flag colours.

## 1.7.16+1 — 2026-11-10 · Development

- Practice exam time is now saved with your attempt, so it carries over between browsers and after a reload, and a paused practice stays paused.
- The exam timer has a new look, warns you quietly at 5 minutes and 1 minute left, and its pause button always says what it will do.
- A timed simulation can't be paused, as in the real exam.

## 1.7.15+16 — 2026-11-08 · Development

- « Fil du jour » reads as today's agenda: the topic and situation set the scene, then « Mots du jour », « Point de grammaire » and « Étape suivante » as numbered steps.
- The words of the day are larger word chips you can hover, and each step is ticked once that part of the day is done.

## 1.7.15+15 — 2026-11-08 · Development

- New « Mes progrès » page: your six competences side by side, with the sessions you finished in the last 8 weeks and, with a programme, the minutes you validated in each.
- Click a competence on « Mes progrès » to open it; your totals, streak and latest sessions sit beside them.
- « Mes progrès » is now in the menu under « Votre espace », and the Planifier's path card links to it.
- Home's « Mes progrès » link now opens the page instead of reloading home.

## 1.7.15+14 — 2026-11-08 · Development

- Planifier redesigned: your path to the target level leads, with one bar per week coloured by the competences you practised, and every part of the page in the same calm style in light and dark.
- Your day reads as one card: the day's thread (topic, situation, words of the day you can hover, grammar point, next step), the activities as simple rows you can tick, and « Valider la journée ».
- « Semaine » shows the whole week day by day, Mois is a calm month with today marked, and « À rattraper » groups missed activities by day with simple filters.
- « Toutes les activités » has a new table: click anywhere on a row to open the activity, pick dates in a calendar, and filter by competence, stage, level or status.
- Creating a programme is a clearer three-step wizard with a live summary of your path.
- The activity popup is redesigned everywhere it opens, with a labelled « Commencer » button.

## 1.7.15+13 — 2026-11-08 · Development

- Dark mode no longer paints grey boxes inside search fields, inputs, lists and buttons: the old app-wide dark rules that caused them are removed, not overridden.
- Pressed and hovered buttons in dark mode no longer turn green or grey from an old rule; they keep their own look from the shared components.
- New check across 15 screens in dark mode, on desktop and phone, fails if a field or table cell paints a box of its own.

## 1.7.15+12 — 2026-11-08 · Development

- Real liquid glass, where the page shows through bent along the edges, on the compact menu's circle, the row of marks at the foot of the window and home's schedule badge. Panels stay frosted.
- Glass never bends over text: while reading text is behind the circle, the row or the badge, it shows plain blur and the bright rim instead, at every row position and while scrolling.
- New in Réglages, Apparence: « Verre qui courbe le fond », to turn the bending off. Saved with the appearance, kept in backups, shown from the first paint.
- The row of marks now bends as one surface, the tutor's mark included.

## 1.7.15+11 — 2026-11-08 · Development

- The menu is rebuilt in the new look, as a full panel or a compact one, chosen in Réglages, Apparence: compact is a circle in the corner whose icons come down, with each name on hover.
- The bell, messages, profile, tutor, queue and sound marks sit in one row at the foot of the window, on the left, centre or right.
- In compact, pages centre in the window and their top line clears the circle. Under 1100 px the full menu closes itself to the circle, and your choice returns when the window grows.
- The job's name, the sound's title and its stop now live in the panels their marks open.
- The logo's own mark, per language set, is the corner circle, clearly different from the tutor's icon.
- On a phone, the tutor's page starts under the top strip, so its level control can be tapped.

## 1.7.15+10 — 2026-11-08 · Development

- The home page is rebuilt around two things: the word of the day and today's schedule, side by side, with everything else smaller below them.
- The home page's panels are clear glass over a soft wash of the flag's colours.
- A new setting, « Verre et voile de couleur » in Réglages, Apparence, turns the glass off and shows white cards on a plain background.
- A slider, « Voile de couleur », makes the wash softer, down to none; the top is the wash as it first looks.
- The next activity stands out in the schedule and opens with « Commencer »; on a phone the schedule comes first, so it shows without scrolling.
- Ticking an activity blooms softly, its row glides down to the finished ones, and the progress bar grows.
- Finishing the day plays a short moment, and the page's colours swell once.
- The word of the day rises letter by letter, and lights up in turn when you listen to it.
- If today's headlines can't load, « À la une » says so and offers to try again.
- « Mes progrès » on the home page is one folded strip with your totals and latest sessions.
- The totals say « Expression écrite » and « Expression orale » instead of « Écrits » and « Oral ».
- Text on the home page is easier to read: nothing is smaller than 11 px, and muted text on the coloured wash is darker.
- In dark mode the panels are now real glass over the colour wash, as they are in light, instead of solid.

## 1.7.15+9 — 2026-11-08 · Development

- Internal: writing marking measured across its four markers, with a method and a report; nothing about how the app marks changed.

## 1.7.15+8 — 2026-11-08 · Development

- The tutor's level popover no longer shows a sideways scrollbar. The popover's own padding was not counted when its content set a width; content now takes the popover's real room, and nothing put in a popover can be wider than it.
- One new scrollbar for the whole app: thin, rounded, no arrows, a clear track, and a calm neutral thumb that firms up when the pointer is on it. It sits on cards, frost and the colour wash alike, in light and dark.
- The scrollbar is made of tokens (`--scrollbar-size`, `--scrollbar-inset`, `--scrollbar-track`, `--scrollbar-thumb`, `--scrollbar-thumb-hover`) in `tokens.css`, drawn once in `scrollbars.css`. Firefox gets the same colours with its own thin bar.
- Internal: the 77 one-off scrollbar settings and 36 one-off thumb rules in 33 stylesheets are gone, and a test fails if a stylesheet adds another.

## 1.7.15+7 — 2026-11-08 · Development

- The generation queue is read every 10 seconds, instead of every 1.8 seconds, while nothing is running or waiting. A job started anywhere, in this tab or another, brings the quick reads back at once.
- The job count on the queue's phone button stays inside its box, clear of the beads.

## 1.7.15+6 — 2026-11-08 · Development

- In dark mode, a page no longer flashes white for a moment when it opens or reloads, and light mode no longer flashes dark. The theme, accent, glass frosting, text size and reduced-motion choice are on the page before it is first drawn, in every route.

## 1.7.15+5 — 2026-11-08 · Development

- Dialogs beside the shelf keep their full height when they can sit next to it, so a dialog's main button is no longer cut off below the bottom edge on a laptop window; the activity-creation dialog is narrower on short windows so this works there too.
- The word card, opened while the queue panel is open, now fits the room left, so its close button can no longer end up above the screen.
- With browser storage blocked (a locked-down or private window), every screen now loads with its defaults instead of showing « Impossible de charger cette page » on Vocabulaire, Activités and Réglages.
- The listening player's play button stays disabled until its audio is loaded, instead of showing enabled for one frame.
- Text typed in the speaking conversation before its session starts is no longer wiped when the session opens.
- The exercise studio's « Reprendre le dernier exercice sauvegardé » button wraps on a phone instead of running past the screen edge.
- The tutor design sample starts below the phone strip, so its question pager can be pressed.

## 1.7.15+4 — 2026-11-08 · Development

- The band of light that spilled outside the bell, mail and profile marks is gone.
- The queue, tutor and button marks in the shelf now share one surface, in light and dark.

## 1.7.15+3 — 2026-11-08 · Development

- TCF writing and speaking estimates now place each level at the middle of its official score band. A2 on every task gives 4/20 (it gave 5/20), with a range of 2 to 6 instead of 2 to 7. When the tasks average between A1 and B1, a few results come out one level lower than before (B1 with NCLC 5 becomes A2 with NCLC 4). TEF estimates and the reading and listening estimates are unchanged.
- A result you already have keeps the score, level and NCLC it was given. Where the official TCF grid has since been corrected so that the same score reads as a different level, the result says so beside the stored level instead of changing it.
- Each new estimate now records which scoring version and table versions it was worked out with, the NCLC at each end of its range, and the counts behind it: right and total per question level and per question group for reading and listening, and the level given to each task for writing and speaking.
- When no level can be given, the reason is now recorded, for example a series that was not complete or a task level that was missing. The wording shown is unchanged.
- Practice scoring now lives in one place with one entry point and a versioned history, and is covered by pinned results for reading, listening, writing and speaking on both exams.

## 1.7.15+2 — 2026-11-08 · Development

- Exams now run on one server-side session engine, with no change to how they play.
- A finished reading exam keeps its stored result when opened, instead of being re-graded silently.
- Exam pages no longer send the notes on why a question is rated at its level, which could hint at the answer.
- Reading exam practice now gives a correction only for a question with a saved answer.
- An exam attempt that can't be read, or that comes from a newer version, now says so and is left untouched.

## 1.7.15+1 — 2026-11-08 · Development

- The queue's, the sound player's and the tutor's animations are the colourful set by default: Perles, Goutte, Onde and Bulle, in the logo's colours. A new setting in the queue's Réglages, also under « File des générations » in Réglages, switches them all, the glass marks included, to the plain ring and bars. It's kept on this device and reaches your other open tabs.
- Perles, the beads on the queue's mark, is wider and larger, and on a phone the job count no longer sits on its beads.
- Reduced motion from Réglages now stops the colourful animations at once, as the system's setting already did.
- The colourful animations draw only the animation file's own 30 frames a second, and wait in a tab you're not looking at. Nothing on the shelf moves, or asks the browser for a frame, while nothing is happening.

## 1.7.14+49 — 2026-11-07 · Development

- Link lessons: the new way of making a lesson is now the default: one field takes a link, a file or a text, the lesson opens at once and fills in on its own page, with its questions first.
- A manual exchange keeps the older steps, and `FRENCHPREP_ENGINE_LINK_LESSON=legacy` goes back.

## 1.7.14+48 — 2026-11-07 · Development

- Link lessons (behind the `link-lesson` flag, still off): a long question set is now written by up to three calls at once, one per section of the source, with a failed section asked again alone, so most lessons finish in under three minutes (6 of 7 measured, median 147 s, against 3 of 7 and 186 s).
- Link lessons (behind the `link-lesson` flag, still off): a lesson's questions now go ahead of its other parts, a question that keeps failing is dropped instead of taking a slow second repair, and an empty or mislabelled reply no longer costs a section or a repair, so 13 of 14 measured lessons finish within three minutes (median about 100 s).

## 1.7.14+47 — 2026-11-07 · Development

- Three new buttons at the foot of the menu, and on a phone's top strip: notifications, messages and your profile.
- Notifications list finished jobs with one click to the result, failed jobs with a plain reason and Réessayer, today's plan, a missed day, words and points to review, and what's new, in French. What you've read stays read after a reload.
- Messages opens a "coming later" panel, for partners and the community after 2.0.
- The profile menu holds your name and picture, the theme, Réglages and backup. The menu's old "Mode clair / IA et réglages" line is gone.
- The new buttons are thick tinted glass by default, with plain versions under the same setting as the ring and bars.
- Every colourful animation now takes the colours of the logo's flag. Right answers stay green.
- The sound card's play, pause and stop are redrawn, in the same glass or in plain ink.
- Perles' middle bead now reads white, like the logo's dots.

## 1.7.14+46 — 2026-11-07 · Development

- A job's details stay open when it starts or moves on by itself, instead of closing on you.

## 1.7.14+45 — 2026-11-07 · Development

- Jobs waiting in the queue now read in the order they'll start, and each has « Lancer ensuite » and « Monter d’une place ».
- The order you choose is kept across a restart, and a running job is never interrupted.

## 1.7.14+44 — 2026-11-07 · Development

- The sound card shows what's playing with a bar you can drag. Open it for the current sentence, 10 s back and forward, speed, and a way back to the page the sound came from.
- A long article or the news digest now plays as one sound: one bar over all of it, and seeking works across its parts.
- Where a sound can't seek or change speed, such as the browser's own voice or an examiner's words, the control is off and says why.
- The popup no longer shows the text of a question you're meant to listen to.
- Speed now holds on every audio path that can change it, including a dialogue's recorded lines and the speed saved in Réglages, and Réglages now goes up to 1.5×.
- Listening activities now play at the speed they show.

## 1.7.14+43 — 2026-11-07 · Development

- The queue's panel has a short history of finished jobs, each one click from its result, and « Vider l’historique » to clear it.
- New queue settings, in its panel and in Réglages: show it always, during a job or hidden; close by itself; clean up finished jobs after 1 h, 1 day, 7 days or never; turn the notice and the tab title on or off.
- Finished jobs now leave the list after 7 days by default. Only the row goes: results stay, and failures stay until you remove them.
- Option tracks now hug their choices instead of stretching across the page.

## 1.7.14+42 — 2026-11-07 · Development

- New listening path, not shown to learners while `listening` stays on `legacy`: the question writer is told to use an order only where the document marks it (d'abord, puis, ensuite, a date or a time), never for habits, definitions or sentence order.
- New listening path, not shown to learners while `listening` stays on `legacy`: the review notes an order the document doesn't mark, visibly and without rewriting the question.
- New listening path, not shown to learners while `listening` stays on `legacy`: the blind check no longer shows sorting items under ids that gave the key away.
- Question review: a quote cut with `[…]` or `[...]` is now found, so a finding that uses one isn't lost.

## 1.7.14+41 — 2026-11-07 · Development

- Lowering the number of jobs at once now holds exactly, even at the moment a job is about to start.

## 1.7.14+40 — 2026-11-07 · Development

- Each job in the queue now shows its steps, the time so far and, if it failed, a plain reason with Réessayer.
- A finished job opens in one click from the queue, and the list closes as it opens.
- A small notice says when a job over 15 s is ready or any job fails, and the tab's title says so while you're on another tab.
- A job keeps its name in the queue while it runs; the step it's on is shown under it.
- The queue's panel and the sound panel now sit a small gap away from the menu.
- Opening the queue over a word card no longer pushes the card's Close button off the screen.

## 1.7.14+39 — 2026-11-07 · Development

- Internal: a practice answer sent twice (a double press that got through, or a retry after a lost reply) is now one try. The quiz now tells the server which try it is, and the server returns the stored try instead of adding another. The score never moved; the count of tries and the history do not drift any more.
- Internal: two unit/browser tests that failed once each were traced and fixed in the tests: the lease-loss deadline test (a poll could claim the released job before the worker closed) and the answer analysis filter pill test (a late bar moved the pill 31 px between measuring and clicking).

## 1.7.14+38 — 2026-11-07 · Development

- Grammar Lab practice, the news article quiz, Daily French conversation and the word card quiz now use the shared quiz screen.
- New Grammar Lab content is click only; older typed checks open read-only, with « Voir la réponse ».
- The word card quiz fills its card.
- A word card opened above the shelf no longer runs off the top of a short screen.

## 1.7.14+37 — 2026-11-07 · Development

- Internal: listening's measure was calibrated; nothing changes for a learner.

## 1.7.14+36 — 2026-11-07 · Development

- New page « Mes tendances »: your results across attempts by target, as a chart and a table, with what keeps coming back and what to review next, each miss opening its question.
- Each attempt's page also shows a chart by part or by target. It reads what is already saved and calls no AI.

## 1.7.14+35 — 2026-11-07 · Development

- The queue, the sound player and « Demander au tuteur » now sit together: at the foot of the menu on a computer, and in a strip at the top on a phone. They no longer cover a page's buttons.
- The sound player appears only while sound plays or the voice is in use.
- « Demander au tuteur » has its own animation, which plays only when you reach for it or arrive at a page, at most every five minutes.
- Réglages can switch the job, sound and tutor animations between the colourful set and a plain ring and bars.
- A popup moves aside rather than letting any of these sit on its buttons, including the word card.
- The play button stays inside its box.

## 1.7.14+34 — 2026-11-07 · Development

- The limit on how many AI jobs run at once now holds if you lower it or pause while a job is starting.
- Changing the pause and the limit at the same moment no longer puts the limit back to its old value.

## 1.7.14+33 — 2026-11-07 · Development

- Internal: a timing test no longer fails by chance under load.

## 1.7.14+32 — 2026-11-07 · Development

- TCF level bands now match France Éducation International's official grid: A1 on /20 is 1, A2 is 2 to 5, and A1 on /699 starts at 101. Old attempts at those scores show the new level; their scores don't change.
- TCF Canada and TEF Canada formats and score tables now live in one place, with a source and check date beside each value.

## 1.7.14+31 — 2026-11-07 · Development

- Grammar quizzes, in the lesson's dialog and in the Studio, now use the shared quiz screen and results.
- Every answer is a click; old typed questions can only be read and no longer stop a quiz from ending.
- Keyboard shortcuts now work inside the dialog.
- Old listening build questions no longer show the answer on screen.

## 1.7.14+30 — 2026-11-07 · Development

- The vocabulary exercise studio and Essentials practice now use the shared quiz screen and results: choose, check, see why, and try again.
- Old saved exercises still open, and an old typed exercise opens read-only with its model answer.
- « Analyser mes réponses » is available on Essentials results.

## 1.7.14+29 — 2026-11-07 · Development

- The quiz history now shows what you answered, with the quiz's own number and the words, and says so plainly when an answer can't be matched.
- Retrying after a lost connection no longer saves the same quiz attempt twice.

## 1.7.14+28 — 2026-11-07 · Development

- Link lessons: a YouTube lesson that was stopped and started again now still gets its sentences made from the captions.

## 1.7.14+27 — 2026-11-07 · Development

- Revision and flashcards now use the shared quiz screen and results; a pick still grades at once, and flashcards and « Je ne sais pas » still work.
- Going back from Analyser no longer loses your revision results.
- Flashcards no longer turn over to an empty back.
- A mixed revision session now opens in Analyser, and the setup's answer count stays right after leaving a quiz.

## 1.7.14+26 — 2026-11-07 · Development

- The quiz under a lesson now uses the shared quiz screen and results: choose, check, see why, and try again.
- The test keeps its clock, pause and new series, and old unfinished tests still open where you left them.
- Each earlier attempt now links to its page of answers, and the history no longer overflows on a phone.

## 1.7.14+25 — 2026-11-07 · Development

- Listening's new generator, still switched off for learners, checks sorting questions without seeing the answer and flags a day's words missing from the document.

## 1.7.14+24 — 2026-11-07 · Development

- The old tutor is gone: the new tutor, full page and docked, is now the only one. Conversations from the old tutor still move into it the first time it opens on a device.
- Réglages no longer counts the old tutor's conversations and draft.
- A lesson preview no longer shows « Demander au tuteur » over it.

## 1.7.14+23 — 2026-11-07 · Development

- The job bar, the sound popup and « Demander au tuteur » now stay sharp and usable above any popup, so you can stop sound without closing it.
- A popup moves aside rather than letting one of them cover its buttons, and comes back afterwards.

## 1.7.14+22 — 2026-11-07 · Development

- The reading size cards now show each size growing in step, with room around them.

## 1.7.14+21 — 2026-11-07 · Development

- The tutor now suggests first messages from your plan, mistakes, words and the page you're on, and its history has a Notes tab and an archive.
- Pictures can be sent on connections that accept them.
- Backups include the tutor, and newer backups can be restored from the browser again.
- Reading size has a third, larger step that reaches reading text across the app.

## 1.7.14+20 — 2026-11-07 · Development

- Create an activity on a phone: the small step title no longer shows at heading size and pushes the first step out of its space.

## 1.7.14+19 — 2026-11-07 · Development

- Activities: a typed question with no answer no longer counts as wrong in your stored score or the mistakes the next activity builds on.
- New activities, practice, revision, lesson quizzes, Studio and word exercises now offer click formats only; old typed questions still open.

## 1.7.14+18 — 2026-11-07 · Development

- Fixed a rare failure when adding a word or starting an AI request while other work was finishing: the request could fail with a connection error, or a paused word's request could fail when it should wait.

## 1.7.14+17 — 2026-11-07 · Development

- Tutor: the wait line now says what the tutor is really doing, checking or rewriting its quiz.

## 1.7.14+16 — 2026-11-07 · Development

- Samples for the queue, sound popup and tutor entry on a review page, with one shared way to stay usable above popups.

## 1.7.14+15 — 2026-11-07 · Development

- Activités now run reading, listening and practice questions on the new quiz, with the shared results; everything is click and choose, with no dragging.
- Old typed questions with no click form show read-only, with any saved answer still corrected as before.

## 1.7.14+14 — 2026-11-07 · Development

- Analyser mes réponses: AI actions now use the shared AI icon, and buttons that only open saved answers keep the analyser's own icon.

## 1.7.14+13 — 2026-11-07 · Development

- The premium voice now shows what it costs in plain words and asks before spending anything, on activities, lessons and a speaking line you choose to hear.
- It never opens preselected, and Réglages sets which voice is offered first, with credits and how a version is prepared.
- When a recording stops, resuming says what it would cost and warns if a block could be paid twice.
- Answer choices in speaking step 1 are voiced by the premium voice.
- The news recording, its signature and the voice lab's paid trials now show what they cost and ask before spending credits, like every other premium voice.

## 1.7.14+12 — 2026-11-07 · Development

- Tutor: the new tutor is now live on this branch, at /tutor and docked beside every page with the lesson still readable, sharing one conversation.
- Every "ask the tutor" button, the selection toolbar, the word menu and wrong quiz answers open it with what you're looking at attached.

## 1.7.14+11 — 2026-11-07 · Development

- Tutor (not visible yet): a quiz that fails its check gets one rewrite and one recheck before it's removed, and the wait line says what the tutor is doing.

## 1.7.14+10 — 2026-11-07 · Development

- Analyser mes réponses, behind its option: per-question AI analysis on click, with the reasoning as a step diagram, numbered passages highlighted in the source, and its own wait and retry for each question.
- Analyser mes réponses, behind its option: plain messages for a limit, a refused sign-in or Stop, and free reopening.
- Old heard-gaps questions are no longer wrongly flagged, and the analysis uses the learner's level.

## 1.7.14+9 — 2026-11-07 · Development

- Old AI queue removed: earlier requests stay visible and can be cleared, but can no longer be retried; any left unfinished now show as failed.

## 1.7.14+8 — 2026-11-07 · Development

- A request that arrives just after an activity was saved no longer starts a second paid call or replaces the saved exercise.

## 1.7.14+7 — 2026-11-07 · Development

- Tutor (not visible yet): every reply part rendered in the chosen design.
- Tutor (not visible yet): start an activity, open a lesson, add a task to the plan and save a note, each only on the learner's click.
- Tutor (not visible yet): each quiz reread by AI first, and removed with a short note if it fails.

## 1.7.14+6 — 2026-11-07 · Development

- A lesson with no audio can now be given a voice, and a lesson with real audio keeps it, with any voice as a choice beside it.
- Text following, jumping to a sentence and repeating all follow the chosen audio.
- On a phone, the tools panel no longer covers the lesson.

## 1.7.14+5 — 2026-11-07 · Development

- Fewer false stops on click-only questions: words like « raconte » and « explique en » used as plain verbs no longer block a question.
- A second request for the same activity can no longer start a second paid call.

## 1.7.14+4 — 2026-11-07 · Development

- Job bar: only the new tutor's own turn is hidden from the bar; other jobs stay visible and clear of Cancel and the writing area.

## 1.7.14+3 — 2026-11-07 · Development

- Quiz results: in match, order and classify questions, your answer now sits beside the right one on a computer, so long questions take less room.

## 1.7.14+2 — 2026-11-07 · Development

- Tutor (review only, at /design/tutor/live): the new one-column page, with conversations saved in the database, a wait line with elapsed time and a cancel that really stops the job, errors that keep your question, and history search.

## 1.7.14+1 — 2026-11-07 · Development

- Quiz generators: Révision, Essentials, vocabulary quizzes and exercises, and new quizzes for a lesson can now run on the shared question pipeline, behind a switch that is off, so nothing changes yet.

## 1.7.13+48 — 2026-11-06 · Development

- Quiz sample: new results screen with one score, right, partial and wrong told apart, and a breakdown by part.
- Quiz sample: your answer beside the right one in every format, with À revoir and Tout filters.
- Quiz sample: a plain note where a choice wasn't recorded.

## 1.7.13+47 — 2026-11-06 · Development

- Generations are safer when the database is busy: a request is no longer repeated by itself.
- A Retry won't pay twice for a reply still on its way.
- Jobs no longer get stuck after a slow save.

## 1.7.13+46 — 2026-11-06 · Development

- Paid audio is no longer lost when a job fails: each block is kept as it's made, and a retry pays only for what's missing.
- When a block may already have been paid for, the retry asks first.

## 1.7.13+45 — 2026-11-06 · Development

- YouTube lessons: videos whose automatic captions have almost no punctuation now get proper sentences before the lesson is built (one extra AI step), so rows, translations and quoted proofs follow real sentences.
- A video with no French captions now says so first.

## 1.7.13+44 — 2026-11-06 · Development

- Labelled buttons and round icon buttons that sit beside a button capsule are now the capsule's height, in the tutor samples, Easy News, Daily French and Text analysis.

## 1.7.13+43 — 2026-11-06 · Development

- Tutor (not visible yet): typed replies, a warmer French-only prompt, what the tutor can see, and conversations and notes saved in the database, added beside today's tutor.

## 1.7.13+42 — 2026-11-06 · Development

- AI requests now run as jobs in one list: the generations bar reads everything from one place.
- Stop, Retry and Pause work the same for every kind of job, including « Tout arrêter » for staged generations.

## 1.7.13+41 — 2026-11-06 · Development

- Tutor samples: three directions for the mini and full tutor on a review page, with a remove button for attached items, a one-line wait with elapsed time and cancel, and a charcoal send button in the shared kit.

## 1.7.13+40 — 2026-11-06 · Development

- Create a lesson: reading, writing and speaking exercises can now be made on the new generator, one switch for each. Every switch is off, so nothing changes yet.

## 1.7.13+39 — 2026-11-06 · Development

- Quiz sample: a wrong built sentence now shows your words plainly, in the order you placed them, next to the expected sentence.

## 1.7.13+38 — 2026-11-06 · Development

- Analyser mes réponses, behind its option and not yet on any screen: an AI analysis of each question, saved so reopening it is instant and free.

## 1.7.13+37 — 2026-11-06 · Development

- Quiz sample: the other question formats on the shared quiz frame: put steps in order, sort statements into groups, match clues with words, fill the gaps of a dialogue, message or text, build a sentence from words, and say a sentence aloud.
- Quiz sample: old typed answers can be read next to the right ones.

## 1.7.13+36 — 2026-11-06 · Development

- YouTube links: videos whose captions failed because of extra translated caption tracks now import.
- A machine-translated French track is no longer used as the video's French.
- Sound notes such as [Musique] no longer appear in the text.
- A video over 30 minutes now says so in French.

## 1.7.13+35 — 2026-11-06 · Development

- New FrenchPrep logo in the sidebar, the footer, the news broadcast, the browser tab and a phone's home screen.
- The logo plays a short animation the first time you open the app in a session, and none under reduced motion.
- A matching loading animation for short waits.

## 1.7.13+34 — 2026-11-06 · Development

- Leçons à partir d’un lien (derrière l’option link-lesson) : un seul champ pour un lien, un texte ou un fichier audio ; la leçon s’ouvre aussitôt et se remplit sous vos yeux, avec « Réessayer » pour chaque partie et « Arrêter ».
- Les messages d’erreur YouTube sont en français.

## 1.7.13+33 — 2026-11-06 · Development

- Quiz sample: new question layout with one skill label, a situation box only for real situations, full-width answers each with their own sound and translation, and the right answer shown after correction. Grammar questions no longer show the question itself as 'La situation'.

## 1.7.13+32 — 2026-11-06 · Development

- Réglages : une question indique si vos phrases d’oral sont au féminin, au masculin ou sans préciser.

## 1.7.13+31 — 2026-11-06 · Development

- Nouvelle page Analyser mes réponses : pour une tentative corrigée, chaque question montre votre choix, la bonne réponse, les explications enregistrées et le passage du document, sans IA.

## 1.7.13+30 — 2026-11-06 · Development

- Audio studio and speaking workshop moved onto the shared design system: frosted panels, shared motion, tokens for every colour, icon tooltips; « Nouvelle version » now waits for the voice account so a quote can no longer vanish.

## 1.7.13+26 — 2026-11-06 · Development

- Link lessons (behind the link-lesson flag): questions now come first, from the source itself, with each answer's proof in a real sentence; a very short source says it's too short for questions instead of failing, and a saved choice can no longer skip them silently. The question depth choices in the lesson creator are now proper buttons with a visible selection, instead of plain text running together.

## 1.7.13+22 — 2026-11-06 · Development

- Les erreurs de la voix premium disent maintenant si réessayer peut aider : trop de demandes (patientez), crédit épuisé (inutile de relancer), clé à vérifier dans Réglages, demande refusée, ou service surchargé (nouvel essai automatique discret, seulement dans ce cas) ; quand un crédit a peut-être déjà été utilisé, rien n'est renvoyé et la note vous invite à vérifier votre solde.

## 1.7.13+21 — 2026-11-06 · Development

- The app no longer shows an error page when browser storage is blocked; the tutor falls back to its default level.

## 1.7.13+20 — 2026-11-06 · Development

- The generations bar no longer reopens over the page after a reload; it stays a small pill that says « N en cours ou en attente » or, in red, « N n’a pas abouti », and remembers if you open or collapse it.

## 1.7.13+19 — 2026-11-06 · Development

- Une leçon créée depuis un lien peut s'ouvrir en partie prête : ce qui est terminé reste disponible, et une note en français indique ce qui manque (derrière l'option link-lesson).

## 1.7.13+17 — 2026-11-06 · Development

- Audio transcription: when your connection can't listen to audio, or the transcription fails, you now get a clear French note instead of a generic error, and a lesson that already has its text keeps it (without timing).

## 1.7.13+16 — 2026-11-06 · Development

- A YouTube lesson's captions now join into whole sentences, each with its start and end time, instead of one row per caption fragment of a few words.
- A caption file or transcript longer than the lesson limit now gives a shorter lesson, cut after the last whole sentence that fits, with a warning, instead of refusing the import.
- A YouTube import downloads the captions and the audio at the same time instead of one after the other.
- A YouTube import that fails no longer leaves its audio file behind.

## 1.7.13+13 — 2026-11-06 · Development

- Fixed saving a word in a lesson within the first moments after the page opens: the card was saved but its full details were never requested, because the save used the AI connection as it was before the page had read it. It now waits for the connection first.

## 1.7.13+11 — 2026-11-06 · Development

- Search (the palette and the « Rechercher partout » entry), the audio pill, the generation queue and job bar, the word card, the learning help panels and the Expression orale home now take their colours, shadows and glass from the app's shared design system.
- The search palette, the saved-explanation dialog and the word card use the app's shared glass and backdrop instead of their own blur; the help panels in the « Épuré » reading style use the shared glass too.
- Search results take their category colours from the shared category tones; the news and list results are no longer typed-in hexes.
- The word card keeps a neutral accent wherever it opens: it no longer picks up the colour of the page it sits on, and its tag chips use the shared category tones.
- The queue panel's error text, hover and focus colours use the shared tokens, and its dark-mode copy of the palette is gone.
- The audio pill's buttons and the word card's 24 icon buttons use the shared tooltip, and 7 more word-card tooltips (status, difficulty, translation helps, nuance, « Réviser ce mot ») do too; the old hand-made tooltip class is gone from the word card and the pill.
- The word card's favourite star and sentence-score stars take their colours from tokens; the smoke behind its header reads the theme's violet instead of a typed-in one.
- The Expression orale home uses the speaking competence colour (a stronger orchid than before) for its accent, mode icons and headline dot.
- Search, the audio pill, the queue, the word card and the help panels use the shared icons for add, close, check, play, pause, stop, listen, record, restart, delete and the AI mark.
- Fixed the Daily French « message audio » test reading the attempt id before the page had added it to the address (it failed about a third of the time).
## 1.7.13+7 — 2026-11-06 · Development

- Daily French, Actualités (the edition, the reader, the daily summary and the broadcast) and Analyse de texte now take every colour, shadow and button from the app's shared design system instead of their own copies of the palette.
- News rubriques and Daily French situations get their colours from a new family of eight shared category tones, with a lighter tone in dark mode, instead of colours typed into each screen.
- The news broadcast keeps its always-dark studio look, now from seven shared stage colours that stay the same in both themes.
- The news dialogs (summary, archives, add an article) and Analyse de texte's history dialog now use the app's shared dialog glass and backdrop; the broadcast keeps a darker veil.
- The « À la une » badge on a news photo follows the theme: a dark pill in dark mode instead of a white one with dark text that read as 1.2 : 1.
- Fixed the broadcast's play button in dark mode, which lost its white circle.
- Retry, save, validate and « Aujourd'hui » buttons in the news reader, the news home, Analyse de texte and Daily French now have a leading icon like the other buttons.
- Daily French and the news reader use the app's shared icons for add, delete, play, close, check and the like; the sparkle that stood for « Parler de ses projets » is now a rocket, because the sparkle means AI.
- The two listening buttons in the news reader no longer carry the old hand-made tooltip class under the shared tooltip.

## 1.7.13+4 — 2026-11-06 · Development

- Fixed AI work slowing itself down: a normal long draft running among quick checks was mistaken for a stalled connection, which cut how many AI calls could run at once.

## 1.7.13+3 — 2026-11-06 · Development

- Fixed the listening and reading mission text that told the quiz to answer « en le citant », which no click quiz can do and which made the quality check reject listening activities. It now asks only to choose, put in order or sort the answers the document supports, and saved plans get the new text too.
- A saved plan's old mission text (the day's written task, or the old « en le citant » wording) no longer reaches the model that writes a listening, reading, vocabulary or grammar activity; the drafting prompt now gets the same click version of the mission as the quality check.
- Fixed the listening quality check throwing away a whole verdict when it wrote a defect as a structured note instead of a sentence: it was asked again and could answer with a clean pass, so a draft with real problems could be kept unrepaired. The remark is now kept as one sentence, and the check is told to write sentences.
- The listening quality check no longer takes an ordering question (stored as typed_gap with an ordering task, no options) for a typed answer.
- A listening draft with a typed answer (a typed_gap question with no ordering or sorting task) is now refused before the quality check, with the clickable ordering or a four-option question named as the fix, and the drafting prompt says so too.

## 1.7.13+2 — 2026-11-06 · Development

- Planifier now uses the app's neutral accent instead of indigo: the progress ring is one neutral colour instead of a pink, violet and blue gradient, and the other accent touches (target icon, focus dot) turn grey.
- Planifier's dark mode: the competence tile in an activity's instructions is a tinted tile instead of a pale white block, and dialogs dim and blur the page behind them like every other dialog.
- Activités and Révision now take every colour from the app's colour set; the main buttons (Générer ma révision, Créer une activité, the selected filter) are the neutral primary, which is a light pill in dark mode.
- Wrong-answer and partial-answer colours in revision and planned activities now use the app's shared warm tones.
- The AI-preparation screens and the listening player use the app's gradient colours instead of their own purple and beige.
- Planifier, Activités and the grammar lessons now use the app's shared icons for add, delete, restart, play, close, check and the AI mark.
- Fixed unreadable text in dark mode on the disabled « Générer ma révision avec l'IA » button and on the selected filter's count.

## 1.7.13+1 — 2026-11-06 · Development

- Merged the study app's 1.7.10 work (Répéter icon bar, exact audio line boundaries, recording chosen lines, speaking generation fix, listening continuation, « Apprendre » answer choices in prepared audio) into the overhaul. The new voice-choice notices and the audio quote say « voix premium » instead of naming the provider.

## 1.7.12+30 — 2026-11-05 · Development

- The sidebar is now one frosted surface that follows the « Verre » slider, in light and dark, with its hand-set colours and gradients replaced by the app's colours.
- The dashboard's panels, the top bar and the footer now use the app's colours instead of their own copies, and the « Créer » button and its menu use the shared button and glass.
- « Le mot du jour » now uses the same font as the rest of the app and sizes the word so even a long one stays on one line, including on a phone; its dark-mode card is a dark surface close to the old one.
- Fixed the tutor's header in dark mode, which showed unreadable dark text on grey; the tutor's launcher, panel and « Idées IA » button now use the app's colours in both themes.
- Fixed Planifier in dark mode: the week bars and the competence tiles were pale white blocks, and a dark band showed behind the Aujourd'hui, Semaine and Mois tabs.
- Fixed the « Suivante » button in a planned activity pointing backward.
- Fixed the question badge in a planned activity: it showed the grammar icon for every competence and « Vocabulaire » for speaking or writing activities; it now shows the competence the question trains.

## 1.7.12+28 — 2026-11-05 · Development

- Planifier's skill chips, filters and progress bars now say Écoute, Parole, Lecture, Écriture, Grammaire and Vocabulaire instead of « Oral » and « Écrit », which read as either skill.
- The tutor's quick-create buttons now read Écoute, Lecture and Écriture, with the competence icons, instead of « Oral », « Lecture » and « Écrit ».
- The listening player, listening answers, audio lab, grammar marks, series creation and series preview now use the approved competence colours instead of the old ones, and their solid buttons show readable text in dark mode.
- The speaking home's three practice cards now use the speaking colour.
- In a planned activity, buttons and the correct-answer mark that use the competence colour now stay readable in dark mode.

## 1.7.12+27 — 2026-11-05 · Development

- Redesigned the typing-suggestion popup: calmer frosted surface, one clear group each for words, expressions and constructions with their own icon, and a small Tab key on the selected suggestion.
- Replaced the popup's keyboard hint with a tidy line (↑↓ choisir · Tab insérer · Échap fermer) that gives way to the explanation of the selected suggestion.
- Gave the typing popup a soft enter and exit motion and a gentle selection highlight; with « Réduire les animations » it only fades.
- Fixed the typing popup jumping when you hover a suggestion: the explanation area now keeps a fixed height, so rows no longer move under the pointer and a click lands on the row you chose.
- Fixed the missing popup after a two-letter opening word such as « au » following a comma: « au contraire » and common words like « aussi » are offered again.
- Added the Papier graphics: original cut-paper scenes with one recurring sparrow for each of the six competences. They appear only on the design samples for now; real screens get them when they are rebuilt.
- Added graphics for empty, success and error states, in the same style.
- Added a shorter version of each graphic for small sizes, without fine detail.
- The graphics take their colours from the competence and the theme, and stay still when animations are reduced.
## 1.7.12+25 — 2026-11-05 · Development

- Switched the AI-generating, queue and voice animations to the new original set (merging orb, beads, speaking and listening waves), painted from the app's colours and repainted when you change theme or accent. The old stock animations are removed.
- Below 40 px the generating mark now uses the beads animation instead of the merging orb, which turned into a blob at small sizes.
- The « Verre » slider now changes the floating audio player and the generations panel: moving it from clear to frosted changes how much they blur the page behind.
- Floating audio player and generations panel now follow the app's colours in light and dark, without their own hand-set colours.
- Confirmation questions (delete, start again and similar) now use the shared confirmation with round cancel and confirm buttons.
- Fixed dialogs, menus and tooltips never playing their opening and closing animation; with « Réduire les animations » on they now fade in 100 ms.
- Expression orale is now orchid and Expression écrite terracotta, each with a lighter tone in dark mode; competence tints are slightly lighter so text on them stays readable.
- Fixed the « Mes leçons » cards: in dark mode they were white with pale, unreadable text, and their « Ouvrir » link was barely visible.
- Added spacing and icon-size scales for the design system.
- The design sample pages (/design) now answer « page not found » in the production app.

## 1.7.12+24 — 2026-11-05 · Development

- Fixed the page footer drawing over the « On parle de quoi ? » dialog in free conversation: the dialog was trapped inside the workspace's stacking layer, so it now opens above the whole page (the sidebar and tutor button dim behind it as well).
- The generations queue now reopens by itself after a reload only while work is running or has failed; when nothing is running it stays closed.
- Gave the news broadcast's play button its own label « Relancer la lecture » once the journal has ended, so it is no longer confused with « Revoir le journal » on the end screen.
- Raised the number of Codex AI calls that run at once from 4 to 6 (Gemini CLI stays at 2). The automatic backoff on stalls and limit errors is unchanged.

## 1.7.12+22 — 2026-11-05 · Development

- Old listening activities no longer tell you to summarise or take notes in their steps; they now ask you to listen, spot details and check your understanding.

- Changed the competence colours across the app to one approved set, with a lighter tone of each colour in dark mode so labels and icons stay readable. A few screens with hand-copied colours keep the old ones until they move to the new design system.
- Tooltips on buttons now wait 300 ms when you hover, and appear at once with the keyboard, so passing the pointer over a row no longer flashes labels.
- Rounded tooltip corners slightly, as part of giving every tooltip one look.
- Added a « Verre » slider with a live preview in Réglages › Apparence. It saves your choice, though most screens won't show it until they move to the new glass.
- Kept the « Verre » setting when you change the theme or accent colour, and when you restore a backup.
- Fixed unreadable white text on solid competence-coloured buttons and marks in dark mode.
- The generation animation and the voice animation now stop on a still frame when « Réduire les animations » is on in Réglages, not only when the device asks for it.
## 1.7.12+20 — 2026-11-05 · Development

- Added `npm run report:usage`, a command-line report of AI use and errors per feature: requests, failures by type, retries, stopped requests, waits and time, with a weekly trend and the features that are both heavily used and often failing. It imports the study app's saved requests as the "before" (read only, with unnamed requests identified from their prompts) and reads this version's call log for the "now". It holds no prompt or reply text and shows nothing on a learner screen.
- Every planned activity now carries a format contract: listening, reading, grammar and vocabulary only take clicked answers, the writing workshop takes a written message and the speaking workshop takes no recording and no AI scoring.
- Listening, reading, grammar and vocabulary steps no longer show the day's written task (such as « Écrivez à l’agence… »); they show a click version of the mission instead, so a mission can't ask a click-only activity for a note or a summary.
- Written deliverables, steps and guidance that the AI wrote for a click-only activity (note de synthèse, résumé, tableau, récit, « Rédigez cinq phrases »…) are replaced when the plan is prepared by a clear quiz-based result and steps.
- The plan check refuses a planned click-only activity that asks for writing; plans saved before this change are left as they were.
- The listening quality check is told the answers are clicked, so the missing written work is no longer judged as a mission defect.
- Replaced « notez » in the review and simulation-debrief steps with wording that matches clicked answers.
## 1.7.12+17 — 2026-11-05 · Development

- Added seven original animations in one liquid-glass style, for AI generating, the queue, voice speaking, voice listening, a right answer, results and ready. They are not on any screen yet.
- Added a shared animation colour palette to the design tokens, applied when an animation loads, so colours follow the theme.

## 1.7.12+15 — 2026-11-05 · Development

- Replaced raw service errors (provider JSON, proxy pages, English text such as "did not reply within 120 s") with one French sentence per case: service busy, limit reached, request interrupted, empty reply, timeout, connection to check, and a general one.
- Added Réglages › Diagnostic with the speech hardware status, the processor choice (GPU, automatique, CPU), the active transcription model, recent AI tasks with their technical details and original errors, and a list of recent request errors.
- Removed the hardware card from the speaking home and the processor and transcription-model choices from the speaking audio menu; its title is now « Audio et voix » and it points to Réglages › Audio et voix for transcription.
- Removed the « Détail technique » fold-out and the model line from the generations list; it shows a plain sentence only.
- Shortened the full-analysis footer to « Analyse enregistrée » and dropped the credits sentence from the regenerate note.
- Replaced the engine, GPU and CPU line of the listening preparation with « Voix en préparation ».
- Renamed ElevenLabs to « voix premium » in the news audio studio, the activity audio studio and the speaking activity, and « Local · VoiceDesign » to « Local · Voix décrites ».
- Replaced « Écouter avec Chatterbox TTS » with « Écouter le modèle » and « Erreur serveur (n) » with a plain sentence in the guided speaking lesson.
- Removed the word « JSON » from pasted-answer prompts in Actualités, Daily French words and the text analysis.
- Replaced « enregistrement serveur » with « enregistrement » in the local-copy notice of scheduled activities.
- Fixed a vocabulary series failing again and again on a required plural such as « les charges » when the saved card is « la charge ».
- Free conversation now uses the AI connection you chose and, if it fails, shows a clear error instead of an invented reply and score. With no connection chosen it asks you to pick one.
- Fixed grammar activities reporting that the AI took too long when they had only been waiting their turn; the time limits now start when the AI call starts.
- Retrying a background request in the generations bar no longer pays for a new AI answer nobody reads; it finishes from the saved answer or says it can't be retried alone.
- « Tout arrêter » now also stops background preparation of upcoming activities from starting the next one.
- Fixed the mini tutor running translations and example questions at medium reasoning instead of low.
- An editorial review rejection that doesn't say how serious it is no longer blocks an activity as critical; only a stated critical defect does.
- Kept earlier errors when retrying a request in the generations bar, and what a request was before it was cleared.
- Fixed more saves on Windows (listening audio, news audio and images, voice versions, Audio Lab anchors, saved keys) that could fail while a page was reading the same file.
- Raised Codex's simultaneous AI calls from 2 to 4, with automatic backoff when a call stalls.
## 1.7.12+15 — 2026-11-05 · Development

- Typing suggestions no longer offer a saved or built-in phrase just because its letters match: a phrase that starts at the word you are typing must now fit the sentence. After « Tu m'as demand… » only « demandé » appears, not « demander au pharmacien » or « demandée ».
- After avoir the participle stays masculine singular (« demandé »); it agrees only when an object comes before it (« je les ai vus », « les lettres que j'ai écrites »). After être it agrees with the subject, including named people and noun phrases (« Elle est allée », « Ils sont allés », « Mes sœurs sont allées »), and « je » or « tu » get both genders.
- A finished word that fits the sentence is left alone: no « prise » after « j'ai pris », no « île » after « il », no « pour commencer » after « désolé pour ».
- Pronouns after a preposition are read as objects (« pour vous dem… », « de vous déran… »), so the suggestion is an infinitive, not a conjugated form.
- Infinitives are recognised after many more verbs and phrases (voudrais, pourrais, il vient de, être en train de, content de) and subjunctives after more triggers (heureux que, il est important que, craignent que).
- Verb tense follows the sentence: demain asks for the present or future, hier and « quand j'étais » for the imparfait, and « si + imparfait » for the conditionnel. Verb forms for the wrong person or number are dropped, not just ranked low.
- Adjectives agree with the noun before them (« des plats traditionnels », « mes salutations distinguées »), and a noun is expected after « de nombreuses », « beaucoup de » or a determiner.
- Typos and missing accents recover better: words one slip away are searched across the whole dictionary, and « soeur » or « coeur » are understood as « sœur » and « cœur ».
- Rare dictionary forms (passé simple, obscure words) no longer fill the list when a common word fits, and 1,500 more everyday words are ranked as common.
- Numbers, determiners, pronouns and conjunctions can now be completed (« trois », « plusieurs »).
- « Être d'accord » now completes « accord » after « d'… ».
- Suggestions are slightly faster: a typical request takes about 2 ms and the slowest few percent under 15 ms.

## 1.7.12+9 — 2026-11-05 · Development

- Fixed Audio Lab tests on Windows failing or starting a second identical run when a save landed while the page was reading that run's file; the save now waits for the read to finish.
- Stopped the listening player downloading the same recording twice while preparing it; it now reuses the copy it already has.
## 1.7.12+8 — 2026-11-05 · Development

- Named background AI requests in the generations list by what they do, such as « Rédaction d’une activité », instead of the generic « Génération IA ». Requests saved earlier show « Ancienne requête IA ».

## 1.7.12+7 — 2026-11-05 · Development

- Fixed the correction table of gap-filling dialogues: after correction it compared each gap with its first option, so correct answers could be shown as wrong. Each gap now carries its own answer key once corrected.

## 1.7.12+1 — 2026-11-05 · Development

- Added staged generation jobs to the generations bar: each shows its current stage and step count, a plain failure sentence, and a Réessayer button that keeps finished stages. No provider or model is shown.
- Fixed the generations bar summary reading "1 prêtes"; it now reads "1 prête".

## 1.7.11+9 — 2026-11-04 · Development

- Fixed grammar-lab buttons ("Créer une nouvelle version", "Régénérer", "Renouveler ces exemples") that could stay greyed out after a page load because the connection state was read before the page finished loading.

## 1.7.11+8 — 2026-11-04 · Development

- Kept activity regeneration in progress after a restart instead of reporting a false failure while its unreadable saved content is being replaced.
- Made writing correction and assistance reject empty linked activities with the same Recréer guidance as other unreadable saved content.
- Hid the server-saved connection footer when the connection setting cannot be read or saved.
- Showed a successful connection confirmation once instead of repeating it above and below the actions.
- Made connection test results and error messages as readable as the panel’s help text in dark mode.
- Restored readable dark faces for revision flashcards, including flipped cards.
- Restored readable dark Essentials colour rows without changing their teaching swatches.
- Removed the opaque dark strip behind word-card level and word-type labels.

## 1.7.11+7 — 2026-11-04 · Development

- Removed decorative greens and faint green tints from light and dark surfaces, borders, highlights, focus rings and shadows throughout the app; reading teal and answer feedback retain their existing colours.
- Replaced green decorative gradients, including the skill landing heroes, with solid neutral colours without changing layouts.
- Made the Forest appearance swatch, unknown-skill and daily French accents neutral.
- Preserved the real Essentials teaching colours, including vert, turquoise, olive, jade and cyan; decorative fallback surfaces remain neutral.
- Restored the revision flashcard heading rule and the original highlight cascade priority; word-card context highlights use visible neutral fills in light and dark.
- Replaced muddy word-card header puffs with blue and lilac and a cool pale glass wash.

## 1.7.11+6 — 2026-11-04 · Development

- AI connection choices are saved on the server for all browsers; an older browser choice is imported once, and queued jobs keep the connection selected when they were created.
- AI settings now show the current connection with Test and Change actions, with model and test duration under Diagnostic.
- A failed connection-settings read now offers a Retry action; corrupt saved provider metadata no longer blocks queued requests.

## 1.7.11+5 — 2026-11-04 · Development

- An unreadable saved activity now offers a French « Recréer » action using the shared primary control.
- Malformed previous versions no longer block history, thread context, preparing another activity or creating a new version.
- Writing, speaking notes, grading, copying and audio now read saved activities through the tolerant reader; newly generated content keeps strict validation.

## 1.7.11+4 — 2026-11-04 · Development

- Saved activities now have a versioned, tolerant reader; older content can be read without applying today’s draft quality rules.

## 1.7.11+3 — 2026-11-04 · Development

- All AI connections now run through the new provider code, so errors are clearer and limits, retries and time limits come from the central settings.
- Sending audio, files or an image to a connection that can't read them now gives a clear error. Before, the attachment was silently ignored and the AI answered without it.
- Retrying a failed activity now really writes a fresh draft. Before, the retry could repeat the draft that had just been rejected.
- A queued job that takes more than 5 minutes is no longer marked failed while its work carries on.
- Resuming a job no longer pays again for AI calls that had already succeeded when parallel calls come back in a different order.
- A reply that was cut off is now reported as cut off and repaired as such. An empty reply is asked again without using a repair round.
- Link lessons now accept a reply with text around the JSON or an extra closing bracket, as activities already did.

## 1.7.11+2 — 2026-11-04 · Development

- Codex and Gemini CLI now run at most two AI calls at once, even if "Simultaneous AI requests" is set higher, because more calls often stalled. You can change this with `maxParallelCalls` in `data/generation-settings.json`.
- When a provider reports a usage or rate limit, the app halves how many calls it runs at once and waits 30 seconds before starting another, then builds back up as calls succeed. Other providers keep working during that wait.

## 1.7.11+1 — 2026-11-04 · Development

- Codex now writes activities and checks them at medium reasoning instead of high, which should make them faster. Grading your own answers stays at high.
- AI models, reasoning, time limits, token caps and retries now live in one per-provider, per-stage configuration. You can change them in `data/generation-settings.json` or with environment variables, and existing `FRENCHPREP_CODEX_*` overrides still work.

## 1.7.10 — 2026-11-05

- Updated the transitive HTTP server dependency to fix a static-path middleware bypass advisory.
- Fixed gap-answer review to read expected answers from saved feedback, so corrections remain available without exposing solutions in unanswered questions.

- Prepared activity audio now includes every distinct answer choice in « Apprendre » as a saved clip in the learner’s voice; the quote includes those choices before generation.

- Saving a custom vocabulary series now commits the series before linking word-family cards, avoiding transaction timeouts during « Enregistrer et ouvrir ».

- Story “Mots du jour” chips now keep leading articles such as « une » inside the rounded clickable word pill.

- Listening line replays and loops now cut in the real pause between voices, like the speaking audio, so they no longer carry the start of the next line.
- Planned oral activities now describe the workshop steps (learn, repeat aloud, play the scene, simulate) instead of asking for a recording, re-listening and a second take; activities already planned show the new steps too.
- Redesigned the Expression orale home in the refreshed style: a neutral hero with your session stats and microphone status, and three practice cards (prepare what to say, free conversation, lessons and exams).
- Replaced the green-tinted light palette with a neutral one, with a charcoal accent like the primary actions; competency colours are unchanged.
- New oral versions now also bring back the expressions you revealed instead of rebuilding them, and one self-check you left unticked, at most four items in all.
- In Répéter, you can mute your own lines so only your partner speaks and you say yours in the pause, and touch any line to continue from it.
- Added a « Sans texte » level to Répéter, where your turn shows nothing but « À vous ».
- Jouer la scène can now add an unplanned follow-up question from your partner on some moments: you answer freely, then see one possible answer.
- The oral summary now lists the expressions you did not rebuild from memory, each with a + button that adds it to your vocabulary with a full card so it comes back in Révision.
- When you choose a different natural way than the model line, an ElevenLabs version now offers to record just those lines in the same voice (a few credits, only on request); until then they keep the app voice.
- Rebuilt the Répéter controls as one bar of icons with tooltips: one round play button, toggles for slow speed, long pause and muting your lines, and icons for the four text levels, with a line summarising the current settings.

- While you rebuild a moment's key expression from memory, the ways to say it are hidden so they cannot be copied; they return with their notes once the expression is checked or revealed.
- Removed the translate button from the rebuilt key expression, whose English is already shown just above it.

- Generated speaking audio now cuts each line in the actual pause between voices, measured on the recording: ElevenLabs line boundaries can be up to 0.2 s off, which let the start of the next line leak in and clipped the first syllable of some lines.

- Replaced the green-tinted base dark palette with the neutral one used by the refreshed pages, so older screens and windows such as the grammar lesson no longer show green backgrounds, borders or accents in dark mode.
- In dark mode, the former green accent now appears as the neutral default; the blue, violet and terracotta accents keep their colours and competency colours are unchanged.

- Removed the remaining dark-mode boxes: a second legacy rule painted every line whose class contained « -popover », « -card » or « -panel » (such as the word card's pronunciation and translation); now only the outer card, panel or popover is painted.
- Activity titles on Planifier cards no longer show a dark box or a box on hover in dark mode.

- Removed the darker boxes behind titles and rows inside cards in dark mode: the legacy dark-surface rule now paints only the outer card, not text and rows nested inside it.
- The word card's sections now share its frosted glass in dark mode instead of showing as solid boxes.
- Made the word card's « Ajouter » button a light primary button in dark mode, with a visible hover, instead of black on black.

- A « Nouvelle pratique » of a planned listening now continues the story you already worked on: the next scene, with new facts and the day's words, instead of an unrelated situation.
- Characters can leave, come back from an earlier episode or join as the story needs; anyone who returns keeps the same name, gender, face and, when generated, ElevenLabs voice.
- The listening quality check now judges a continuation on what is new in the story rather than asking for different people or places.
- A conversation is no longer framed as a recorded message or announcement played by several voices.

- Fixed planned activities (speaking in particular) failing after six attempts because the quality review never saw the day's source documents and rejected facts taken from them as invented; the review now receives the same sources as the writer.
- Replaced earlier topic-specific workarounds (menus, portions, medical steps) with a general rule: facts may come from the mission or its source documents, nothing else; speaking repairs now keep the day's target words.
- Later activities of the day now build on the version of a source activity you actually completed, instead of a newer unfinished « Nouvelle pratique » version.

- Added an oral-activity repair for unsupported scenario details in `situation` and partner turns; it grounds fictional details in the spoken setup or removes them and excludes unprovided medical advice.

- Expanded targeted activity repairs to recognize missing evidence reported as “no dialogue or document,” “no content supports this,” or question labels such as Q2, so unsupported attributions are removed or grounded in the activity.

- Prevented generated activities from asking learners to recall an exchange or document that was never provided; targeted repairs now ground comprehension questions in supplied content or make each scenario self-contained.
- Added guidance to avoid presenting unsupported menu changes, portion details or medical instructions as facts from the mission.

- Removed the old green tint from the word card, word hover and text-selection bar in dark mode; they now use the neutral dark palette of the refreshed pages.
- Fixed the word hover and text-selection bar keeping a green tint in dark mode through their frosted-glass fill.

- Replaced the speaking marker button with a small, subtle switch beside its status line in the Expressions, Grammaire and Vocabulaire tabs.
- Grammar hovers in a speaking activity now show the grammar point's name as the heading with one short explanation, instead of a single long paragraph.
- Vocabulary notes now show one translation (on request), a very short explanation in simple French, and a + button that adds the word to your vocabulary with a full word card, using the sentence it comes from.
- Gave the ElevenLabs voice toggle its own sparkle icon, distinct from the audio studio button, with a highlight that slides between the app voice and ElevenLabs.
- The audio studio button now slides open in its own space when ElevenLabs is chosen instead of pushing the other header buttons; header buttons also give a slight press feedback.
- With ElevenLabs chosen, the partner's lines and your settled replies now play the generated audio in every step, Apprendre included; reply options and key phrases keep the app voice.
- Fixed generated audio lines whose clip could come from the wrong place in the scene before every reply was chosen.
- Fixed generated audio lines letting the start of the next line be heard: each line now stops precisely at its own end.
- Added a « Refaire l’analyse » button to the Grammaire and Vocabulaire tabs to prepare fresh notes, for example to get French explanations on notes made earlier.

- Redesigned the activity audio studio button as a round icon button that sits in the header's control capsule, with a small dot while an audio version is being generated.
- Gave every audio studio panel a frosted-glass look with soft open, close and step transitions (turned off when reduced motion is on) and matching light and dark themes.
- Reorganised the audio studio menu: each option now shows the current voice engine, how many recordings are ready, and the live progress of a generation in progress.
- Turned the voice engine choice into clear cards marked « Crédits » for ElevenLabs and « Gratuit » for the local and standard voices, with a selected check.
- Made the ElevenLabs credit balance and its refresh button easier to read, and gave each character's voice a row with its initial, a preview button and a change button.
- Recordings now show a status (En écoute, En cours with percentage, En attente, Interrompue), the selected recording is outlined, and delete is a round icon button.
- The cost step now shows the steps (interprétation, coût, audio), the estimated credits, your balance and the balance after generation (or a warning when it is too low), with an explicit « Plus tard » next to « Générer l’audio »; nothing is generated before you confirm.
- Explained Voice Director in the prepared interpretation: what it adds (emotion, rhythm, pauses), how many cues, and that the original lines stay unchanged.

- Expanded the speaking side card to four icon-only tabs (Mission, Expressions, Grammaire, Vocabulaire) with tooltips, each tab coloured by its competency when active.
- Added on-demand grammar and vocabulary notes for speaking activities: one AI call when you first open either tab, kept for the activity, quoting only words that appear in it.
- Marked expressions, grammar and vocabulary in the activity with three distinct styles (soft tint, dashed underline, bold colour), each switchable from its tab; grammar inside an expression or word keeps its own mark, with its explanation on hover.
- Made the ElevenLabs voice choice available from the start of a speaking activity instead of after every reply is ready.
- Removed a doubled full stop after the English hint when rebuilding a key expression.
- Gave each speaking marker a clear on/off look (filled when on, outlined when off) and a status line under the tab title: how many places it marks in the scene, « Marquage désactivé », or that the items do not appear in this scene's text.
- Labelled English translations in the speaking side card with a small EN tag and italics so they no longer read like the usage note beneath them.

- Combined Votre mission and Expressions utiles into one speaking side card, with a tab bar built into the top of the card (Mission first) and an underline for the active tab.
- Removed the separately scrolling speaking side panel; it now scrolls with the page.
- Useful expressions are now highlighted wherever they appear in the speaking conversation, with a highlighter button in the activity header to turn this off; reply options stay unmarked until you have chosen, so the highlight never gives the answer away.
- Added a conversation voice toggle to the speaking header: the free app voice is selected by default, and ElevenLabs becomes available once your replies are ready, opening the audio studio beside it.

- Moved Expressions utiles to the top of the speaking side panel, kept the panel in view while scrolling, and added an Expressions utiles button in the activity header that opens them right above the moment on any screen size.
- Tightened Expressions utiles into compact rows separated by a faint line, with their use directly under each expression.
- Explained the locked speaking steps under the stepper, with how many replies are ready.
- Moved the speaking audio studio into the activity header once every reply is ready; ElevenLabs is generated only when you choose it, and its voices play only the conversation (Répéter, Jouer la scène, Simuler, script), never the reply options, expressions or instructions.
- New speaking versions now bring back, in a new moment, the intentions where you first chose the trap.

- Rebuilt the Expression orale activity from scratch in the refreshed workspace style: a stepped workshop (Apprendre, Répéter, Jouer la scène, Simuler) with a conversation thread, a side rail for the partner, your mission and useful expressions, and no checkboxes, dropdowns or green accents.
- Each speaking moment now offers two natural ways to say it and one trap, each explained once tried; your chosen way becomes your own script line, with listen, translate and word hover on every option.
- Added a key-expression rebuild from word tiles, a delivery tip (liaison, intonation, rhythm) and a « Je l’ai dit à voix haute » marker for each moment; nothing is recorded or scored by AI.
- Added Jouer la scène: your partner speaks, you answer from the intention alone against a countdown ring, then compare with your line.
- Reworked Répéter with measured repetition pauses (short or long), playback speed, and fading levels down to the intention alone with per-line checks.
- Simuler now pairs the exam timer with the partner's prompts (or your plan for a monologue), a copyable role card to practise with a real person, and an unscored self-check.
- Added a summary showing moments found first time, expressions rebuilt from memory and lines said aloud, with your full script to copy.
- Speaking activities created before this change open with their original reply as the single natural way.
- Placed Expression orale on the same row as the other skills in Nouvelle pratique, with an oral task picker matching the writing one.
- Redesigned Expression orale › Préparer ce que je dis as a full page with exam tabs, task cards, level and duration pills, an optional theme and a four-step overview, defaulting to the planner's exam and level.

- Extended item-by-item answer comparisons to conversation-gap questions as well as listening-gap questions.

- Reworked fill-in-the-blank review feedback into numbered, item-by-item comparisons with clear correctness markers.

- Made grammar translation controls circular and vertically centered like their neighboring audio controls across grammar views.

- Corrected standalone auxiliary highlighting across all grammar-studio sentence sections, including conversation examples and previously saved lessons.

- Corrected grammar-studio auxiliary highlights to bind to standalone words instead of matching the same letters inside preceding names or words.

- Randomized the word-card aura to a softly blended pair of skill colors each time the card opens, retaining pointer-driven movement and frosted glass.

- Softened and simplified the vocabulary word-card aura while strengthening its frosted overlay and muted-text contrast; pointer-driven color movement remains enabled.

- Fixed matching cards so clicking an answer selects it while hover definitions remain available for inline words.

- Applied vocabulary mini-card tag-pill alignment to the main saved-words grid as well as saved series.

- Centered the hashtag icon and label within the vocabulary mini-card tag pills.

- Corrected the speaking content review so planned oral activities retain their speaking format and model replies are checked against the English cue and fictional scene, rather than being rejected under grammar/vocabulary quiz rules.
- Fixed speaking preparation repeatedly rejecting a generated instruction in the task metadata field; the planner now supplies the known exam/task descriptor while generation and repair prompts explicitly require an object.
- Added speaking activities in Activités for TCF Canada, TEF Canada and general French, with reply choices and word tiles; choices and rebuilds are checked deterministically, without recording, transcription or AI speech scoring.
- Added Expression orale to Nouvelle pratique with exam and task selection independent of course rules.
- Added line-by-line shadowing with measured repetition pauses, playback speed controls and three fading-script levels with individual reveal.
- Added a collapsible phrase bank with usage, translation, word interactions and audio.
- Added task-specific preparation and speaking timers, saved self-checks and stage progress.
- Extended the existing audio studio to speaking scripts, with partner and learner voices, optional quoted ElevenLabs generation and cached segment playback.
- Added the Expression orale mode Préparer ce que je dis, defaulting to the active planner’s exam and opening the shared activity player.
- Included speaking activity attempts in the Expression orale data and result resets, preserving unfinished practice when clearing only results.

- Replaced broadcast RSS thumbnails with the publisher’s original signed large-image variants, matching the lead photograph and avoiding unrelated article tiles or artificial CDN upscales.
- Added cached, deduplicated image metadata lookup and preloading during the presenter’s opening, including for previously saved audio bulletins; small offline/failure fallback images now use a restrained frame instead of stretching and zooming across the display.

- Recovered precise word timestamps for existing paid news recordings from their saved local ElevenLabs receipts, preserving the original metadata in a backup and leaving audio files and billed credits unchanged.
- Saved a bulletin and source snapshot with each audio version, and restored the recorded paragraphs of older bulletins after regeneration so subtitles, story images, chapters, and progression follow the recording rather than a rewritten article summary.
- Fixed story matching around percentages, decimal numbers, and punctuation token boundaries; captions now break at authored passage boundaries and story changes use the actual media clock, including after seeking backwards.
- Replaced the opening and closing story-display placeholder with a presenter-focused layout; news images and headline screens now appear only during their individual news items, with responsive and reduced-motion states.

- Added an immersive journal télévisé mode for app audio and saved ElevenLabs recordings, with a dedicated TV control, a focused broadcast screen, quick return to the text, and playback retained when changing views.
- Extended the existing persona system with presenter attire and a studio desk; narrator identity follows the selected voice, with speaking, blinking, audio-meter, story-transition, and camera motion that pause with playback and respect reduced-motion settings.
- Added progressing phrase captions with current-word emphasis, a subtitle toggle, subject chapters, previous/next controls, replay, and seekable ElevenLabs playback; story images, source credits, and headline banners follow the spoken subject.
- Retained ElevenLabs word alignment and voice gender with new recordings, while keeping existing paid recordings usable through their stored passage timings; edited or older scripts only show story visuals for matching passages and never trigger a new paid generation to enable broadcast mode.
- Refined bulletin generation with a shorter main headline, concise spoken opening, factual subject banners, simpler sentences, clearer date handling, varied transitions, and a shorter sign-off; older saved digests remain readable.

- Fixed selected-filter hover contrast across the redesigned news, Daily French, and text workspaces, and moved focus rings inside controls to prevent clipping in scrolling rows and utility capsules.
- Moved journal audio into compact app/ElevenLabs icon toggles and one shared play/pause control; ElevenLabs settings now open in an animated right-side inspector with independent scrolling, keyboard dismissal, focus restoration, and responsive overlay behaviour without pushing news down.
- Added French news narration through the existing ElevenLabs connection, with voice previews, an editable script, reading and delivery options, and a collapsible Voice Director that preserves the spoken facts while refining delivery.
- Added a credit review before paid narration, showing the connected balance, exact compiled-script estimate, and spending cap; generation requires a separate explicit action and rechecks the source, tariff, and balance before starting.
- Saved generated journal recordings for replay with script, timing, and charged-credit receipts; duplicate starts share one job, failed paid generation never retries automatically, and older recordings remain available after the journal changes.

- Rebuilt Actualités faciles as an editorial news space with a featured story, animated daily briefing, larger article cards, progressive browsing, and consistent card/list views.
- Added searchable category and study-progress filters with counts, whole-surface selection, charcoal pill actions, and circular utility controls in the established Activities/Planner style.
- Redesigned daily digests and archived editions with neutral frosted native dialogs, keyboard focus containment, animated entry and dismissal, a responsive calendar, and recent-edition browsing; archive deletion now uses the shared confirmation dialog.
- Reworked the article workspace with a compact image-and-title header, a calmer reading surface, version pills, grouped audio tools, and neutral learning panels; corrected source-paragraph sizing and retained interactive words and saved learning actions.
- Removed retired news styles, green brand accents, tinted category badges, and green learning-panel treatments across the feed, digest, archives, and reading workspace, with matching dark, mobile, and reduced-motion states.
- Fixed news quiz progress saving to use the PATCH endpoint so answers and completed scores persist correctly.

- Rebuilt the shared editor suggestion settings as a neutral frosted panel with category icons, animated opening and dismissal, sliding switches, responsive positioning, keyboard dismissal, and reduced-motion support.
- Fixed clipped and misaligned editor suggestion controls by using one shared circular-button capsule; removed conflicting text-studio overrides and preserved circular hover, selection, and focus shapes against legacy accent-key styles.

- Turned Daily French practice into an animated conversation with a growing message thread, persona portraits, typing cues, and separate reply-send actions; retained saved attempts, contextual coaching, and full conversation review.
- Extended scene generation with explicit character casting and stable identities for existing conversations, with speaking animation tied to the selected character’s audio playback.
- Made French conversation text and reply suggestions interactive for word hover and dictionary actions; added independent audio and hidden-by-default translation controls to messages, suggestions, and turn feedback, replacing the global translation toggle.
- Kept the scene title, description, character details, challenge, and coach panels free of audio and translation icons while preserving word interactions.
- Restored the unsent reply state when saving a conversation answer fails, so retrying does not leave a message falsely marked as saved.

- Rebuilt Daily French around separate situation exploration and conversation-library views, with a focused scene creator, category navigation, larger cards, and progressive catalogue browsing.
- Replaced all situation emoji with a curated Lucide icon system and restrained category colours; removed the old green branding, gradients, panel treatments, and retired global Daily French styles.
- Redesigned saved-conversation cards and list views with progress, consistent replay/version/delete controls, searchable level/category filters, selection, bulk deletion, and pagination.
- Reworked conversation practice and its contextual coach with clearer dialogue, answer feedback, neutral learning panels, a full conversation review, and shared controls across light, dark, and mobile layouts.
- Rebuilt the shared confirmation dialog with neutral frosted glass, layered icon graphics, animated entrance and dismissal, circular X/check actions with accessible tooltips, native modal focus containment, and reduced-motion support in light and dark themes.
- Established the Activities/Planner control style as a project rule, with shared pill buttons, circular icon buttons, floating utility capsules, accessible tooltips, and consistent light/dark states throughout the text studio.
- Rebuilt Analyse de texte as a neutral, responsive reading and writing studio with a shared document editor, compact mode switch, labelled actions, accent input, and contextual guidance.
- Unified comprehension and free-writing history in one searchable library with type filters, dates, progress/level metadata, pagination, reopening, and confirmed deletion for both kinds of text; older writing assessments are accessible beyond the previous 30-item limit.
- Connected comprehension and writing with direct text handoffs while preserving saved results and checking before replacing an existing draft.
- Redesigned comprehension results and free-writing assessments with neutral panels, consistent pill controls, a clearer score summary, and a responsive annotation/correction layout in light and dark themes.

## 1.7.8 — 2026-11-01 · WIP prerelease

> **WIP prerelease · 1 November 2026**
>
> This build previews the ongoing UI refresh and AI generation improvements. Screens and generation behaviour are still being refined. **Version 1.8 is reserved for the completed UI update.**

### A clearer, more polished interface

- **Refreshed navigation and app shell.** The sidebar now uses a rounded glass surface, compact learning tiles, clearer selected states and an anchored bottom shelf. Updated headers, footers and appearance controls bring a more consistent feel across the app.
- **Quieter visual design.** Neutral surfaces, lighter typography and monochrome primary actions reduce visual clutter, while competency icons keep their useful colours. Light and dark themes receive matching treatment.
- **Layouts that adapt.** The refreshed dashboard, creation studios and revision setup make better use of desktop space and stack for smaller screens. Keyboard focus, whole-control selection and reduced-motion behaviour have received attention throughout the refresh.

### A more useful daily dashboard

- **Your programme at a glance.** A redesigned daily programme includes a completion ring, with dedicated areas for free practice, news, resumable sessions and recent history.
- **Create without leaving the dashboard.** A new creation menu opens either the activity studio or the lesson studio directly on the page, making it easier to start the next task.
- **A richer word of the day.** The spotlight can reveal saved synonyms, antonyms and an extra example when space allows, while staying compact on mobile.
- **More meaningful statistics.** Session totals now reflect lifetime activity rather than a rolling seven-day window, with linked activity and submission records deduplicated.

### Redesigned activity, lesson and revision workspaces

- **Focused creation studios.** Activity creation separates skill and format choices from topic, level and duration. The lesson studio adds a persistent skill rail, source cards, a scrolling workspace and fixed navigation actions, keeping existing sources and generation options available.
- **An easier activity library to browse.** Horizontal status filters and counts leave more room for compact cards. Search, competency filters, advanced filters, sorting and pagination remain available.
- **Revision setup with more breathing room.** Content choices, a searchable theme/notion catalogue and a separate goal panel make preparation easier to scan. Saved series and extra question settings appear when needed; layout fixes prevent the goal panel from overlapping the choices.

### Writing practice, integrated into Activities

- **More ways to practise writing.** Create TCF tasks 1–3, TEF sections A–B, or general French opinion texts, emails and syntheses directly from Activities. Planned writing tasks open in the same workspace.
- **Documents presented clearly.** Source documents appear in individual cards beneath the instructions. Older tasks with embedded documents are split into the same presentation where recognised.
- **Help that follows the task.** Ideas, outlines, examples, useful expressions, translations, accent input and word suggestions remain available. AI assistance uses the mission and source documents, while correction preserves the relevant exam format and rubric.
- **Stronger generation checks.** Writing generation and repair explicitly require a writing task, validate the required document count and redirect accidental quiz drafts back to the requested writing format.

### AI practice that builds on learning

- **Deeper follow-up practice.** Reading, grammar, writing and speaking versions build on work the learner actually attempted, revisiting missed concepts with new evidence and additional complexity. Listening retains fresh situations for new versions.
- **Grammar in varied parts.** Timed grammar practice combines different decisions: interpreting a story, choosing a form, completing dialogues, listening for distinctions and spotting errors. Connected gap texts add messages, stories and announcements with follow-up questions.
- **More targeted repair.** Validation catches missing answer options, inconsistent keys, repeated sentences and answers exposed elsewhere. Repair guidance focuses on the reported defect; grammar can retain valid parts when a repeatedly invalid part must be dropped, provided at least two remain.
- **Learned vocabulary in context.** Vocabulary practice uses saved words in connected text and recognises relevant inflected forms. The experimental learned-word grammar part remains paused while meaning-quality issues are refined.

### Better reading aids and recovery

- **Cleaner word help.** The Épuré reading aids bring consistent glass surfaces, loading placeholders and clearer form-first word information to hovers, word cards and selection tools. The classic presentation remains selectable.
- **More informative conjugations.** Highlighted endings make forms easier to recognise, including in conjugation tables. Story titles, headings and daily-word chips support contextual word lookup.
- **Clearer documents and answers.** Multi-document stories use separate cards, matching feedback shows readable word pairs, and gap corrections show the chosen forms rather than internal codes.
- **A fresh start when needed.** Activities can restart their practice history with confirmation, and interrupted background preparation can be retried rather than remaining an empty session.

### Build status

This is a development checkpoint for the ongoing redesign. Automated checks cover application types, unit/API behaviour and selected browser workflows; they do not establish the quality of every live AI-generated response.

- TypeScript checking and all **704 unit/API tests passed**.
- All **3 focused activity-creator browser tests passed** after updating the two-step flow assertions.
- Browser checks passed for the dashboard, lesson wizard, interactive revision and responsive creation/revision layouts. The broader activity run was stopped after failures around vocabulary prompt presentation, discovery resource actions, quotation rendering and short-word hover help; creator assertions were updated for the two-step flow.
- A clean production build is **not verified**: the standard command hit a locked Prisma DLL; the Turbopack compile was stopped after failing to complete, and a webpack diagnostic build rejected the global body selector in the dashboard CSS module. These remain follow-up work for the redesign.

<details>
<summary>Detailed development entries for this release</summary>

### 1.7.8+10 — 2026-10-30

- Fixed the flashcard revision goal overlapping the content choices by separating card sources into their own grid panel; checked all four revision modes at desktop, tablet, and phone widths.
- Removed the legacy dark-mode backgrounds behind the saved-word and due-word counters.
- Kept saved-series controls neutral in dark mode instead of inheriting the old green accent.

### 1.7.8+9 — 2026-10-30

- Rebuilt Activities & revision with neutral surfaces, a compact Activities/Revision switch, and lighter typography in light and dark modes.
- Replaced the activity filter rail with labelled horizontal status controls and counts, giving the compact card library the full page width; retained search, skill filters, advanced filters, sortable lists, and pagination.
- Reorganised revision setup into horizontal content choices, a searchable theme/notion catalogue, and a separate goal panel, with saved series and optional question settings disclosed on demand.
- Refreshed revision session and history surfaces, removed green branding, and corrected dark-mode selection contrast.

### 1.7.8+8 — 2026-10-30

- Replaced the dashboard’s creation link with a hover/click chooser for activities and lessons; both studios open on the current page without redirecting to a competency.
- Fixed the dark creation button’s hover text contrast and restored keyboard focus after closing either studio.
- Rebuilt the lesson generator as a neutral glass studio with a persistent skill rail, source cards, a scrolling workspace, and fixed navigation actions; all existing lesson sources and generation options remain available.
- Made the word-of-the-day card reveal saved synonyms, antonyms, and an extra example only when spare vertical space is available, keeping its mobile layout compact.
- Redesigned the shared header and footer throughout the app with neutral typography, lighter controls, a quieter language indicator, and a new footer signature.

### 1.7.8+7 — 2026-10-30

- Rebuilt the dashboard around an editorial welcome, a daily programme with a completion ring, and a charcoal word-of-the-day feature alongside it.
- Replaced green dashboard branding with neutral glass surfaces, monochrome actions, softer typography, and responsive layouts in light and dark themes; activity skill icons retain their colours.
- Reorganised free practice, compact news stories, resumable sessions, and recent history into dedicated dashboard areas.
- Changed dashboard session statistics from a rolling seven-day window to actual lifetime totals, preserving deduplication of guided activities and their linked practice or submission records.

### 1.7.8+6 — 2026-10-30

- Removed Examens et résultats from sidebar navigation and made Tableau de bord a full-width shortcut.
- Rebuilt Apprendre as compact tiles and Votre espace as one grouped panel.
- Made unselected sidebar icons neutral, showing competency colours only on the selected item.
- Restored the sidebar-edge collapse tab and fixed its downward jump while pressed.
- Moved keyboard focus outlines inside sidebar controls to prevent clipping.
- Added gentle hover lift, press feedback and brief icon animations, respecting reduced-motion preferences.

### 1.7.8+5 — 2026-10-30

- Restored the FrenchPrep logo dot in a neutral colour.
- Rebuilt the sidebar as an inset rounded glass panel with a dedicated header, independent navigation scrolling, an anchored bottom shelf, and an integrated hide button.
- Added dashboard/exam shortcut tiles and a two-column competency tile layout; preserved competency colours with neutral general navigation.
- Fixed sidebar glass blur being dropped during CSS processing and kept mobile navigation rows horizontal.

### 1.7.8+4 — 2026-10-30

- Redesigned the sidebar with frosted glass, monochrome branding, simpler icons, neutral raised selections, and a quieter appearance switch in light and dark themes. Reserved navigation colours for learning competencies.

### 1.7.8+3 — 2026-10-30

- Changed the word-hover menu’s Ajouter button to neutral black and charcoal on hover and keyboard focus, removing its green tint.

### 1.7.8+2 — 2026-10-30

- Enabled word hover previews and word-card access in story titles and story document headings, using the text as lookup context.

### 1.7.8+1 — 2026-10-30

- Highlighted verb endings in word-card conjugation tables with subtle accent shading and bold text across moods, participles, and constructions.

### 1.7.7+36 — 2026-10-29

- Added the matching activity icon and skill colour to the second-step activity recap.

### 1.7.7+35 — 2026-10-29

- The second activity creation step now recaps the skill and format selected in step one, including writing exam/task or listening document/objectives, with a Modifier shortcut to revise them.

### 1.7.7+34 — 2026-10-29

- Added a small vertical gap between listening options so adjacent selected highlights stay visually separate.

### 1.7.7+33 — 2026-10-29

- Writing activities now show Écriture in both card and list views when viewing all competencies; the label previously checked the selected filter instead of the activity type and incorrectly displayed Vocabulaire.

### 1.7.7+32 — 2026-10-29

- Activity options now indicate selection with a subtle activity-colour surface and stronger text instead of checkmarks.
- Added a neutral divider between listening document choices and objectives, vertical on desktop and horizontal on mobile.

### 1.7.7+31 — 2026-10-29

- Activity creation now uses two compact steps: activity choices first, then topic, level and duration. Skills sit across the top, and listening choices use columns instead of a long scrolling form; choices are retained when moving back and forth.
- Replaced compressed selection circles with fixed-size rounded-square check indicators.

### 1.7.7+30 — 2026-10-29

- Rebuilt activity creation as a glass studio with a skill navigation rail, prominent introduction, dedicated activity workspace, lighter task choice rows, and a persistent summary/start bar; mobile uses a horizontal skill picker. Activity colours and all existing creation options are preserved.

### 1.7.7+29 — 2026-10-29

- Restyled the on-demand activity creation dialog with frosted glass, neutral typography and segmented controls, a monochrome primary action, and matching dark-mode surfaces while retaining activity type colours.

### 1.7.7+28 — 2026-10-29

- Fixed planned écrit activities (such as a TCF tâche 3) failing after six attempts with « Format non pris en charge pour cette mission ». The AI was drifting into a question quiz because of the day's earlier quizzes. Generation and every repair now insist on a writing task with its documents, and a quiz draft is sent back with that exact instruction instead of a vague error.

### 1.7.7+27 — 2026-10-29

- Écrit activities now open in Activités instead of sending you to the Expression écrite studio in Compétences. Planned « Écriture » activities are prepared and done there, like grammar, vocabulary, reading and listening.
- « Créer une activité » has a new Écriture skill with every écrit format: TCF tâches 1, 2 and 3, TEF sections A and B, and in Français général a texte d’opinion, a courriel or a synthèse.
- Tasks that come with documents (TCF tâche 3, TEF, synthèse) now show each document in its own card under the consigne, instead of running on inside « La situation ». Tasks you already created in the studio, such as « Colocation ou logement seul ? », are split the same way.
- An écrit activity keeps the full writing workspace: accent helper, word suggestions, the Idées, Plan, Exemple and Formules helpers and the translation of the consigne. The AI help knows the activity’s mission and words of the day and builds on the documents, and the correction uses the same TCF/TEF writing rubric as the studio.
- Écrit activities show « Écriture » with a pen icon in the activity list, and the Compétences filter has an Écriture choice.

</details>

## 1.7.7+26 — 2026-10-29

- A vocabulary story made of several documents (someone's notes, a message, a notice) now shows each in its own box, side by side and the same height when there is room, stacked on a phone. A message reads as a message, with « De » and « À » when the sender and recipient are known; notes and texts keep their own title.
- New stories send these documents separately; stories generated earlier as « Texte A — … : … / Texte B — … : … » are split into the same boxes, without the « Texte A — » labels.

## 1.7.7+25 — 2026-10-29

- Restored the rounded border and padding on multi-word Mots du jour chips such as une caution, including their hover and keyboard focus styling.

## 1.7.7+24 — 2026-10-29

- The story’s Mots du jour chips now show word previews on hover and open the word card on click or keyboard activation, treating multi-word entries as one expression and using the story as context.

## 1.7.7+23 — 2026-10-29

- Vocabulary questions with a situation now show it in a « La situation » box, with the real question (« Quel verbe décrit son action ? ») as the heading instead of a generic « Choisissez la bonne réponse ».
- Matching corrections show your pairs as « indice → mot » instead of stored code, and a matching question counts as answered only when every clue is matched.
- Vocabulary activities have a new step on the word ladder: find the word among your other learned words in a short text with gaps, each gap offering four learned words already in the form the sentence needs.
- A grammar part « Les mots appris » (a short text built around five learned words, each gap offering four different learned words in the same form) is written and checked, but paused: it is left out of grammar activities until it no longer produces meaning errors such as « sa sœur peut lui emprunter cent euros ». Its checks stay in place: options from your list (verbs recognised in any form, irregular ones through the dictionary) and no four forms of one verb.
- Generation now receives your learned words (today's words, then your most recently studied saved vocabulary) as data.
- Fixed the word history not recognising « une … » words and conjugated verbs, so practice with « la caution » or « loue » now counts for « une caution » and « louer ».

## 1.7.7+22 — 2026-10-29

- Three new grammar parts where you apply the notion inside a whole text, choosing each gap's form: « Le message » (an email or text from one person to another, shown with « De » and « À »), « Le récit à compléter » (a titled story) and « L’annonce » (an ad or notice to residents). Each has five gaps and two follow-up questions; nothing is typed.
- Grammar activities now always include texts to complete: at least one part, and two once there are three parts or more. A story to read and a story to complete never appear in the same activity.
- Answer checks for grammar parts must now write out the right answer, and it must be the option the key points to; a gap whose right form is missing from its options is caught and rewritten.
- New code checks reject an answer key with the future or conditional after a condition « si » (« si vous rentreriez »), or a form that does not agree with « vous » / « nous » (« si vous aime »), before the activity reaches you.
- Gap texts can no longer be corrected while a gap is still empty. The correction shows your choices as « Lacune 1 : calculais · Lacune 2 : — » and the expected forms from the answer key, instead of stored codes, and explanations say « lacune 1 » instead of « g1 ».
- English translations of gap texts no longer show gap codes such as « {{g4}} ».
- Questions now show their situation whenever the question text contains one: in vocabulary questions (« Léo ne souhaite pas acheter… Quelle action choisit-il ? » only showed its last sentence) and in grammar questions that also had a short instruction.

## 1.7.7+21 — 2026-10-29

- Grammar dialogues now name their two people (« Léa », « Hugo ») instead of « Interlocuteur A / B », in the bubbles and their round avatars; older dialogues keep the previous labels.
- The dialogue part's reply questions now show the line being answered (« Léa : Je peux payer la caution… ») and ask for the other person's reply, instead of an instruction alone; they no longer refer to « A » or « B », and they no longer name the construction expected (« cette hypothèse », « condition possible »), which gave the answer away.
- A question whose situation is written in its text (« Samira imagine que… Quelle réponse… ? ») now shows that situation even when it also has a short instruction; before, only the instruction appeared.

## 1.7.7+20 — 2026-10-29

- Verifying a word’s meaning now also corrects its sentence-specific grammatical analysis in the word card and subsequent hovers, including participles used as adjectives such as élevé; the underlying dictionary entry is preserved.

## 1.7.7+19 — 2026-10-29

- Word popovers now colour verb endings in the present, subjunctive, imperative and simple past as well as the imperfect, future and conditional; capitalized tense labels also work. Irregular forms without a useful stem remain whole.

## 1.7.7+18 — 2026-10-29

- Story reading breaks now keep quoted speech and its closing marks together, so cited passages display with consistent inline emphasis instead of leaving stray quotation marks at the start of a paragraph.

## 1.7.7+17 — 2026-10-29

- Fixed « Recommencer à zéro » on a grammar activity failing with « Question s3-q2 : énoncé répété »: questions that share an instruction such as « Complétez la phrase. » but show or play different sentences are no longer counted as the same question.
- If the final checks still reject a grammar part after it was rewritten, the activity now goes ahead without that part (keeping at least two) instead of showing an error.

## 1.7.7+16 — 2026-10-29

- Fixed « Recommencer à zéro » on a grammar activity failing with « checks.0.optionReasons : Too small »: one malformed or unneeded answer check (such as an empty one for the dialogue) no longer rejects a whole part; a question that really lacks its check is still caught.
- Grammar parts now survive the AI's common slips instead of failing the activity: missing or invented question formats, answer checks placed inside the exercise, a correction question without its highlighted passage (recovered from its answer options), and a dialogue with every gap in one person's lines or two linked gaps in one sentence.
- A grammar part whose answers stay invalid gets one fresh attempt; if it still fails, the activity is built from the other parts (at least two) rather than showing an error. Provider failures still stop at once.
- Listening questions that share their wording but play different sentences are no longer rejected as repeated questions.

## 1.7.7+15 — 2026-10-29

- Grammar activities are now built in parts sized to their time, about one part per ten minutes (two to four parts): a 40-minute activity has four different parts and about fifteen questions instead of six multiple-choice questions.
- Each part is a different kind of decision on the notion: « Le récit » (a short story whose forms you interpret), « Comprendre le sens », « Choisir la forme » (against the rule it is confused with), « Le dialogue » (a conversation whose gaps are choices between forms), « Écouter et distinguer » (hear a sentence and pick the form you heard, including near-homophones such as -ai / -ais) and « Repérer et corriger ». Nothing is typed, and matching or tile-building is still not used for grammar.
- The parts follow the activity's steps, and each new version changes the mix of parts. « Nouvelle pratique » for grammar now climbs its own ladder: contrast with the neighbouring rule, then tricky cases and realistic mistakes, then the notion mixed into connected French, with the story continuing as a new chapter.
- A new grammar version is rejected and rewritten when it reuses a sentence from an earlier version or another activity of the day, even with a reworded instruction, or when one question shows the answer to another (such as a corrected sentence quoted elsewhere).
- Questions show their part (« Partie 2 · Choisir la forme »), the story only appears during its own part, and listening questions play their sentence while hiding the per-option audio that would give the answer away.

## 1.7.7+14 — 2026-10-29

- Every activity's « Vos pratiques » history now has a « Recommencer à zéro » button. A confirmation explains that all versions, answers, corrections and background-prepared versions will be removed, then a fresh first version is created without building on the old ones; the programme validation is kept.
- « Nouvelle pratique » now builds on versions you actually worked on (answered or corrected); a version that failed, was prepared in the background or was never answered no longer counts as the part to continue from.

## 1.7.7+13 — 2026-10-29

- The « Expression complète » header in the word card (shown for multi-word expressions such as « la colocation ») no longer uses a green-tinted panel. In « Épuré » it is part of the glass, with a small label and the separate words as round pills, and it stays clear of the close button.

## 1.7.7+12 — 2026-10-29

- Clicking a word already in your dictionary no longer flashes the new-word card with « Ajouter » first. While the card checks your collection it shows a shimmering placeholder (« Épuré ») or « Recherche dans votre collection… » (« Classique »), and « Ajouter », « Traduire » and the saved-card actions appear only once it knows whether the word is saved.

## 1.7.7+11 — 2026-10-29

- Fixed grammar activities of 30 minutes or more never generating: the grammar editor always writes six checked questions, but a time rule then asked for eight, so every answer was rejected and ended in « JSON invalide » or « Too big » errors. Six reviewed grammar questions are now accepted whatever the activity length.

## 1.7.7+10 — 2026-10-29

- The « Vérifier le sens dans cette phrase » answer in the word card now shows cited words with inline emphasis instead of « » marks, like the help panels.

## 1.7.7+9 — 2026-10-29

- Fixed the « Épuré » word card's sound button only responding on its edge: an invisible bar behind the close button covered its middle. The whole button now plays the word through the usual audio, with the player at the bottom.
- The round icon backgrounds in the « Épuré » word card and help panels no longer look clipped; the circle is now drawn behind the icon instead of around it.
- The « Ajouter » button in the « Épuré » word card is now black (light in dark mode) instead of blue.

## 1.7.7+8 — 2026-10-29

- Fixed grammar activities failing with « checks : Too big: expected array to have exactly 6 items »: when the AI editor also returned checks for draft questions it had replaced, the whole exercise was rejected. Those extra checks are now ignored; every final question must still have its own matching check.

## 1.7.7+7 — 2026-10-29

- Fixed an activity prepared in the background getting stuck as an empty « Préparation de la pratique » when the server stopped mid-preparation: « Pratiquer » failed with « requestId: Invalid UUID », and the practice could not be deleted. It now resumes the preparation, the stuck practice shows as « À réessayer » and can be deleted, and background preparation no longer counts it as ready.

## 1.7.7+6 — 2026-10-29

- The « Épuré » glass is lighter and more glass-like: more of the page colour comes through, with a much stronger blur so text behind it stays unreadable, plus a soft top highlight. The hover, word card, selection toolbar and help panels now share the same glass.
- The help panels that open from « Vérifier le sens », « Dans cette phrase », « Expliquer », « Grammaire », « Traduire » and « Exemples » get the « Épuré » style: frosted glass, the icon in a soft round chip (no green), a shimmering placeholder instead of the spinner, the analysed word in the system font, and the source, English and examples as soft rounded blocks that settle in one after another.
- The « Vérifier le sens » answer in the word card now appears as a labelled « Sens dans cette phrase » block that fades in.
- Fixed icons looking clipped: the frequency bars in the word card are now even, the icon tiles no longer lift into the edge, and the selection toolbar has more room above its icons.
- The « Épuré » hover no longer shows a solid arrow that did not match the glass.

## 1.7.7+5 — 2026-10-29

- The « Épuré » word hover is now truly frosted: the background blur was being dropped by the CSS build, so text under the hover showed through. The hover now blurs what is behind it.
- New « Épuré » word card: frosted panel, the word with a round listen button beside it, meaning and definition, then the facts as pills (word type, level, form, frequency, « Nouveau » or « Dans votre dictionnaire »). The sentence checks are rounded rows, Exemples / Ouvrir la fiche / Tuteur are round icon tiles, and « Ajouter » is a single pill-shaped button instead of the large « Ajoutez ce mot » box.
- New « Épuré » selection toolbar: a frosted capsule with each action's icon above its label, round « more » and close buttons, a shimmering placeholder while « Traduire » works, and the translation sliding in below.
- The word card and selection toolbar pop in with the same soft spring as the hover, and their rows fade in one after another; motion is off with reduced motion.
- The setting is now Settings → Apparence → « Aides de lecture » and switches the hover, the word card and the selection toolbar together between « Épuré » (default) and « Classique ».

## 1.7.7+4 — 2026-10-29

- New « Épuré » word hover: the word as written, its meaning in this form ("would be"), then the grammar as small pills (« Conditionnel présent », « il / elle / on ») and the dictionary word underneath (« être — to be »).
- In the new hover, regular tense endings are coloured and matched to the tense pill (« ser**ait** » for the conditionnel, « choisir**ont** » for the futur), so the ending visibly carries the tense.
- The new hover is frosted glass and pops in with a soft spring, shows a shimmering placeholder while it looks a word up, and fades its rows in one after another when the result arrives; all motion is off with reduced motion.
- Settings → Apparence → « Aperçu au survol des mots » switches between the new « Épuré » hover (default) and the previous « Classique » one.

## 1.7.7+3 — 2026-10-29

- Hovering a conjugated verb now shows the word as written first, with its infinitive beside it (« serait ← être »), instead of only the infinitive.
- The hover and the word card give the meaning of that form in English when it can be built reliably from the local dictionary (« serait » → "would be", « choisira » → "will choose", « est » → "is"), with the dictionary meaning underneath (« être · to be »). Imparfait and subjonctif keep the dictionary meaning rather than a guess.
- The word card leads with the clicked form, followed by its infinitive or base word and a short tense-and-person line (« Conditionnel présent · avec il / elle / on »), replacing the separate form box.
- « Écouter » in the word card now plays the clicked form (« viennent »), and the infinitive's pronunciation is no longer shown under a conjugated form.
- The hover and the word card no longer use green: the headword, grammar label, frequency bars and « Dans cette phrase » icon now use neutral or non-green colours, with a cleaner system-font title.

## 1.7.7+2 — 2026-10-29

- Listening activities keep their earlier « Nouvelle pratique » behaviour, with a fresh situation for each version; the deeper-version ladder now applies only to reading, grammar, writing and speaking activities.

## 1.7.7+1 — 2026-10-29

- « Nouvelle pratique » now goes deeper instead of only sideways: each new version keeps the same subject and continues it (about two thirds depth, one third new ground) rather than swapping in a look-alike situation with new names and numbers.
- Versions climb a ladder: the second deepens the same situation with a new complication and more inference, the third widens it with another voice or document to cross-check, and later ones move to the top of the level with nuance, intention and register.
- Questions the learner missed in earlier versions are revisited with new evidence, never as the same question; grammar gets less predictable contexts and edge cases, and writing gets one extra constraint.
- Listening quality checks accept a continuation of the same subject as a valid new version.

## 1.7.6+59 — 2026-10-28

- Grammar lessons no longer stack several highlight colours on the same words: only verb forms are coloured (for example présent, imparfait, conditionnel), clauses such as the « si » clause and the result clause are underlined with their own line style, and meanings such as « hypothèse » or « condition ouverte » appear as a tag on the comparison row.
- The legend groups notions into Formes, Parties de la phrase and Sens, and clicking a notion shows only that notion in the sentences; clicking it again shows everything.
- Existing lessons get the new presentation without being regenerated; lessons that only mark verb forms look as before.

## 1.7.6+58 — 2026-10-28

- Grammar scenario questions separate the situation into a neutral panel and show the actual task underneath, keeping saved question wording and word interactions.
- Grammar answer options have more readable text and spacing; parallel rules separated by a semicolon appear on separate lines within the same selectable option.
- Standalone grammar prompts use a more compact size across matching, sentence-building and rule questions.

## 1.7.6+57 — 2026-10-28

- Words added while another word card is generating now start in available slots immediately, respecting the saved concurrency setting instead of waiting for the current card to finish.

## 1.7.6+56 — 2026-10-28

- The reference-lesson create button now opens the grammar creation form with the full activity concept, catalogue topic and level prefilled, including both si hypothesis patterns.

## 1.7.6+55 — 2026-10-28

- Hovering a verb with an attached pronoun now shows the verb's meaning: « pense-t-elle » → penser, « va-t-il » → aller, « pouvez-vous » → pouvoir, with the correct person and a short plain note (« pense-t-elle » = « Elle pense », the « t » only helps pronunciation).
- Imperatives with pronouns are explained the same way: « donne-moi », « allez-y », « dis-le-lui », « va-t'en ».
- « Est-ce que », « qu'est-ce que » and « n'est-ce pas » explain what they do in a question.
- « Pouvez-vous ? » is read as a question and « donnez-nous » as an instruction, according to the sentence.
- Hyphenated numbers written in words (« vingt-trois », « quatre-vingt-dix-sept ») show their value.
- Real compound words such as « peut-être » and « grand-mère » are still looked up whole.

## 1.7.6+54 — 2026-10-28

- Word-card creation now recovers complete generated cards with repeated trailing JSON fields, including preparatifs, instead of discarding them and requesting another generation.
- Invalid word-card responses retain the real formatting error instead of displaying a misleading null-object error.

## 1.7.6+53 — 2026-10-28

- Activities speak plain, everyday French: no rhetoric or linguistics jargon (thèse, concession, connecteur logique…) in texts, instructions, questions or corrections; grammar keeps only the usual names and shows rules through examples.
- Content that gives an opinion, debates or explains also shows natural, reusable ways to give your view, justify it, acknowledge the other side and answer it; conversations where people disagree now debate calmly and concretely.
- News, explainers and points of view sound like an ordinary person on the radio, with everyday examples instead of a lecture: at most two or three figures, rounded as people say them (“presque un salarié sur cinq”), and a rewrite is requested when a script piles up percentages and years.
- These documents keep one main speaker and may add a second person who briefly asks for a clarification or raises an objection that the speaker answers, as in the TCF and TEF listening sections.
- At least one question in a point of view or explainer now asks how the speaker expresses themself (giving an opinion, answering an objection, giving an example), in plain words.
- Sources use the most useful parts of a Wikipedia article for the genre (for example effects, risks and debates for a point of view) instead of only its beginning, and may add a recent news story on the same topic.
- Points repeated in separate passages, people cited without their role and mentions of “the source” are sent back for rewriting; faithful rounded figures are accepted by the fact check.
- The player no longer greys out the speaker when paused, shows the not-yet-played waveform more clearly, labels one-voice transcripts “Au fil du document”, and shows a single voice as continuous paragraphs instead of repeated chat bubbles.
- Plain-language descriptions of the listening document types in the creation form.

## 1.7.6+52 — 2026-10-28

- Redesign the story card: one flat reading surface with a comfortable line length, short paragraphs, the reading time, and the day's words quietly underlined in the vocabulary colour and listed below the story.
- Use round icon-only buttons with tooltips to listen to or hide the story.
- Keep numbers with their units (“8 h”, “690 euros”) on the same line in stories.

## 1.7.6+51 — 2026-10-28

- Opening an activity from a link to a version that was deleted from its history now opens the current version instead of showing a database error.
- Show a readable French message instead of raw database text when something requested no longer exists.

## 1.7.6+50 — 2026-10-28

- Show a vocabulary practice's story right above its questions, with a listen button and a hide toggle, instead of inside the folded activity brief where it was easy to miss.

## 1.7.6+49 — 2026-10-28

- Each new practice of a vocabulary step moves the day's words one step further: matching the meaning (once a day), understanding them in a short story, choosing the right word in a new situation, building a sentence, then hearing a sentence and rebuilding it.
- New practices start with the words you got wrong today, in a different format from the one where you slipped, then go deeper with collocations, word families, easily confused words and register instead of repeating the same exercise.
- Vocabulary practices can open with a short story using the day's words, shown in its own “Le récit” block that can be hidden to answer from memory; the next practice continues the story with a new chapter.
- Add “listen and rebuild” questions to vocabulary practice, played with the app's default voice (never ElevenLabs).

## 1.7.6+48 — 2026-10-28

- In a custom listening activity, choose the document first; only the objectives it can carry stay available, with a short reason on the others (a point of view no longer accepts a chronology, a news bulletin no longer accepts a comparison, announcements stay in conversations). This avoids long preparations where the writer and the reviewer disagreed.
- A topic typed in English (for example “Artificial Intelligence”) now also finds the matching French Wikipedia articles for news, explainers and points of view.
- When no usable source is found, the activity is marked as failed with its reason instead of staying “pending”.
- Custom conversations are now checked for natural spoken French, like planned ones.
- One-voice documents (news, explainer, point of view) are written to be heard, like a radio column, instead of an article read aloud.
- The listening player names the document type or the chosen objectives instead of “Objectifs d’écoute combinés”.
- The quiet-room scene is labelled “Pièce calme” instead of “En conversation”, which was wrong for one-voice documents.
- News headlines no longer start with franceinfo’s “• Direct” badge and stray spacing, in sources and in the news archive.
- Number the creation steps consistently and explain the topic field for one-voice documents.

## 1.7.6+47 — 2026-10-28

- Listening explainers and arguments no longer fail with “fetch failed” when Wikipedia briefly drops the connection: the source is fetched again before giving up.
- Show a clear French message instead of “fetch failed” when an online service does not respond, and log the network cause for diagnosis.

## 1.7.6+46 — 2026-10-28

- A new version of an activity no longer repeats an exercise already done that day in another activity, such as matching the same words to their definitions again; the day's words return in a different format or situation.
- Give interactive activities enough questions for their planned time (about one per four minutes, three to eight) instead of as few as three for half an hour.
- Keep the instructions to the questions actually present, without announcing steps the activity does not contain.

## 1.7.6+45 — 2026-10-28

- Generating a new version of an activity no longer ends in an error when the only remaining objections are about quality preferences: after four minutes, or when correction rounds run out, the latest version with correct answers is kept.
- Wrong, ambiguous or duplicated answers, answers given away and invented facts still block a version and keep being corrected.
- Separate reviewer objections that block a version from suggestions; overlap between vocabulary questions is no longer an objection.
- Run the fast automatic checks before the AI review, so a draft with a mechanical problem is corrected without waiting for a review.
- Send only short summaries of previous versions to the AI instead of the full exercises, answers and feedback, so new versions are prepared faster.

## 1.7.6+45 — 2026-10-28

- Exclude Gaëlle from ElevenLabs voice selection, automatic casting and new audio generation, including saved voice choices; retain dialogue characters and existing audio.

## 1.7.6+44 — 2026-10-28

- Re-check vocabulary, grammar-recall and reading activities against the problems found earlier instead of reviewing each corrected version from scratch, so a new practice for the same activity converges instead of failing after six versions.
- Stop rejecting practice activities for their planned duration, which comes from the schedule and cannot be changed by the activity.

## 1.7.6+43 — 2026-10-28

- Turn the word card colours into soft smoke behind frosted glass: the colours spread across the whole header and drift slowly, and your pointer pushes and swirls them instead of pulling them into one spot.
- Remove the white highlight that followed the pointer on the word card.
- Make the smaller header text on the word card (pronunciation, translation, Statut, Difficulté, tags) easier to read over the colours.

## 1.7.6+42 — 2026-10-28

- Give the word card a frosted-glass surface.
- Fill the top of the word card with a live field of skill colours that drifts on its own and follows your pointer, with a glass highlight under the cursor.
- Add a Settings › Appearance option to turn the animated word card colours off.

## 1.7.6+41 — 2026-10-28

- Never show a matching exercise with any definition already beside its own term.
- When an activity is regenerated, replace any question that repeats a recent version almost word for word, including matching sets with the same words and definitions; the activity's focus words still return in new exercises.

## 1.7.6+40 — 2026-10-28

- Recognize activity words through their saved plurals, inflections and aliases when saving a series, so “la charge” satisfies “les charges”.
- Keep matching canonical cards marked as required activity words in the selection preview.

## 1.7.6+40 — 2026-10-28

- Refresh vocabulary-card selection with compact card rows, subtle entry animations, level badges, quieter expansion controls and a neutral save action.
- Show “Votre série reste à compléter” and the missing terms when required activity words are absent, instead of claiming the series is ready.

## 1.7.6+39 — 2026-10-28

- Re-check listening activities against the defects found earlier instead of reviewing each corrected version from scratch, so preparation converges instead of failing on new minor points.
- Fix small spelling and grammar slips in quiz questions, options and explanations directly during the check instead of spending a full correction round.
- Show which version is being prepared (for example “Version 3 sur 6”) while an activity is corrected after checking.

## 1.7.6+38 — 2026-10-28

- Use a soft violet-to-rose gradient for vocabulary progress fills in both popup and compact views.

## 1.7.6+37 — 2026-10-28

- Recover from repeated vocabulary suggestions with wider replacement batches, retaining valid words and requesting alternatives within the chosen theme and category.
- Clarify interrupted preparation with the total number of missing words and explain that resuming searches only for those words.

## 1.7.6+36 — 2026-10-28

- Replace the activity-series action pill with a compact neutral rounded button, remove the trailing arrow, and keep hover and focus consistent with vocabulary colours in light and dark mode.

## 1.7.6+35 — 2026-10-28

- Refresh the activity vocabulary-series setup with a centred visual, word pills, softer size controls and a compact rounded action.
- Redesign vocabulary preparation with shared animated sparkles, a soft halo, actual progress and three live counters, preserving background and resume controls and reduced-motion support.

## 1.7.6+34 — 2026-10-28

- Regenerating a listening activity no longer gives up when quality control only asks for a missing question: the repair now adds that question instead of rewriting the whole dialogue.
- Spread correct answers across A–D for listening and interactive multiple-choice questions, as reading quizzes already did.
- Reject a new version of a practice when half or more of its questions repeat a recent version almost word for word.

## 1.7.6+33 — 2026-10-28

- Keep word hovers local: use saved dictionary meanings, grammatical analysis and saved sentence explanations without automatically requesting AI.
- Add an explicit “Vérifier le sens dans cette phrase” word action that forces a fresh AI check and saves the explanation for subsequent hovers.
- Allow adding a word for study when several saved dictionary senses exist, preserving its sentence context for card preparation.

## 1.7.6+32 — 2026-10-28

- Restore dictionary opening when clicking individual words in matching cards; card padding and badges still pair answers, and dragging still moves right-hand options.

## 1.7.6+31 — 2026-10-28

- Restore word hover on matching clues and options without intercepting pairing clicks; keep the left clues fixed and let right-hand words drag between rows or onto clues.

## 1.7.6+30 — 2026-10-28

- Let matching cards move within either column to line up with their partner, alongside cross-column dragging and click-to-pair.

## 1.7.6+29 — 2026-10-28

- Give vocabulary matching, word-choice and sentence-building questions compact format-specific headings, with separate scenarios, instructions and sentence blanks; lay out short word choices in two columns.
- Align matching clues and word cards on shared rows with column labels and drag handles; allow drag-and-drop in either direction alongside clicking, with clear drop-target feedback and reassignment.

## 1.7.6+28 — 2026-10-28

- Automatically explain ambiguous or missing hover meanings using the full sentence, with cached contextual definitions instead of asking students to choose a dictionary sense.

## 1.7.6+27 — 2026-10-28

- Bring answer correction and progress saving into the new creation-screen design, with shared animated sparkles, a soft halo, concise status copy and elapsed time instead of the old spinner and moving bar.

## 1.7.6+26 — 2026-10-28

- Recognize past participles in compound verb forms across auxiliary tenses, negation and intervening adverbs, so contextual word lookups show rendre for “n’avaient pas encore rendu” while preserving noun uses of rendu.

## 1.7.6+25 — 2026-10-28

- Remove the fixed eight-job cap from AI dispatch and concurrency settings; use the chosen positive count for both vocabulary preparation and shared provider calls, including imported-audio transcription.
- Prepare independent background activities concurrently using the same setting, while waiting for any activity they explicitly depend on.
- Display interpretation questions as a speaker label, a separate quoted sentence and a question underneath, without stray quotation marks.

## 1.7.6+24 — 2026-10-28

- Make vocabulary-card preparation honor the configured concurrency instead of processing only one card at a time.

## 1.7.6+23 — 2026-10-28

- Split grammatical elisions into separate hover and dictionary targets (j’ → je and avais, c’ → ce and est, and other standard elisions), preserving sentence typography, karaoke timing and lexical expressions such as aujourd’hui.

## 1.7.6+22 — 2026-10-28

- Separate grammar instructions from the exercise sentence with a clear type hierarchy, neutral source surface and visible blanks; highlight correction targets and avoid claiming a highlight when none exists.
- Ask new grammar questions for explicit instruction, source text and correction-target fields while formatting saved questions without regeneration.

## 1.7.6+21 — 2026-10-28

- Prepare short grammar activities with one author and one independent editor that corrects and solves all six questions, replacing the repeated full-exercise rejection cycle; allow only one final repair and bound provider wait time.
- Use medium reasoning specifically for short grammar exercises, keeping other task settings unchanged.
- Require two form choices, two meaning questions and two targeted corrections, with explicit construction constraints and distinct interpretations instead of ambiguous tense alternatives or answer-copying shortcuts.
- Distribute grammar answer positions in code, keeping options, translations and explanations aligned so the correct answer cannot always appear first.

## 1.7.6+20 — 2026-10-28

- Route options-only editorial feedback by question ID to local question repair, and distinguish completed events from ongoing actions when generating past-tense contrasts.

## 1.7.6+19 — 2026-10-28

- Repair flagged grammar questions locally, updating prompts, options, answer keys and explanations together; retain grammar difficulty rules and explicitly resolve copied answers and ambiguous past-tense choices.

## 1.7.6+18 — 2026-10-28

- Redesign activity creation with the shared animated generation sparkles, a soft halo, centred status, compact progress steps and elapsed time, with reduced-motion support.

## 1.7.6+17 — 2026-10-28

- Make new grammar activities require contextual decisions between plausible competing forms, rejecting matching and word assembly shortcuts instead of forcing widget variety; review questions for answer leakage and CECR difficulty.

## 1.7.6+16 — 2026-10-28

- Place the sidebar close handle outside its right edge as a small attached tab, clear of navigation items.

## 1.7.6+15 — 2026-10-28

- Anchor the sidebar close handle to its own right edge so embedded lesson previews do not place it at the far edge of the frame.

## 1.7.6+14 — 2026-10-28

- Replace the sidebar header close icon with a matching slim handle on the sidebar’s right edge.

## 1.7.6+13 — 2026-10-28

- Replace the prominent navigation opener with a slim fixed left-edge handle; click or swipe right from the edge to reopen the sidebar at any scroll position.

## 1.7.6+12 — 2026-10-28

- Add more space between grammar reference level labels and the right edge of the row highlight.

## 1.7.6+11 — 2026-10-28

- Clearly highlight the full grammar reference row on hover and keyboard focus, and give the collapsible reference heading visible interaction feedback.

## 1.7.6+10 — 2026-10-28

- Keep grammar reference choices in one compact, initially collapsed section; toggle the whole header to show or hide saved lessons, and collapse it when opening a lesson.

## 1.7.6+9 — 2026-10-28

- Match activity references using saved grammar topic metadata and descriptive lesson titles; open Studio references with their public lesson ID.

## 1.7.6+8 — 2026-10-28

- Recognize saved Studio grammar lessons as activity references and open them directly; send missing references to the current grammar page instead of the old lesson history.

## 1.7.6+7 — 2026-10-28

- Run up to three AI requests simultaneously by default, adjustable from one to eight in IA et connexions; each generation keeps its own progress and stop control.

## 1.7.6+6 — 2026-10-28

- Teach Construction in order: the formulas with their examples first, then the full conjugation tables that apply them.
- Show each speaker's initial in Situation dialogues, with one consistent colour per speaker.
- Add a colour legend to each lesson screen that highlights words, naming what every colour means.
- Show the lesson's recognition question and transformation directly in À vous: choose an option for its specific feedback, or transform mentally and reveal a model answer, without typing.
- Explain failed generations in plain language with a resume-friendly retry, keeping the technical detail behind « Détail technique ».
- Ask new lessons for three or four real uses, including the most frequent everyday contexts (such as reported speech and « si j’avais su » for the plus-que-parfait), with concrete spoken and written differences.
- Keep the same breakdown labels across the three worked examples and explain each fragment once.
- Keep look-alike forms that are not the target (such as « était fermée ») out of lessons unless they are taught as a trap.
- Cut over-long display lists and repair invented key-idea identifiers instead of failing the lesson.
- Keep only the learner's faulty sentence in a trap when the AI adds an instruction or arrow around it, and ask for a clean sentence otherwise.
- Accept a trap explanation that does not quote the forms when the correction changes a single word; several changes must each be explained.
- Drop a display label's concept tag (diagram nodes, observations, formulas, comparisons) when it names no lesson concept, instead of failing the lesson; highlights in sentences stay strict.
- Treat empty optional sections sent as null as absent, so a pronoun lesson no longer fails on « conjugation: null ».
- Drop a worked-example fragment that cannot be located after its repair when the example keeps two others, instead of failing the lesson.

## 1.7.6+5 — 2026-10-28

- Add the exit check to exam days with a short simulation, such as the 12-minute oral, so no language block runs past an hour.
- Show activities prepared in advance with their normal start button instead of Reprendre; Reprendre now appears only once you have answered or asked for help.
- Prepare only the current study day in advance, so background preparation no longer fills the AI queue ahead of your own requests.
- Centre the validated-practice figure in the Planifier summary and draw its progress ring with a soft gradient.

## 1.7.6+4 — 2026-10-28

- Give generations you start priority over background activity preparation and serve the rest in arrival order, so a long lesson generation no longer waits indefinitely behind a stream of background jobs.
- Keep a Codex answer when the connection briefly reconnects during a long generation, and show Codex's actual reason when a request really fails instead of a generic login and limits message.
- Show full conjugation tables in tense and mood lessons, built from the French dictionary rather than written by the AI, with every person, avoir and être verbs side by side, marked agreement and highlighted endings.
- Leave conjugation tables out of pronoun, agreement and sentence-structure lessons.
- Focus the grammar introduction on a short definition, one timeline or diagram, two to four key ideas, prerequisites to revise and the goals, instead of repeating every rule.
- Remove the repeated objective box from the Situation screen and show the formation note in Construction instead of hiding it.
- Resume a retried lesson from its last accepted step instead of starting over; only the step that was rejected is generated again.
- Accept a near or combined concept name on display labels (for example « Repère passé » or « A + B ») instead of failing the lesson, and leave timeline events without a concept when none fits.
- Reject traps whose « before » is an instruction, and require each trap explanation to cover every change it corrects.
- Fix conjugation tables for forms shared by several persons or moods (finis, finissent), pronominal verbs (ils s’étaient), invariable participles (été, pu) and stray dictionary entries.
- Save a Studio lesson that passed every structural check even when the final teaching review still suggests improvements, keeping those remarks with the lesson instead of discarding the whole generation.
- Accept a Studio concept cited by its plan label (for example « L’auxiliaire à l’imparfait ») by mapping it to the plan identifier instead of failing the lesson.
- Ask for the complete Studio lesson again when the first draft is unreadable JSON, instead of a partial correction that failed with missing title, identifier and category.

## 1.7.6+3 — 2026-10-28

- Redesign the Planifier header as a journey from your current level to your target, with your progress marked between the start and end dates.
- Combine the four progress boxes into one summary card with a progress ring for validated practice and icon-led figures for the rest.
- Present the Fil du jour with the day's words and structure as pills marked in their competency colours.
- Show the daily goal as a small progress ring.
- Give activity tiles a competency icon tile, aligned footers, a compact Reprendre button and true circular action buttons.
- Redesign the activity details with neutral chips, a numbered method timeline and a calm outcome card.
- Redraw the week chart as clean columns where a light tint shows planned time and the full colour shows validated time.
- Show competency icons beside each bar in Vos compétences.
- Rebuild the Toutes les activités filters as one search and date row with pill filters, and restyle the table with competency icon chips, status pills and equal round actions.
- Soften the month calendar with rounded day tiles and a clear marker for today.
- Colour each competency choice in the programme wizard with its standard icon and colour.
- Use the animated generation sparkles while a programme is being prepared.
- Remove the old green accents from the Planifier, the active sidebar link and the tutor button.
- Close the sidebar automatically when the window narrows to phone width, and restore your preference when it widens again.

## 1.7.6+2 — 2026-10-28

- Plan each study day as one connected thread: an input document, vocabulary and grammar drawn from it, a short production on the same mission, and an exit check, with at most six blocks of up to 60 minutes.
- Give every planned activity a brief (day role, mission, target words and structure, operation, source activities) so generation builds on the real content of earlier steps instead of picking situation, angle and constraint independently.
- Add a mission bank per theme so the day's situation, document and production task fit one communicative purpose, with exam task types matched to each mission.
- Consolidate due reviews into one block per day labelled with their real age, and rotate consolidation words through the whole theme on long plans so later weeks stop repeating the same assignment.
- Date simulation and feedback guidance (« Épreuve du … », « Analyse du … ») so repeated exam practice is not generated as identical tasks.
- Use only clickable answer formats for vocabulary, grammar, review and exit steps (choice, matching, sentence builder), graded by the app; typed-answer formats are rejected, as in real exams.
- Require varied formats in recall and practice steps, hide target words from recall questions and prompts, and check that distractors are plausible and have a single defensible answer.
- Normalise malformed clickable questions (missing format, options or tiles) instead of failing generation.
- Show a « Fil du jour » panel on the schedule day with the day's goal, and mark goal-met days in the calendar with a target icon.
- Introduce an achievable daily goal: optional extras of a completed day no longer count as missed or roll into catch-up.
- Display the input document of the day in its own « Document du jour » card, separate from the questions, as reading activities already do.
- Render dialogues in reading and schedule documents as persona conversations with the listening avatars instead of plain text.
- Explain generation quality rejections in learner-friendly words with a retry, instead of showing the raw reviewer message.
- Link writing and speaking prompts created from the schedule back to their planned activity, and record the submission against it when evaluated.
- Follow up reading comprehension mistakes with a targeted check of the same error type on a new text.
- Choose the listening format from the mission (argument, explainer or dialogue) and set the listening goal from the mission purpose; planned listening no longer uses news.
- Fall back to a dialogue when a factual source for a planned listening cannot be found, instead of failing.
- Check planned dialogues for spoken, natural turns and reject interview-style scripts before recording.
- Keep local opinion and explainer voices to the facts of their own situation, without unverifiable national figures.
- Rebalance the ElevenLabs voice direction to about one expressive cue per turn with a wider emotional palette, for more natural audio.
- Trim long listening reviewer notes instead of failing the activity.
- Prepare upcoming activities in the background after opening the schedule, so most activities are ready before they are started; failed advance attempts stay hidden and retry at most twice.
- Quarantine the 53 duplicated test speaking submissions from progress figures, reversibly, with a ledger and rollback script.
- Fix the Grammar Lab page crashing when Studio lessons are present in its history.
- Fix the writing suggestion popup flickering between above and below the caret when the pointer rests over it.
- Open legacy grammar lessons from schedule activities at their dedicated legacy address.
- Run browser tests against an isolated database seeded with real-shaped lesson and word fixtures, and update the browser suite to the current interface.
- Fix the vocabulary collection failing to build under webpack by moving the title scroll offset out of a CSS module.
- Stop the generations panel from staying open with stale jobs during browser tests, and block any real AI call from isolated test runs.

## 1.7.6+1 — 2026-10-28

- Keep series and dictionary mini cards compact with two tag previews and a remaining-tag count; retain every category in the full word card.
- Prevent card contents overlapping inside scrollable series popups.
- Scope generation-progress dialog header styles so they cannot distort the floating generation queue.

## 1.7.5+24 — 2026-10-27

- Refresh the app sidebar with neutral translucent surfaces, competency-coloured icons, softer active states and animated navigation and competency expansion.
- Add remembered sidebar hiding with an accessible reopen control; reclaim desktop content width and use a dismissible overlay on mobile, respecting reduced motion.
- Replace the large sidebar slogan panel with compact theme, settings and local-data controls while preserving navigation destinations.

## 1.7.5+23 — 2026-10-27

- Use the schedule’s shared vocabulary rose as the main workspace accent, with the same competency colours supporting navigation and filter icons.

- Redesign the vocabulary workspace with neutral surfaces, colourful destination icons, a compact search area and a simplified card-based collection layout.
- Reorganize filters into icon-led categories and selectable tile palettes while retaining multi-select filtering, counts, sorting and pronunciation settings.
- Remove the list-view switch from the primary vocabulary toolbar while preserving existing table URLs, and make search, export and review actions more compact.
- Remove the visible corner marks from full word cards while preserving their resize hit targets and keyboard controls.

## 1.7.5+22 — 2026-10-27

- Move frequency beside the word metadata and show its source and rank in a dismissible floating explanation without shifting the card.
- Animate the multicolour header field with eased pointer movement and subtle colour drift, with a static reduced-motion fallback.
- Align relation grammar labels beside their terms and replace detached usage-note text with an integrated icon and inline expandable explanation.

## 1.7.5+21 — 2026-10-27

- Replace the production word-card header’s legacy flex layout with an explicit grid, keeping frequency and learning controls compact beside the word rather than creating a large spacer.
- Place each example’s translation and audio buttons in its own inline action row, removing the incorrectly positioned translation control.
- Complete production mini-card typography, spacing, neutral colours, pastel tags, example emphasis and eased hover styling; override conflicting legacy states within the card scope.
- Carry the approved neutral presentation through example rows, relations, conjugation sheets, example regeneration and icon-led practice controls while preserving the real actions and data.

## 1.7.5+20 — 2026-10-27

- Apply the accepted neutral word-card and mini-card presentation to the real vocabulary component, retaining existing learning, word inspection, list management and generation handlers; expose all theme tags and retain whole-card opening.
- Introduce freely adjustable corner resizing with viewport bounds and keyboard controls, while retaining the maximize shortcut.
- Add a full-card frequency scale with available rank, source and an expandable explanation that distinguishes corpus ranks, AI estimates and unavailable data.
- Move the existing list editor into a floating top-layer popover; refresh relation browsing, conjugation sheets and semantic example emphasis without replacing underlying content.
- Remove pointer-following colour from preview mini cards, retaining a quiet hover lift and reduced-motion fallback.

## 1.7.5+19 — 2026-10-27

- Move the preview list manager into a dismissible top-layer popover anchored to its icon, keeping the word-card layout stable.
- Add pointer-following pastel lighting, gentle tilt and eased lift/settle animations to preview mini cards, with keyboard and reduced-motion fallbacks.

## 1.7.5+18 — 2026-10-27

- Remove decorative highlighting from the main word heading while preserving example emphasis, and label the conjugation mode icons in the second preview.
- Add interactive redesigned mini cards to the preview with calmer typography, neutral context panels, faint theme colours, favorites, audio, local learning state and links to the matching detail preview.

## 1.7.5+17 — 2026-10-27

- Tighten the second word-card preview header, expose all themes with faint colour, make family entries interactive, and group translation beside audio.
- Add animated example and practice regeneration demonstrations and replace sequential conjugation browsing with simultaneous tense sheets.
- Experiment with a faint pointer-responsive multicolour header inspired by the supplied gradient, without its stars or frame, respecting reduced motion.

## 1.7.5+16 — 2026-10-27

- Add a separate second word-card exploration with a wider reading surface, balanced icon controls and soft inline target-word emphasis.
- Rework relation browsing into focused groups with expandable nuances and form exploration; show conjugation modes, visible tense choices and readable paradigms.
- Extend the local preview with list management, speed, translation, exploration and save states, enrichment simulations, deletion confirmation and all three practice modes; document existing feature coverage without replacing the real word card.

## 1.7.5+15 — 2026-10-27

- Add an isolated interactive word-card design preview at /design/word-card with icon actions, animated status, difficulty and tab selections, pronunciation, conjugation and local practice interactions.

## 1.7.5+14 — 2026-10-27

- Restore the original colours of the queue loading ring and task gradient backgrounds, changing only the purple star fills to soft blue.

## 1.7.5+13 — 2026-10-27

- Animate the generation panel in both directions and ease history expansion while respecting reduced-motion preferences.
- Replace blue sparkles with the supplied loading ring once in the active queue header and neutral gradient stars for individual active tasks.
- Move queue and task actions into compact floating popovers that do not stretch rows or get clipped by the history list; soften keyboard focus styling.

## 1.7.5+12 — 2026-10-27

- Rebuild the generation queue as a compact frosted activity pill that opens on demand, with neutral light and dark palettes and mobile controls.
- Group completed generations into collapsed history, make result titles directly accessible, and move model details into task menus.
- Use the supplied sparkle animation for active generation with static fallbacks and reduced-motion support; replace inferred milestone cards with actual task status.

## 1.7.5+11 — 2026-10-27

- Fix voice-name contrast by overriding the legacy coloured badge styles in every voice state.
- Remove the voice orb’s circular backdrop and feather the artwork edge for a softer, open appearance.

## 1.7.5+10 — 2026-10-27

- Redesign the floating voice controls with a frosted neutral surface, clearer playback and microphone states, accessible touch controls, and responsive layouts.
- Use the supplied blue Lottie voice orb during playback, recording and transcription, respecting pause and reduced-motion preferences.

## 1.7.5+9 — 2026-10-27

- Preserve valid highlighting repairs across partial model responses and ask only for unresolved references on the bounded retry; never overwrite accepted spans or accept unresolved ones.
- Resolve unique capitalization, apostrophe and final-que and si-before-il/ils elision variants to the exact existing sentence text, preserving accents and rejecting ambiguous matches.

- Identify invalid concept references by their exact path and allowed plan IDs so a structural repair does not repeat an illegal combined reference.
- Allow independently flagged concept definitions to be corrected in the canonical plan while preserving IDs, families and scope, then author and review against the corrected plan.
- Request only affected lesson sections during pedagogical repair, preserving already valid sections through the existing partial-response merger.
- Recover and independently review the interrupted opposition/concession lesson, saving the approved replacement before removing its original source.

## 1.7.5+8 — 2026-10-27

- Construct repaired gap-fill sources by masking the exact answer in an explicitly supplied complete sentence, preserving the reconstructed answer and aligning the visible prompt.
- Reject ambiguity repairs that retain the same choices and vague prompts while changing only context or feedback; require changed choices or explicit task wording.
- Ask initial quiz authoring to form and re-read the complete gap answer before masking it, avoiding missing verbs and duplicated replaced complements.
- Route Studio quiz authoring, option diagnostics and reviewer repairs through the existing grammar-analysis reasoning policy, matching the independent review.
- Recover the interrupted Y/EN practice series using the guarded repairs and save its six questions only after real independent provider approval.

## 1.7.5+7 — 2026-10-27

- Match gap-fill quiz formats against the explicit source sentence, retaining legacy prompt fallback only when no source field exists; accept valid separated instructions in mixed and selected-format generation.
- Identify mismatched question IDs and their declared formats in generation repair guidance instead of returning a generic format error.
- Allow valid mixed-format variety without an undisclosed exact one-of-each quota; retain balanced coverage for formats explicitly chosen by the learner.
- Recover the interrupted six-question futur antérieur quiz, retain valid clause-order answer variants, and save after real independent provider approval.

## 1.7.5+6 — 2026-10-27

- Recognize a single word-mode gap inside dialogue context as a gap-fill exercise when mixed practice or selected formats permit it, preserving the exact source and answer; keep explicitly requested full-reply dialogue tasks strict.
- Report quiz integrity defects across all questions together so one repair attempt can address the whole series.
- Clarify the authoring contract for word/group gap answers versus complete sentence and dialogue replies.
- Complete missing multiple-choice option diagnostics in a dedicated bounded pass while preserving the questions and requiring independent review before saving.
- Balance default mixed Studio quizzes across six grammar-focused formats; retain audio and multi-turn conversation exercises through explicit format selection.
- Give correction-source defects accurate repair guidance instead of incorrectly reporting an existing answer key as missing.
- Apply independent reviewer corrections only to the cited questions, retaining the rest of the series and its requested formats; allow two bounded pedagogical repair passes and report specific remaining findings.
- Recover the interrupted six-question future-tense series, correct the reviewer’s remaining contextual issue, and save only after a real configured-provider approval.

## 1.7.5+5 — 2026-10-27

- Resolve incorrect occurrence indices automatically when an annotation or worked-example fragment has exactly one literal match; preserve valid indices and reject ambiguous or absent spans.
- Repair remaining invalid highlights and breakdown references in a dedicated bounded pass without rewriting lesson sentences, concepts or explanations; retain independent pedagogical review.
- State zero-based occurrence indexing explicitly in the authoring prompt and annotation schemas.
- Stop progress connectors at circle edges, show span repair in the lesson stage, and stop the activity animation when preparation is interrupted or paused.
- Recover and save the interrupted futur antérieur lesson only after a real configured Gemini review and pedagogical repairs.

## 1.7.5+4 — 2026-10-27

- Separate Studio lesson authoring from quiz generation so invalid quiz fields cannot block a reviewed lesson; open the quiz composer for lessons without a prepared series.
- Require the fresh quiz instruction, source, answer mode and teaching targets in the authoring schema while keeping older saved quizzes readable.
- Redesign the generation popup with a floating translucent surface, animated activity artwork, visible milestones and accessible reduced-motion support; automatically expand it for new grammar jobs.

## 1.7.5+3 — 2026-10-27

- Support branching grammar diagrams for alternative choices, so contrasting tenses are not presented as consecutive steps.
- Allow usage examples to be labelled as usage in the lesson’s contextual signals.

## 1.7.5+2 — 2026-10-27

- Report all missing sentence annotations together for repair instead of stopping at the first span.
- Refresh the library when a background Studio recovery completes, even if it began before the current page interaction.
- Resolve formula-style stem or ending notation such as fer- to the exact fragment fer in an example only when the occurrence is unambiguous; preserve formula notation and reject ambiguous or absent fragments.
- Apply the same source-fragment handling to worked-example breakdowns and preserve the normalized examples in saved lessons.

## 1.7.5+1 — 2026-10-27

- Recover and correct the saved passé composé/imparfait lesson, obtain a real configured-provider review, and replace the source only after approval; verify its corrected question in the shared quiz.
- Deduplicate generated quiz feedback by its exact normalized answer while preserving meaningful differences in verb forms and accents.
- Instruct lesson authoring to use natural source sentences and explicit tense-transformation tasks instead of contrived tense errors.

## 1.7.4+32 — 2026-10-26

- Accept overlapping teaching annotations when their exact source spans and concept IDs are valid, using the existing layered renderer while retaining independent grammar review.
- Freeze lesson-library refresh, sorting, filtering and pagination during local or queued Studio generation; refresh only after the operation finishes.

## 1.7.4+31 — 2026-10-26

- Move grammar categories from the lesson-title subtitle into a dedicated Type column, sortable across original and new lessons before pagination.

## 1.7.4+30 — 2026-10-26

- Search existing lessons from the topic box and mark saved catalogue notions as already available; prefer opening a saved lesson before explicitly choosing a custom version.
- Replace the browsing view with a focused topic-selection panel, including its category icon, description and an integrated Changer de notion control.
- Remove duplicate input focus outlines, strengthen topic hover and selection states and inset level/arrow controls from card edges.

## 1.7.4+29 — 2026-10-26

- Redesign the Grammar landing as a visual category explorer and a separate full-width lesson library, replacing the tall paired panels.
- Introduce distinct category icon tiles, concise topic descriptions and a focused inline lesson composer with custom-topic support.
- Add sortable lesson, level and creation-date columns with accessible sort states; merge and sort original and new lessons in the database before pagination.
- Preserve regeneration, deletion, keyboard access, reduced-motion feedback and responsive library presentation.

## 1.7.4+28 — 2026-10-26

- Consolidate Nouvelle série, Mes séries and Nouvel essai into one practice toolbar beside the current series summary.
- Remove duplicate lesson and personal-writing shortcuts from practice; keep Apprendre as the route back to lesson content.

## 1.7.4+27 — 2026-10-26

- Make saved-lesson regeneration replace its source only after the new lesson is saved and independently approved, retaining the original when generation fails.
- Remove the original conditionnel lesson now that its verified replacement is available.

## 1.7.4+26 — 2026-10-26

- Recover the requested conditionnel lesson, correct its final wording issues and save it after a real review through the configured Codex CLI provider; verify its worked examples and shared quiz on desktop and mobile.
- Support multiple concept labels on an identical sentence span, with both labels and colours available in the renderer; retain checks against partial overlap.
- Give a structurally valid grammar lesson up to two dedicated pedagogical repair passes, so structural repairs no longer exhaust its opportunity to address reviewer findings.
- Reload the current route handler on queue retry instead of retaining an obsolete development closure, and preserve completed Studio lesson links in the queue.
- Clear rejected Studio generation checkpoints on explicit retry, preventing cached invalid drafts from repeatedly failing without a fresh model call.
- Make authoring explicitly check quantified objectives and distinguish morphological fragments in the target verb from identical fragments elsewhere.

## 1.7.4+25 — 2026-10-26

- Ground pedagogical review in renderer-resolved annotation and breakdown positions, explaining zero-based substring counting across the whole sentence so repeated endings are not incorrectly rejected.
- Preserve independent rejection of misleading grammatical explanations and quiz options.

## 1.7.4+24 — 2026-10-26

- Align authored lesson concepts by stable IDs and grammar families rather than raw JSON equality, retaining the validated plan’s canonical labels, descriptions and order.
- Provide precise repair diagnostics for missing, renamed, added or duplicated concept IDs.

## 1.7.4+23 — 2026-10-26

- Align per-example validation with concept coverage: an exact, concept-labelled breakdown can explain the grammar without requiring an additional sentence highlight.

## 1.7.4+22 — 2026-10-26

- Count concepts explained through exact, labelled worked-example breakdowns as well as sentence highlights, avoiding contradictory stem/ending coverage and non-overlap requirements.
- Give authoring and example-refresh prompts the same coverage contract and actionable repair guidance.

## 1.7.4+21 — 2026-10-26

- Keep the lesson row’s hover treatment animated during regeneration, using a soft pulse and arrow motion without a spinner.
- Keep lengthy generation validation logs behind expandable technical details so failures do not overwhelm the library.
- Require complete lesson repair responses and preserve unchanged draft sections when a bounded repair returns only recognised modified fields; revalidate and independently review the complete result.

## 1.7.4+20 — 2026-10-26

- Replace the expanded lesson-regeneration status paragraph with an inline spinner and subtle row animation, with hover/focus details and reduced-motion support.

## 1.7.4+19 — 2026-10-26

- Coalesce duplicate or overlapping highlights belonging to the same grammar concept in generated lessons and refreshed examples, preserving distinct occurrences and discontinuous spans.
- Give lesson-generation repairs the exact sentence, content path and conflicting concepts when different concepts overlap, with clearer authoring instructions.

## 1.7.4+18 — 2026-10-26

- Apply shared quiz normalization to questions generated inside a full grammar lesson, retaining explicitly supplied answer aliases while still rejecting missing answer keys.
- Clarify mandatory text-answer keys in the lesson authoring prompt, including corrections and transformations.

## 1.7.4+17 — 2026-10-26

- Remove the nested scrollbar from Mes leçons; history now uses normal page scrolling with existing pagination.

## 1.7.4+16 — 2026-10-26

- Simplify Mes leçons into compact, fully clickable rows with clear hover and keyboard focus feedback.
- Move lesson tags, regeneration and deletion into an explicit per-row options control, keeping the resting library view quiet and touch accessible.

## 1.7.4+15 — 2026-10-26

- Make Régénérer in Mes leçons run the new validated lesson generator directly with the saved topic, level and configured AI provider, preserving the original on failure.
- Add explicit deletion controls with per-lesson confirmation for both original and new lessons.
- Align the two Grammar landing panels, reduce card height variation and group clear lesson actions underneath each title.

## 1.7.4+14 — 2026-10-26

- Unify existing and new grammar lessons in Mes leçons with shared search, dates, tags and pagination, preserving original lessons and their practice history.
- Remove the separate Anciennes leçons entry from the Grammar landing page and provide per-lesson recreation shortcuts in the unified library.
- Refresh the Grammar landing with coloured topic icons, clearer library rows and progressive generation controls that appear after choosing a topic.

## 1.7.4+13 — 2026-10-26

- Restore Grammar’s landing flow: show the topic catalogue, custom lesson creation and saved lessons before opening any lesson.
- Remove the prototype’s sample-topic switcher and lesson creation panels from lesson and practice views; provide a dedicated return to the lesson library.
- Show a failed or missing lesson explicitly instead of falling back to an unrelated sample lesson.

## 1.7.4+12 — 2026-10-26

- Replace the main Grammar tab with the new single-page lesson viewer, examples, practice generator and saved series history.
- Preserve original lessons and attempts in Anciennes leçons, with explicit topic and level shortcuts to recreate lessons in the new format without overwriting originals.
- Keep existing Studio preview links working and direct newly generated lesson links to the main Grammar page.

## 1.7.4+11 — 2026-10-26

- Use the sentence’s attested grammatical category to validate vocabulary cards and filter hover lookups; preserve preposition analyses for homographs and stop showing a saved text-analysis hint when its category conflicts with the sentence.
- Ground generated dictionary definitions and examples in the selected occurrence, and reject manually supplied cards whose category contradicts their context.
- Reject an explicitly selected dictionary category when it contradicts the grammatical role established by the source sentence.
- Repair a missing multiple-choice answer index by checking the existing choices against their source and setting the matching zero-based `correctIndex`.
- Retry cleanup of temporary local AI workspaces when Windows briefly locks them, without discarding a completed response when cleanup still fails.

## 1.7.4+10 — 2026-10-26

## 1.7.4+9 — 2026-10-26

## 1.7.4+8 — 2026-10-26

## 1.7.4+7 — 2026-10-26

- Show *vers* as a directional or approximate-time preposition in context while retaining its poetry-line noun sense in phrases such as *un vers*.

## 1.7.4+6 — 2026-10-26

- Repair flagged multiple-choice distractors in place, preserving the source, question, correct answer and unaffected questions while requiring plausible alternatives that the source specifically disproves.

## 1.7.4+5 — 2026-10-26

- Repair unsupported listening questions and their answers, evidence and explanations while preserving valid dialogue; keep previous validation failures as regression constraints without repeatedly rebuilding the scenario.
- Require listening inference questions to justify their assumptions and conclusions from the recording, preserving genuine inference coverage instead of replacing it with fact retrieval or invented motives.

## 1.7.4+5 — 2026-10-26

- Remove practice format chips that silently created filtered sessions; retain the shared quiz’s direct question navigation and a compact personal-writing action.
- Connect catalogue and custom-topic lesson creation to the Studio viewer with explicit CEFR/context controls, a validated teaching plan, complete seven-pillar content, independent review and bounded repairs before activation.
- Add saved Studio lesson loading and eight-row lesson history without regenerating content; keep older lesson/exercise revisions and production grammar records intact.
- Add real AI review for personal writing, grounded in quoted student passages and the lesson’s targets, with minimal corrections, uncertainty states, immutable cached reviews and invalidation after edits.
- Add generic concept-linked visual flow diagrams for generated lessons and exercise snapshots that feed the existing PracticeRunner; retain experimental backup/restore coverage.
- Add an Exemples section after Construction with three concept-highlighted worked examples, exact phrase breakdowns, audio and secondary translations; preserve existing slide/draft identifiers while updating visual navigation order.
- Add reviewed, atomic example refresh with saved immutable sets, exact-span validation, concept coverage and preservation of the previous set on failure; reopening examples never regenerates them, and new practice avoids recent refreshed examples.
- Require Studio AI actions to wait for the saved provider preference; verify lessons, exercises, examples, diagnosis and writing review forward a non-Gemini preference without a provider override.
- Keep the complete numbered lesson navigation on one horizontal row, with contained horizontal scrolling on small screens; align shared translation/audio controls through equal button dimensions and centred icon wrappers.

## 1.7.4+4 — 2026-10-26

- Allow multiple Studio question types through the existing format-selection contract; keep selected tiles visible, adapt the minimum question count and validate balanced coverage of every chosen type before saving.
- Replace separate series and session lists with one compact library browser: searchable paginated series, an adjacent attempt view, progress/status indicators, results and resume actions, and scoped deletion.
- Hide sessions with no submitted answers from history and latest-score summaries without deleting their saved data; add active/completed filters and bounded scrolling for large histories.

## 1.7.4+3 — 2026-10-26

- Connect Studio’s “Nouvelle série” controls to the shared grammar exercise generator, with format, question count, custom focus, queued progress and independent review before saving.
- Store Studio series and attempts against immutable lesson revisions in the existing isolated grammar-lab tables; preserve prepared quizzes, original outcomes and all retry events without creating production learning statistics.
- Add compact, searchable, paginated series history with dated attempts, first-attempt scores, resume, results review, explicit replay and scoped deletion.
- Restore the selected series, current question, saved responses and writing drafts on refresh; reject stale draft writes after an answer has been graded.
- Reuse the shared PracticeRunner, answer widgets, writing assistance and grounded AI diagnosis for generated Studio exercises; retain cached explanations and ambiguity review flags against exact saved attempts.
- Include Studio exercise snapshots and history in existing grammar-lab backup/restore records without changing compatibility with older archives.
- Replace Studio dropdowns with illustrated format tiles, visible rhythm buttons and clickable quiz-filter chips; reveal optional context presets and custom needs without a stacked form layout, with subtle motion and reduced-motion support.

## 1.7.4+2 — 2026-10-26

- Clarify shared quiz tasks, response scope and results; preserve first-attempt outcomes when retrying and restore recorded feedback when reopening a session.
- Apply grammar-sensitive grading to grammar practice and new grammar revision snapshots: meaningful accents and endings require a valid answer, while declared alternatives remain accepted.
- Retain immutable question/answer snapshots for practice retries in existing session metadata, including grading version and original lesson context, without replacing older outcomes.
- Require explicit learning targets, structured tasks, two-to-four-option diagnostics and independent bounded pedagogical review before newly generated grammar exercise sets are saved.
- Add on-demand AI explanations grounded in the exact question revision and submitted answer, with minimal corrections, contextual evidence, cached results, failure recovery and review flags for ambiguous keys; AI never silently changes scores.
- Extend focus-only writing assistance to listening gaps and retain the existing shared practice widgets and isolated Studio adapter.

## 1.7.4+1 — 2026-10-26

- Audit shared grammar quiz generation, all response formats, 56 saved questions, grading, corrections, visual hierarchy, results and attempt history; document the integrity gates and grounded AI-diagnosis design before connecting Studio generation/history.
- Separate quiz instructions, source sentences and expected response size through explicit presentation fields while retaining a compatible reader for saved questions.
- Restore green/red answer feedback and align status icons and audio controls in the same option row, keeping explanations on neutral surfaces.
- Label verification actions, clarify word/form versus complete-sentence answers, repair the Y/EN gap exercise and prevent written-gap model audio from revealing the answer before submission.
- Add per-question results showing submitted answers, minimal corrections, expected forms and explanations with direct review/retry navigation; validate declared gaps, genuine corrections and hidden ordering targets.
- Version the prepared Studio quiz snapshot so older browser-saved questions cannot be graded against changed answers; retain personal writing drafts and old local snapshots.

## 1.7.3+16 — 2026-10-25

- Remove orphaned stage numbering from Studio personal writing after recognition and transformation moved into the shared quiz.
- Replace self-review checkboxes with compact, labelled reading pointers and preserve saved writing drafts.
- Explain the highlighted dialogue in each Situation slide with topic-specific observations and remove its fixed-height empty space.
- Keep lesson navigation below the content card so it cannot obscure the dialogue or explanations.

- Introduce each Studio topic through a visual overview, concept definitions and learning pointers before the seven teaching sections.
- Make French explanatory text and meaningful diagram phrases available to the shared hover, dictionary and word-option interactions while keeping navigation and quiz controls focused.
- Reuse the production grammar quiz runner, answer controls, matching interactions, corrections and navigation through an isolated prepared-content adapter; apply Studio typography and neutral surfaces instead of maintaining a separate quiz system.
- Add the shared word-completion and accent tools to Studio writing fields and adapted quiz answers; reveal accents only when a field is active and remove the punctuation/signs row.
- Align the lesson’s translation and audio buttons to the same height and position beside the sentence.

- Save the seven-pillar Grammar Studio specification with topic-appropriate mechanics, contextual signals, register distinctions and staged generation/review requirements.
- Add a separate single-page lesson prototype at `/grammar-lab/studio`, with seven directly selectable sections, previous/next controls, directional transitions and locally saved position; retain the existing Lab and production grammar.
- Prepare past-tense, Y/EN and adjective-agreement lessons with distinct timeline, replacement and agreement graphics, labelled concept colours, word lookup, audio and English translations.
- Add recognition feedback, strict prepared-answer checks and locally saved personal writing drafts; explicitly defer AI production review to generator integration.

- Rebuild the Grammar Lab landing page with a compact lesson composer and all 99 catalogue topics, grouped by level with searchable categories, tags and distinct grammar-type icons.
- Separate generated lessons from demonstration lessons, with compact saved rows, server-side search, category/level/tag filters, sorting and eight-lesson pagination.
- Regenerate saved experimental lessons in place and delete them through a revision-guarded confirmation; preserve the usable lesson when generation fails.
- Align the workspace with the app’s violet grammar colour and add subtle transitions, responsive layouts, dark surfaces and reduced-motion support.
- Keep custom lesson creation available alongside catalogue selection without adding the preview to navigation or changing the production grammar page.

- Add a separate, link-only Grammaire Lab preview with guided lessons, a complete reference view and optional checks; keep the existing grammar workspace available.
- Teach grammar through topic-appropriate comparisons, construction models, complement replacements, agreement links, timelines and reference tables, with 23 prepared reference lessons across A1–C2.
- Distinguish grammatical concepts with stable labelled colours, including separate passé composé and imparfait highlights; preserve exact French text, apostrophes and discontinuous structures.
- Generate a lesson plan, validate its structured teaching content and independently review its pedagogy before saving; reject malformed formulas, irrelevant paradigms, missing elisions and copied final applications.
- Save immutable experimental lesson versions and revision-specific progress, responses and exercise series; grade grammatical endings and meaningful accents strictly and record consulted solutions separately.
- Add contextual explanations, renewable examples and additional reviewed practice, using the configured AI connection and the shared generation queue.
- Present the experimental lessons with neutral surfaces, coloured icons, labelled navigation, mobile layouts, dark-theme support, reduced motion and the existing dictionary, selection and audio interactions.
- Include experimental grammar lessons, versions and sessions in portable backup version 5 while retaining support for versions 1–4.

- Add experimental universal search from every page, with a Spotlight-inspired animated panel, keyboard navigation, category filters, mobile access and reduced-motion support.
- Search saved dictionary words, grammar lessons, activities, study documents, daily and themed word series, personal lists, conversations and news; open saved word cards over the current page without losing the learner’s work.
- Rank exact, accent-tolerant, English-meaning, inflected-form and typo matches locally; offer missing grammar catalogue topics and explicit creation suggestions without making AI requests while typing.
- Configure and create word cards, grammar lessons, themed series and personal lists directly from search; prepare targeted activities or open the existing lesson creator with the chosen theme and level.
- Keep word creation visible with queued progress and an inline link to the completed card; refresh search after saved content changes and offer specific page and settings-tab shortcuts.
- Add an Experimental settings category with a persistent universal-search toggle and configurable Ctrl/Command shortcut; apply changes immediately across tabs and reserve separate preferences for future experiments.
- Hide the header search button by default and add a separate visibility preference; keep keyboard search available and restore the button when no shortcut is selected.
- Replace search category labels with coloured icons and shared app tooltips; add competency filters and the established listening, reading, writing, speaking, grammar and vocabulary colours to activity and lesson results.
- Include saved writing and speaking tasks in universal search with their direct destinations and task types, alongside reading and listening documents.
- Distinguish clearing a query with an Effacer control from closing search, animate result appearance and preserve reduced-motion preferences.

- Restyle shared word hovers with a neutral paper surface, rounded corners, soft shadow and a small pointer, following the saved video UI references.
- Separate the headword, compact grammar label, surface-form translation and context note into a clearer reading order; preserve available meanings during lookup.
- Position hover cards below their word when space permits, flip above near the bottom, and fit their measured width to the viewport, including inside dialogs; dismiss on scroll, resize and Escape.
- Repair malformed editorial-review responses with the required verdict schema, and stop retrying activity drafts when the reviewer itself cannot return a valid verdict.
- Aim the hover pointer toward the word from the correct card edge, using its live position after lookup or dialog movement and removing the fixed initial upward pointer.
- Put hover translations on their own line, retain distinct inflected forms beside the headword and omit repeated noun forms; tighten padding, typography and card width.
- Open word hovers with a subtle fade, scale and directional movement from the word, keeping placement stable during animation and respecting reduced-motion preferences.
- Redesign clicked-word options as a neutral rounded card with a quieter word summary, full-width action rows and distinct blue, gold, violet and rose icons; keep contextual help, collection and dictionary actions available.
- Animate clicked-word options from the selected word with a gentle scale and fade, preserve stable viewport fitting during loading, and support reduced motion and scrollable menus on small screens.
- Restore usage frequency to word options in a dedicated summary row with a slim segmented meter and a clear frequency label, using corpus ranking first and saved lexical estimates when needed.
- Restyle single-word and passage selection actions as a compact neutral toolbar with coloured listening, explanation and translation icons, plus a secondary menu for grammar, copying and the full tutor.
- Replace the native bright-blue text-selection colour with a soft violet highlight that adapts to light and dark themes while preserving native selection, copying and keyboard behaviour.
- Animate selection tools from the selected text, fit them above or below the selection as space permits, preserve selected text during translation and prevent late translation results from replacing a newer selection.
- Show word examples, selected-word explanations, passage simplifications and grammar analysis directly beside their source instead of preparing a message in the small tutor chat; keep the full tutor as an explicit navigation action.
- Consolidate French word-menu explanations under Dans cette phrase and remove its redundant Expliquer and Traduire actions while keeping passage translation available.
- Refine Dans cette phrase and Phrase en mots simples with neutral animated panels, clear source text, focused French results and secondary English meanings; preserve existing saved explanations and word interactions in study results.
- Reuse successful help throughout the browser session, including after reloads, and save validated structured results for later sessions; share matching pending requests and allow failed requests to retry without caching the error.
- Bold target words and expressions in French examples, including supplied inflected forms, without regenerating existing results; retain full-word matching, accents, apostrophes and semantic emphasis.
- Distinguish new and incomplete word cards with a quick-lookup summary and a clearer add or complete action; offer a session-cached translation panel until a complete card is saved in the personal dictionary.
- Refresh an open word menu when dictionary contents change, removing its temporary translation action only after the saved card is complete; keep translation available for queued generation, partial cards and unadded catalogue previews.
- Make Ajouter a prominent blue action and replace the plain unsaved-word instructions with a neutral illustrated guide to saving meanings, examples and revision cards.
- Keep word options open after adding or completing a card, show creation progress and retry feedback in the menu, and update the same menu to the saved card when generation finishes without opening an overlay automatically.
- Keep manual closing and outside clicks available during creation, collapse the global queue for additions tracked inside the menu, and retain per-word progress when returning to the source.

## 1.7.2+1 — 2026-10-24

- Rebuild the feature tour as a 70-second cinematic product film with real app interactions, moving close-ups, perspective transitions and original Kling 4.0 supporting footage.
- Remove presentation headings, explanatory captions, chapter labels, counters, progress bars and version numbers from the video; keep production notes in the written scene guide.
- Replace elapsed-time clip boundaries and browser-recorded animation with capture start markers, decoded source lengths and a deterministic frame compositor to prevent unintended shot restarts and transition flashes.
- Preserve French accents through explicit UTF-8 production files and real interface captures; show all four writing-assistance tabs and retain synchronized French listening audio with ducked music.
- Include reusable media scripts, selected generated source clips and a credit/provenance receipt; keep raw app recordings and render intermediates local and ignored.

## 1.7.2 — 2026-10-24

- Remove manual copy-and-paste AI from connection cards, provider selectors and availability status; migrate saved manual choices to an available automatic connection.
- Replace prompt/JSON exchange screens with retry and connection guidance when an automatic request cannot return a usable result; preserve explicit account/API selections during outages.
- Update setup instructions and the README to describe automatic accounts, APIs and desktop MCP connections.

## 1.7.1 — 2026-10-24

### Listening becomes a complete workspace

Create multi-speaker conversations or solo news briefings, factual explanations and argued viewpoints. Combine six listening goals and practise with choices, chronology, classification and other interactive tasks. Factual solo material keeps its source links and dates, with independent factual and editorial review before saving.

The player now pairs animated characters with a waveform, focused replay, timed transcript bubbles, selectable French voices and separate ambience controls. Prepared audio and paused playback position survive navigation and refreshes. Audio Studio retains interpretations so earlier takes remain available for comparison.

### A place to compare voices

Audio Lab brings fixed French scripts, engine availability, saved recordings and human listening reviews together. Compare Edge and installed local engines, inspect scene-motivated performance directions, and explore experimental voice modes. Optional ElevenLabs support includes French voice search and existing previews, credit estimates and ceilings, explicit paid generation, and retained takes without automatic paid retries.

### A more useful home and daily routine

The new dashboard combines recent study totals, a word-of-the-day spotlight, news suggestions and direct routes into the day's programme. Activities connect planned missions, on-demand practice, saved attempts and corrections; generated titles and missions reflect their actual content. Collapsible instructions and clearer progress states keep the work itself in view.

### Your dictionary stays with you

Word cards and sentence explanations open over the current activity, preserving answers and scroll position. Context-aware lookup better resolves conjugated forms and noun/verb ambiguities, and includes previously generated word-family cards. Collection pagination, metadata sizing, word-series previews and French punctuation receive focused improvements.

### Better generated practice and writing feedback

Shared editorial standards and bounded repair flows check coherence, genre, difficulty, evidence and answer support across activity formats. Writing evaluations recover from incomplete or malformed provider output while preserving structured feedback. Generation policies and queue reporting better distinguish waiting work, content checks, rendering and completed results.

### Refreshed documentation and lighter media

The README now covers the current workspaces, AI connections, MCP, audio engines, local storage and setup. New screenshots and a motion-graphics tour with live interface recordings show the updated app, including listening, reading and vocabulary activities, planning, news, the mini-card dictionary, saved-word hover and contextual actions, grammar, comprehension assessments and the writing assistance tabs, with the development indicator excluded. Packaged MP3 ambience loops replace large WAV masters in the release while preserving calibrated playback gain; source masters remain local and ignored.

The finished tour includes an original ElevenLabs instrumental score and two reusable sound effects, with music lowered during the French dialogue and soft transitions at chapter changes. The soundtrack's reported generation cost is 1,057.33 credits, within the authorized 4,000-credit ceiling; its source assets and a credential-free provenance receipt are included with the media.

### Release checks and upgrade notes

API credentials, SQLite databases, downloaded media and private recordings remain excluded from Git. This release checks both existing history and release files for secrets, and matches configured local key values without printing them. Next.js is updated to 16.4.3 alongside patched dependencies; the dependency audit reports no known vulnerabilities. Regression fixtures have been updated for the current listening controls, measured ambience gains and independent editorial review.

Existing users should install updated dependencies, run `npx prisma db push`, and restart the app. Optional local speech models and interpreters need their own setup; a basic install does not download them. Back up the database and `data/` before updating. TCF/TEF results remain independent formative practice estimates.

<details>
<summary>Detailed development notes</summary>

Every dated feature, fix and UI adjustment from the development builds is preserved in the [1.7 development history](docs/development-history/1.7.md), including changes prepared after 1.6.1. Earlier published releases follow below.

</details>

## Earlier releases

<details>
<summary>1.6.1 and earlier — full release history</summary>

## 1.6.1 — 2026-10-21

- Restore Pistes, Étapes, Formules and Exemple to their pre-overhaul interface, generation and saved-aide behavior; retain the earlier autocomplete, settings and vocabulary metadata-size changes.
- Prevent the shared writing workspace typography from enlarging vocabulary-series metadata; verify word-count and CEFR sizing inside the activity writing panel in both reading sizes.
- Keep vocabulary-series word counts and CEFR levels visually secondary to series titles, including when larger reading text is enabled.
- Add global and per-editor controls for words, expressions, and grammar/conjugation suggestions; preserve individual choices, inherit untouched defaults, and restore general settings on request.
- Filter suggestion types before selecting results, include conjugated word forms in grammar controls, and pause requests when all types are off.
- Add a compact tooltip-labelled options button beside each writing suggestions toggle, with keyboard-accessible switches and a responsive menu.
- Redesign study, writing-assistance and accessibility panels with app-colour switches, visual CEFR and text-size choices, neutral surfaces and full-surface controls instead of checkboxes.
- Clarify the two suggestion reset actions with separate explanations and a shorter preferences note.
- Suggest local paragraph continuations for contrast, reasons, examples and next steps when a typed connector and nearby topic provide a clear cue; preserve explicit acceptance and the existing editor controls.
- Lower nearby repeated phrases and repeated content words, favour paired discourse markers, and withhold low-scoring candidates instead of filling the popup.
- Add selectable relative-clause, hypothesis, subjunctive and polite-request formulas with short explanations in the existing suggestion categories.
- Support verified conditional-present conjugations for activities targeting the conditional, while retaining local infinitive and subjunctive precedence.
- Use writing exercise instructions and target vocabulary to rank local completions, including user-saved vocabulary and explicit activity phrases.
- Offer verified imperfect and future verb continuations when an exercise specifies that tense; respect local time cues, infinitive and subjunctive constructions without checking or automatically changing completed text.
- Render paired French guillemets and double-angle term markers as semantic inline emphasis in shared interactive learning text, including saved writing ideas, plans, feedback and vocabulary explanations, while preserving dictionary interactions and source data.
- Replace literal quote wrappers in learning layouts across vocabulary cards, dictionary previews, activity feedback, news, study, speaking and revision views with the shared formatting; format quoted terms in app tooltips, alerts and confirmation dialogs.
- Format quoted terms in tutor replies as emphasis and remove redundant guillemets around example and transformation blocks that already have dedicated layouts.
- Balance autocomplete across words, expressions and constructions, reduce automatic saved-vocabulary boosts, limit repeated verb families and personal-source saturation, and favour discourse connectors after punctuation.
- Stop inventing unconstrained present-tense scenarios after an unfinished subject; keep personal phrase continuations tied to a typed prefix or an explicit grammatical construction.
- Compact the popup into category groups with bookmark indicators for saved words, replacing repeated Votre vocabulaire labels; show one optional explanation for the hovered or keyboard-selected suggestion and remove guillemets from explanation text.
- Add selectable grammar-aware phrase continuations using verified local verb forms for present indicative, subjunctive and infinitive constructions; reuse saved collocations and saved headwords through known expressions, with topic, register and learned-preference ranking.
- Add a tooltip lightbulb control inside the suggestions panel to show or hide concise construction explanations, remembering the choice across editors and reloads while preserving writing focus.
- Include required je/ne elision in explicitly chosen continuations and leave completed sentences untouched; no grammar-checking layer is introduced.
- Keep the writing-suggestions toggle directly beside the accent keys with a divider, instead of pushing it to the far edge; verify tooltip, toggle state and suggestions in grammar, vocabulary and writing activities.
- Rank writing completions using verb constructions, infinitive and subjunctive triggers, auxiliaries, subject pronouns across negation/clitics, and agreement beyond the immediately preceding word; prevent familiar phrases from overriding stronger grammatical evidence.
- Expand useful constructions and collocations, rank formal/everyday expressions and topic-related vocabulary, and check representative writing examples in a repeatable benchmark.
- Include all saved vocabulary without the previous 5,000-card cap, including manually added words without generated details, saved collocations, noun plurals and conjugated forms of saved verbs; retain the Votre vocabulaire source label.
- Use saved vocabulary topic tags, register, favourites and learning status to refine relevant suggestions while retaining grammatical ranking.
- Refresh personal writing vocabulary on editor entry and vocabulary-change events, use a short shared cache, and avoid older in-flight reads overwriting refreshed data.
- Add local French word and multiword completion using LEFFF, curated constructions, common-word priorities and saved vocabulary, with basic pronoun, gender/number and register ranking.
- Add a global writing-assistance default in Learning & accessibility settings and individual tooltip icon toggles at the right of accent toolbars; remember overrides and provide a reset to the global default.
- Show up to five suggestions beside the caret in free writing, text analysis, writing lessons, activity writing and rewriting; support click, arrow keys, Tab, deliberate Enter selection and Escape without automatic text replacement. Exam players remain unassisted.
- Remember accepted and explicitly dismissed suggestions locally to adjust ranking, with a reset for learned choices in Settings.
- Support accent/apostrophe matching, bounded dictionary typo suggestions, selected-text and composition protection, cancellation of stale results and mobile popup positioning.
- Move the French accent buttons below the text box in both text-analysis modes, with clear spacing between the keyboard and editor.
- Replace grey AI queue action trays with bordered, individually clickable controls on neutral surfaces, for both whole-queue and per-generation options.
- Add Écriture libre to Analyse de texte with open-ended writing feedback, three language scores, a qualified CECR estimate, exact-source corrections, optional improvements, rewriting, saved evaluations and a local draft; support direct AI and manual exchanges.
- Add the shared French accent keyboard to both text-analysis and free-writing editors.
- Rename Révision du jour to Activités & révision, open daily activities by default, and group revision sessions and their history within Révision while preserving targeted revision links.
- Remove self-references from generated synonym and antonym lists, adding an explanatory note if that leaves a list empty so family-card generation can continue.
- Group AI generations by status, sort newest requests first within each group and keep completed items in a separate section.
- Make vocabulary generation repair lemma/category mismatches with exact lexicon candidates and the source sentence, including ambiguous forms such as « anime ».
- Make queue initialization compatible with retained workers after development hot reload so new requests do not fail on missing maps.
- Compact the queue to one primary action and an overflow menu per request, move whole-queue controls into one header menu, and remove the repeated footer.
- Extend the persistent AI queue across lesson creation, vocabulary series, quizzes, activity generation, tutor help, writing, speaking, reading, news and other shared AI requests; keep pending work independent of the originating page.
- Add individual and whole-queue Stop, Pause/Resume and Remove controls; stop cancels the active provider call and prevents subsequent repair calls, while removing queue entries preserves saved learning content.
- Persist pause state and an icon toggle for automatic closing after successful completion; keep failed, stopped and waiting-input requests visible and reopen the panel for new work.
- Save completed provider responses as checkpoints so paused or explicitly retried operations can reuse matching steps; retain queued requests through server restarts and expose interrupted active work for explicit retry.
- Consolidate status into one polling endpoint, avoid overlapping or hidden-tab polling, and warm the local French lexicon before the first word hover.
- Integrate the AI model, elapsed time and icon stop control into the active vocabulary queue row; use the same compact panel for other active generations and remove the separate Moteur IA footer.
- Reuse hover lookups and the loaded French lexicon, briefly share saved-word reads and invalidate hover data after card completion without refreshing the whole activity.
- Add a persistent background queue for standard word-menu card additions so menus close immediately and reading, quizzes and further additions remain usable during generation.
- Integrate queued, processing, completed, failed and manual-response jobs into the bottom-right generation area, with minimisation, card links, retry, waiting-job cancellation and dismissal without deleting saved cards.
- Deduplicate repeated submissions, process queued cards sequentially, retain jobs across navigation and refresh, and expose interrupted work for explicit retry.
- Make numbers and unit expressions use the existing word hover and click menu with no underline; show French readings and an Écouter action without creating vocabulary cards or calling AI.
- Recognize hours with minutes, euro amounts and decimals, currency symbols/codes, percentages, common measurements, durations and counts while preserving displayed text.
- Redesign completed activity quizzes with a visual score ring, correct/partial/review statistics, feedback and next-step cards, and a clickable question-by-question review list; remove redundant progress and instruction panels from the results view.
- Format quoted phrases in Pourquoi explanations with inline emphasis and word interactions instead of guillemets.
- Open contextual word explanations in an animated side popover that selects the available left or right space, stays within the viewport and uses an overlay on narrow screens; add close and Escape controls with reduced-motion support.
- Render quotation-marked terms in saved contextual explanations with emphasis instead of guillemets, reusing existing explanations without regeneration.
- Integrate Dans cette phrase into the shared word action layout as a full-width button with aligned icon, label and disclosure chevron; place its explanation below the action grid.
- Add Dans cette phrase to French word menus with construction, grammatical role, contextual English meaning and a concise French explanation; support direct AI and manual responses.
- Persist contextual explanations in the database by word and sentence, reuse them across reloads and provider changes, and share concurrent requests to avoid repeated generation without creating vocabulary cards.
- Identify gérondif forms from en plus a verified present participle in the full hover sentence, including negation and intervening pronouns; explain the construction in hover help.
- Provide built-in hover meanings and grammatical roles for common pronouns, determiners, contractions, function words and frequent short verb forms without saving cards or calling AI.
- Strengthen shared activity, grammar/practice and reading/listening quiz generation with plausible parallel distractors, context-specific single answers, varied reasoning tasks and explanations of each distractor.
- Reject fresh activity questions whose correct option alone contains the target verb or required word combination, using verified French verb inflections, and reject duplicate stems or equivalent options.
- Include asynchronous quality validation in the generation repair cycle so rejected questions are repaired before saving while existing attempts remain accessible.
- Remove inherited page padding above and below the activity series creator; add vocabulary-coloured icons, word chips, selection and generation controls.
- Format multi-part quiz options as separate term/category rows, replacing guillemets with clear term emphasis while preserving answer values and word interactions.
- Simplify the activity series creator into a compact dialog with its existing theme, required-word chips, a collapsible objective and series size controls; remove the general topic browser and duplicate page heading.
- Use neutral surfaces and keep the generation action alongside the activity-specific controls.
- Start the example sentence on a new line after an activity quiz instruction’s colon, retaining inline emphasis within ordinary questions.
- Keep emphasized quiz question fragments inline by overriding the shared block text rule, preventing forced line breaks before terms and punctuation.
- Display quoted terms and example sentences in activity quiz headings with inline emphasis instead of bulky guillemets, preserving word interactions and sentence punctuation.
- Ask activity generation to use direct questions and avoid repeated decorative quotation marks.
- Integrate a compact, collapsible series list into the activity’s vocabulary support row, with an icon to create another series and search/pagination for longer lists.
- Show only series containing activity words, or matching the activity theme when no target words are specified; hide unrelated series even if previously selected.
- Show saved vocabulary series in a searchable, paginated list inside activities, with a dialog to create another series directly.
- Require activity words in activity-created series, reuse existing word cards across series, and generate only missing cards without duplicate dictionary entries.
- Only reuse a series automatically from a programme link when it contains every requested activity word.
- Deduplicate synonym and antonym entries during card validation so repeated AI relations do not interrupt vocabulary preparation; retain checks for self-relations and contradictory relations.
- Use matching thin status borders for corrected activity quiz options, removing the extra selection outline on incorrect answers.
- Fill the correct answer’s letter badge green with white text to match the incorrect answer’s filled badge.
- Replace activity quiz answer labels with accessible check and cross icons in a separate trailing column, keeping status indicators clear of answer text.
- Normalize AI word-family relation labels, retaining unfamiliar relation types as generic related words so vocabulary lookups do not fail on an unsupported label.
- Spell out French euro amounts before speech synthesis, so values such as 125 euros retain “cent” in pronunciation; use the expanded speech text for fresh audio cache entries while preserving displayed text.
- Add passage audio beside each reading translation icon, using the same icon-button style and existing playback controls.
- Replace the custom card label with a compact icon left of the status on the same row; remove the list label while keeping row shading.
- Place the custom activity badge beside the card’s status in the existing header space, keeping titles aligned with scheduled activity cards.
- Distinguish custom activities with a neutral “À la demande” badge in cards and lists, a lightly shaded surface, and a dashed card outline.
- Keep explicit AI connection choices, including Codex CLI and Gemini CLI, across reloads and temporary unavailability; synchronize changes across browser tabs and prevent startup detection from overriding a new selection.
- Redesign the default AI connection selector with account and API cards, separate availability labels, clear selection marks and a neutral saved-preference footer.
- Give the on-demand create button a neutral default surface and a black fill only on hover.
- Offer a single text or two texts for on-demand reading, with passage-count validation during generation.
- Make the on-demand topic optional, pick and save a random topic when blank, and enable creation without topic entry.
- Add deletion of custom activities and their practice history in both card and list views, with confirmation and protection for scheduled activities.
- Keep competency colours on skill choices while using neutral styling for formats, levels, durations and the create button.
- Place the on-demand plus button next to the programme calendar icon.
- Redesign on-demand creation with coloured skill icons, selectable format cards, level and duration buttons instead of dropdowns.
- Add a plus button and popup to create today’s on-demand grammar, vocabulary or reading activity with a chosen format, topic, CEFR level and duration, then open it for generation and practice.
- Move question audio into the metadata row beside the question counter, leaving the heading full width.
- Add French audio buttons beside activity quiz questions and each answer choice, with independent playback controls that do not select an answer.
- Use the shared quiz layout for grammar and vocabulary activities: one question at a time, lettered answer cards, progress, question navigation, saved position and detailed correction review.
- Keep activity header controls and save status within the screen width on mobile.
- Accept complete AI writing assistance inside Markdown or introductory text, and automatically retry malformed or incomplete help with validation feedback before saving it.
- Recognize “avoir beau” as one expression for vocabulary hover and click actions, with a short explanation of its concessive meaning.
- Enable vocabulary hover previews and click actions on activity focus expression tags, using the exercise instructions as context.
- Recognize “tel que”, “telle que”, “tels que” and “telles que” as whole expressions for vocabulary hover and click actions.
- Add an elapsed practice timer with pause and resume in the activity header, save time per attempt on this browser, resume return visits paused, and stop timing after evaluation.
- Enable vocabulary hover and click throughout writing evaluation summaries, evidence, explanations, priorities and unhighlighted source text while preserving correction highlight actions.
- Restore activity skill, level and duration in the original header row and retain the stage badge below the title.
- Group skill, CEFR level and learning stage as separate aligned badges above the activity title, with duration alongside.
- Display the activity stage beneath the title as a compact neutral badge with its icon, background and border.
- Merge the activity heading and brief into one card and redesign expanded help as numbered, aligned tips with a clear disclosure arrow.
- Present scheduled activity preparation and correction in a centered popup with descriptive status, animated loading and a dismissible error result.
- Require saved English translations for both passages during new reading activity generation, while keeping older activities compatible with translation on demand.
- Add corner translation icons and anchored English popups to both scheduled reading texts; include translations in newly generated passages and translate older passages on demand with cached results and retry feedback.
- Enable vocabulary hover and click actions in scheduled reading passage titles and supply the complete passage as context for title and paragraph lookups.
- Keep the activity filter reset button in a fixed toolbar position, disabled when unused, so selecting filters no longer changes the search field width.
- Limit the default activity collection to today's unfinished activities; keep unfinished earlier days exclusively in the missed-activities filter.
- Show unfinished planner activities first, followed by muted grey completed cards below a faint divider, while retaining their original activity numbers and controls.
- Repair missing notes and relations in generated word-family previews in a bounded batch while preserving their valid definitions, examples and conjugations.
- Keep the word popup visible while adding vocabulary, including validation and saving, so outside clicks cannot hide failures or interrupt feedback; show errors with a retryable Add action and open the saved card on success.
- Repair omitted word-family cards when adding a word from text, preserving valid generated content and requesting only missing relatives.
- Give vocabulary series distinct automatic names based on their words, and allow names to be edited without changing their theme.
- Search saved series by name, theme, French word or English meaning, with accent-insensitive matching and word previews.
- Redesign activity support selection with responsive cards, dates, levels, word previews, search and pagination; allow changing an already selected support.
- Center the vocabulary progress popup in the viewport on desktop and mobile instead of letting the global margin reset place it in the top-left corner.
- Keep valid vocabulary words when an AI batch contains duplicates and request only the missing replacements, with bounded retries and resumable checkpoints.
- Show vocabulary-series generation in a dismissible popup with progress across word preparation and completed cards, accurate paused/error labels, and a resume action.
- Reuse matching unfinished vocabulary preparations after refresh instead of starting another series from zero.
- Align planner activity-detail badges and method rows, give the CEFR level its own badge, remove nested badge padding, and use a neutral outcome panel.
- Replace the planner Play button with a labelled Resume action for started activities and reopen their saved attempt or generated lesson.
- Keep reading question position and answers across refreshes, recover recent writing edits automatically, and retain unsent speaking text and exam writing drafts before server autosave finishes.
- Save planner lesson-creation settings per activity so interrupted preparation can be resumed.
- Use French-only Microsoft Henri (or Denise for Vivienne) for French words and phrases up to four words, avoiding multilingual language guessing; keep Rémy for longer text and declare French in speech requests.
- Make Microsoft Rémy Studio the default and recommended speech voice, with Google TTS used automatically if Microsoft synthesis fails.
- Normalize copied speech text across all voices: preserve French accents, apostrophes and paragraph breaks while cleaning non-breaking spaces, decomposed accents and invisible layout characters.
- Fix French speech saying copyright in place of accented letters by decoding speech-worker input as UTF-8 on Windows; regenerate affected cached audio.
- Stop browser caching of fallback speech so repaired voices are retried instead of continuing to play Google TTS.
- Fix voice switching by giving each speech engine a separate worker and supporting dedicated Chatterbox and Microsoft Edge Python environments from local configuration.
- Restore Microsoft Vivienne speech on this installation by updating edge-tts to 7.3.1 after the previous version received HTTP 403 responses.
- Restore the previous Gemini model defaults and fallback order, with the latest Flash alias tried last instead of first.
- Default Gemini API connections to gemini-flash-latest, followed by Gemini 3.5 Flash and 3.1 Flash-Lite when generation encounters availability or quota errors; retain explicit model overrides.

## 1.5.7 — 2026-10-14

- Clarify the public-release checklist: GitHub private vulnerability reporting must be enabled immediately after changing repository visibility because GitHub does not offer it while the repository is private.

## 1.5.6 — 2026-10-14

- Seed the sample lesson in CI before API tests so clean installations exercise the same connector-saving workflow as a prepared local app.

## 1.5.5 — 2026-10-14

- Fix fresh-install type checking by importing component model types from the generated FrenchPrep Prisma client, and guard a nullable hovered word in the study view.

## 1.5.4 — 2026-10-14

- Update Next.js, the MCP SDK, Sharp, and source-map-js to patched dependency versions; the lockfile now passes `npm audit` with no known vulnerabilities.
- Add read-only continuous integration for dependency auditing, type checking, building, and the unit/API test suite.
- Clarify that a public source repository does not make the local, single-user server safe to host publicly.
- Exclude local demo logs from future commits and audit tracked history for credentials before publication.

## 1.5.3+3 — 2026-10-14

- Add a repository security policy with a private reporting path and a public-release security checklist.

## 1.5.3+2 — 2026-10-14

- Backfill the changes bundled between the `1.1.1` and `1.5.3` Git tags from project notes and the code diff; clarify that no intermediate releases were tagged.

## 1.5.3+1 — 2026-10-14

- Establish per-update patch notes and a release checklist so future changes remain visible between major releases.

## 1.5.3 — 2026-10-14

The work below was delivered together in `v1.5.3`. Git has no separate release tags or commits for versions `1.2`, `1.3`, or `1.4`, so the changes cannot be attributed to those versions reliably.

### Revision and activity practice

- Redesign revision activity cards and list rows with consistent card sizing, compact rows, and newest activity first.
- Show activity attempt and completion dates, missed-activity counts, and a shortcut to the latest correction report.
- Save writing attempts separately so learners can retry the same activity without losing an earlier response; add a compact attempt-history popup.
- Give writing evaluations a clearer report layout, highlighted corrections, and stronger checks against unsupported AI feedback.
- Add reading activities to revision with six to eight multiple-choice questions in the app's one-question-at-a-time quiz layout.
- Improve reading quiz correction feedback, answer variation, and word actions inside options while preserving whole-option selection.

### Planning and lesson creation

- Rebuild schedule generation around six competencies, timed activities, progressive levels, and spaced grammar and vocabulary recall.
- Generate schedules in validated batches, show progress, and preview regeneration before applying it while preserving completed work and notes.
- Improve activity handoff into practice and the lesson creator, including clearer options for writing and reading tasks.

### Grammar, vocabulary, and text study

- Refine grammar lesson dialogs with a compact header and app-styled scrolling.
- Open vocabulary series and word cards in a cleaner flow, without stacked dialog windows.
- Expand vocabulary cards with synonyms, antonyms, word-family previews, and explicit saving of derived words.
- Add resumable vocabulary-card refresh, versioned content, and progress feedback without replacing saved learning status.
- Improve vocabulary search, collection filters, table browsing, and word-form analysis.
- Add a text-analysis workspace for working through passages, word lookups, and saved vocabulary.

### Reliability and controls

- Apply feature-specific AI reasoning settings and validate more generated content before saving or grading it.
- Expand data controls and fix reliability and accessibility issues across the app.

## 1.1.1+88 — 2026-10-06

- Rewrite the GitHub overview around learner workflows and add a screenshot-based feature tour video.
- Replace the exam-hub image with screenshots of grammar, dictionary lookup, quiz feedback, Daily French, one-to-one speaking, Easy News, and a saved TCF lesson.

## 1.1.1+86 — 2026-10-06

- Replace machine-specific speech-tool paths with configurable paths or `PATH` lookup.
- Add project setup and update-history documentation, and exclude temporary review files from Git.
- Create the private GitHub backup from a sanitized snapshot without the previous commit history.

## 1.1.1+85 — 2026-10-06

- Baseline app version at the start of the GitHub backup.

</details>
