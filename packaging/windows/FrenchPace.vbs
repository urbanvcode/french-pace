' SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
' Starts FrenchPace with no console window. The Start menu and desktop shortcuts point here.
Set fso = CreateObject("Scripting.FileSystemObject")
here = fso.GetParentFolderName(WScript.ScriptFullName)
CreateObject("WScript.Shell").Run "powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & here & "\FrenchPace.ps1""", 0, False
