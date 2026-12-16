# Security policy

## Supported versions

Security fixes go into the latest published release and the `main` branch. Older releases are not patched separately: update to the latest (see [INSTALL.md](INSTALL.md)).

## Reporting a vulnerability

**Please don't report security problems in a public issue, pull request or discussion.**

Use GitHub's private reporting: on this repository, open **Security → Advisories → Report a vulnerability**. Include:

- the affected version (bottom of any page) and how it was installed,
- the steps to reproduce,
- what an attacker could do, and under which conditions,
- a suggested fix, if you have one.

Never include real API keys, passwords or someone's personal data in a report. Use made-up values.

If the **Report a vulnerability** button is not available, open a short issue titled **"Security: private contact needed"** with **no details**, and the maintainer will arrange a private channel.

The maintainer will confirm receipt, keep you informed, and agree with you on when to publish details once a fix is released. FrenchPrep is maintained in spare time, so please allow reasonable time for a fix. There is no bug bounty.

## What FrenchPrep is, for security purposes

FrenchPrep is a **local, single-user app**. Its server listens on `127.0.0.1` only and has no user accounts, because it is meant to be used by the person on that computer. Reports are most useful about:

- anything that lets **another website, another computer on the network, or a file or page you import** read your data or keys, or act in the app;
- API keys or personal data reaching logs, problem reports, the browser, or any service other than the one they are for;
- the installer, the launcher, the one-line install scripts or the updater running code or overwriting files they shouldn't;
- imported content (articles, YouTube captions, audio files, pasted text) causing code to run.

Out of scope: someone who already controls your Windows account or files; exposing the app to a network on purpose (for example a public host or port forwarding, which the README advises against); problems in AI providers' or ElevenLabs' own services; and the SmartScreen warning on the unsigned installer.

See [PRIVACY.md](PRIVACY.md) for exactly what leaves your computer and when.

## Verifying downloads

Official Windows builds come only from this repository's Releases page and are built by `.github/workflows/release.yml` from public source. Each release lists the files' SHA-256 checksums in `SHA256SUMS.txt`; [INSTALL.md](INSTALL.md#before-you-install-why-windows-may-warn-you) shows how to compare them.
