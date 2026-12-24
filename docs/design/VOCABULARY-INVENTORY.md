# Vocabulary: everything it does (24 Dec 2026)

**Built into the app on 24 Dec 2026 (2.0.15+3), in `src/components/vocabulary/words/`.** Read from the code and the live screen before the redesign. Nothing here may disappear without the user's word. « Place » is where the new design puts it.

Part A is « Dictionnaire & Répertoire » (`/vocabulary?mode=dictionary`). The word card, Séries, Expressions and Repères essentiels are later parts and are not listed yet.

## A. Dictionnaire & Répertoire

### Around the page
| Today | Place |
|---|---|
| Title, tagline and lede | The title alone |
| Four spaces: Dictionnaire & Répertoire, Créer une série, Expressions, Repères essentiels | Named round marks beside the title |
| « 879 à réviser », opens the review | « Réviser quelques mots », without the backlog |

### The search (above both libraries)
| Today | Place |
|---|---|
| Typing filters the saved words live (280 ms), also from a conjugated form, without accents, or misspelt; from the Répertoire it jumps to the collection | One field over the index, for both libraries |
| Four ideas to try (accueillir, démarche, pourtant, se débrouiller) | Under the field while it is empty and has the focus |
| Enter or the arrow: full lookup. A saved word opens its card | « Chercher … » as the last line of the index; the saved word opens on the page |
| Waiting: « Un instant, on explore … » with progress | On the page |
| Found and new: English, « Nouveau dans votre collection », level, frequency, listen, French meaning, two examples with English, words clickable, « Ajouter à ma collection » (saving…) | On the page, same layout as a saved word |
| « Vous vouliez dire … ? » after a corrected spelling | A line over the word |
| « Orthographes proches »: up to 4, each looked up on a click | Under the examples |
| Manual AI account: text to copy, answer to paste, « Afficher l'aperçu » | On the page |
| Failure: message, « Réessayer », report the problem | On the page |
| No saved word matches: « Vouliez-vous dire… », 4 close saved words with English | In the index |

### Two libraries
| Today | Place |
|---|---|
| « Ma collection » and « Répertoire fréquent », with their counts | Two titles over the index |
| Export for Anki (collection only) | « Outils » |

### Ma collection
| Today | Place |
|---|---|
| Create a new random word with AI: progress, family count, resume, retry, manual paste; opens as an unsaved card | « Nouveau mot » at the foot of the index |
| Open a saved card at random; failure message | « Au hasard » at the foot of the index |
| Update the cards: how many, time, provider, start, pause after the current request, resume, progress with the current word and stage, updated / skipped / failed, failures listed, retry them, report, manual paste | « Outils », then on the page |
| Count of cards | Beside the title of the library |
| Filters, remembered open or closed: Catégorie (6, with counts), Thème (22, with counts), Liste personnelle (when there are lists), Progression (4), Niveau (6, with names), Difficulté (3), Favoris (only, without) | All on the page at once, no sub-tabs |
| Prepositions (11 saved words) have no filter | Added |
| Several choices in a group; groups combine | Kept |
| Applied filters as removable chips, the search among them; « Tout effacer » | Under the field |
| Sort: recent, old, A to Z, Z to A, favourites first | « Trier » |
| Pronunciation, simplified or IPA, remembered | A click on the pronunciation itself |
| Pages of 36: previous, next, numbers, go to a page, top and bottom | One list that keeps loading, and an A to Z rail |
| Filters, sort and page kept in the address; links from the search, the tutor and the queue open one word, a list or the favourites | Kept |
| Empty: no word yet / none for these filters / none for this search, with « Explorer le répertoire fréquent » and « Créer une série » | In the index and on the page |

### A word in the collection (tile)
| Today | Place |
|---|---|
| Level, kind, register when not ordinary | Line over the word |
| Favourite; listen, the letters light up | Marks of the page; the word itself |
| Frequency, five bars and a name | Line over the word |
| Word, pronunciation, English, French meaning | The page |
| « En contexte »: a sentence with the word in bold, every word clickable | The page |
| Two tags and « +n »; a tag searches its words | The page |
| Progress and times reviewed | The path at the bottom of the page |
| Click opens the word card | « Ouvrir la fiche » |

### Table and several words at once (`layout=table`)
**No button leads there today**: only the address does. It works.
| Today | Place |
|---|---|
| Columns: word, English, kind, level, progress, date, favourite; each sorts both ways, across all pages | « Tableau », the index opened to full width |
| Click a word: its card. Star in the row | Kept |
| Select one, the page, all results | « Choisir » |
| On the selection: add to or remove from favourites, progress (4), difficulty (3), add to a list, remove from the open list, remove from the collection with a confirmation, clear | On the page |
| « 12 fiches mises à jour », failure message | On the page |

### Répertoire fréquent (5 084 entries)
| Today | Place |
|---|---|
| Its own search, French, English or meaning | The one field |
| Rank: all, Top 500, then by 500 up to 5 000 | Filters, on the page |
| Kinds: all and 9, with counts | Filters, on the page |
| Entry: frequency, rank, word, English, a sentence when there is one, listen | A line of the index, then the page |
| Add in one click (its card is then completed by AI in the background) | On the line and on the page |
| Already saved: « Enregistré », opens its card | A tick on the line, then the page |
| Pages of 40, count | One list that keeps loading |
| Sources and licences (linguafolks, Lexique 3.83) | Foot of the index |

## B. Séries (`/vocabulary?mode=daily`)

### Creating a series
| Today | Place |
|---|---|
| « Créer une série » opens a window | The first card of the page, as one sentence to complete |
| Subject in free text, 150 characters, optional (« l'IA invente un sujet ») | In the sentence |
| Six ideas | Under the sentence |
| « Parcourir les thèmes et situations »: 21 themes with the learner's word counts, situations of each, 8 then all, filtered by what is typed, broad subject when no situation is chosen, « Aucune situation trouvée » | « Tous les thèmes », opened under the sentence |
| Number of words: 5, 8, 10, 15, 20, or the programme's own (1 to 20) | In the sentence |
| Kind: mixed, nouns, verbs, adjectives, adverbs, connectors, expressions | In the sentence |
| Words and goal of the programme, editable, when the Planifier sends them (`theme`, `instructions`, `focus`, `count` in the address) | A line under the sentence |
| Recap: subject, words, levels | The sentence says it |
| Manual AI account: notice, copy the request, show it whole, paste the answer, « Créer l'aperçu » | In the window |
| Preparation: words, then families and cards, with counts; carry on in the background; back to it with « Voir la progression »; pause, resume, failure | The window, one tile per word that fills in; a line on the page once it is closed |
| Choice of the words to keep: all or none, level, meaning, example; another proposal; « Enregistrer et ouvrir »; existing cards are reused | Same window |
| From an activity: its words are locked in, sizes smaller than them are off, missing words are named | Same window, a lock on those words |

### The library
| Today | Place |
|---|---|
| Search by name, theme or word (French or English) | One field, for series and lists |
| Cards or list, for series and lists together | « Cartes », « Liste » |
| A series: number, date, count, name, four words and « +n »; opens | The card, as a small pile |
| Redo its cards with AI, rename, delete with a confirmation (the words stay) | « … » on the card and in the open series |
| 8 at a time, 8 more, fewer | Loads while scrolling |
| Empty, and no result | Kept |
| Open series: window with name, count, number, date, redo the cards, words as cards | A large window over the library or the activity, with Cartes, Livre, Tableau, the series before and after; its words are dealt one by one |
| Packs from « Mes lessons » (`pack=`): title, level, words, exercise studio on them | Same window as an open series, « S’entraîner » in its tools |

### Personal lists
| Today | Place |
|---|---|
| Create (name, 40 characters), search, count, date | « Mes listes », beside « Mes séries » |
| Open: search inside, words as cards | Same window as an open series |
| Rename, redo the cards, delete with a confirmation | « … » |
| Edit: tick words, all or none, remove them | « Choisir », as in the dictionary |
| Add from the dictionary: search, kind, level, favourites, sort, reset, up to 100 shown, count of the chosen | « Ajouter des mots », in a window |

## C. Expressions (`/vocabulary?mode=shortcuts`)

| Today | Place |
|---|---|
| Count, title, « Pratiquer ce thème » jumps down the page | « S'entraîner » at the top |
| Search, French or English | One field |
| Nine themes | Round marks with names |
| A card: theme, level, expression, English, a sentence with its English; listen to the expression; every word clickable | The card, its sentence in a speech bubble, with its own listen button |
| Pages of 24 | Loads while scrolling |
| Exercise studio: 11 formats in 4 families, several at once, taken in turn | All on one screen |
| Source: my words, to review, a theme (free text), expressions, this series | Same screen |
| Level, targeted word, point to work on | Same screen |
| Four counts: answers read, recognised, produced, to work on again | One line |
| Pick up the last saved exercise (30 kept) | Beside « Créer l'exercice » |
| The exercise: question card, correction, slips, a more natural way, similar one, new one, results | The shared question card, already redone |

## D. Repères essentiels (`/vocabulary?mode=essentials`)

22 topics in 12 themes, A1 to B1. The user chose a list always in view over separate pages (12.9).

| Today | Place |
|---|---|
| Side list by theme, folded, with counts and learned ticks | « Livre »: the list by theme, nothing folded; « Cartes »: one tile per topic with its own drawing |
| Tally « 0 / 22 notions apprises » | Beside the levels |
| Search: titles, lessons, words, examples, in French or English | One field; the words that match show under the topic |
| Level | Tous, A1, A2, B1 (levels with no topic are left out) |
| Resume the session in progress, with its count; notice when another review is open, with its link | A line over the topics |
| Address keeps the open topic (`topic=`); Back returns | Kept |
| Loading, failure with a report, nothing found | Kept |
| Head: theme, level, title, summary | Head of the window or page |
| « Marquer comme appris », taken back the same way; learned on, last practice, last result | Foot |
| Guided practice (4 or 5 questions); 5, 10 or 20 questions by AI; blocked while another review is open | Foot |
| « À retenir » and « Repère utile », French and English, words clickable | Beside the board |
| Numbers 0 to 100 with word, English, sound | Board: ten to a row; the chosen one large |
| Calendar: 7 days, 12 months, 21 other words | Board: a real month to press, then the words |
| Letters: 26 with sound, 10 signs, 9 other words | Board |
| Colours: swatches | Board: large swatches |
| Compass: 8 points, then the other words | Board |
| Positions: plan of the neighbourhood, 32 words | Board: a ball and a box that show the word; the plan stays |
| Other topics: words, English, note, level when it differs, sound | Board: tiles |
| Pictures for clothes, kitchen, cooking, housing, home, food, with author and licence. Most are not found, and leave an empty frame | Only the ones that exist, larger |
| « En situation »: 2 or 3 sentences, topic words marked, sound; new ones by AI, or by copy and paste | Beside the board |
| Practice: shared question card, plan of the neighbourhood with its questions; close without history with a confirmation; results, back, history | The shared question card, already redone |

## E. The word card (`WordCard`), page « Sens » and what surrounds it

Exemples, Relations, Conjugaison or Grammaire, and Pratiquer are listed when their turn comes.

| Today | Place |
|---|---|
| Opens over any page or window; Escape closes only the card; loading; failure | Kept |
| « Retour à … » after a word was opened from the card | Top of the left side |
| Level, kind, register when not ordinary, loading a word | Over the word |
| Frequency, with a popup that explains rank, scale and source | Over the word, same popup |
| Word, its letters light up; pronunciation; English | Left side, large |
| Listen; speed 1, 0.85, 0.75, 1.15, remembered | Beside the pronunciation |
| Family: each member with its kind opens in the card; complete it with AI; its progress; a note when it is empty | Left side, under the word |
| What the clicked form was (« Forme du verbe »…) | Under the word |
| Tags, each searches its words | Foot of the left side |
| Lists: in or out, rename, delete, create, count, failure | A named button at the top |
| Favourite; enlarge; close; edges that resize the card | Top right; edges kept |
| Status (4), difficulty (3), each a round icon | Foot, in words |
| Five tabs | Top of the right side |
| Definition; grammar; both with every word clickable, opened in the card | Right side, definition large |
| « En contexte »: sentence, listen, speed, translation on demand | Right side, a soft box; the speed is the one beside the word |
| Repères: register, gender, plural; « Aide en anglais » repeats the English above | Facts in one line under the definition; the repeat is dropped |
| « Piège à éviter », translation on demand | Right side |
| Redo the card with AI; delete with a confirmation | « Outils » in the foot |
| « Réviser »; « Enregistrer » for a family word not saved yet, its other tools off | Foot |

The user keeps three layouts to choose from: « Côte à côte », « En cartes », « Classique » (a folder whose tabs are the word's family). Each layout has its own way in and its own version of every page, with the same functions:

| | Côte à côte | En cartes | Classique |
|---|---|---|---|
| Subtabs | a list beside the word, with what each holds | five cards on top | underlined words on the sheet |
| Exemples | one sentence at a time, very large | a card for each sentence | a list |
| Relations | four lines of large words, the pressed one explained in place | four cards, a click opens the word | four columns, the chosen word compared below |
| Grammaire | one huge form, person and tense chosen in a phrase | a card per tense, in groups | a table |
| Pratiquer | one question, answers as lines | three cards, the open one large | an exam sheet, question beside answers |

### Exemples
| Today | Place |
|---|---|
| 2 or 3 sentences, numbered, the word marked, every word clickable; listen | One list, large |
| English, one press per sentence | One switch for all of them |
| Five more sentences by AI, each with what to remember; do it again; by copy and paste; failure | « Nouvelles phrases », a second set beside the card's own, so the page does not grow |
| — | New: « Cacher le mot », to find it before seeing it |

### Relations
| Today | Place |
|---|---|
| Synonyms and antonyms: word, kind, English, nuance behind an icon; note when there is none | Two columns; press one and its meaning and nuance show large below |
| « Combinaisons fréquentes »; « Famille du mot » with the type of link and a note | Two more columns, same panel |
| Each opens its card | « Ouvrir sa fiche », and listen, in the panel |
| Themes, each searches its words | On the page « Sens » |
| Row of five icons that dims the other blocks; « Expressions » leads nowhere | Dropped: everything is in view |

### Grammaire
| Today | Place |
|---|---|
| Verb: moods with their number of tables, tenses, previous and next across moods, position | Moods, then tenses, arrows |
| Six forms, ending coloured, listen to one or to the whole tense | Large, in two columns: je, tu, il / nous, vous, ils |
| Kind of tense, source, note | Under the name of the tense, with what the tense is for (new) |
| Coverage of the lexicon; other forms recognised, each opens | « Autres formes » |
| Noun: singular and plural, gender; adjective: four agreements; adverb: invariable or variants; connector: role, register, explanation; grammar text; sources; other forms | Large forms, then the text |
| — | New: « Cacher les terminaisons », to test yourself |

### Pratiquer
| Today | Place |
|---|---|
| Quiz: one question, four answers, marked at once, why, try again; a new one by AI | The page opens on it |
| Sentence workshop: text up to 400, AI marking | « Écrire une phrase » |
| Its result: score out of 5, level, use of the word, verdict, grammar, vocabulary, natural, summary, mistakes with type, rule and example, corrected sentence, a more natural one and why, rule, copy, insert, edit, start again | Same page: the sentence with its corrections in it, one mistake explained at a time |
| Interactive formats: 11, source, level, point to work on, last exercise, counts | « Autres exercices », as in Expressions |
| — | New: word combinations to start the sentence from |
