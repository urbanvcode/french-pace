# Gamification plan: Boucliers, Ma série, weekly ring, Défi du jour, badges

Agreed 8 Dec 2026. Builds on `docs/plans/encouragement.md` (streak, flame mascot, welcome card).
Rule from that plan still holds: playful through the mascot, numbers and motion, never new button
or colour styles. Everything uses the shared design system (tokens, materials, ControlButton, icons).
No typed answers anywhere: taps, tiles and choices only.

What the learner actually uses (last 30 days, read from the database on 8 Dec): planned activities
(89 attempts), Révision sessions (349, 5,210 in all), new words added (107), word of the day.
Little or no use: grammar lab, tutor, news, compétences, mastered words. Badges lead with the first
group, but every feature gets badges so other students are covered.

## 1. Boucliers (replace "jokers")

A Bouclier protects one day so the streak doesn't break.

- **Free stock:** 5 to start, topped back up to 5 on the 1st of every month (no stacking above 5).
- **Earned:** 1 for every 7 days in a row, as today, held at most 2, kept apart from the free stock.
- **Apply by hand:** on the Ma série calendar, tap a missed past day and choose "Protéger ce jour",
  or tap a future day to book it in advance (trip, sick day). A booked day can be cancelled and the
  Bouclier comes back, as long as the day hasn't passed.
- **Auto-apply:** if a day is missed and nothing was booked, one is used automatically, earned ones
  first. You can switch this off in settings.
- **Look:** a shield icon in the week strip and on the calendar.
- **Storage:** a `StreakShield` table (date, source free/earned, how it was used, when). The engine
  reads booked and used shields instead of only deriving them, and the free stock counts from the
  monthly refill.
- A missed day can be protected up to 7 days back.

## 2. Ma série page (opened from the streak pill)

One page for the whole game layer:
- Header: flame mascot, current streak, best streak, total days studied.
- Boucliers: free and earned counts, next refill date, auto-apply switch.
- Month calendar: done / protected / booked / rest / missed, with tap-to-protect.
- Weekly ring (section 3) and the last 8 weeks.
- Défi du jour: today's state, the challenge streak, and the calendar of past stars.
- Badges: the shelf by family, next badge to unlock with its progress.

## 3. Weekly goal ring

- Target in minutes per week. The default comes from the active programme, and you can edit it in settings.
- It fills from validated plan minutes, Français libre minutes and Défi du jour minutes.
- Shown small beside the streak pill on home, and large on Ma série. A full ring plays a short
  burst animation and counts toward a Régularité badge.
- The weekly recap from the encouragement plan reports it.

## 4. Défi du jour (full feature)

About 6 minutes and 5 short rounds, the same each day. One scored attempt, then unlimited practice replays.

| Round | What | Source |
|---|---|---|
| 1 Échauffement | Word of the day plus 3 of your due Révision words: meaning tiles, then a gap-fill choice | Existing word data |
| 2 Grammaire éclair | 3 quick questions on your weakest grammar point | Révision/activity results |
| 3 Micro-écoute | **New** each day: one 8–15 second audio (an announcement, a voicemail line, a two-line exchange) with 2 questions | Generated daily, in the week's theme |
| 4 Micro-lecture | **New** each day: a 3–5 line text (SMS, sign, notice, short email) with 2 questions, like TCF short documents | Generated daily, in the week's theme |
| 5 Boss | One exam-style question (TCF/DELF format) at your target level | Exam bank / generated |

- **Combo meter:** answers right in a row raise a multiplier, and the flame grows during the run.
- **Stars:** 1 for finishing, 2 for at least 70%, 3 for at least 90% with a combo of 5 or more.
- **Results card:** score, stars, best combo, words to revise (added to Révision), and the theme.
- **Counts for the streak:** finishing it makes today count.
- **Challenge streak:** a separate count of days in a row the challenge was finished.
- **Weekly theme:** for example travel, work, housing or health. It shapes the words, audio and texts,
  and it is chosen in rotation.
- **Calendar:** stars for each day, and any past challenge can be replayed for practice (not scored).
- **Content job:** the next day's challenge is generated the evening before and appears in the job bar.
  The audio uses ElevenLabs, so it costs a few credits a day; the estimate is confirmed before it is
  switched on. Tests use fixtures and never spend credits.
- Where it lives: a card on home under the word of the day, and the Défi section on Ma série.

## 5. Badges (rethought around real use)

Three levels for each badge: bronze, silver and gold. They are shown with existing glass marks and
level icons, not new colours. Each badge has a name, an icon, what it takes, and progress toward the next level.

**Lead families (what's used now):**
- **Activités:** planned activities completed (25 / 100 / 300); full plan days (5 / 25 / 75);
  a programme week with every day done; perfect-score activities.
- **Révision:** sessions (500 / 2,000 / 6,000); answers right in a row in one session (20 / 50 / 100);
  every due word cleared in one day; reviewing on 7 days in a row.
- **Mots:** words added to your collection (100 / 500 / 1,500); word cards opened or looked up
  (100 / 1,000 / 5,000); word-of-the-day used in a challenge or activity (7 / 30 / 100).
- **Régularité:** streak milestones (7 / 30 / 100); full weekly rings (1 / 4 / 12); comeback after
  a break; Boucliers never needed for a month.
- **Défi du jour:** challenges finished (7 / 30 / 100); 3-star days; best combo (10 / 20 / 30);
  a whole themed week.

**Other families (for features used less, and for future students):** Grammaire (lab sessions,
points improved), Écriture (submissions, drafts improved), Actualités (stories read),
Compétences (levels gained per skill), Examens blancs (mock exams, personal bests),
Tuteur (conversations), and **Expression orale**: speaking activities done, scenes played,
interruptions and objections handled under pressure, rescue lines used, exam speaking parts timed.
Speaking is covered like every built feature; it just isn't the lead family.

- A badge unlock plays a short burst, and a note goes to the notification shelf.
- History: past work does not count. Every badge is earned from launch day onward.

## Build order

1. **Sample first:** extend `/design/streak` with every state of Ma série, Boucliers, the ring,
   Défi du jour (each round, the results card, the calendar) and the badge shelf. Get approval
   before wiring anything.
2. Boucliers: storage, engine, auto-apply, the calendar's protect and book actions.
3. Ma série page plus the streak pill link.
4. Weekly ring.
5. Défi du jour: generator, the evening job, the player, stars and combo, the calendar.
6. Badges: the counting engine, the shelf, unlock moments.

Each step gets its own version bump, CHANGELOG entry, `npm run check:design` and browser checks.
