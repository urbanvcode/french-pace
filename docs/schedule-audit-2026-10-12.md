# Saved programme audit — 12 October 2026

Read-only audit of **Objectif TCF Canada B2 — 95 Jours**, profile version 4. The saved programme and completion records were not changed. This includes preserved historical activities, so legacy long sessions are not treated as newly generated errors.

## Verified checks

| Check | Result |
| --- | --- |
| Calendar and activities | 95 calendar days; 462 activities |
| Current/future activities | 447 activities from 12 October onward |
| Exact duplicate instructions | 0, comparing normalized instructions within each competency |
| Repeated concept introductions | 0 among activities with discovery metadata |
| Session minute totals | All activity totals match their session budgets |
| Rest days | All required activity lists are empty |
| Review prerequisites | All references resolve to activities on earlier dates |
| Vocabulary review subsets | All referenced vocabulary reviews retain their source word subset |
| Rolling coverage | Every complete seven-study-session window from 12 October covers all six competencies |
| Overall activity counts | 77 per competency; this does not imply equal time or mastery |

There are **55 repeated-title groups, representing 71 repeated labels beyond the first occurrence**. These are not exact duplicate assignments: their instructions differ. Different wording alone does not prove educational variety, and this audit does not claim that every activity has been manually assessed for semantic equivalence.

## Curriculum issues requiring attention

1. **Oral task mismatch.** Five current/future speaking activities use `lessonDraft.task = task1` while asking for opinions, negotiation or persuasion. Dates: **12 October, 29 October, 16 November, 1 December, and 3 December**. The app's TCF definitions distinguish the directed personal interview (Task 1), information-seeking interaction (Task 2), and developed viewpoint (Task 3). Review both the assignment and its launch task together; changing the label alone would not fix the handoff.
2. **Spaced recall is underallocated.** Explicit recall takes **960 of 13,350 remaining minutes (7.2%)**, below the intended approximate 20% allocation. Correction takes another **3,443 minutes**; including correction gives 33.0% for correction plus recall. The issue is specifically the balance of spaced recall, not an absence of review-related work.
3. **Vocabulary themes can drift.** For example, an upcoming recall combines “Vie quotidienne et logement” with transport/environment words such as *un trajet* and *les émissions*. Cross-theme transfer can be useful, but the assignment should explain that connection instead of presenting unrelated words as a new themed list.
4. **Some recall labels describe a nominal interval rather than elapsed time.** The 12 October grammar recall refers to the completed 5 October activity but says “après 2 jours.” Its chronological ordering is valid; the visible wording should distinguish an intended J+2 recall from a deferred review seven days later.
5. **Titles contain too much curriculum metadata.** Twenty-eight titles exceed 120 characters. Several combine stage, objective, topic, constraint and situation, making them hard to scan. The UI now separates a short heading, context and stage badge without discarding the full practice instructions.

## Recommended next curriculum correction

Use explicit replanning to rebalance spaced recall, align oral assignments with their TCF launch task, and rewrite mismatched contexts. Preserve historical work, checked IDs, notes, exact session budgets and prerequisite ordering. Preview these curriculum changes before applying them.

This audit is based on the saved snapshot inspected during this task. Later edits or regenerated programmes require another audit.
