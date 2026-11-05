# Going public: future plan

**Status: planning only, not part of 2.0. Nothing here starts until the user says so (user, 2026-11-05).** Sizes are the project manager's rough estimates, not measurements. Revisit them against the code at that time.

## Requirements the user set
- Signed-in users with a user dashboard and subscription screens.
- Three plans:
  - **Free:** all systems usable, with some features possibly locked, on the user's own Gemini or ElevenLabs key, or default audio.
  - **Subscription:** a monthly credit system.
  - **Pay as you go:** buy credits, pay per use.
- Other languages later, such as Spanish or English.
- **GDPR compliant, and compliant with US and general privacy law.**

## Where the code stands (checked 2026-11-05)
- 44 database tables with no owner field, and 151 API routes with no user check.
- SQLite in one file, API keys saved to `.env.local`, audio in local folders.
- Codex and Gemini CLI use the owner's personal accounts, so they can't serve other users. Public use needs API providers at API prices.
- Local voices and transcription rely on the owner's GPU. A public tier needs browser voices, a cloud service or paid GPU servers. Edge voices need a terms check before commercial use.
- French is mentioned in 160 `src/lib` files and 68 API route files, TCF or TEF in 52 files, and most screen text is hard-coded French.
- Helpful: one AI gateway with named features and a profile field (a natural place to meter calls), call receipts, the planned 6.0 cost report, and 15.1 student profiles.

## Phases
**A. Groundwork that needs no launch (about 5-10 chunks).** The first thing to do when the user gives the word. Exactly what's included is decided then.
- Login, sign-up and password reset screens.
- User account and dashboard screens, plus plan, credit and billing screens.
- Privacy screens: consent, export my data, delete my account.
- All on the design system, using mock data, and hidden behind a flag so the study app is unaffected.
- Possible backend groundwork, if low risk: a user owner on tables, defaulting to the single current user.

**B. Accounts and hosting (about 15-25 chunks).** A sign-in service, an owner on every table, a check on every route with tests proving one user can't see another's data, hosted Postgres, cloud file storage, background jobs outside the web server, and per-user encrypted API keys.

**C. Plans, credits and payments (about 8-12 chunks, needs B).** Feature locks, a credit ledger, prices per feature from real 6.0 costs, usage limits, no charge for failed generations and no double charge on retries, and a payment service, ideally one acting as the seller to reduce tax work.

**D. Language packs (about 15-25 chunks, then about 5-10 per language; can run alongside C).** One folder per language for prompts, grammar rules, exams, news sources and voices, and screen text moved to translations. Spanish is the likely easiest first add.

**E. Privacy compliance (runs through A to D, finished before launch).** To be confirmed with legal review:
- **GDPR:** a lawful basis for each kind of data, consent where needed, access, export, correction and deletion, retention limits, a list of processors with data processing agreements, rules for moving data outside the EU, a breach process, and cookie consent.
- **US and general:** CCPA/CPRA and other state laws: notice at collection, access and deletion, opt-out if data is ever sold or shared, and children's data rules.
- **AI specific:** tell users what goes to which AI provider, and choose provider settings that don't train on user data where available.
- **Design rules:** collect the minimum, encrypt keys and personal data, no personal data in logs or URLs. Telemetry already holds no prompt or reply text, and that stays true.

**Also checked before launch:** rights to the Lefff word data and to franceinfo and RFI content, use of the TCF and TEF names, and provider terms for reselling AI and voice output.

## Cheap habits now (only where they add no 2.0 work)
- New recipes keep language-specific text in one place.
- No personal data in logs or telemetry.
