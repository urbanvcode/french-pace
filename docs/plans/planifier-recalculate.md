# Planifier: « Recalculer mon parcours » — plan

Agreed with the user on 30 Nov 2026. Builds on `main` (study app) **after** the New programme wizard redesign (1.7.19+1, `ScheduleSetup`, `PlanSummary`, `PlanReview`) is committed.

## Why

Weeks of missed practice pile up in « À rattraper », and the old activities are legacy formats. The learner wants to remake the plan from today with the same choices as a new programme, see the new dates, and keep going past the planned volume.

## Decisions (locked)

| Topic | Decision |
| --- | --- |
| Old programme | Archived, read-only, with its validated activities and notes. « Vos programmes » can switch back to it (« Reprendre » exists; verify it and show « Recalculé depuis … »). |
| Validated hours | Subtracted from the new volume by default (240 h − 53 h 50 ≈ 186 h); a switch in the wizard turns it off. |
| Header tools | « Recalculer mon parcours » replaces both Régénérer and Adapter mon plan (capsule: recalculate, history, add, delete). |
| Old activities | Not carried over: the new programme is generated fresh on the current engine. |
| After the goal | All three: « Prolonger » by 2, 4 or 8 weeks; next level up (e.g. B2 → C1) carrying hours and history; open-ended practice that keeps making weeks. |

## Plan improvements (all four chosen)

1. **Pace from my real rhythm** — the routine step shows the learner's real average over the last 4 active weeks and warns when the chosen time per day is far above it.
2. **Weekly catch-up slot** — one lighter study day per week holds missed work instead of stacking it on the next days.
3. **Missed days slide, not pile** — skipped days move the end date; « À rattraper » holds only the current week.
4. **Before / after comparison** — step 3 shows old vs new end date, hours left, sessions per week and phases side by side.

## Build steps

1. **Wizard in recalculate mode** — `ScheduleSetup` takes an optional `from` programme: prefilled track, exam, levels, focus, weekdays, time or end date; title « Recalculer mon parcours »; a « Où vous en êtes » strip (hours validated, weeks missed, real rhythm); the credit switch.
2. **API** — `POST /api/schedule/generate` accepts `fromScheduleId` and `creditValidated`; the volume subtracts validated minutes; the new programme's profile stores `recalculatedFrom`; the old one is deactivated in the same transaction.
3. **Comparison** — step 3 adds the before/after block to `PlanReview`.
4. **Header** — replace `ScheduleRegenerate` and the adjust dialog with the recalculate button; remove the dead code and its specs after checking nothing else uses them.
5. **Catch-up slot and sliding** — planner (`src/lib/schedule/planner.ts`, `curriculum-generator`) marks one lighter day a week; missed-day handling shifts dates instead of piling.
6. **Continue past the goal** — when validated hours reach the volume or the end date passes: « Prolonger » (2/4/8 weeks, same programme), « Niveau suivant » (new stretch, history carried), « Pratique continue » (open-ended, weeks generated ahead on a rolling basis).
7. **Checks** — browser spec for recalculate (prefill, credit on/off, comparison, archive and switch back) and for prolonger; `npm run check:design` at 0; version bump, CHANGELOG bullets, bell line.

## Rules

- Never write `prisma\dev.db` or `data\`; no migrations against the study database. A schema change, if needed, goes to the user first.
- Design language: shared `ControlButton`, `ChoiceCards`, `Surface`, icons with tooltips, nothing hardcoded.
- No paid audio credits in tests.
