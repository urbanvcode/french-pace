# FrenchPace design language

Read this before working on any screen. It's the one place that says what the app should look and feel like. Where another document disagrees, this one is newer, and `AGENTS.md`'s UI preferences still apply for controls.

## The idea

**Clean and calm, with real quality. One language, many identities.**

Screens share a philosophy and a set of elements, but they aren't copies. The user, on the standard:

> "i like the way we made the homescreen with colours in background etc. and liquid glass cards etc, lets use that design standard for other screens ... with its own twist i dont mean to make it same, but we need to use similar philosophy and elements. each activity can have its unique identity or each tab/feature can have its unique identity."

And on how far to take it:

> "please make it cleaner but better no need to add fancy graphics."

## Principles

1. **Hierarchy from type and space.** One thing leads each screen. Don't stack equal cards with blank space inside them. On home, the word of the day and the schedule lead, and everything else is quieter below.
2. **Glass over a colour wash.** Parts of a screen sit on their own surfaces, not bare on the grey base.
3. **Motion only on change.** Purposeful and calm, reused from the shared set or added to it. Nothing loops while idle except the wash, whose colours drift very slowly, and reduced motion still looks finished.
4. **No fancy graphics.** No illustrations or showy effects unless the user asks. Earlier tries with big illustrations and kinetic layouts read as "very busy".
5. **Nothing hardcoded.** The look can be changed from one place later.
6. **Readable first.** Text contrast is measured, at least 4.5, on the real page, with the wash at its strongest. Frost, not bending, behind reading text.

**Two glasses, for different jobs.** Panels use frost (`material="panel"`). Real liquid glass (`LiquidGlass`: the background bends along the edges, with a bright rim) is for a few small pieces over colour: chunk 12.21 put it on the compact menu's circle, the bottom row and small marks, with a setting to turn it off. Since the icons pass (11 Nov) only the compact menu's circle (the logo's initial, which the user kept in glass) and the home's count badge still use it; the bottom row and the sound card's marks are tinted circles. Sample: `/design/glass`. Never behind reading text, and no large bending panels.

## The current page style (22 Dec 2026)

The home, « Mes progrès » and « Mes erreurs » set the style the other tabs will follow. The user, on the home: "i think we shoul do this for all the other tabs it is much more cleaner and readdbale ... we save this style and learnings and improve it as we go". Where it differs from the older notes on this page, this section wins. Model: `src/components/dashboard/`.

**How a page is built**
1. **It answers one question,** and says so in a plain sentence at the top (« Encore 2 h 31 et votre journée est faite »). Name the question before drawing anything. What doesn't help answer it goes to another page or away.
2. **One thing is large, and it has one main button.** The rest is chosen from something small, a path, a list or a few words, and opens in the same place rather than in a new box.
3. **About three blocks, on one desktop screen.** Not a board of equal boxes, and never a long list of cards.
4. **Opaque white cards** (`--surface-card`, `--r-xl`, `--shadow-2`) over the wash, not frosted panels. One card may carry a competence's soft colour (about 11%) to set it apart. Don't leave content loose between two cards: it reads as something missing.
5. **Large type leads:** titles at `--type-5xl`, a word at `--type-7xl`, small grey text around them. Few sizes.
6. **No discouraging counts.** Say what to do now (« 10 questions »), not the backlog (« 860 mots »).
7. **Colour means the competence.** The page's wash follows what is in front, fading from one colour to the next. The home page opens in the French colours first, then goes to the next activity.
8. **Steps are a path:** ticks for what is done, a ring that travels to the one open. Tasks are a small trail of dots led by their verb, not a 1, 2, 3 list.
9. **Motion on arrival and on change, once:** the path draws itself, letters rise, the drawing plays. Then stillness.
10. **Graphics are small and mean something** (`SkillDrawing`), in one tinted panel. No decoration.

11. **What you work from and what you answer share one screen.** Help opens beside the question and never pushes it away.
12. **A picture of data shows the real data.** The sound line is the recording's own loudness, not a pattern. Lines are fine (2 px); thick blocks read as a planning chart.
13. **A correction shows the proof first,** in the words of the text or the person, then why.
14. **People who speak are a conversation:** sides, faces and colours, never one grey column. Click the thing itself to go there; the small button is only the second way.
15. **A tool with no obvious icon has its name beside it.** What is rarely used goes in one named menu, as wide as `--popover-room` so it never scrolls sideways.

16. **The picture is the control** (the plan creator, 25 Dec 2026). A first sample made of chips, tiles and switches was turned down whole: « try not to use old elements ». Choose with the drawing itself: cards that fill, stairs for a level, a circle per day that grows with the time, a dot per day up to the goal.
17. **One question, one picker.** One staircase for « where I am » and « where I'm going » could not be used: the app had to guess which was meant. Two answers get two pickers, in two colours.
18. **What has been chosen stays in sight**, in a small card beside the questions, and that same card opens into the recap at the end. Every step fits the screen without scrolling.

**How a page gets there:** show the current page, name its one question, build a live sample on the learner's own data under `/design/<name>`, let the user choose, then build it for real and remove the sample. Check light, dark, 390 px, no data and very full data. Add what each page teaches to this list.

## Colour

| Where | Wash and marks |
|---|---|
| A screen, tab or activity of one competence | That competence's colour, from `src/lib/skill-appearance.ts` |
| Everything else (home, Daily French, mixed lists like Activités) | The flag colours, through `--aura-*` and `--flag-*` |

- The user: "we use flag colours whenever its no competencies." Don't invent a new colour for a screen with no competence.
- **Green is for right answers only.** A test fails any wash with a hue from 80 to 170.
- Flag colours follow the logo's language set (`docs/brand`).

Competences: listening blue, speaking purple, reading teal, writing orange, grammar violet, vocabulary rose. All six pass contrast in light and dark.

### Speaking activities and English (24 Dec 2026)

- **English never looks like French.** An English line has `lang="en"`: a small « EN » mark, italics, softer ink, and space around it. Use it wherever both languages are on one screen.
- **The prompter** (`flashcards/speaking/`): one wide white stage to read, help marks on its left (`Shell`, `Help`), and one coloured foot for every action (`Player`): settings on the left, play in the middle, what comes next on the right. Its line of stops is the scene itself.
- **Listen and translate are part of the line** (`Marks`): plain marks in its colour, no circle until pointed at.
- **Two looks for one step** (`Looks`): small drawings to choose from, remembered for every activity, and the same choice in Réglages.

## Elements to use

| Need | Use | Where |
|---|---|---|
| The page's wash | `<PageWash />`, or `<PageWash skill="listening" />` | `src/components/ui/PageWash.tsx` |
| A panel | `<Surface as="section" material="panel" padding="none">` | `src/components/ui/Surface.tsx` |
| Buttons | `ControlButton`, `ControlGroup`, `TooltipButton` | `src/components/ui/ControlButton.tsx` |
| A row or tile that's a button | `SurfaceButton` | `src/components/ui/` |
| Choices and tabs | `Tabs` (hugs its options; `fill` shares the width), `Chip`, `ChoiceCards` | `src/components/ui/` |
| Popups | `Dialog`, `ConfirmDialog`, `Popover`, `Tooltip` | `src/components/ui/` |
| A series or lesson over the page | `Dialog` with `size="full"` and `headRow`: icon, title and round tools on one line, content below | `src/components/ui/Dialog.tsx` |
| What a job or notice is about | `SubjectMark`: the competence's icon with its state | `src/components/ui/SubjectMark.tsx` |
| A workshop question card | `CardName`, `Brief`, `Fold`, and `Line`, `Reply`, `Thread` for people who speak | `src/components/atelier/CardParts.tsx` |
| What a question card gives to read | `data-stage` on the card's sentence: a soft panel in the skill's colour, large and centred, its gap white; past 170 characters it reads from the left. The other boxes on the card stay neutral, and the words to choose are even tiles | `src/components/atelier/AtelierStepView.tsx` |
| Many items of one kind | Decks by theme, never one long list of cards (the user, 22 Dec 2026: "not scalable"): the page fits one screen, and a deck opens on one card at a time | `src/components/mistakes/MistakesStudio.tsx` |
| A learner's text with its correction marked inside it (struck out, then soft green) | `MarkedText` | `src/components/atelier/WritingHelp.tsx` |
| What a competence looks like, beside its name or tasks | `SkillDrawing`: one small drawing per competence, in `--tone`; it draws itself once | `src/components/ui/SkillDrawing.tsx` |
| Questions under something to hear or read, on one card | `QuizShell` with `inCard`: no frame, and a path of numbers with a ring that travels | `src/components/quiz-system/QuizShell.tsx` |
| A recording with speakers | `ListeningSoundLine`: real loudness, fine lines, a colour per voice, a mark for a proof | `src/components/flashcards/ListeningSoundLine.tsx` |
| Values | `Toggle`, `Slider`, `ProgressBar`, `Badge` | `src/components/ui/` |
| An activity as a card | `ActivityCard` (12.15), with `planifier` for the Planifier's numbered day grid | `src/components/flashcards/ActivityCard.tsx` |
| An activity before starting it | `ActivityDetail` (22 Dec 2026): two sides, its colour with the way in, and what you will do as a way with stops ending on its result | `src/components/schedule/ActivityDetail.tsx` |
| Work done and to do | Done is filled with the competence's colour, to do is white, in every form: circle, tile, popup, dot | `src/components/schedule/Planner.module.css` |
| Details beside a mark | `Popover align="side"`: right of its trigger, else left, else under. Decoration inside it (a tick's bloom) is clipped, never scrolled | `src/components/ui/Popover.tsx` |
| Progress over weeks | Glasses that fill, never a chart: the user turned down an area graph, a hill and a bar on 22 Dec 2026 as "technical" | `src/components/schedule/PlannerTop.tsx` |
| A finish | Plays in the middle of what was finished, never on the button that ended it | `src/components/schedule/PlannerDay.tsx` |
| Icons | Names from `icons.ts`, never Lucide directly. `Sparkles` means AI, and only AI | `src/components/ui/icons.ts` |
| Competence label, icon, colour | `SkillMark`, `skill-appearance` | `src/components/ui/`, `src/lib/` |
| Scrollbars | Nothing: one app-wide scrollbar. Don't style your own | `src/styles/scrollbars.css` |
| Values and materials | Tokens only | `src/styles/tokens.css`, `materials.css`, `motion.css` |

See them live at `/design/kit`, with every wash at `/design/wash`.

Controls: pill-shaped labelled buttons, a white main action with its icon in the screen's colour, circular icon-only utilities in the compact menu's style with tooltips, grouped in a floating capsule. Inset focus rings. Learning filters are clickable across their whole surface.

## Consistency: one of each

Built in chunks 9.1a to 9.1c, before Stage 12. One way to do each thing, so the same action looks the same on every screen.

**Icons**
- One named icon per action, in `src/components/ui/icons.ts`. Import the name, not `lucide-react`. Need a new action? Add its name there.
- Sizes come from `iconSize`: `xs` 12, `sm` 14, `md` 16, `lg` 20, `xl` 28. Don't pass a number.
- `AiIcon` (`Sparkles`) means an AI action, and nothing else. `TutorNavIcon` is only for the tutor's menu entry.
- Competence icons come from `src/components/ui/skill-icons.ts`, shown with `SkillMark`.
- Icon-only buttons have an accessible label and a tooltip.

**Buttons**
- `ControlButton` has four labelled kinds: `primary` (the screen's main action: a white pill, dark label, its leading icon in the screen's colour), `secondary`, `quiet`, `danger`, plus `variant="icon"` for circular utilities.
- Sizes: `default`, `comfortable`, `row`, and for round icons `inline` (12.6): an icon tool set inside a line of text, such as « Écouter » and « Traduire » beside a reply. Related utilities sit in one `ControlGroup` capsule, without a tile for each icon.
- Keep visible text on the main action. Use icon-only for familiar utilities: refresh, settings, history, add, copy, delete.
- Confirmation dialogs are the exception: `ConfirmDialog`, with icon-only X and tick.
- Selected, hover, focus, disabled and dark states come with the component. Don't restyle them.

**Icon buttons and marks (icons pass, 11 Nov 2026)**

The user: "can make the icons like the side bar compact ones and animaate them, dont like t he glass icons and back default icons." Every round icon and mark now speaks the compact menu's language. One rule, in the shared components, so every screen follows:

- **A line icon in a tint, on a soft circle of that tint.** The tint says what it belongs to: the caller's `--control-tint`, else `--screen-tint` (the flag's blue, or the competence's colour on a screen with `<PageWash skill>`, through `:has` in `tokens.css`). Delete is red. The flag's two colours as tints are `--tint-flag-a` and `--tint-flag-b`.
- **Two looks, the learner's choice** in Réglages, Apparence, Menu et boutons, « Boutons ronds » (`lib/icon-look.ts`, `data-icon-look` on `<html>`): « Blanc », the default, a white circle with a thin neutral edge and the icon in its tint ("alot of faint blue icons ... should be all made white like Créer une activité"; "blanc will be default"); « Cercle », a soft circle of the tint, as in the compact menu. Inside a `ControlGroup` capsule neither paints a circle at rest. Hover lifts the circle (shadow, a breath of the tint, the icon grows); selected or open shows an edge of the tint, no shadow.
- **No solid colour and no charcoal.** The user: solid fills are "too dark and jarring", and "wherever there were black buttons, we should have made them white". The main labelled action is a white pill with a dark label and only its icon in the tint; `emphasis` (send) and a card's own round action are a white circle, lifted, with the icon in the tint. The compact menu's current page keeps its fill: it is the model.
- **Motion on change only**: the icon grows a little on hover, the circle gives on press. The bottom row's marks are the drawn `ShelfMark`s (bell swings, envelope opens, profile nods), the tutor's bubble rises, the making's ring turns while it works and its tick blooms when a job ends. Under reduced motion nothing moves.
- **The bottom row** (`components/shelf/Row.tsx`): one row in three styles the learner chooses (a capsule, one button that unfolds, a bar in words), and always the same windows. The sound comes and goes in it. Its marks take turns in the flag's two colours.
- **The row's windows**: one at a time, an opaque card with a large title, no visible scrollbar (what goes on fades at the foot), a « Vider » beside a group's title. Clearing only tidies the list, and can be undone. Many of a kind fold into one line. The tutor's window stands beside the page, which makes room; the others close on a click elsewhere. A count is the flag's red, `--mark-badge`, white figures.
- **Play and pause** are one soft filled mark that folds from the pause's bars into the play triangle (`ui/PlayPauseMark`), in a capsule with no circle at rest (the user picked « B · sans cercle »). Stop is `StopMark`.
- **The compact menu's circle stays liquid glass**, with the logo's initial and no tint (the user: "i want the glas icon for F logo not blue tint").
- Home's « Créer » menu: a solid card (the header's fade-in keeps a frost from blurring), each choice with a tinted mark.
- Contrast measured on `/design/icons`: every icon and label 5.0 or more in light, 5.5 or more in dark. The record of what was proposed and chosen is that page.

**Colours**
- Only tokens, by role. Pick by what the thing is, not how it looks:
  - Surfaces: `--surface-page`, `--surface-card`, `--surface-raised`, `--surface-soft`, `--surface-strong`
  - Text: `--ink`, `--ink-muted`, `--ink-faint`
  - Lines: `--line`, `--line-strong`
  - Actions: `--action`, `--action-hover`, `--action-deep`, `--action-tone`
  - States: `--state-correct`, `--state-incorrect`, `--state-partial`, `--state-warn`, each with `-ink` and `-soft`
  - Competences: `--skill-listening` and the other five, from one source
  - Colourful marks and wash: `--aura-*`, `--flag-*`, `--wash-*`
- Old names like `--paper` and `--green` are aliases. `--green` isn't green and can follow an accent, so new code doesn't use it.
- Radius, shadow, type, space and motion have scales in `tokens.css` too.

**The check.** `npm run check:design` counts 8 things: `colour-literal`, `tailwind-palette`, `backdrop-filter`, `raw-button`, `direct-icon`, `ai-icon`, `inline-colour`, `skill-hex`. A file's count can only go down, and a new file starts at zero. Passing means nothing got worse, not that the app is clean. On 2026-11-08, on `1.7.15+4`: 3,534 colours (most in `globals.css`), 717 raw buttons, 331 direct icons, 67 AI icons, 266 inline colours and 33 `backdrop-filter` remain. Stage 12 and 14.0 take them to zero, screen by screen.

## How a screen adopts it

1. Put `<PageWash />` at the top, with `skill` if the screen is one competence.
2. Use `material="panel"` for panels. Don't paint a panel by hand.
3. Give it its own twist: layout, what leads, its animation moments. A tab with an identity that isn't a competence sets `--wash-a`, `--wash-b`, `--wash-c` from tokens.
4. Do nothing for the settings. « Verre et voile de couleur » and « Voile de couleur » in Réglages, Apparence reach every screen through `materials.css`. Glass off gives white cards with the same layout.
5. Measure contrast with `measureTextContrast` from `tests/browser/text-contrast.ts`, as in `home-contrast.spec.ts`.
6. Leave room for the bottom row, and keep the top line clear of the compact menu's circle.

**Traps in old screens.** Legacy rules in `globals.css` still paint things:
- Class names ending in `-panel`, `-card` or `-item` match blanket rules, and a legacy dark rule made home's glass solid. `materials.css` now handles `.material-panel`; check dark on every screen.
- Legacy dark rules paint `p`, `b` and `small`. Use a `span` or a higher selector if a colour won't take.
- Panels are layers of their own, so a menu opening over a later panel needs its parent above them.
- Check the widths between phone and desktop too (664, 768, 1024). Two real faults showed only there.

## Animations

**Reuse first.** Create a new one where a moment deserves it, and add it to the shared set so other screens can use it. The user: "reusing animations and creating animations is also important."

| Need | Use |
|---|---|
| Things arriving | `motion-enter` with `--motion-order`, `motion-fade-in`, `motion-step-forward`, `motion-settle` |
| A question card giving way to the next | `DeckCard` with `deal` and a new `key`: the card that leaves goes off the top, under the deck, or stays in place, as the learner chose in Réglages (`lib/deck-move`). Never let a card vanish and the next one pop in |
| Marks and growth | `motion-mark`, `motion-grow`, `RingMeter` (a share as a ring that draws itself), `SkillMeter` (a competence's done against planned), `motion-unfold`, `motion-level`; `ProgressBar arrive` grows a bar once |
| The selected item in a group moves | `SelectionGlide`: one outline glides from the old choice to the new (`src/components/ui/SelectionGlide.tsx`) |
| Work marked done | `TickBloom`: two rings in flag colours, once |
| A right answer | `LottieMark name="correct"`, the green Éclosion. **Right answers only** |
| Something finished | `PieceRing`: one piece for each question or activity, closing in turn, with the score or the tick inside. Nothing floats over a result (the ball was removed on 24 Dec 2026) |
| A word | `AnimatedWord`: letters rise, and light in turn as it's spoken |
| Sound playing | `SoundBars` |
| The page reacts | `swellWash()` in `src/lib/page-wash.ts`. Use it rarely |
| A list reorders | `useGlide` in `src/lib/use-glide.ts` |
| Something stays while the layout changes around it | `usePlaceGlide` (the tutor's writing box, centred in an empty chat, glides to the foot on the first message); `useSideGlide` for sideways only |
| Lottie set | `ready`, `queue`, `voice`, `listening`, `generating`, `tutor`, `results`, in `src/components/ui/animations.ts` |

The colourful set and the plain ring and bars are one setting, « Animations de la file, du son et du tuteur ». New marks need both.

## Ma série: the flame, the badges, the stamps (22 Dec 2026)

- **The flame** is `FlameMascot`: drawn at every frame, with a face. It burns at every size; a small one leaves out the sparks and the glow. Where the streak is meant, use it, never the outlined flame icon. Its colour is the streak's length, or in the défi, the combo.
- **A badge is one thing that grows, in five drawings.** Stages 1 to 4 share exactly the same look and only gain in story; stage 5 is a jewelled finale. Never show a stage by changing the light or the colour of one drawing, and add no metal rims, rings of progress or shine over a drawing.
- **Each collection has its own style:** stained glass (Régularité), silk embroidery (Mots et Révision), Art Deco posters (Travail et examens), comic (Défis et réussites), tarot (Oral et écriture). A badge keeps its style through all its stages. Stamps are for small things, won once.
- Not won yet: the drawing in grey, coloured in from the bottom as far as the learner has come. Files are named in `src/lib/badges/catalogue.ts` and `stamps.ts`.
- **The défi** plays in its own window (`DefiGame`): the path and the lives on top, the flame, one question. Blue, then red for the boss.

**Winning something (23 Dec 2026).** `WonWatcher` shows it, on any page, as one band (`WonBand`) over the foot of the page; `WonWhole` holds the two other ways, chosen in Réglages (`won-look.ts`). The rules that made it smooth, for any moment like it:
- Decode every picture before anything moves, and mount every step at once: a step only changes place, so a press at any time carries on from where things are.
- Move only `transform` and `opacity` (and the cover that opens). Nothing blurs the page behind.
- No light rays, sparks or bursts behind a picture (the user: "looks cartoony"). The colour, the size and the number carry it.

## Activités, Révision and Créer (22 Dec 2026)

- **Colour is what the learner has done.** An activity's card is white to do, half coloured once begun, fully coloured once answered, and the tick says finished (`ActivityCard`, `data-fill`). « Next » and « chosen » are an outline in the tone, never a fill, everywhere on these pages.
- **Cards in a row are equal** and keep their place: a card flips where it is, it never widens over its neighbours. Five at most in a row, a row is a day, a week at a time.
- **The controls belong to a card, not to the wash.** The page's first card (`PageHero`) holds the switch, the title and the controls, on the cards' own surface, corner and shadow. Pills, round icons and a search scattered on the wash were turned down as « not the same quality as the cards ». So were a spreadsheet of activities (a list is the cards laid flat, `ActivityRow`) and unnamed icons beside the switch.
- **A head is a white card, never a slab of the tone.** An open activity's head (`ActivityShellHead`) is the page's first card for one activity: a large title, named controls, and the tone only in the drawing's panel. The same content on a full tint, with a small title, was turned down.
- **A filter offers only what finds something,** never repeats the tabs, and shows no zero.
- **A page keeps its tabs.** The learner knows them; what lies under them may change. The two big words as a switch, and overlapping cards, were both turned down.
- **Nothing found is never the end:** say it in a sentence, then show the nearest that does exist.
- **« Créer » asks one large question at a time, three at most** (`components/create/CreateFlow`): a path of dots, large answers that move on by themselves, « Retour ». Finer settings are lines that already hold their answer and open their own question. Open it with `openCreator()`. A window with a preview card at the left was turned down.

## Popups (23 Dec 2026)

- One component, `Dialog`, in the way the learner chose (`src/lib/popup-look.ts`): band (default), window or no box. Never style a popup for one way only. `look="window"` is for « Créer », which always stands in the middle.
- The band is one slim row: a small drawing without a box, the words, then the actions. It never grows into the window's layout.
- Every popup with a « Fermer » has « Réduire » (`minimize`); its pill (`TuckedPills`) has the row's exact height and baseline. Work goes on with the page left when `minimize.job` is given. Yes/no questions have none.
- What acts on the popup itself is a round button in its corner (`tools`, « Réduire », « Fermer »); what acts on work under way sits beside its clock (`Making controls`). No row of text pills under the title.
- A band only moves with its own animation: `FloatingLayer` waits for it to be still, and « Réduire » sets `animation: none` before it shrinks. Check any change with `popup-band.spec.ts`.
- Work whose page was left keeps its pill until it ends (`src/lib/tucked.ts`); a press opens its popup over the current page, and only a ready one opens the page.
- Give a popup the `tone` of what it is about. Work under way uses `Making`; a failure uses `Trouble`, which reads the message with `problemOf` (`src/lib/problem.ts`) and always says what is safe. No red box.

## Audio (24 Dec 2026)

The user picked « Pas à pas » out of three samples. `components/audio/AudioCard` holds the pieces; listening, lessons and the news draw their card from them.

- One thing at a time: who speaks, what is heard now and the versions kept; then three stops, the voice, the cost, the sound. No menu of menus.
- It takes the colour of the page it is on (the user: "make sure the colours are based on the things they are under"): `--tone` is the skill, or `--screen-tint`.
- A recording being made uses `AudioMaking`, the popup of an activity being made, with its pill (`src/lib/audio-work.ts`).

## Workshops (23 Dec 2026)

`AtelierPlayer` holds the state; `WorkshopPath`, `WorkshopQuestion` and `WorkshopScreens` draw it: one tinted card, no card inside it, no title said twice. The stage and the question you are on both keep a ring, answered or not. The last step is `WritingEditor` in the workshop's colour, on a prompt of its own (`atelier-<attemptId>`) that no list of writing exercises shows.

## Highlighted words (23 Dec 2026)

A word is lit with a soft colour **or** underlined, never both at once (`tests/highlights.test.ts`). The colour is the default; use an underline alone only when the user asks for it.

## Questions, corrections and readings (23 Dec 2026)

Activities use the `stage` look of the quiz system (`QuizShell look="stage"`). Révision keeps `deck`; exams keep `framed`.

- **One wide card in the skill's soft colour, no frame.** The path of stops is on top, the number is very large, the question is on the left and the work on the right. Under 900px they stack.
- **White is what you read or press.** Answers are white tiles with their letter in a soft circle (`AnswerRow letter`); a statement has V, F and ?. The question and every French answer keep their own listen button, next to the row and never inside it.
- **A correction never moves an answer.** `Seats` in `StageBody.tsx`: the right one is a large raised card with a small tick on its letter, the learner's own is crossed out in its place, the others are quiet. No red or green boxes. `Mended` corrects inside the conversation, `Couples` joins two by colour, `Sentence` shows the whole sentence.
- **Result, mistakes and corrections share the card** (`StageResults`); a stop opens its question, and a second press closes it.
- **A reading starts with its text** (`ReadingDesk`): one text in two columns, two side by side with a colour each, a dialogue never cut in two but scrolling in its box. The question is under the text, never beside or inside it.
- **A long reading shows one text at a time** (`ActivitySetPlayer`, and the same for the recordings of a long listening): a stop for each text, as wide as its questions, then its own `ReadingDesk` and corrections.
- **The score is inside a ring** (`PieceRing`), one piece per question in its verdict's colour. It closes once; nothing floats beside a score.
- **The reason has a card of its own** across the question (`ExplainAnswer`): why the right answer is, why yours isn't, each under its sign, and the buttons on a tinted strip at its foot, never loose beside text.
- **Buttons under a card**: when an action belongs to one card, the card’s foot is the button: a strip in equal parts, each an icon on a circle with its word. Under it, one row: quiet ways as icons in one capsule, one main button, all as tall as the capsule. Never loose buttons of several sizes.
- **Analyser mes réponses** (`components/answer-analysis`) is the whole copy on one page: the ring and the title, the text on the left, the mistakes as rows on the right, the first one open. « Retour » lands on the correction left (`lib/quiz/correction-return.ts`).
- **A fuller reason is drawn, not written**: a path of three stops (the words, their meaning, the answer), then a small card for each other option with the sign of its fault. It is asked for once, kept, and found open again.
- **A proof is the text's own words**, lit like a highlighter once corrected, both ways: from the text to its question and back. When a question has no proof, show nothing; « Le texte n’en dit rien » is only for an answer that says so.

## Nothing hardcoded

- Colours, sizes, radii, type and motion come from tokens. No hex, no px font sizes, no direct Lucide, no raw `<button>`, no inline colours.
- `src/styles/kept-colours.css` (14.2a) holds the old screens' own colours, moved out of `globals.css` unchanged. It is not a palette: never add to it or build with it. Folding those colours onto the shared tokens changes how those screens look, so it waits for the user.
- The one approved exception to `check:design`: the three colours drawn inside the generated SVG exam pictures in `src/lib/server/exam-audio.ts` (the user, 12 Nov).
- Missing a piece? Add it to the shared system properly, not to one page.
- New is welcome, as long as it's built this way.
- Every file a chunk rewrites or creates ends at zero in `npm run check:design`. Files only touched lightly get listed for 14.0.
- 14.0 proves it: zero counts, plus a token swap test that changes every route's look.

## How work gets reviewed

- **One screen at a time, on one live copy of the real app:** `http://localhost:3100`. No mockups, no other ports. The user: "need to make sure things that i check and are shown are not just made for mockups, rather real implementation, that i can interact with."
- **Big screens** (Planifier, landings, Activités, progress) get a short sample first, labelled as one, to pick a direction. Then the real build, reviewed live. Small pages get a clean pass.
- Bring shots as the record, and a short video when motion matters.
- Features stay. Word hover and word cards keep working on every rebuilt screen.

## Not in the language

- Green on anything but right answers, green callouts, coloured side borders on learning cards.
- Bending glass behind reading text.
- Gradients everywhere: the wash is the one colour field.
- A blur on something that moves. The wash drifts (`--motion-drift`), so its soft edge is a gradient; its colours stay still under reduced motion.
- Showing the art of what is still to be won, even pale. A badge, a stamp or a picture keeps its place face down, with its name and what it takes; its art shows only once it is won.
- A stack of equal cards with nothing leading, or a same-layout recolour of an old screen.
- A sample presented as if it were the app.
