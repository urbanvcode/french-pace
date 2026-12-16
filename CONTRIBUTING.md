# Contributing to FrenchPace

Thank you for helping. FrenchPace is a free, noncommercial project maintained by urbanvcode in spare time, so small, focused changes are easiest to review.

## Ways to help

- **Report a bug:** in the app, **Profil → Report a problem** prepares a GitHub issue with the version and recent errors, with keys and personal text removed. Read it, add what you were doing, and submit. Or open an issue by hand with the steps to reproduce.
- **Suggest an idea:** open an issue describing the learning problem first, then your idea.
- **Fix something:** open an issue before a large change, so we can agree on the approach.
- **Security problems:** never in a public issue. See [SECURITY.md](SECURITY.md).

## Your contribution and the licence

FrenchPace is published under the [PolyForm Noncommercial License 1.0.0](LICENSE). By sending a pull request, patch or other contribution, you agree that:

1. it is your own work, or you have the right to submit it, and it contains no code, text, audio or images under terms incompatible with this project;
2. it is licensed to everyone under the same licence as the project; and
3. you also grant **urbanvcode** a perpetual, worldwide, royalty-free, irrevocable licence to use, change, sublicense and relicense your contribution, including under other licence terms, so the project can keep its licensing consistent in future.

You keep the copyright to your contribution. If you don't agree to this, please don't submit it; an issue describing the change is still very welcome.

## Before you open a pull request

Read [AGENTS.md](AGENTS.md): it holds the project's rules for versioning, database changes and design, and they apply to people as much as to agents. In short:

- **Design:** read `docs/design/DESIGN-LANGUAGE.md` before touching a screen. Use the shared tokens and components; never hardcode a colour or visual element.
- **Database:** every change to `prisma/schema.prisma` needs a new folder in `prisma/migrations`. Never drop learner data without a copy step.
- **Data paths:** use `dataPath()` from `src/lib/runtime-paths.ts`.
- **Changelog:** add a dated entry to `CHANGELOG.md` for anything a learner can see, and keep `package.json` and `package-lock.json` at the same version.
- **Licence line:** new source files start with the `SPDX-License-Identifier` line; `node scripts/spdx.mjs` adds it for you.
- **No secrets or personal data:** no API keys, `.env` files, databases, recordings or personal study content in commits.
- **Paid services:** tests must never call ElevenLabs or any paid API for real. The test runner removes the ElevenLabs key from the tests' environment.

Then run:

```sh
npm run typecheck
npm run check:design
npm run check:migrations
npm run check:notices
npm run check:spdx
npm test
```

and, for screen changes, the matching browser tests (`npm run test:e2e -- tests/browser/<file>.spec.ts`). CI runs the same checks.

## Third-party code and assets

Only add dependencies, fonts, voices or data whose licence allows use in a noncommercial, source-available project. Run `node scripts/generate-third-party-notices.mjs` after changing dependencies so `THIRD-PARTY-NOTICES.md` stays current; `npm run check:notices` fails otherwise.

## Conduct

Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).
