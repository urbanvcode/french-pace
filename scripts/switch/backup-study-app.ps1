# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
<#
.SYNOPSIS
  Backs up the study app's data (database, data folders, settings) to a new folder and proves the
  copy is complete. Reads the app folder only; never writes there. See private/docs/overhaul/SWITCH-RUNBOOK.md.

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\switch\backup-study-app.ps1 `
    -App <app folder> -Destination <backup folder>

  Refuses to run if the app folder isn't a FrenchPace checkout, the app looks like it is running,
  SQLite has a journal or write-ahead file beside the database, the destination already exists or
  is inside the app folder or any git repository, or the disk lacks room. Exit code 0 only when
  every check passed; the last line then reads "BACKUP OK".
#>
param(
  # The port the app answers on (Start FrenchPace uses 3000).
  [int]$Port = 3000,
  [Parameter(Mandatory = $true)][string]$App,
  [Parameter(Mandatory = $true)][string]$Destination,
  # Also copy data\backups (older database backups, about 2.5 GB). Off by default: git never touches it.
  [switch]$IncludeOldBackups
)
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "switch-common.ps1")

$App = (Resolve-Path -LiteralPath $App).Path.TrimEnd('\')
$Destination = [System.IO.Path]::GetFullPath($Destination).TrimEnd('\')
Assert-StudyApp $App
Assert-AppStopped $App $Port
$db = Join-Path $App "prisma\dev.db"
foreach ($side in "-wal", "-journal", "-shm") {
  if (Test-Path -LiteralPath ($db + $side)) { Stop-Switch "SQLite file $db$side exists: close the app (Stop FrenchPace) and try again." }
}
if (Test-Path -LiteralPath $Destination) { Stop-Switch "$Destination already exists. Name a new, dated folder." }
if ($Destination.StartsWith($App + '\', [StringComparison]::OrdinalIgnoreCase)) { Stop-Switch "The destination is inside the app folder." }
$probe = Split-Path -Parent $Destination
while ($probe) {
  if (Test-Path -LiteralPath (Join-Path $probe ".git")) { Stop-Switch "The destination is inside the git repository $probe." }
  $probe = Split-Path -Parent $probe
}

# What is copied. data\models and data\venvs (about 21 GB of speech models) are never touched by git
# and are left in place; data\backups is optional.
$folders = @("data\audio", "data\exams", "data\speaking-notes", "data\cache", "data\telemetry", "data\temp", "exports")
if ($IncludeOldBackups) { $folders += "data\backups" }
$files = @(".env.local", "data\generation-settings.json", ".claude\settings.json", ".claude\settings.local.json", ".claude\launch.json")
$present = $folders | Where-Object { Test-Path -LiteralPath (Join-Path $App $_) }
$need = (Get-Item -LiteralPath $db).Length
foreach ($f in $present) { $need += (Get-ChildItem -LiteralPath (Join-Path $App $f) -Recurse -File -Force | Measure-Object Length -Sum).Sum }
$drive = [System.IO.Path]::GetPathRoot($Destination)
$free = (Get-PSDrive -Name $drive.Substring(0, 1)).Free
if ($free -lt $need * 1.2 + 1GB) { Stop-Switch ("Not enough room on {0}: need about {1:N1} GB, {2:N1} GB free." -f $drive, ($need / 1GB), ($free / 1GB)) }

$started = Get-Date
New-Item -ItemType Directory -Path $Destination | Out-Null
$tools = Join-Path $PSScriptRoot "switch-tools.py"

Write-Step "Database: SQLite backup from a read-only handle"
Invoke-Checked python -I $tools backup $db (Join-Path $Destination "db")
Invoke-Checked python -I $tools snapshot (Join-Path $Destination "db\backup.db") (Join-Path $Destination "db\snapshot.json")
Invoke-Checked python -I $tools verify (Join-Path $Destination "db\snapshot.json") $db

Write-Step "Files"
$copied = @{}
foreach ($f in $present) {
  $from = Join-Path $App $f; $to = Join-Path $Destination $f
  # /E all subfolders, /COPY:DAT data+attributes+times, /R:1 /W:1 retry once, quiet listing.
  & robocopy $from $to /E /COPY:DAT /DCOPY:DAT /R:1 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { Stop-Switch "robocopy failed on $f (exit $LASTEXITCODE)." }
  $copied[$f] = Compare-Tree $from $to
  Write-Host ("  {0,-22} {1,6} files {2,9:N1} MB  identical" -f $f, $copied[$f].files, ($copied[$f].bytes / 1MB))
}
foreach ($f in $files) {
  $from = Join-Path $App $f
  if (-not (Test-Path -LiteralPath $from)) { continue }
  $to = Join-Path $Destination $f
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $to) | Out-Null
  Copy-Item -LiteralPath $from -Destination $to
  if ((Get-FileHash -LiteralPath $from).Hash -ne (Get-FileHash -LiteralPath $to).Hash) { Stop-Switch "Copy of $f differs." }
  $copied[$f] = @{ files = 1; bytes = (Get-Item -LiteralPath $to).Length }
  Write-Host ("  {0,-22}      1 file   copied" -f $f)
}

# The old code has no scripts\switch, so the way back runs the restore from the backup itself.
$toolsCopy = Join-Path $Destination "tools"
New-Item -ItemType Directory -Path $toolsCopy | Out-Null
Copy-Item -Path (Join-Path $PSScriptRoot "*.ps1"), $tools -Destination $toolsCopy

Write-Step "Proof the backup opens"
$scratch = Join-Path $Destination "db\restore-proof.db"
Invoke-Checked python -I $tools restore-test (Join-Path $Destination "db\backup.db") (Join-Path $Destination "db\counts-before.json") $scratch
Remove-Item -LiteralPath $scratch

$head = (& git -C $App rev-parse HEAD).Trim()
$branch = (& git -C $App rev-parse --abbrev-ref HEAD).Trim()
$version = (Get-Content -Raw -LiteralPath (Join-Path $App "package.json") | ConvertFrom-Json).version
$manifest = [ordered]@{
  format       = "frenchprep-switch-backup-v1"
  app          = $App
  takenAt      = $started.ToString("o")
  gitHead      = $head
  gitBranch    = $branch
  appVersion   = $version
  databaseSha256 = (Get-FileHash -LiteralPath (Join-Path $Destination "db\backup.db") -Algorithm SHA256).Hash
  copied       = $copied
}
$manifest | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $Destination "manifest.json") -Encoding UTF8
Write-Host ("Took {0:N0} s. Backup of {1} at {2} ({3}, version {4})." -f ((Get-Date) - $started).TotalSeconds, $App, $Destination, $head.Substring(0, 8), $version)
Write-Host "BACKUP OK" -ForegroundColor Green
