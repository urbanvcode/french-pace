@echo off
title FrenchPace
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-frenchpace.ps1"
if errorlevel 1 pause
