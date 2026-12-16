# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$codexCommand = Get-Command codex -ErrorAction SilentlyContinue
$codexPath = if ($codexCommand) { $codexCommand.Source } else { $null }
if (-not $codexPath -and $env:LOCALAPPDATA) {
  $desktopBin = Join-Path $env:LOCALAPPDATA "OpenAI\Codex\bin"
  if (Test-Path -LiteralPath $desktopBin) {
    $codexPath = Get-ChildItem -LiteralPath $desktopBin -Directory -ErrorAction SilentlyContinue |
      ForEach-Object { Join-Path $_.FullName "codex.exe" } |
      Where-Object { Test-Path -LiteralPath $_ } |
      Select-Object -First 1
  }
}
if (-not $codexPath) { throw "Codex was not found. Install Codex Desktop or the Codex CLI, then try again." }

$savedErrorPreference = $ErrorActionPreference
$ErrorActionPreference = "SilentlyContinue"
& $codexPath mcp get frenchprep *> $null
$mcpExists = $LASTEXITCODE -eq 0
$ErrorActionPreference = $savedErrorPreference
if ($mcpExists) {
  Write-Host "FrenchPrep is already connected to Codex MCP." -ForegroundColor Green
  exit 0
}

$tsx = Join-Path $projectRoot "node_modules\tsx\dist\cli.mjs"
$server = Join-Path $projectRoot "scripts\mcp-server.ts"
if (-not (Test-Path -LiteralPath $tsx)) { throw "Run Start FrenchPrep.cmd first to install the dependencies." }
if (-not (Test-Path -LiteralPath $server)) { throw "The FrenchPrep MCP server could not be found." }

& $codexPath mcp add frenchprep -- node $tsx $server
if ($LASTEXITCODE -ne 0) { throw "The MCP connection failed." }
Write-Host "FrenchPrep is now connected to Codex MCP. Restart Codex to use it." -ForegroundColor Green
