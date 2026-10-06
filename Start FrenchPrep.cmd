@echo off
title FrenchPrep
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-frenchprep.ps1"
if errorlevel 1 pause
