# Encouragement: Français libre, streaks, welcome back — plan

Agreed with the user on 30 Nov 2026. Builds on `main` (study app), after 1.7.19+2 (`68040ac6e`). Nothing built yet.

## Decisions (locked)

| Topic | Decision |
| --- | --- |
| Français libre | A card in « Aujourd'hui », outside the plan. Choose Écouter · Regarder · Lire · Parler; each shows 3–5 options with one « Suggestion du jour ». |
| Finding content | Online, from public feeds of trusted French sources (podcast RSS, YouTube channel feeds, news RSS), plus the app's Easy News and Daily French. No scraping, no AI browsing. |
| Suggestion | One small AI call a day picks the best fit for « Fil du jour »'s theme and the learner's level, with a one-line reason. |
| Sources | Editable in Réglages: add, remove, turn off a podcast, channel or site. Ships with a starter set. |
| Logging | « J'ai terminé »: minutes prefilled from the item's length, editable, optional note. Counts for the streak and its own total, never for the programme's volume. |
| Streak rule | A day counts when « Objectif du jour » is met or 20 min of any French (Français libre included). Planned rest days never break it. |
| Jokers | One earned per 7-day run, 2 at most, used automatically on a missed study day. |
| Streak animation | The flame lights up and the count ticks up when today is secured; at 3, 7, 14, 30, 50 and 100 days the flame grows a stage with a short flag-colour burst. Reduced motion shows it settled. |
| Welcome back | Once a day, on the first screen opened: a glass card with a time-of-day greeting, the flame and streak, today in one line, yesterday's recap and an expression of the day. Varies: streak running, joker used, back after a break, milestone, Sunday recap. Leaves after about 4 s or a click. |
| Comeback day | Optional, never forced: after 2+ missed days the app offers « Reprendre en douceur ? », a lighter first day back. |
| Weekly recap | Sunday, in the bell: minutes, new words, best day, streak, Français libre time. |
| Milestones | Real ones: 100 words, 10 h of listening, first TCF simulation, a level reached, longest streak. |
| Not chosen | Daily reminder notification. |

## Order

1. **Sample first**: `/design/streak` with every state (welcome: running, joker, comeback, milestone, Sunday; streak secured; milestone burst; Français libre card with its four choices). The user approves before anything is wired in.
2. Streak rule and jokers (server, tests), replacing "every activity ticked".
3. Français libre: sources and feeds (server, daily cache), the daily AI pick, the card, logging, Réglages editor.
4. Welcome-back card, comeback day offer, milestones, weekly recap.
5. Specs, design check, version, CHANGELOG and bell lines.

## Rules

- Design language: glass over the wash, shared components and motion, nothing hardcoded, `npm run check:design` at 0.
- Never write `prisma\dev.db` or `data\` by hand; a schema change goes to the user first.
- No paid audio credits in tests.
