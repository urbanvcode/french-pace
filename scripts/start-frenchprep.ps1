$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $projectRoot

$existing = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
if ($existing) {
  try {
    $health = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3000/' -TimeoutSec 8
    if ($health.StatusCode -eq 200) {
      Write-Host "FrenchPrep is already running at http://127.0.0.1:3000 (Process ID $($existing.OwningProcess))" -ForegroundColor Green
      Write-Host "Use Stop FrenchPrep.cmd if you want to restart it or close the server." -ForegroundColor Yellow
      Start-Process 'http://127.0.0.1:3000'
      Write-Host "Press any key to close this log window. The existing server will keep running." -ForegroundColor DarkGray
      $null = $Host.UI.RawUI.ReadKey('NoEcho,IncludeKeyDown')
      exit 0
    }
  } catch {
    $staleProcess = Get-Process -Id $existing.OwningProcess -ErrorAction SilentlyContinue
    if ($staleProcess -and $staleProcess.ProcessName -eq 'node') {
      Write-Host "A frozen FrenchPrep server was found. Restarting it..." -ForegroundColor Yellow
      Stop-Process -Id $existing.OwningProcess -Force
      Start-Sleep -Seconds 1
    } else { throw "Port 3000 is occupied by another application." }
  }
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw "Node.js is not installed. Install Node.js 20 or newer."
}
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
  throw "npm was not found. Reinstall Node.js with npm."
}

if (-not (Test-Path -LiteralPath (Join-Path $projectRoot "node_modules"))) {
  Write-Host "Installing FrenchPrep..." -ForegroundColor Cyan
  & npm.cmd install
  if ($LASTEXITCODE -ne 0) { throw "Installation failed." }
}

Write-Host "Preparing the local database..." -ForegroundColor Cyan
# Prisma never asks a question when CI is set: a change that would lose data stops here instead of
# offering to drop tables or columns in this window (docs/overhaul/SWITCH-RUNBOOK.md).
$previousCi = $env:CI
$env:CI = "1"
& npx.cmd prisma db push
$pushExit = $LASTEXITCODE
$env:CI = $previousCi
if ($pushExit -ne 0) {
  throw "Database setup stopped and nothing was changed. If Prisma listed data that would be lost, do not force it: keep this window open and ask for help (see docs/overhaul/SWITCH-RUNBOOK.md)."
}

$openCommand = "for (`$attempt=0; `$attempt -lt 30; `$attempt++) { try { `$r=Invoke-WebRequest -UseBasicParsing 'http://127.0.0.1:3000/' -TimeoutSec 2; if (`$r.StatusCode -eq 200) { Start-Process 'http://127.0.0.1:3000'; break } } catch {}; Start-Sleep -Seconds 1 }"
Start-Process -FilePath "powershell.exe" -WindowStyle Hidden -ArgumentList "-NoProfile", "-Command", $openCommand | Out-Null

Write-Host "FrenchPrep is starting at http://127.0.0.1:3000" -ForegroundColor Green
Write-Host "Keep this window open to see requests and errors." -ForegroundColor Cyan
Write-Host "Press Ctrl+C here, or double-click Stop FrenchPrep.cmd, to stop." -ForegroundColor Yellow
& npm.cmd run dev
if ($LASTEXITCODE -ne 0) { throw "FrenchPrep stopped with an error." }
