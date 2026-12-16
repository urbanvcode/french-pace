#!/usr/bin/env bash
# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# FrenchPrep one-line install and update for macOS and Linux:
#   curl -fsSL https://raw.githubusercontent.com/urbanvcode/french-prep-backup/main/install.sh | bash
# Needs git and Node.js 20 or newer. Installs the latest release into ~/.local/share/frenchprep,
# keeps your data in ~/.local/share/frenchprep/data, and adds a "frenchprep" command.
# Run it again to update; your data is kept.
set -euo pipefail

REPO="https://github.com/urbanvcode/french-prep-backup.git"
HOME_DIR="${FRENCHPREP_HOME:-$HOME/.local/share/frenchprep}"
APP="$HOME_DIR/app"
DATA="$HOME_DIR/data"
BIN="$HOME/.local/bin"

say() { printf '\033[36m%s\033[0m\n' "$*"; }
fail() { printf '\033[31m%s\033[0m\n' "$*" >&2; exit 1; }

command -v git >/dev/null || fail "Please install git first."
command -v node >/dev/null || fail "Please install Node.js 20 or newer first (https://nodejs.org)."
major=$(node -p 'process.versions.node.split(".")[0]')
[ "$major" -ge 20 ] || fail "Node.js $major is too old: FrenchPrep needs 20 or newer."

if [ -d "$APP/.git" ]; then
  say "Updating FrenchPrep..."
  git -C "$APP" fetch --tags --quiet
else
  say "Downloading FrenchPrep..."
  mkdir -p "$HOME_DIR"
  git clone --quiet "$REPO" "$APP"
fi
tag=$(git -C "$APP" tag --list 'v*' --sort=-v:refname | head -n 1)
if [ -n "$tag" ]; then git -C "$APP" checkout --quiet "$tag"; else git -C "$APP" checkout --quiet main && git -C "$APP" pull --quiet --ff-only; fi
say "Version: ${tag:-main}"

cd "$APP"
say "Installing (this takes a few minutes the first time)..."
npm ci --no-audit --no-fund --loglevel=error
npx prisma generate >/dev/null
NEXT_TELEMETRY_DISABLED=1 npx next build >/dev/null
mkdir -p "$DATA"
FRENCHPREP_DATA_DIR="$DATA" node scripts/db-upgrade.mjs

if command -v python3 >/dev/null; then
  python3 -m pip install --user --quiet edge-tts 2>/dev/null \
    || say "Free Edge voices: run 'python3 -m pip install --user edge-tts' to enable them."
else
  say "Free Edge voices need Python 3 and 'pip install edge-tts'."
fi

mkdir -p "$BIN"
cat > "$BIN/frenchprep" <<EOF
#!/usr/bin/env bash
# Starts FrenchPrep on this computer only and opens it in your browser. Ctrl+C stops it.
export FRENCHPREP_DATA_DIR="$DATA" NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
cd "$APP"
node scripts/db-upgrade.mjs || exit 1
port=3000
(sleep 4; (command -v open >/dev/null && open "http://127.0.0.1:\$port") || xdg-open "http://127.0.0.1:\$port" >/dev/null 2>&1) &
exec node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port "\$port"
EOF
chmod +x "$BIN/frenchprep"

say "FrenchPrep is installed. Start it with:  frenchprep"
case ":$PATH:" in *":$BIN:"*) ;; *) say "(Add $BIN to your PATH, or run $BIN/frenchprep)";; esac
