# Install FrenchPrep with an AI agent

If you use a coding agent such as **Codex** or **Claude Code** on your computer, it can install FrenchPrep and connect it to your AI for you. You stay in charge: the agent asks before anything that needs you, and **you** do the sign-ins.

## What to paste

Open your agent in an empty folder (for example `Documents`) and paste this:

> Install FrenchPrep for me by following
> https://github.com/urbanvcode/french-prep-backup/blob/main/INSTALL-WITH-AN-AGENT.md
> (the section "Instructions for the agent"). Ask me before each step that needs me.

That's all. The rest of this page is what the agent reads.

---

## Instructions for the agent

You are installing FrenchPrep, a free local French-learning app, for the person you are working with. Follow these steps in order. Explain each step in one plain sentence before you do it; the person may not be technical.

### Rules

- **Never** type, read, store or print a password, a sign-in code or an API key. Sign-ins happen in the person's own browser or terminal; you wait.
- **Never** spend money or credits. Do not set up ElevenLabs or any paid API unless the person asks, and then the person enters their own key in FrenchPrep's settings themselves.
- Download only from `github.com/urbanvcode/french-prep-backup` (its Releases page or the repository). Do not use copies from other places.
- Do not delete existing folders or files. If a FrenchPrep folder already exists, ask what to do.
- FrenchPrep is licensed **PolyForm Noncommercial 1.0.0**: personal, noncommercial use. If the person wants it for a business or to resell, stop and tell them they need permission from urbanvcode.
- If a step fails twice, stop, show the error, and suggest **Profil → Report a problem** in the app or a GitHub issue.

### Step 1: Check the computer

Find out the operating system.

- **Windows 10 or 11:** go to step 2a.
- **macOS or Linux:** go to step 2b.

### Step 2a: Install on Windows

Run, in PowerShell (not as administrator):

```powershell
irm https://raw.githubusercontent.com/urbanvcode/french-prep-backup/main/install.ps1 | iex
```

It downloads the latest release, checks its SHA-256 checksum, installs to `%LOCALAPPDATA%\Programs\FrenchPrep`, adds a Start menu shortcut and opens the app in the browser. Data goes to `%LOCALAPPDATA%\FrenchPrep`.

If the person would rather click through an installer, point them to `FrenchPrep-Setup-<version>.exe` on the [latest release](https://github.com/urbanvcode/french-prep-backup/releases/latest) and explain the SmartScreen warning: the app is not code-signed yet, so Windows may say "Windows protected your PC"; **More info → Run anyway** continues. They can compare the file with `SHA256SUMS.txt` using `Get-FileHash`.

Check that it worked: `Invoke-WebRequest http://127.0.0.1:3000/api/app/update -UseBasicParsing` should answer (the port may be 3000 to 3019; the app writes it to `%LOCALAPPDATA%\FrenchPrep\server.json`).

### Step 2b: Install on macOS or Linux

Check for Node.js 22.12+ (`node -v`), git and Python 3.10+. If one is missing, tell the person what to install and how (for Node, the LTS from nodejs.org or their package manager) and wait.

Then run:

```sh
curl -fsSL https://raw.githubusercontent.com/urbanvcode/french-prep-backup/main/install.sh | bash
```

It clones the latest release to `~/.local/share/frenchprep/app`, builds it, prepares the database and adds a `frenchprep` command. Start it with `frenchprep` and open <http://127.0.0.1:3000>.

### Step 3: Connect the AI (Codex, recommended)

FrenchPrep includes no AI account. The recommended connection is the person's **ChatGPT account through the Codex CLI**; it uses the **Luna** model by default.

1. Ask: "Do you have a ChatGPT account you'd like FrenchPrep to use?" If not, see "Other connections" below.
2. If `codex --version` fails, install it: `npm install -g @openai/codex`.
3. Ask the person to run **`codex login`** themselves in a terminal and finish the sign-in in their browser. Wait until they say it's done. Do not run it for them in a hidden way and do not read any token files.
4. Tell them to open FrenchPrep → **Réglages → IA et connexions**, choose **Codex**, and press **Tester la connexion**. Wait for them to confirm it shows a success.

If FrenchPrep doesn't find Codex, the environment variable `CODEX_CLI_PATH` can point to it: an absolute path to the official executable, not a shell wrapper. On Windows, set it for the user with `setx CODEX_CLI_PATH "<path>"`, then quit FrenchPrep from its tray icon and start it again. In a source checkout, add it to `.env.local` instead.

**Other connections**, in the same screen: the Gemini CLI (`gemini`, signed in by the person), or an API key for Gemini, Anthropic, OpenAI or OpenRouter, which the person pastes into FrenchPrep's settings themselves. API keys are paid by usage; say so.

### Step 4: First test

Suggest the person opens **Vocabulaire** and looks up a word, or creates one short activity in **Activités**. If generation fails, open the job's details in the app and help them read the message; **Report a problem** prepares a GitHub issue with keys removed.

### Step 5: Hand over

Tell the person, in a few lines:

- how to start FrenchPrep next time (Start menu shortcut on Windows; `frenchprep` on macOS/Linux),
- where their data is (`%LOCALAPPDATA%\FrenchPrep`, or `~/.local/share/frenchprep/data`),
- how to update: run the same install command again (Windows, macOS and Linux); in a hand-made source checkout, `npm run update`,
- that the welcome screen and **Aide** in the menu explain the app, with a guided tour.
