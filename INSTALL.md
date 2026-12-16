# Installing FrenchPrep

FrenchPrep runs on your own computer and opens in your browser. Pick **one** way below. For most people on Windows, that is the installer.

| Way | For | Updates |
| :--- | :--- | :--- |
| [Windows installer](#1-windows-installer-recommended) | Most people on Windows 10 and 11 | Run the newer installer |
| [Portable zip](#2-portable-zip) | No install: a USB stick, a shared or locked-down PC | Replace the folder, keep `data` |
| [One-line command](#3-one-line-command) | Windows users happy to paste a command | Run the same command again |
| [winget](#4-winget) | People who already use winget | `winget upgrade` |
| [From source](#5-from-source-windows-macos-linux) | macOS, Linux, developers | `npm run update` |
| [With an AI agent](INSTALL-WITH-AN-AGENT.md) | Letting Codex or Claude Code do it for you | Ask the agent |

Every way installs the same app. None of them comes with an AI account: you connect your own afterwards (see [Connect your AI](#after-installing-connect-your-ai)).

## Before you install: why Windows may warn you

The Windows installer and zip are **not code-signed yet**. A signing certificate costs money every year, and FrenchPrep is a free, noncommercial project. Because of that, Windows SmartScreen may show **"Windows protected your PC"** the first time.

This is normal for new, unsigned free apps, and it does not mean a virus was found. To continue: click **More info**, then **Run anyway**.

You can check that your download is the real one before running it:

1. Download the file **only** from the [Releases page](https://github.com/urbanvcode/french-prep-backup/releases) of this repository. Copies from anywhere else are unofficial.
2. Download `SHA256SUMS.txt` from the same release.
3. In PowerShell, in your Downloads folder:

   ```powershell
   Get-FileHash .\FrenchPrep-Setup-2.0.10.exe -Algorithm SHA256
   ```

   (use the name of the file you downloaded). The long code it prints must match the line for that file in `SHA256SUMS.txt`. If it doesn't, delete the file and don't run it.

Each release is built automatically by GitHub from the public source code (`.github/workflows/release.yml`); nothing is built on a personal computer. An official build says **« Version … · officielle »** at the bottom of every page.

## 1. Windows installer (recommended)

1. From the [latest release](https://github.com/urbanvcode/french-prep-backup/releases/latest), download **`FrenchPrep-Setup-<version>.exe`**.
2. Open it. If SmartScreen appears, see above.
3. Follow the steps. It installs for **your account only**, needs no administrator rights, and takes about 1 GB.
4. FrenchPrep starts and opens in your browser. Next time, use the **FrenchPrep** shortcut in the Start menu or on the desktop.

While it runs, a FrenchPrep icon sits in the notification area (by the clock). Right-click it to open the app, open your data folder, or quit.

- **Program:** `%LOCALAPPDATA%\Programs\FrenchPrep`
- **Your data:** `%LOCALAPPDATA%\FrenchPrep`. Uninstalling the app keeps it. Delete that folder yourself if you want your data gone too.

**Updating:** download the newer `FrenchPrep-Setup-<version>.exe` and run it. It replaces the program and keeps your data; your database is backed up before it is upgraded. You don't need to uninstall first.

## 2. Portable zip

1. Download **`FrenchPrep-Portable-<version>.zip`** and unzip it anywhere you can write, for example `D:\FrenchPrep`.
2. Double-click **`Start FrenchPrep.cmd`** in that folder.

Everything, including your data, stays inside the folder (in `data\`). Nothing is written elsewhere on the PC.

**Updating:** unzip the new version to a new folder, move your old `data` folder into it, and start it. Keep the old folder until you've checked everything is there.

## 3. One-line command

Open **PowerShell** (not as administrator) and paste:

```powershell
irm https://raw.githubusercontent.com/urbanvcode/french-prep-backup/main/install.ps1 | iex
```

It downloads the latest portable zip and its checksum from the Releases page, checks they match, installs it to `%LOCALAPPDATA%\Programs\FrenchPrep`, adds a Start menu shortcut and starts the app. Your data goes to `%LOCALAPPDATA%\FrenchPrep`, the same place as the installer's.

Running a script from the internet is something to do only when you trust its source. You can read [install.ps1](install.ps1) first: it's short.

**Updating:** run the same command again. It stops FrenchPrep if it's running, replaces the program and keeps your data.

## 4. winget

Once FrenchPrep is published in the winget catalogue:

```powershell
winget install urbanvcode.FrenchPrep
```

**Updating:** `winget upgrade urbanvcode.FrenchPrep`

## 5. From source (Windows, macOS, Linux)

You need **Node.js 22.12 or later** (Node 24 recommended), npm and git. For the free Edge voices you also need **Python 3.10+**.

On **macOS or Linux**, this script does all of the steps below and adds a `frenchprep` command:

```sh
curl -fsSL https://raw.githubusercontent.com/urbanvcode/french-prep-backup/main/install.sh | bash
```

Or by hand, on any system:

```sh
git clone https://github.com/urbanvcode/french-prep-backup.git frenchprep
cd frenchprep
npm install
npm run db:upgrade
python -m pip install --user edge-tts
npm run build
npm start
```

Then open <http://127.0.0.1:3000>. On Windows you can instead double-click **`Start FrenchPrep.cmd`**, which runs the needed steps and opens the browser.

In a source checkout your data lives in `prisma/dev.db` and `data/` inside the folder. A copy built from source shows **« non officielle »** at the bottom of the page, because it was not built by the release workflow.

**Updating:** if you used `install.sh`, run it again. In a checkout you made by hand, stop FrenchPrep, then run `npm run update`. It fetches the latest release, installs packages and upgrades the database (a copy is saved first and put back if anything fails). It refuses to run if you have changed files by hand.

## After installing: connect your AI

FrenchPrep includes **no AI account, no API key and no credits**. You connect your own, and the provider's own terms and prices apply to you.

**Recommended: ChatGPT through Codex, on Luna.** If you have a ChatGPT account:

1. Install the Codex command-line tool: `npm install -g @openai/codex`
2. Sign in once: `codex login` (a browser window opens).
3. In FrenchPrep, open **Réglages → IA et connexions**, choose **Codex** and press **Tester la connexion**. Codex uses the **Luna** model (`gpt-6-luna`) by default.

Other choices in the same place: the Gemini CLI, or an API key for Gemini, Anthropic, OpenAI or OpenRouter.

**Voices:** the free Microsoft Edge voices work with no account. ElevenLabs voices are optional and need **your own personal ElevenLabs API key**; every paid recording asks you first and shows the cost.

An AI agent can do these steps for you: see [INSTALL-WITH-AN-AGENT.md](INSTALL-WITH-AN-AGENT.md).

## Uninstalling

- **Installer, one-line command or winget:** Windows Settings → Apps → FrenchPrep → Uninstall (or `winget uninstall urbanvcode.FrenchPrep`). Your data in `%LOCALAPPDATA%\FrenchPrep` is kept; delete it yourself to remove it.
- **Portable zip or source:** quit FrenchPrep and delete its folder. Copy the `data` folder (and `prisma\dev.db` for source) first if you want to keep your work.

## Something went wrong?

- In the app: **Profil → Report a problem** prepares a GitHub issue with the version and recent errors, with keys and personal text removed. You read it before anything is sent.
- The installed app writes its log to `%LOCALAPPDATA%\FrenchPrep\logs\server.log`.
- See [SUPPORT.md](SUPPORT.md) for where to ask.
