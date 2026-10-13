# Reasoning by app feature

Codex CLI uses `gpt-6-luna` and an explicit task label supplied by each feature.
The model remains the same; only reasoning effort changes. This policy does not
change other providers or manual exchanges.

| Reasoning | Features |
| --- | --- |
| Low | Short vocabulary translations, grammar examples, example sentences |
| Medium | Complete vocabulary cards and family previews, series and dictionary refresh, random word creation, study content, schedule activity generation, writing assistance, tutor replies |
| High | Writing and sentence corrections, grammar topic analysis and questions, schedule profile analysis, exam/speaking assessment, detailed lesson analysis |

`src/lib/ai/generation-policy.ts` is the shared policy. `generate()` accepts a
typed `task` option and passes it to Codex CLI. Requests without a label use
medium, and repairs retain the same feature label. Prompt text is never used to
select reasoning. The generation indicator displays the active reasoning level.

`FRENCHPREP_CODEX_REASONING=auto` enables this policy. Setting it explicitly to
`low`, `medium`, or `high` forces that level globally. The local installation is
configured for `auto`; `FRENCHPREP_CODEX_MODEL=gpt-6-luna` remains unchanged.
