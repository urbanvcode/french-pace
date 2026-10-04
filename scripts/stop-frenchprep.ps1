$ErrorActionPreference = "Stop"
$connections = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
if (-not $connections) {
  Write-Host "FrenchPrep is not running on port 3000." -ForegroundColor Yellow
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
