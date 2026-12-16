# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# FrenchPace one-line install and update for Windows:
#   irm https://raw.githubusercontent.com/urbanvcode/french-pace/main/install.ps1 | iex
# Downloads the latest release, checks its SHA-256 checksum, and installs it for your account only
# (no administrator rights). Run it again to update. Your data stays in %LOCALAPPDATA%\FrenchPace.
#
# With a folder, everything goes in that one folder, the data too (in its "data" folder):
#   & ([scriptblock]::Create((irm https://raw.githubusercontent.com/urbanvcode/french-pace/main/install.ps1))) -Dir "D:\Apps\FrenchPace"
# « FrenchPace-Install.cmd » does this for the folder it sits in.
param([string]$Dir = "")
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$repo = "urbanvcode/french-pace"
$portable = [bool]$Dir
$target = if ($portable) { [IO.Path]::GetFullPath($Dir) } else { Join-Path $env:LOCALAPPDATA "Programs\FrenchPace" }
$dataFolder = if ($portable) { Join-Path $target "data" } else { Join-Path $env:LOCALAPPDATA "FrenchPace" }
# In a chosen folder the download is unpacked inside that folder too: nothing goes anywhere else.
$work = if ($portable) { Join-Path $target ".download" } else { Join-Path ([IO.Path]::GetTempPath()) "frenchpace-install-$PID" }

Write-Host "FrenchPace: finding the latest release..." -ForegroundColor Cyan
$release = Invoke-RestMethod "https://api.github.com/repos/$repo/releases/latest" -Headers @{ "User-Agent" = "frenchpace-installer" }
$zip = $release.assets | Where-Object { $_.name -like "FrenchPace-Portable-*.zip" } | Select-Object -First 1
$sums = $release.assets | Where-Object { $_.name -eq "SHA256SUMS.txt" } | Select-Object -First 1
if (-not $zip -or -not $sums) { throw "The latest release has no Windows package yet." }

if ($portable) {
  # Say where everything goes and how much room it takes, then ask before changing anything.
  $drive = [IO.Path]::GetPathRoot($target)
  $free = (New-Object IO.DriveInfo $drive).AvailableFreeSpace
  $download = $zip.size
  $unpacked = [long]($download * 2.2)   # the app unpacked is about 2.2 times its zip
  $needed = $download + $unpacked
  $gb = { param($bytes) "{0:N1} GB" -f ($bytes / 1GB) }
  Write-Host ""
  Write-Host "FrenchPace $($release.tag_name)" -ForegroundColor Cyan
  Write-Host "  Folder:        $target"
  Write-Host "  Your data:     $dataFolder"
  Write-Host "  Download:      $(& $gb $download)"
  Write-Host "  Space needed:  about $(& $gb $needed) while installing, about $(& $gb $unpacked) after"
  Write-Host "  Free on $($drive): $(& $gb $free)"
  Write-Host ""
  Write-Host "  Everything stays in this one folder: the program, your data and the download while it"
  Write-Host "  unpacks. No Start menu entry, nothing in AppData, nothing in the registry, no other disk."
  Write-Host "  To remove FrenchPace, delete the folder."
  Write-Host ""
  if ($free -lt $needed) { throw "Not enough free space on $drive. Nothing was installed." }
  $answer = Read-Host "Install here? (Y/N)"
  if ($answer -notmatch "^(y|yes|o|oui)$") { Write-Host "Nothing was installed."; return }
}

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
  if ($portable) {
    # The exact unpacked size, read from the zip, against what is free now.
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::OpenRead($zipFile)
    try { $exact = ($archive.Entries | Measure-Object Length -Sum).Sum } finally { $archive.Dispose() }
    $freeNow = (New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($target))).AvailableFreeSpace
    if ($freeNow -lt $exact) { throw ("Not enough free space: {0:N1} GB needed, {1:N1} GB free. Nothing was installed." -f ($exact / 1GB), ($freeNow / 1GB)) }
  }

  Expand-Archive $zipFile -DestinationPath (Join-Path $work "unzipped")
  $source = Join-Path $work "unzipped\FrenchPace"
  # An installed copy keeps its data in %LOCALAPPDATA%\FrenchPace; one in a chosen folder keeps it
  # in that folder's "data" (portable.flag says so).
  if (-not $portable) {
    Remove-Item (Join-Path $source "portable.flag"), (Join-Path $source "Start FrenchPace.cmd") -ErrorAction SilentlyContinue
  }

  # Close a running copy, then replace the program (never the data).
  Get-CimInstance Win32_Process |
    Where-Object { $_.Name -in "node.exe", "powershell.exe", "python.exe" -and $_.ProcessId -ne $PID -and $_.CommandLine -like "*$target*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  if (Test-Path $target) {
    foreach ($part in ".next", "node_modules", "scripts", "prisma", "public", "runtime", "starter") {
      Remove-Item -Recurse -Force (Join-Path $target $part) -ErrorAction SilentlyContinue
    }
  }
  New-Item -ItemType Directory -Force -Path $target | Out-Null
  if ($portable) {
    # Same drive: moved, not copied, so it never needs twice the room. "data" is never touched.
    foreach ($item in Get-ChildItem -Force $source) {
      if ($item.Name -eq "data") { continue }
      $there = Join-Path $target $item.Name
      if (Test-Path -LiteralPath $there) { Remove-Item -Recurse -Force -LiteralPath $there }
      Move-Item -LiteralPath $item.FullName -Destination $there
    }
  } else {
    Copy-Item -Recurse -Force (Join-Path $source "*") $target
  }

  $shell = New-Object -ComObject WScript.Shell
  # In a chosen folder the shortcut stays in that folder too.
  $menu = if ($portable) { Join-Path $target "FrenchPace.lnk" } else { Join-Path ([Environment]::GetFolderPath("Programs")) "FrenchPace.lnk" }
  $link = $shell.CreateShortcut($menu)
  $link.TargetPath = Join-Path $env:WINDIR "System32\wscript.exe"
  $link.Arguments = "`"$target\FrenchPace.vbs`""
  $link.WorkingDirectory = $target
  $link.IconLocation = "$target\FrenchPace.ico"
  $link.Save()

  Write-Host "FrenchPace $($release.tag_name) is installed in $target" -ForegroundColor Green
  Write-Host "Your data is kept in $dataFolder" -ForegroundColor Green
  Write-Host $(if ($portable) { "Open it with FrenchPace.lnk in that folder. Starting it now..." } else { "It is in your Start menu. Starting it now..." }) -ForegroundColor Green
  Start-Process (Join-Path $env:WINDIR "System32\wscript.exe") "`"$target\FrenchPace.vbs`""
} finally {
  Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
}
