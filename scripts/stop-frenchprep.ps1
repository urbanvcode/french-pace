# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$connections = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
if (-not $connections) {
  # Some shells can't see listening ports. Then stop the node processes running from this folder
  # itself (its node_modules or build folder), never another checkout or a worktree inside it.
  $own = @("$projectRoot\node_modules\", "$projectRoot\.next")
  $nodes = Get-CimInstance Win32_Process -Filter "name='node.exe'" | Where-Object {
    $line = $_.CommandLine
    $line -and ($own | Where-Object { $line.IndexOf($_, [StringComparison]::OrdinalIgnoreCase) -ge 0 })
  }
  if (-not $nodes) {
    Write-Host "FrenchPrep is not running on port 3000." -ForegroundColor Yellow
    exit 0
  }
  foreach ($node in $nodes) { Stop-Process -Id $node.ProcessId -Force -ErrorAction SilentlyContinue }
  Write-Host "FrenchPrep stopped successfully ($(@($nodes).Count) process(es) from $projectRoot)." -ForegroundColor Green
  exit 0
}
$processIds = $connections | Select-Object -ExpandProperty OwningProcess -Unique
foreach ($processId in $processIds) {
  $process = Get-Process -Id $processId -ErrorAction SilentlyContinue
  if ($process -and $process.ProcessName -eq "node") {
    Stop-Process -Id $processId -Force
    Write-Host "FrenchPrep stopped successfully (Process ID $processId)." -ForegroundColor Green
  } else {
    Write-Host "Port 3000 is used by another application. It was not stopped." -ForegroundColor Red
    exit 1
  }
}
