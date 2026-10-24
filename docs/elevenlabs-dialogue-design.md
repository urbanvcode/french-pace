# FrenchPrep: scene-aware ElevenLabs dialogue design

Research date: 2026-10-23. Status: design draft, not a production implementation. No speech was generated for this research.

## Decision

Generate a coherent French scene, clean dialogue, performance directions and sound events as one structured activity specification. Compile that specification into a provider-specific audio request. Keep the student's transcript and question evidence independent of performance markup. Validate the complete specification before spending audio credits.

Recommended first production path: prepare and cache Eleven v4 dialogue with timestamps. Add HTTP streaming as an optional preview transport after its assembly and recovery behaviour pass tests. Keep incremental-input WebSockets as a separate future capability.

## Documentation findings and boundaries

These are provider facts, checked against the official references below. The remainder of this document is our proposed architecture.

- Tags are natural-language bracketed instructions, not an API enum. They can express delivery, emotion, audible events and overall direction. Each dialogue input pairs its own text with its speaker's voice ID. [Dialogue overview](https://elevenlabs.io/docs/overview/capabilities/text-to-dialogue).
- Tag execution is approximate and voice-dependent; delivery instructions can be confused with sound events. Punctuation affects rhythm. v3/v4 do not support SSML breaks. The UI's published Enhance prompt preserves original words and restricts its enhancement pass to vocal cues, even though the broader model also supports effects. [Prompting guide](https://elevenlabs.io/docs/overview/capabilities/text-to-speech/best-practices#prompting-eleven-v4).
- Dialogue HTTP requests support up to ten distinct voice IDs. The documented reliability recommendation is at most 2,000 total input-text characters per request. Some continuity options are model-dependent: previous/future text (100 characters each), and up to three previous/next request IDs. Seed reproducibility is best effort. [Create dialogue](https://elevenlabs.io/docs/api-reference/text-to-dialogue/convert).
- The timestamp response includes audio, character alignment and voice segments carrying dialogue-input indices. [Create dialogue with timestamps](https://elevenlabs.io/docs/api-reference/text-to-dialogue/convert-with-timestamps).
- HTTP streaming takes the dialogue input list and returns audio as it arrives. Streaming with timestamps returns JSON chunks containing audio and timing data. These are different response formats. [Stream dialogue](https://elevenlabs.io/docs/api-reference/text-to-dialogue/stream), [stream with timestamps](https://elevenlabs.io/docs/api-reference/text-to-dialogue/stream-with-timestamps).
- The documented dialogue WebSocket currently requires a v3 model; its default conversational variant permits one registered voice, while eleven_v3 permits ten. It accepts incremental text, turn boundaries, flush and keep-alive messages. Do not infer v4 WebSocket support from v4 HTTP support. [Dialogue WebSocket](https://elevenlabs.io/docs/api-reference/text-to-dialogue/ttd-websocket).
- v4 exposes Stability and Similarity; Professional Voice Clones have an additional Clone Strength control. Its model page says Style and Speed sliders are unavailable. Cross-language accent handling is improved but still evolving. These are capabilities, not a guarantee of native pronunciation on every recording. [Eleven v4](https://elevenlabs.io/docs/overview/capabilities/text-to-speech/eleven-v4).
- Provider dialogue audio effects apply to the whole dialogue. Reverb or nonzero pan produces stereo and conflicts with raw PCM output. Effect IDs come from a catalogue, not invented names. [Dialogue overview](https://elevenlabs.io/docs/overview/capabilities/text-to-dialogue), [effects catalogue](https://elevenlabs.io/docs/api-reference/audio-effects/get-catalog), [request restrictions](https://elevenlabs.io/docs/api-reference/text-to-dialogue/convert).

The provider's general TTS advice and UI examples must not be copied blindly into a v4 dialogue request. Endpoint-specific and model-specific documentation takes precedence. Our installed SDK currently types Stability/Similarity for dialogue; its types and the current API must be reconciled before exposing additional controls.

## Existing application versus proposed work

Existing: the activity schema already has a dialogue plan, speaker goals, beats, per-turn intentions/emotions, communication channels and question evidence. The lab has saved recordings, fixed voice choices, a credit estimate and timestamp-based playback. Its ElevenLabs compiler currently covers only quiet speech, a normal-volume transition and a planned chuckle.

Proposed: extend the structured plan with scoped performance cues, sound events, per-person state and evidence links. Replace the lab's conversation-wide altered-state flag with scoped character state. A first speaker returning to normal volume must not implicitly settle the second speaker's state. Existing activities without these fields must remain playable.

Relevant files: `src/lib/schedule/listening-content.ts`, `src/lib/schedule/listening-production.ts`, `src/lib/audio-lab-elevenlabs.ts`, `src/lib/server/elevenlabs-lab.ts`, `src/lib/server/listening-session-audio.ts`.

## Specification contract

Use a versioned provider-neutral document:

| Part | Fields and purpose |
| --- | --- |
| Learning brief | CEFR level, objectives, response types, target duration, topic constraints |
| Scene | Location, time, relationship, listening perspective, communication mode |
| Cast | Stable character ID, name/pronouns, role, goals, baseline manner, locked voice ID |
| Beats | Triggering facts, participants, conversational purpose, resulting state changes |
| Turns | Stable turn ID, speaker ID, exact French spoken text, beat ID, communicative intent |
| Performance cues | Target speaker and text span, auditory direction, intensity intent, cause, ending boundary |
| Sound events | Asset or generative cue, scene cause, anchor, duration intent, gain, render ownership |
| Questions | Correct answer, evidence turn IDs/text spans, whether an audible event is necessary evidence |
| Render manifest | Provider/model, cast snapshot, compiled inputs, text map, settings, chunk plan, estimate |

Cue boundaries reference stable text spans or token anchors; resolve them after dialogue text is frozen. Use an explicit indexing convention in stored maps. Intensity and scope are our metadata, not invented ElevenLabs numeric parameters. A direction ending at a span is an authoring intention; a model may not stop precisely there.

Keep separate `displayText`, `spokenText`, and `compiledText`. Pronunciation expansion may change spoken text but must preserve meaning and maintain a mapping back to display text. Tags never become answer evidence or vocabulary-learning text.

## Generation and review passes

These are logical stages; they need not require a separate LLM request each.

1. Plan the whole situation and each person's goals, knowledge and baseline. Select a setting compatible with the task and available ambience, varying recent scenes without forcing novelty.
2. Write the complete conversation. Resolve references, prices, times, availability and decisions. Include ordinary short responses, natural interruptions and occasional motivated hesitation.
3. Direct performance using the whole conversation and each character's previous state. Reference an actual preceding turn or scene fact for each material change. A practical question may stay neutral. Another person's worry does not automatically make the respondent whisper.
4. Plan ambience and discrete sounds independently. Specify what each participant can hear; a caller's remote room does not automatically become the listener's surrounding ambience.
5. Derive comprehension questions from the final dialogue and delivered events. Verify ordering and classification against explicit evidence.
6. Audit the complete activity. Repair specific issues while preserving valid dialogue, answer keys and evidence. If speech text changes, recheck dependent questions, cue spans and estimates.
7. Freeze the specification, lock voices, compile and quote. Audio generation follows only a validated manifest.

Suggested author prompt contract: “Return clean French dialogue plus a scene and performance plan. Maintain each person's identity, knowledge and emotional continuity across intervening speakers. Use the full auditory vocabulary when the situation warrants it. A change must have a cause; unchanged delivery is valid. Distinguish a vocal reaction, a delivery style and an environmental event. Do not put directions inside spoken text.”

Suggested enhancement contract: “Read the entire frozen conversation and plan. Return cue records only. Reference exact turn/span anchors and causal evidence. Preserve spoken words. Specify the intended end of unusual delivery and any normal-volume transition. Do not invent new events or facts to justify a cue.”

Suggested audit output: issue code, involved IDs, causal inconsistency, smallest proposed repair, whether question evidence or cost must be recomputed. Schema validation cannot prove that the performance sounds natural; retain listening review.

## Tag catalogue and selection

Support the broad palette through an extensible catalogue, not a vendor-enum claim. Each entry stores its bracket spelling, category, required context, voice/model test results, identity risk and whether it is approved for ordinary activities or experimental lab use.

| Family | Proposed scene use |
| --- | --- |
| Emotion | Concern after losing something, amusement after a joke, disappointment after cancellation |
| Vocal reaction | A yawn after waking, a sigh after bad news, a chuckle at a recognisable joke |
| Delivery | Quiet speech beside readers, emphatic clarification in noise, a deliberate pause while checking |
| Character/overall direction | A genuinely sleepy caller, a host announcing a result, a role-play character |
| Environmental event | A ring prompting someone to answer, typing while checking a booking, a door interrupting a visit |

Do not require a quota of emotions or tags. Equally, do not ban laughter, strong emotions or character tags globally. Permit them when the scene and learning task support them. Character transformations that alter timbre need explicit scene justification and listening tests; ordinary performance should retain the locked character voice.

A cue compiler chooses tested spellings and inserts them at intended boundaries. Free-form alternatives can be evaluated in the lab. Do not assume two synonyms behave identically, that closing brackets end an effect, or that a textual normal-delivery instruction provides sample-accurate reset. Avoid conflicting adjacent directions. The app should show why each cue exists in the author preview.

## Audio architecture

```mermaid
flowchart LR
  A[Learning brief] --> B[Scene, cast and dialogue]
  B --> C[Performance and sound plans]
  C --> D[Evidence and continuity audit]
  D --> E[Frozen render manifest and estimate]
  E --> F[Chronological dialogue synthesis]
  F --> G[Validate audio and timing]
  G --> H[Channels, events and ambience]
  H --> I[Persistent activity recording]
  I --> J[Player and clean transcript]
```

Use chronological conversational blocks, keeping several meaningful exchanges together. Do not generate isolated sentences by default, and do not assume generating all lines by speaker preserves identity better. Retain one voice ID per character across every block. Split at coherent beat boundaries below the documented request recommendation, allowing room for tags. Continuity parameters remain capability-gated experiments, not a guaranteed fix for drift.

Keep three audio layers: dry voices, optional per-speaker communication processing, and a sound scene. The existing supplied ambience loops remain a separate adjustable bed. Discrete sound events have one render owner: provider-generated or a local asset, never both accidentally. Essential question evidence should use a dependable asset/event with validated placement rather than depending on an uncertain generated sound.

For a phone call heard from one participant's perspective, apply phone processing only to the remote voice. A provider-wide filter would affect both. Use dry provider output plus timestamp-based local processing where turns are separate. Mixed overlapping voices cannot be cleanly separated by time slicing; avoid overlap in these tasks or evaluate separate tracks before promising selective effects. Voicemail playback and loudspeaker announcements also need their own channel scopes.

First release: keep the existing mono PCM workflow and local ambience/effects. Provider-wide room effects can be a separate comparison using a compatible output format and channel-aware decoder. Do not silently decode stereo or a different sample rate as 24 kHz mono PCM.

## Transport choice, timing and progress

| Path | Proposed role |
| --- | --- |
| Create dialogue with timestamps | Initial production preparation and persisted replay |
| Stream dialogue | Audio-only preview where precise live text following is unnecessary |
| Stream dialogue with timestamps | Future early listening with progressive transcript alignment and final caching |
| Incremental-input WebSocket | Future interactive use, with its own model capability checks |

HTTP streaming changes delivery of the response; the full submitted dialogue can still provide conversational context. It does not require sending sentences independently or guarantee better acting.

Streaming implementation must test framing, timestamp origin, segment ordering and final completion rather than assuming chunk-relative timing or one JSON object per network packet. Persist received audio while streaming. A disconnected viewer must not restart the provider request. Seeking is bounded by the buffered range until the complete recording is durable.

Map provider input indices to stable turn IDs and character timing through the compilation map. Check duration, sample layout, missing/foreign speaker IDs and text coverage. Represent real overlaps if returned; do not automatically classify overlap as corruption. Add chunk offsets and update maps after any trimming, insertion or resampling. Keep subtitle text clean; optionally label intentional audible events separately.

Progress phases: planning, checking, queued, awaiting first audio, receiving audio, validating timing, mixing, ready. Show real completed blocks and received audio duration. Do not display an invented provider percentage or fake passage completion. Playback follows the active turn and waveform seeking; manual transcript scrolling can temporarily suspend following.

## French, cost and persistence

Prefer auditioned native French voices and set the supported language field to fr. Keep accent preference, voice identity and speaker persona separate. Do not use an English phrase asking for a strong French accent as the default French-language strategy. Test short acknowledgements, questions, dates, liaison and late-conversation lines. ASR may help find omitted words; it does not certify accent or naturalness.

Use per-model settings, initially comparing the existing natural and stable lab profiles. Do not apply unsupported v4 speed/style fields or arbitrarily vary speed by emotion. Student playback speed is independent from generated performance.

Estimate the frozen compiled request including tags; reserve the activity budget across blocks and recheck before each paid request. Avoid automatic multiple takes. Unknown completion after a timeout needs a retained job record and explicit retry choice, not an automatic paid resubmission. Retain received paid results before local processing so local failures can be retried without synthesis.

Cache by specification version, spoken/compiled text, voice map, model, provider settings and compiler version. Cache a mixed result separately so changing ambience volume need not buy new speech. Preserve recordings across refresh/navigation. Regeneration creates a replacement, verifies it, switches the session reference atomically, then removes only obsolete unreferenced assets. Keep shared samples and active recordings.

## Benchmarks and implementation order

A/B tests must use the same clean dialogue and voices: untagged baseline versus scene-directed cues. Proposed cases: ordinary café lost bag; quiet library then outdoor conversation and one joke; two-sided hotel phone booking; voicemail with one narrator; a three-person reception visit; metro interruption followed by a practical clarification. Include late turns to expose drift and lingering delivery.

Score identity, French pronunciation, appropriate expression, pacing, wording fidelity, question answerability and credit cost. Software tests cover contracts, causes, scope, maps, formats, streaming interruption and replacement; human listening decides performance quality. Establish a limited test budget before rendering these comparisons.

Order: (1) versioned specification and audit rules; (2) expanded lab catalogue and coherent benchmark scripts; (3) scoped compiler and timing maps; (4) channel/ambience mixer; (5) activity-generator integration behind explicit ElevenLabs selection; (6) optional HTTP streaming after equivalence tests. Keep saved activities and other speech providers compatible.

Open experiments before production: effectiveness of delivery resets; tag wording per selected voice; v4 block continuity support; handling generated non-speech alignment; any actual overlap; streaming timestamp origin; per-voice billing differences; and parity between the current SDK and provider settings. Do not present these as solved by documentation alone.


## Initial activity integration — 2026-10-23

The activity player now has an explicit studio with provider cards, quote/plan inspection and a separate Generate action. Activity creation no longer starts audio, and opening a player only reads retained versions. Saved versions restore without synthesis. New activity turns can carry authored audioCues; the existing independent review checks their conversational justification. The runtime compiles validated cues rather than reading this Markdown as a prompt or training a model for every recording.

Initial limits: v4 uses the tested natural settings and chronological blocks below the request-size recommendation, with a default total estimate ceiling of 1,000 credits. The user may explicitly raise that ceiling (up to 20,000), and the account balance must still cover the estimate. Standard model-rate estimates may differ from actual billing. Local natural voices require a supported distinct cast; VoiceDesign offers additional local voices. Existing recordings and the golden lab test remain intact. No automatic fallback to another provider or retry is used.

Streaming preview, automatic acoustic accent/identity assessment, exact-duration generative event placement, advanced role-ranking and fully interactive direction editing remain future experiments. This integration uses persisted complete audio for reliable playback. Listening review still decides whether an individual generation is good enough.

## Compact activity studio — 2026-10-23

Activity audio uses a compact tool row for settings, retained takes and preparation of a new take. Preparation performs AI refinement and quotes the frozen compiled inputs; Generate is the explicit paid action. The student does not set a credit ceiling. Voice assignment runs automatically from roles, with optional overrides. Deletion removes only assets owned by that take and is blocked during its active synthesis.

Refinement replaces the cue plan rather than appending to it. A prior turn supplies a reaction cause, or a scene-grounded opening direction uses triggerTurn=-1 with sceneReason. Pauses, delivery, emotion and contextual reactions are considered explicitly. Environmental events require an established scene cause and must not duplicate the recorded ambience. Tags do not guarantee exact duration, acoustics or performance. Local ambience remains separately adjustable; changing its level never regenerates speech.

New listening questions require selection, ordering or category assignment. Existing unfinished activities can convert their written questions to MCQs without changing the dialogue or buying new audio. Completed attempts retain their historical results.
