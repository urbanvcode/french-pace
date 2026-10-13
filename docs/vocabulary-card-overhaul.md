# Complete vocabulary cards — 1.5.0+0

New series prepare root words in sequential batches of at most four, then prepare up to three derived family previews per root. Each request retains validated work in a persisted draft. Manual mode exchanges one batch or card at a time. Family previews use the same core sections without recursively preparing further previews.

Cards include structured synonyms and antonyms (term, category, English meaning, and French usage distinction). Empty sections require an explanation. The Relations tab presents both sections as matching panels alongside collocations and family navigation.

The original series tile always represents its original word. Browsing a derivative changes the popup only. New family previews remain unsaved until explicitly saved; canonical article/case variants reuse compatible dictionary entries. Conflicting categories or meanings are reported without deleting or merging existing cards. Saved family links persist across reloads.

The refresh action lives beside the collection's book/count badge. Actualiser les fiches explicitly creates a fixed queue of outdated saved dictionary IDs. It advances one root at a time, retains partial work, supports manual exchanges, pause/resume, and retrying failures. Closing or reloading requires explicit resume. Deleted or already-current entries are skipped. Concurrent generation is protected by a persisted lease; content replacement uses an atomic revision-and-content comparison.

Content version 1 requires validated complete sections. Existing cards start at version 0. Successful replacement increments contentRevision and stamps contentUpdatedAt. IDs, headwords, saved state, favourites, lists, notes, status and spaced-repetition records are preserved. No bulk update runs on page load.

The card content version is defined separately from the app release version. UI, CSS, icon and layout updates never invalidate generated cards. Bulk and individual refresh actions reuse current complete cards. Required content changes must explicitly increment the content version; missing or invalid required sections still qualify for repair. Compatible fresh family content is reused within the same update queue, and active processing time is retained between pauses.

Progress indicators show completed cards and prepared words/families for batches. Individual generation uses an animated indeterminate bar while no measured completion total is available. Reduced-motion preferences disable animation.

Bulk progress is displayed before the first AI request returns. Stopping the AI keeps the current queue entry pending and retains its validated partial work; it does not start another card automatically. A paused queue resumes from its checkpoint, while failed-card retry targets only failed entries.

Verification uses an isolated SQLite database. Coverage includes manual family generation, stable original tiles, explicit saving and canonical reuse, reload/resume, stale edits, bounded batches, invalid-output retry, provider failure, deletion/current-entry skips, failed-card retry, search for encombrant/encombrer/encombrement and their inflections, and visible generation progress. Planner hover, word selection, filter icons and level alignment are also browser-tested.

## Generation optimization

All three generation paths use a compact AI schema that excludes app-generated links, family previews and verified morphology references. The stored-card validator remains unchanged. The core schema measures 6,402 characters before compaction and 4,698 after (about 27% smaller).

Automatic jobs batch up to three missing family previews into one request. Valid batch members are retained; only the invalid or missing remainder is retried once. A root with three missing previews requires two AI calls instead of four when the batch validates. Cached current entries and compatible fresh queue content are reused before requesting generation. Manual exchanges retain individual-card compatibility.

Series prompts include their exclusion list once and reuse the already-read dictionary list. A card is saved as soon as its final required preview validates, without a separate finalize-only request. New complete dictionary cards receive the current content version; automatic dictionary output also validates complete family coverage. Malformed automatic dictionary output gets one repair attempt, including malformed JSON. These are verified request/payload reductions, not a measured live-provider wall-clock benchmark.

Valid legacy cards now use a missing-sections upgrade: existing definitions, examples, pronunciation, grammar, exercises and conjugation tables are preserved, while missing relations and family metadata are generated. Only requested fields from an AI patch are applied. The same approach is used for existing legacy family members, including bounded family batches. Invalid base cards retain the full rebuild path. Full card and prerequisite validation still runs before applying replacements. A read-only audit on 2026-10-12 found 168 of the user's 200 saved cards eligible for this lighter path.
