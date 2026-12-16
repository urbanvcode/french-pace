# Privacy

FrenchPrep runs on your own computer. There is no FrenchPrep account, no FrenchPrep server, and no
tracking or analytics. Nothing you do in FrenchPrep is sent to its maker.

## What stays on your computer

Everything you create and everything FrenchPrep learns about your study: your words, lessons,
activities, answers, progress, settings, generated audio, and the keys you enter. It is kept in:

- **Installed with Setup.exe or the one-line installer:** `%LOCALAPPDATA%\FrenchPrep`
- **Portable zip:** the `data` folder beside the program
- **macOS and Linux install script:** `~/.local/share/frenchprep/data`
- **From source:** `data/` and `prisma/dev.db` in the project folder

Your keys are stored in plain text in `.env.local` in that folder, readable by your user account.
FrenchPrep's server only listens on `127.0.0.1`, so other computers on your network cannot open it.

## What leaves your computer, and only when you use it

| When | Where it goes | What is sent |
|---|---|---|
| You create or check something with AI | The AI service **you** connected (OpenAI/Codex, Anthropic/Claude, Google Gemini, OpenRouter) | The request, such as the text to analyse or the topic of an activity, under that service's own privacy terms |
| You listen to the free Edge voices | Microsoft's online read-aloud service | The French text to be read aloud |
| You use ElevenLabs voices with your own key | ElevenLabs | The text to be read aloud |
| You open Actualités faciles | The news sites it reads | Ordinary requests for their articles |
| Once a day, unless you turn it off (Aide, Mises à jour) | GitHub | A request for the latest FrenchPrep version number. No data about you or your study |
| You press « Report a problem » and then submit on GitHub | GitHub, under your own GitHub account | Only the report you read and approve: version, system, recent errors. Keys, emails, folder names and your own texts are removed first |

FrenchPrep never sends anything to GitHub by itself: a problem report opens in your browser, and
nothing is posted until you submit it there.

## Deleting your data

Uninstalling FrenchPrep leaves your data in place, so a reinstall picks up where you left off. To
remove it, delete the folder listed above. Réglages, Données can also export a backup first.

## Questions

Open an issue on GitHub, or for anything sensitive, see [SECURITY.md](SECURITY.md).
