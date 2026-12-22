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
3. **Motion only on change.** Purposeful and calm, reused from the shared set or added to it. Nothing loops while idle, and reduced motion still looks finished.
4. **No fancy graphics.** No illustrations or showy effects unless the user asks. Earlier tries with big illustrations and kinetic layouts read as "very busy".
5. **Nothing hardcoded.** The look can be changed from one place later.
6. **Readable first.** Text contrast is measured, at least 4.5, on the real page, with the wash at its strongest. Frost, not bending, behind reading text.

**Two glasses, for different jobs.** Panels use frost (`material="panel"`). Real liquid glass (`LiquidGlass`: the background bends along the edges, with a bright rim) is for a few small pieces over colour: chunk 12.21 put it on the compact menu's circle, the bottom row and small marks, with a setting to turn it off. Since the icons pass (11 Nov) only the compact menu's circle (the logo's initial, which the user kept in glass) and the home's count badge still use it; the bottom row and the sound card's marks are tinted circles. Sample: `/design/glass`. Never behind reading text, and no large bending panels.

## Colour

| Where | Wash and marks |
|---|---|
| A screen, tab or activity of one competence | That competence's colour, from `src/lib/skill-appearance.ts` |
| Everything else (home, Daily French, mixed lists like Activités) | The flag colours, through `--aura-*` and `--flag-*` |

- The user: "we use flag colours whenever its no competencies." Don't invent a new colour for a screen with no competence.
- **Green is for right answers only.** A test fails any wash with a hue from 80 to 170.
- Flag colours follow the logo's language set (`docs/brand`).

Competences: listening blue, speaking purple, reading teal, writing orange, grammar violet, vocabulary rose. All six pass contrast in light and dark.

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
| A learner's text with its correction marked inside it (struck out, then soft green) | `MarkedText` | `src/components/atelier/WritingHelp.tsx` |
| Values | `Toggle`, `Slider`, `ProgressBar`, `Badge` | `src/components/ui/` |
| An activity as a card | `ActivityCard` (12.15), with `planifier` for the Planifier's numbered day grid | `src/components/flashcards/ActivityCard.tsx` |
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
- **Motion on change only**: the icon grows a little on hover, the circle gives on press. The bottom row's marks are the drawn `ShelfMark`s (bell swings, envelope opens, profile nods), the tutor's bubble rises, the queue's tick blooms when a job ends. Under reduced motion nothing moves.
- **The bottom row**: tutor, queue, sound, bell, messages and profile are separate white circles, lifted, their drawn marks taking turns in the flag's two colours. A count is the flag's red, `--mark-badge`, white figures.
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
| A moment finished | `MomentMark`, any Lottie from `animations.ts`, played once and removed. `results` (Éclat) when a day is done |
| A word | `AnimatedWord`: letters rise, and light in turn as it's spoken |
| Sound playing | `SoundBars` |
| The page reacts | `swellWash()` in `src/lib/page-wash.ts`. Use it rarely |
| A list reorders | `useGlide` in `src/lib/use-glide.ts` |
| Something stays while the layout changes around it | `usePlaceGlide` (the tutor's writing box, centred in an empty chat, glides to the foot on the first message); `useSideGlide` for sideways only |
| Lottie set | `ready`, `queue`, `voice`, `listening`, `generating`, `tutor`, `results`, in `src/components/ui/animations.ts` |

The colourful set and the plain ring and bars are one setting, « Animations de la file, du son et du tuteur ». New marks need both.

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
- A stack of equal cards with nothing leading, or a same-layout recolour of an old screen.
- A sample presented as if it were the app.
