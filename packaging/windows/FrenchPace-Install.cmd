@echo off
:: SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
:: FrenchPace install and update, in the folder where this file is.
:: Double-click it: FrenchPace goes in a "FrenchPace" folder right beside this file, and your data
:: stays inside it, in FrenchPace\data. Double-click it again to update; your data is kept.
:: It downloads the latest release from github.com/urbanvcode/french-pace and checks its checksum.
setlocal
set "TARGET=%~dp0FrenchPace"
echo FrenchPace will be installed in: %TARGET%
echo Your data will be kept in:      %TARGET%\data
echo.
powershell -NoProfile -ExecutionPolicy Bypass -Command "& ([scriptblock]::Create((Invoke-RestMethod https://raw.githubusercontent.com/urbanvcode/french-pace/main/install.ps1))) -Dir $env:TARGET"
if errorlevel 1 (echo. & echo Something went wrong: nothing in your data folder was changed.)
echo.
pause
