@echo off
title Stop FrenchPrep
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\stop-frenchprep.ps1"
pause
