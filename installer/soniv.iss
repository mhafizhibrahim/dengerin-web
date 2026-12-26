; Inno Setup script for soniv (Windows).
; Build: cargo build --release, then
;   iscc installer\soniv.iss
; Output: installer\Output\soniv-setup-<version>.exe
; ARM64: cargo build --release --target aarch64-pc-windows-msvc, then
;   iscc /DArm64 installer\soniv.iss  ->  soniv-setup-<version>-arm64.exe

#define AppName "soniv"
; A nightly build passes its own: iscc /DAppVersion=0.2.34-nightly.20261110
#ifndef AppVersion
  #define AppVersion "0.1.2"
#endif
#define AppExe "soniv.exe"
#ifdef Arm64
  #define Arch "arm64"
  #define Suffix "-arm64"
  #define BinDir "..\target\aarch64-pc-windows-msvc\release"
#else
  #define Arch "x64compatible"
  #define Suffix ""
  #define BinDir "..\target\release"
#endif

[Setup]
AppId={{6E0B7C4A-2D1F-4C8E-9B3A-7F5D1E2A9C40}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher=huezastudios
AppPublisherURL=https://soniv.my.id
AppSupportURL=https://github.com/mhafizhibrahim/dengerin-web/issues
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
; Always use the soniv program group, never a previous one.
UsePreviousGroup=no
; Per-user install by default (no UAC prompt); the user can pick all-users instead.
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed={#Arch}
ArchitecturesInstallIn64BitMode={#Arch}
MinVersion=10.0
OutputBaseFilename=soniv-setup-{#AppVersion}{#Suffix}
Compression=lzma2/ultra
SolidCompression=yes
WizardStyle=modern
SetupIconFile=..\assets\icon\icon.ico
UninstallDisplayIcon={app}\{#AppExe}
CloseApplications=yes

; Set only for signed release builds (Inno Setup's VersionInfoVersion needs numbers,
; so nightly versions such as 0.2.34-nightly.20261110 leave these unset).
#ifdef SigningVersion
VersionInfoCompany=huezastudios
VersionInfoDescription=soniv installer
VersionInfoProductName=soniv
VersionInfoProductVersion={#SigningVersion}
VersionInfoVersion={#SigningVersion}
#endif

#ifdef Arm64
[Messages]
; Setup shows this when the processor isn't allowed, and on ARM64 that only happens on an
; Intel or AMD PC, where the default "doesn't support this version of Windows" misleads (#117).
WindowsVersionNotSupported=This is the soniv installer for Windows on ARM PCs, and this PC has an Intel or AMD processor.%n%nDownload soniv-setup-{#AppVersion}.exe instead, the one without -arm64 in its name.
#endif

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
Source: "{#BinDir}\{#AppExe}"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\README.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\PRIVACY.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\LICENSE"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\NOTICE"; DestDir: "{app}"; Flags: ignoreversion
; Settings › App icon's icons, where every user can read them, for the shortcuts below.
Source: "..\assets\icon\variants\*.ico"; DestDir: "{app}\icons"; Flags: ignoreversion

[Icons]
; With the app icon picked in Settings, so an update doesn't put the classic one back.
Name: "{group}\{#AppName}"; Filename: "{app}\{#AppExe}"; IconFilename: "{code:ShortcutIcon}"
Name: "{group}\Uninstall {#AppName}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExe}"; IconFilename: "{code:ShortcutIcon}"; Tasks: desktopicon

[Registry]
; soniv:// links (jam invites, themes).
; HKA is HKCU for per-user installs, HKLM for all-users. The installed app also re-registers itself under HKCU on launch
; (an all-users uninstall removes those in CurUninstallStepChanged).
Root: HKA; Subkey: "Software\Classes\soniv"; ValueType: string; ValueName: ""; ValueData: "URL:soniv Protocol"; Flags: uninsdeletekey
Root: HKA; Subkey: "Software\Classes\soniv"; ValueType: string; ValueName: "URL Protocol"; ValueData: ""
Root: HKA; Subkey: "Software\Classes\soniv\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: """{app}\{#AppExe}"",0"
Root: HKA; Subkey: "Software\Classes\soniv\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\{#AppExe}"" ""%1"""
; Settings › General › Open when you sign in writes this value; it goes with the app.
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: none; ValueName: "soniv"; Flags: uninsdeletevalue dontcreatekey

[UninstallDelete]
; Installers downloaded by the in-app updater.
Type: filesandordirs; Name: "{userappdata}\soniv\data\updates"
; The app's own Start menu shortcut on an all-users install, for a custom app icon.
Type: files; Name: "{userprograms}\{#AppName}\{#AppName}.lnk"
Type: dirifempty; Name: "{userprograms}\{#AppName}"

[Run]
Filename: "{app}\{#AppExe}"; Description: "{cm:LaunchProgram,{#AppName}}"; Flags: nowait postinstall skipifsilent

[Code]
const
  // Settings › App icon's icons but Classic, as named in appicon.rs (a test checks).
  IconVariants = ',official,smilering,gear,wave,vinyl,lyrics,duet,kawarp,fluent,';

var
  PrivacyPage: TWizardPage;
  PrivacyLimit: TNewCheckBox;

// SignPath's conditions require the privacy policy to be shown during installation
// and an option to disable the automatic features that talk to online services.
procedure InitializeWizard();
var
  Policy: TNewMemo;
begin
  PrivacyPage := CreateCustomPage(wpLicense, 'Privacy and online features',
    'soniv connects to online services for music, lyrics and updates. Review the summary and choose whether to limit automatic online features.');
  Policy := TNewMemo.Create(PrivacyPage);
  Policy.Parent := PrivacyPage.Surface;
  Policy.SetBounds(0, 0, PrivacyPage.SurfaceWidth, PrivacyPage.SurfaceHeight - 60);
  Policy.ReadOnly := True;
  Policy.ScrollBars := ssVertical;
  Policy.Text :=
    'soniv has no accounts of its own and collects nothing about you.' + #13#10 + #13#10 +
    'For the features you use, it contacts YouTube Music and Google (browsing, playback, sign-in), lyric services (Better Lyrics, Unison, LRCLib, Google Translate), SponsorBlock and GitHub (updates), plus optional services you connect yourself such as Last.fm, ListenBrainz, Spotify, Discord and AirPlay speakers.' + #13#10 + #13#10 +
    'The full policy is in PRIVACY.md in the install folder and online at https://github.com/mhafizhibrahim/dengerin-web/blob/main/PRIVACY.md. soniv sends no analytics, telemetry or crash reports.' + #13#10 + #13#10 +
    'Checking "Limit automatic online features" turns off automatic update checks, theme marketplace checks, online lyrics lookups and SponsorBlock. Playing or searching for music still contacts YouTube Music when you ask for it. To allow those features later, delete privacy-opt-out.txt in the soniv data folder.';

  PrivacyLimit := TNewCheckBox.Create(PrivacyPage);
  PrivacyLimit.Parent := PrivacyPage.Surface;
  PrivacyLimit.SetBounds(0, PrivacyPage.SurfaceHeight - 48, PrivacyPage.SurfaceWidth, 40);
  PrivacyLimit.Caption := 'Limit automatic online features';
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  Dir, Marker: String;
begin
  if (CurStep <> ssPostInstall) or (PrivacyLimit = nil) or not PrivacyLimit.Checked then
    Exit;
  Dir := ExpandConstant('{userappdata}\soniv\data');
  if not ForceDirectories(Dir) then
    Exit;
  Marker := Dir + '\privacy-opt-out.txt';
  if not SaveStringToFile(Marker, 'limit-automatic-online-features' + #13#10, False) then
    Log('Could not write privacy opt-out marker: ' + Marker);
end;

// The icon for the app's shortcuts: the one picked in Settings › App icon (the app saves its
// name in its data folder) when it's one of IconVariants and in {app}\icons, else the exe's
// own, the classic one. The app points its shortcuts at the same file (appicon.rs).
function ShortcutIcon(Param: String): String;
var
  Saved: AnsiString;
  Id, Ico: String;
begin
  Result := ExpandConstant('{app}\{#AppExe}');
  if not LoadStringFromFile(ExpandConstant('{userappdata}\soniv\data\app_icon'), Saved) then
    Exit;
  Id := Trim(String(Saved));
  // Only a name from the list: never a path, nor an icon an older version left behind.
  if (Id = '') or (Pos(',', Id) > 0) or (Pos(',' + Id + ',', IconVariants) = 0) then
    Exit;
  Ico := ExpandConstant('{app}\icons\') + Id + '.ico';
  if FileExists(Ico) then
    Result := Ico;
end;

// Removes the link scheme the app registered for this user at launch, if it still opens this
// install's exe: a per-user install beside this one has the same key.
procedure RemoveUserScheme(Scheme: String);
var
  Key, Command: String;
begin
  Key := 'Software\Classes\' + Scheme;
  if RegQueryStringValue(HKCU, Key + '\shell\open\command', '', Command)
    and (CompareText(Command, ExpandConstant('"{app}\{#AppExe}" "%1"')) = 0) then
    RegDeleteKeyIncludingSubkeys(HKCU, Key);
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  // A per-user install's own keys are those in [Registry], which go with it.
  if (CurUninstallStep <> usPostUninstall) or not IsAdminInstallMode then
    Exit;
  RemoveUserScheme('soniv');
end;
