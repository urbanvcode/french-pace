@echo off
title Connect FrenchPace to Codex MCP
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\connect-codex-mcp.ps1"
pause
