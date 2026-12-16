# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
<#
.SYNOPSIS
  Puts a backup made by backup-study-app.ps1 back into the study app: the database file, then any
  data file that is missing or differs. Never deletes: the current database is renamed to
  prisma\dev.db.before-restore-<time>, and files created after the backup stay where they are.
  Code is not touched; going back to the old code is a separate git step (SWITCH-RUNBOOK.md).

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\switch\restore-study-app.ps1 `
    -App <app folder> -Backup <backup folder>

  Refuses if the app folder isn't a FrenchPrep checkout, the app looks like it is running, SQLite
  has a write-ahead or journal file beside the database, the backup folder has no valid manifest,
  its database no longer matches the checksum taken at backup time, or the backup was taken from a
  different folder (unless -AllowOtherApp, for rehearsals). The last line reads "RESTORE OK".
#>
param(
  # The port the app answers on (Start FrenchPrep uses 3000).
  [int]$Port = 3000,
  [Parameter(Mandatory = $true)][string]$App,
  [Parameter(Mandatory = $true)][string]$Backup,
  [switch]$AllowOtherApp,
  # Database only: leave data\ and exports\ as they are.
  [switch]$DatabaseOnly,
  # Also put back .env.local and the other settings files (the current ones are kept as *.before-restore-<time>).
  [switch]$RestoreSettings
)
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "switch-common.ps1")

$App = (Resolve-Path -LiteralPath $App).Path.TrimEnd('\')
$Backup = (Resolve-Path -LiteralPath $Backup).Path.TrimEnd('\')
Assert-StudyApp $App
Assert-AppStopped $App $Port
$manifestFile = Join-Path $Backup "manifest.json"
if (-not (Test-Path -LiteralPath $manifestFile)) { Stop-Switch "$Backup has no manifest.json: not a backup made by backup-study-app.ps1." }
$manifest = Get-Content -Raw -LiteralPath $manifestFile | ConvertFrom-Json
if ($manifest.format -ne "frenchprep-switch-backup-v1") { Stop-Switch "Unknown backup format '$($manifest.format)'." }
if (($manifest.app.TrimEnd('\') -ne $App) -and -not $AllowOtherApp) { Stop-Switch "This backup was taken from $($manifest.app), not $App." }
$saved = Join-Path $Backup "db\backup.db"
if ((Get-FileHash -LiteralPath $saved -Algorithm SHA256).Hash -ne $manifest.databaseSha256) { Stop-Switch "$saved no longer matches the checksum taken at backup time." }
$db = Join-Path $App "prisma\dev.db"
foreach ($side in "-wal", "-journal", "-shm") {
  if (Test-Path -LiteralPath ($db + $side)) { Stop-Switch "SQLite file $db$side exists: close the app (Stop FrenchPrep) and try again." }
}
$tools = Join-Path $PSScriptRoot "switch-tools.py"
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$started = Get-Date

Write-Step "Database"
if (Test-Path -LiteralPath $db) {
  $kept = "$db.before-restore-$stamp"
  Move-Item -LiteralPath $db -Destination $kept
  Write-Host "  current database kept as $kept"
}
Copy-Item -LiteralPath $saved -Destination $db
if ((Get-FileHash -LiteralPath $db -Algorithm SHA256).Hash -ne $manifest.databaseSha256) { Stop-Switch "The copied database differs from the backup." }
Invoke-Checked python -I $tools verify (Join-Path $Backup "db\snapshot.json") $db

if (-not $DatabaseOnly) {
  Write-Step "Files (missing or different ones are put back; newer files stay)"
  foreach ($entry in $manifest.copied.PSObject.Properties) {
    $f = $entry.Name; $from = Join-Path $Backup $f; $to = Join-Path $App $f
    if ((Get-Item -LiteralPath $from).PSIsContainer) {
      & robocopy $from $to /E /COPY:DAT /DCOPY:DAT /R:1 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
      if ($LASTEXITCODE -ge 8) { Stop-Switch "robocopy failed on $f (exit $LASTEXITCODE)." }
      $check = Compare-Tree $from $to
      Write-Host ("  {0,-22} {1,6} files from the backup present and identical" -f $f, $check.files)
    } elseif (-not (Test-Path -LiteralPath $to)) {
      New-Item -ItemType Directory -Force -Path (Split-Path -Parent $to) | Out-Null
      Copy-Item -LiteralPath $from -Destination $to
      Write-Host "  $f put back (it was missing)"
    } elseif ($RestoreSettings -and (Get-FileHash -LiteralPath $from).Hash -ne (Get-FileHash -LiteralPath $to).Hash) {
      Move-Item -LiteralPath $to -Destination "$to.before-restore-$stamp"
      Copy-Item -LiteralPath $from -Destination $to
      Write-Host "  $f put back (current one kept as $f.before-restore-$stamp)"
    } else {
      Write-Host "  $f left as it is"
    }
  }
}
Write-Host ("Took {0:N0} s. Database and files from {1} (taken {2} at {3}, version {4}) are back in {5}." -f ((Get-Date) - $started).TotalSeconds, $Backup, $manifest.takenAt, $manifest.gitHead.Substring(0, 8), $manifest.appVersion, $App)
Write-Host "Code is unchanged: for the old code too, follow the rollback in private/docs/overhaul/SWITCH-RUNBOOK.md."
Write-Host "RESTORE OK" -ForegroundColor Green
