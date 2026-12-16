; SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
; FrenchPace Windows installer (Inno Setup 6). Built by .github/workflows/release.yml:
;   iscc /DAppVersion=2.0.10 /DSourceDir=..\..\dist\FrenchPace /DOutputDir=..\..\dist packaging\windows\frenchpace.iss
; Installs for the current user only (no administrator rights). The learner's data lives in
; %LOCALAPPDATA%\FrenchPace, outside the program folder: an update or an uninstall never touches it.

#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif
#ifndef SourceDir
  #define SourceDir "..\..\dist\FrenchPace"
#endif
#ifndef OutputDir
  #define OutputDir "..\..\dist"
#endif

[Setup]
; Never change AppId: it is how a new version finds and upgrades the old one.
AppId={{6E4B8F2A-3C1D-4A7E-9B5F-2D8C0E1A4F63}
AppName=FrenchPace
AppVersion={#AppVersion}
AppVerName=FrenchPace {#AppVersion}
AppPublisher=urbanvcode
AppPublisherURL=https://github.com/urbanvcode/french-pace
AppSupportURL=https://github.com/urbanvcode/french-pace/issues
AppUpdatesURL=https://github.com/urbanvcode/french-pace/releases
DefaultDirName={localappdata}\Programs\FrenchPace
DefaultGroupName=FrenchPace
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
OutputDir={#OutputDir}
OutputBaseFilename=FrenchPace-Setup-{#AppVersion}
SetupIconFile={#SourceDir}\FrenchPace.ico
UninstallDisplayIcon={app}\FrenchPace.ico
UninstallDisplayName=FrenchPace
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
Name: "{group}\FrenchPace"; Filename: "{sys}\wscript.exe"; Parameters: """{app}\FrenchPace.vbs"""; WorkingDir: "{app}"; IconFilename: "{app}\FrenchPace.ico"
Name: "{group}\FrenchPace data folder"; Filename: "{localappdata}\FrenchPace"
Name: "{group}\{cm:UninstallProgram,FrenchPace}"; Filename: "{uninstallexe}"
Name: "{userdesktop}\FrenchPace"; Filename: "{sys}\wscript.exe"; Parameters: """{app}\FrenchPace.vbs"""; WorkingDir: "{app}"; IconFilename: "{app}\FrenchPace.ico"; Tasks: desktopicon

[Dirs]
Name: "{localappdata}\FrenchPace"; Flags: uninsneveruninstall

[Run]
Filename: "{sys}\wscript.exe"; Parameters: """{app}\FrenchPace.vbs"""; Description: "{cm:LaunchProgram,FrenchPace}"; Flags: nowait postinstall skipifsilent

[UninstallRun]
; Stop a running copy before its files are removed. Data in %LOCALAPPDATA%\FrenchPace stays.
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -Command ""Get-CimInstance Win32_Process | Where-Object {{ $_.Name -in 'node.exe','powershell.exe','python.exe' -and $_.ProcessId -ne $PID -and $_.CommandLine -like '*{app}*' }} | ForEach-Object {{ Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }}"""; Flags: runhidden; RunOnceId: "StopFrenchPace"

[Messages]
en.FinishedLabel=FrenchPace is installed. Your data is kept in %LOCALAPPDATA%\FrenchPace, and stays there if you update or uninstall.
fr.FinishedLabel=FrenchPace est installé. Vos données sont gardées dans %LOCALAPPDATA%\FrenchPace, et y restent en cas de mise à jour ou de désinstallation.
