# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# FrenchPace launcher for an installed or portable copy (Windows).
# Starts the local server on this computer only, opens the browser, and keeps a tray icon to
# reopen or quit. Data lives apart from the program, so updates never touch it.
#   Installed: %LOCALAPPDATA%\FrenchPace
#   Portable:  the "data" folder beside this file (when portable.flag exists)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$app = $PSScriptRoot
$portable = Test-Path -LiteralPath (Join-Path $app "portable.flag")
$data = if ($portable) { Join-Path $app "data" } else { Join-Path $env:LOCALAPPDATA "FrenchPace" }
New-Item -ItemType Directory -Force -Path (Join-Path $data "logs") | Out-Null
$stateFile = Join-Path $data "server.json"
$log = Join-Path $data "logs\server.log"

function Show-Problem([string]$text) {
  [System.Windows.Forms.MessageBox]::Show(
    "$text`n`nDetails are in:`n$log",
    "FrenchPace", "OK", "Warning") | Out-Null
}

function Test-FrenchPace([int]$port) {
  try {
    $r = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$port/api/app/update" -TimeoutSec 3
    return $r.StatusCode -eq 200
  } catch { return $false }
}

# Already running: just open it.
if (Test-Path -LiteralPath $stateFile) {
  try {
    $state = Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json
    if (Test-FrenchPace $state.port) {
      Start-Process "http://127.0.0.1:$($state.port)"
      exit 0
    }
  } catch {}
}

# The first free port from 3000.
$port = 3000
while ($port -lt 3020 -and (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)) { $port++ }
if ($port -ge 3020) { Show-Problem "No free port between 3000 and 3019."; exit 1 }

$env:FRENCHPREP_DATA_DIR = $data
$env:FRENCHPREP_INSTALL = if ($portable) { "portable" } else { "installer" }
$env:NODE_ENV = "production"
$env:NEXT_TELEMETRY_DISABLED = "1"
if ($portable) {
  # A copy in its own folder keeps even short-lived work files (AI requests, voices) in that folder.
  $tmp = Join-Path $data "tmp"
  New-Item -ItemType Directory -Force -Path $tmp | Out-Null
  $env:TEMP = $tmp; $env:TMP = $tmp
}
$python = Join-Path $app "runtime\python\python.exe"
if ((Test-Path -LiteralPath $python) -and -not $env:TTS_PYTHON_PATH) { $env:TTS_PYTHON_PATH = $python }
$node = Join-Path $app "runtime\node\node.exe"
if (-not (Test-Path -LiteralPath $node)) { $node = (Get-Command node -ErrorAction SilentlyContinue).Source }
if (-not $node) { Show-Problem "The Node.js runtime is missing from this copy. Please reinstall FrenchPace."; exit 1 }
$env:PATH = "$(Split-Path $node);$env:PATH"
Set-Location -LiteralPath $app

# Upgrade the database first: it saves a copy, and puts it back if anything fails.
"`n=== $(Get-Date -Format s) start, port $port ===" | Out-File -LiteralPath $log -Append -Encoding utf8
$upgrade = Start-Process -FilePath $node -WorkingDirectory $app -WindowStyle Hidden -Wait -PassThru `
  -ArgumentList "`"$(Join-Path $app 'scripts\db-upgrade.mjs')`"" `
  -RedirectStandardOutput "$log.upgrade" -RedirectStandardError "$log.upgrade.err"
Get-Content -LiteralPath "$log.upgrade", "$log.upgrade.err" -ErrorAction SilentlyContinue | Out-File -LiteralPath $log -Append -Encoding utf8
if ($upgrade.ExitCode -ne 0) {
  Show-Problem "FrenchPace could not prepare its database. Your data was left exactly as it was."
  exit 1
}

$server = Start-Process -FilePath $node -WorkingDirectory $app -WindowStyle Hidden -PassThru `
  -ArgumentList "`"$(Join-Path $app 'node_modules\next\dist\bin\next')`"", "start", "--hostname", "127.0.0.1", "--port", "$port" `
  -RedirectStandardOutput "$log.out" -RedirectStandardError "$log.err"
@{ port = $port; pid = $server.Id } | ConvertTo-Json | Set-Content -LiteralPath $stateFile

$ready = $false
for ($i = 0; $i -lt 90 -and -not $server.HasExited; $i++) {
  if (Test-FrenchPace $port) { $ready = $true; break }
  Start-Sleep -Milliseconds 700
}
if (-not $ready) {
  if (-not $server.HasExited) { Stop-Process -Id $server.Id -Force }
  Get-Content -LiteralPath "$log.err" -ErrorAction SilentlyContinue | Out-File -LiteralPath $log -Append -Encoding utf8
  Remove-Item -LiteralPath $stateFile -ErrorAction SilentlyContinue
  Show-Problem "FrenchPace did not start."
  exit 1
}
$url = "http://127.0.0.1:$port"
Start-Process $url

# Tray icon: open, data folder, quit.
$icon = Join-Path $app "FrenchPace.ico"
$tray = New-Object System.Windows.Forms.NotifyIcon
$tray.Icon = if (Test-Path -LiteralPath $icon) { New-Object System.Drawing.Icon $icon } else { [System.Drawing.SystemIcons]::Application }
$tray.Text = "FrenchPace"
$tray.Visible = $true
$menu = New-Object System.Windows.Forms.ContextMenuStrip
$menu.Items.Add("Open FrenchPace", $null, { Start-Process $url }) | Out-Null
$menu.Items.Add("Open data folder", $null, { Start-Process explorer.exe $data }) | Out-Null
$menu.Items.Add("-") | Out-Null
$menu.Items.Add("Quit FrenchPace", $null, { [System.Windows.Forms.Application]::Exit() }) | Out-Null
$tray.ContextMenuStrip = $menu
$tray.add_MouseClick({ if ($_.Button -eq [System.Windows.Forms.MouseButtons]::Left) { Start-Process $url } })

# If the server stops by itself, the tray goes too.
$watch = New-Object System.Windows.Forms.Timer
$watch.Interval = 3000
$watch.add_Tick({ if ($server.HasExited) { [System.Windows.Forms.Application]::Exit() } })
$watch.Start()

[System.Windows.Forms.Application]::Run()

$tray.Visible = $false
$tray.Dispose()
if (-not $server.HasExited) {
  # The server's own child processes (voice workers) go with it.
  & taskkill.exe /PID $server.Id /T /F | Out-Null
}
Remove-Item -LiteralPath $stateFile -ErrorAction SilentlyContinue
