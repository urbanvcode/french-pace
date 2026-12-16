# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# FrenchPrep one-line install and update for Windows:
#   irm https://raw.githubusercontent.com/urbanvcode/french-prep-backup/main/install.ps1 | iex
# Downloads the latest release, checks its SHA-256 checksum, and installs it for your account only
# (no administrator rights). Run it again to update. Your data stays in %LOCALAPPDATA%\FrenchPrep.
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$repo = "urbanvcode/french-prep-backup"
$target = Join-Path $env:LOCALAPPDATA "Programs\FrenchPrep"
$work = Join-Path ([IO.Path]::GetTempPath()) "frenchprep-install-$PID"

Write-Host "FrenchPrep: finding the latest release..." -ForegroundColor Cyan
$release = Invoke-RestMethod "https://api.github.com/repos/$repo/releases/latest" -Headers @{ "User-Agent" = "frenchprep-installer" }
$zip = $release.assets | Where-Object { $_.name -like "FrenchPrep-Portable-*.zip" } | Select-Object -First 1
$sums = $release.assets | Where-Object { $_.name -eq "SHA256SUMS.txt" } | Select-Object -First 1
if (-not $zip -or -not $sums) { throw "The latest release has no Windows package yet." }

New-Item -ItemType Directory -Force -Path $work | Out-Null
try {
  Write-Host "Downloading $($zip.name) ($([math]::Round($zip.size / 1MB)) MB)..." -ForegroundColor Cyan
  $zipFile = Join-Path $work $zip.name
  Invoke-WebRequest $zip.browser_download_url -OutFile $zipFile -UseBasicParsing
  Invoke-WebRequest $sums.browser_download_url -OutFile (Join-Path $work "SHA256SUMS.txt") -UseBasicParsing
  $expected = (Get-Content (Join-Path $work "SHA256SUMS.txt") | Where-Object { $_ -match "\s$([regex]::Escape($zip.name))$" }) -split "\s+" | Select-Object -First 1
  $actual = (Get-FileHash $zipFile -Algorithm SHA256).Hash.ToLower()
  if (-not $expected -or $expected -ne $actual) { throw "The download's checksum does not match. Nothing was installed." }
  Write-Host "Checksum verified." -ForegroundColor Green

  Expand-Archive $zipFile -DestinationPath (Join-Path $work "unzipped")
  $source = Join-Path $work "unzipped\FrenchPrep"
  # An installed copy keeps its data in %LOCALAPPDATA%\FrenchPrep, not beside the program.
  Remove-Item (Join-Path $source "portable.flag"), (Join-Path $source "Start FrenchPrep.cmd") -ErrorAction SilentlyContinue

  # Close a running copy, then replace the program (never the data).
  Get-CimInstance Win32_Process |
    Where-Object { $_.Name -in "node.exe", "powershell.exe", "python.exe" -and $_.ProcessId -ne $PID -and $_.CommandLine -like "*$target*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  if (Test-Path $target) {
    foreach ($part in ".next", "node_modules", "scripts", "prisma", "public", "runtime") {
      Remove-Item -Recurse -Force (Join-Path $target $part) -ErrorAction SilentlyContinue
    }
  }
  New-Item -ItemType Directory -Force -Path $target | Out-Null
  Copy-Item -Recurse -Force (Join-Path $source "*") $target

  $shell = New-Object -ComObject WScript.Shell
  $menu = Join-Path ([Environment]::GetFolderPath("Programs")) "FrenchPrep.lnk"
  $link = $shell.CreateShortcut($menu)
  $link.TargetPath = Join-Path $env:WINDIR "System32\wscript.exe"
  $link.Arguments = "`"$target\FrenchPrep.vbs`""
  $link.WorkingDirectory = $target
  $link.IconLocation = "$target\FrenchPrep.ico"
  $link.Save()

  Write-Host "FrenchPrep $($release.tag_name) is installed in $target" -ForegroundColor Green
  Write-Host "It is in your Start menu. Starting it now..." -ForegroundColor Green
  Start-Process (Join-Path $env:WINDIR "System32\wscript.exe") "`"$target\FrenchPrep.vbs`""
} finally {
  Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
}
