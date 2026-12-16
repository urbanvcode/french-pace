; SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
; FrenchPrep Windows installer (Inno Setup 6). Built by .github/workflows/release.yml:
;   iscc /DAppVersion=2.0.10 /DSourceDir=..\..\dist\FrenchPrep /DOutputDir=..\..\dist packaging\windows\frenchprep.iss
; Installs for the current user only (no administrator rights). The learner's data lives in
; %LOCALAPPDATA%\FrenchPrep, outside the program folder: an update or an uninstall never touches it.

#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif
#ifndef SourceDir
  #define SourceDir "..\..\dist\FrenchPrep"
#endif
#ifndef OutputDir
  #define OutputDir "..\..\dist"
#endif

[Setup]
; Never change AppId: it is how a new version finds and upgrades the old one.
AppId={{6E4B8F2A-3C1D-4A7E-9B5F-2D8C0E1A4F63}
AppName=FrenchPrep
AppVersion={#AppVersion}
AppVerName=FrenchPrep {#AppVersion}
AppPublisher=urbanvcode
AppPublisherURL=https://github.com/urbanvcode/french-prep-backup
AppSupportURL=https://github.com/urbanvcode/french-prep-backup/issues
AppUpdatesURL=https://github.com/urbanvcode/french-prep-backup/releases
DefaultDirName={localappdata}\Programs\FrenchPrep
DefaultGroupName=FrenchPrep
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
OutputDir={#OutputDir}
OutputBaseFilename=FrenchPrep-Setup-{#AppVersion}
SetupIconFile={#SourceDir}\FrenchPrep.ico
UninstallDisplayIcon={app}\FrenchPrep.ico
UninstallDisplayName=FrenchPrep
LicenseFile={#SourceDir}\LICENSE
InfoBeforeFile=before-install.txt
WizardStyle=modern
Compression=lzma2/max
SolidCompression=yes
; A running copy is closed before files are replaced.
CloseApplications=yes

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "fr"; MessagesFile: "compiler:Languages\French.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[InstallDelete]
; A new version replaces the program's own files completely, so nothing old is left behind.
Type: filesandordirs; Name: "{app}\.next"
Type: filesandordirs; Name: "{app}\node_modules"
Type: filesandordirs; Name: "{app}\scripts"
Type: filesandordirs; Name: "{app}\prisma"

[Icons]
Name: "{group}\FrenchPrep"; Filename: "{sys}\wscript.exe"; Parameters: """{app}\FrenchPrep.vbs"""; WorkingDir: "{app}"; IconFilename: "{app}\FrenchPrep.ico"
Name: "{group}\FrenchPrep data folder"; Filename: "{localappdata}\FrenchPrep"
Name: "{group}\{cm:UninstallProgram,FrenchPrep}"; Filename: "{uninstallexe}"
Name: "{userdesktop}\FrenchPrep"; Filename: "{sys}\wscript.exe"; Parameters: """{app}\FrenchPrep.vbs"""; WorkingDir: "{app}"; IconFilename: "{app}\FrenchPrep.ico"; Tasks: desktopicon

[Dirs]
Name: "{localappdata}\FrenchPrep"; Flags: uninsneveruninstall

[Run]
Filename: "{sys}\wscript.exe"; Parameters: """{app}\FrenchPrep.vbs"""; Description: "{cm:LaunchProgram,FrenchPrep}"; Flags: nowait postinstall skipifsilent

[UninstallRun]
; Stop a running copy before its files are removed. Data in %LOCALAPPDATA%\FrenchPrep stays.
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -Command ""Get-CimInstance Win32_Process | Where-Object {{ $_.Name -in 'node.exe','powershell.exe','python.exe' -and $_.ProcessId -ne $PID -and $_.CommandLine -like '*{app}*' }} | ForEach-Object {{ Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }}"""; Flags: runhidden; RunOnceId: "StopFrenchPrep"

[Messages]
en.FinishedLabel=FrenchPrep is installed. Your data is kept in %LOCALAPPDATA%\FrenchPrep, and stays there if you update or uninstall.
fr.FinishedLabel=FrenchPrep est installé. Vos données sont gardées dans %LOCALAPPDATA%\FrenchPrep, et y restent en cas de mise à jour ou de désinstallation.
