# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Shared checks for backup-study-app.ps1 and restore-study-app.ps1. Dot-source only.

function Stop-Switch([string]$message) {
  Write-Host "STOP: $message" -ForegroundColor Red
  exit 1
}

function Write-Step([string]$message) { Write-Host "== $message" -ForegroundColor Cyan }

function Invoke-Checked {
  $exe = $args[0]; $rest = @($args | Select-Object -Skip 1)
  & $exe @rest
  if ($LASTEXITCODE -ne 0) { Stop-Switch "$exe $($rest -join ' ') failed (exit $LASTEXITCODE)." }
}

# A FrenchPrep checkout: package.json named frenchprep, the schema, a git folder.
function Assert-StudyApp([string]$folder) {
  $package = Join-Path $folder "package.json"
  if (-not (Test-Path -LiteralPath $package)) { Stop-Switch "$folder has no package.json: not the FrenchPrep folder." }
  $name = (Get-Content -Raw -LiteralPath $package | ConvertFrom-Json).name
  if ($name -ne "frenchprep") { Stop-Switch "$folder holds '$name', not frenchprep." }
  if (-not (Test-Path -LiteralPath (Join-Path $folder "prisma\schema.prisma"))) { Stop-Switch "$folder has no prisma\schema.prisma." }
  if (-not (Test-Path -LiteralPath (Join-Path $folder ".git"))) { Stop-Switch "$folder is not a git checkout." }
}

# The app may hold the database open. Next's command line is relative, so look three ways:
# a node process naming this folder, a `next dev`/`next start` on the default port 3000, and an answer on 3000.
function Assert-AppStopped([string]$folder, [int]$port = 3000) {
  $nodes = Get-CimInstance Win32_Process -Filter "name='node.exe'" | Where-Object { $_.CommandLine }
  $mine = $nodes | Where-Object { $_.CommandLine -like "*$folder*" -and $_.CommandLine -notlike "*\.claude\worktrees\*" }
  $default = $nodes | Where-Object { $_.CommandLine -match "next(\.js)?[`"']?\s+(dev|start)" -and $_.CommandLine -notmatch "--port|-p\s" }
  if ($mine) { Stop-Switch "A node process runs from $folder (PID $($mine[0].ProcessId)). Close the app first (Stop FrenchPrep)." }
  if ($default) { Stop-Switch "A Next server on the default port is running (PID $($default[0].ProcessId)). Close the app first (Stop FrenchPrep)." }
  try {
    $null = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$port/" -TimeoutSec 3
    Stop-Switch "Something answers on http://127.0.0.1:$port. Close the app first (Stop FrenchPrep)."
  } catch [System.Net.WebException] {
    if ($_.Exception.Response) { Stop-Switch "Something answers on http://127.0.0.1:$port. Close the app first (Stop FrenchPrep)." }
  } catch {
    if ($_.Exception.Message -notmatch "refused|actively|connect|Unable|No connection") { Stop-Switch "Something answers on http://127.0.0.1:$port. Close the app first (Stop FrenchPrep)." }
  }
}

# Same relative paths, sizes and contents (SHA-256) on both sides.
function Compare-Tree([string]$from, [string]$to) {
  $a = @{}; $b = @{}
  Get-ChildItem -LiteralPath $from -Recurse -File -Force | ForEach-Object { $a[$_.FullName.Substring($from.Length)] = $_ }
  Get-ChildItem -LiteralPath $to -Recurse -File -Force | ForEach-Object { $b[$_.FullName.Substring($to.Length)] = $_ }
  $bytes = 0
  foreach ($k in $a.Keys) {
    if (-not $b.ContainsKey($k)) { Stop-Switch "Missing in the copy: $from$k" }
    if ($a[$k].Length -ne $b[$k].Length) { Stop-Switch "Size differs: $from$k" }
    if ((Get-FileHash -LiteralPath $a[$k].FullName -Algorithm SHA256).Hash -ne (Get-FileHash -LiteralPath $b[$k].FullName -Algorithm SHA256).Hash) { Stop-Switch "Content differs: $from$k" }
    $bytes += $a[$k].Length
  }
  return @{ files = $a.Count; bytes = $bytes }
}
