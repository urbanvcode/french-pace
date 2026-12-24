# Speaking: everything it does (23 Dec 2026)

> Part A is built (24 Dec 2026, 2.0.15). Where things ended up, when it differs from « Place » below: voices, versions and lines not recorded yet are in the Mission's voice panel; « Changer de rôle » is « Mon rôle » in the help marks, and the choice of person in Mission; « Adapter avec l'IA » is under that choice; the expression comes between choosing and saying (Choisir, Retenir, Dire), checked by itself with no « Vérifier »; an unfinished activity says at the end what is left. Part B is still to do.

Read from the code before the redesign. Nothing here may disappear without the user's word. « Place » is where the new design puts it.

## A. The activity (`SpeakingActivityPlayer`, `flashcards/speaking/`)

Two kinds: with a partner (tasks 1 and 2, role plays) and alone (task 3, up to 4 min 30). 6 to 10 moments. No recording, no AI marking of the voice.

### Around every tab
| Today | Place |
|---|---|
| Four tabs; 2 to 4 locked until every moment is ready | The path; all open from the start |
| Change of role: you play the partner (tabs 1 to 3), kept per activity, its own progress | Tools at the foot, « Changer de rôle » |
| « Adapter avec l'IA »: the partner's lines get ways, trap and expression too | The band that says who you play |
| Voices: app (free) or premium; audio studio; lines not recorded yet, with their credit cost and a confirmation | Tools at the foot, « Voix » |
| Useful expressions shown inside the card | Aids, « Expressions » |
| Saving, retry after a failed save, « jamais enregistrée » | Foot of the card |
| Side: person, task, level, time, mission | Opening screen, then Aids, « La mission » |
| Side: mission (role, goal, situation, consigne), expressions, grammar, vocabulary, rescue lines | Aids, one row, one open at a time |
| Mark expressions / grammar / vocabulary in the text, with the number of places | A switch at the head of each aid |
| AI analysis for grammar and vocabulary, redo it; add a word to the vocabulary | In those two aids |
| On every French line: listen, English, word card, word by word sound | Kept on every line |

### 1. Apprendre (for each moment)
| Today | Place |
|---|---|
| Earlier exchange: the last pair, or all of it | Above the partner's line, folded |
| Partner's line, portrait that speaks | Left |
| Intent and English cue | Left, large |
| Three ways: two natural, one trap; try until right; why for each | Right, then beside the chosen line |
| Steps of a long line (Idée, Raison, Exemple…) once chosen | Labels over the line |
| Rebuild the expression from tiles, the ways hidden meanwhile; check, start over, show; a second one on long moments | After speaking, « À garder » |
| Delivery tip; « Je l'ai dit à voix haute » | The large button, three passes with less and less text |
| Swapped: a line as written, and the partner's last word | Same screen without the choice |

### 2. Répéter
| Today | Place |
|---|---|
| Play, pause, line before, line after; touch a line to start there; the page follows | Prompter, with the script beside it |
| Listen straight through, without a pause | Settings |
| Slow (0.75×); long or short pause | Settings |
| Sentence by sentence, or the whole line | Settings |
| Mute my lines | Settings |
| Text: whole, key words, intent only, none; check or hide one line | Four levels, and an eye on the line |
| « Phrase 2 sur 3 : répétez-la », with the time left | The large button |

### 3. Jouer la scène
| Phase today | Place |
|---|---|
| Ready → partner speaks → you answer (time from the line's length) → compare | The scene, one thing at a time |
| Hear the partner again; compare now; replay; previous | Tools of the scene |
| Interruption: cuts in halfway, your clock waits, a line to take up your idea, the rest of your time | Kept as it is, more visible |
| Question, objection, request to explain after a moment, with a hint and a possible answer | Kept |
| Swapped: the other person's last word | Kept |
| Counts toward badges | Kept |

### 4. Simuler
| Phase today | Place |
|---|---|
| Preparation time, then speaking time, pause, reset | The clock |
| The examiner cuts in while the clock runs, can be turned off | Beside the clock, then in the middle |
| Partner's lines to play one by one, or your plan when alone | Left of the clock |
| A sheet to copy for a real person | Right of the clock |
| My own review, 4 to 6 points, never scored; finish | After the clock |

### Bilan
First tries, expressions rebuilt, lines said; summary and next step; expressions to review, added to the vocabulary; the script with sound and English, copied; play again.

## B. The Parole page (`/speaking`)
1. **Landing**: slogan, « Créer une leçon », sessions and pace, three ways to practise, library (search, sort, to do / done).
2. **Préparer ce que je dis** (`?mode=script`): exam (TCF, TEF, general), task with time and preparation, theme, level, length, then the activity above.
3. **Conversation libre** (`?mode=conversation`): partner by voice or text; history (open, delete, new); corrections with a more natural way, to reuse; suggestions (kinds, listen, insert, three others, your own idea); coach (developed answer, ways on, tips, refresh); voice reply, English, correction, karaoke, speed; level, theme, count in the activities; microphone with pause, cancel, level, log, automatic sending; finish and evaluate.
4. **Leçons et épreuves** (`?mode=lesson`): consigne, preparation clock, plan, tips; conversation or recorder with transcription; speaking clock; evaluation.
5. Speaking exams use `ExpressionExamPlayer`; the voices are also in Réglages.

## Old elements to remove
Glass panels and thin lines, small grey labels (« Moment 01 », « À vous · Moment 1 »), numbered step pills, icon rows without a name (up to ten in the conversation), bubbles inside boxes inside panels, a side column that is always there, grey boxes, small text everywhere, disabled buttons at the foot.
