@echo off
title Stop FrenchPace
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\stop-frenchpace.ps1"
pause
