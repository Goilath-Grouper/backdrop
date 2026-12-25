; Backdrop setup. Installs for the current Windows user, so it never asks for an administrator.
; Switches: /S silent, /D=folder (must be last), /UPDATE replace the installed copy, /REOPEN or /HIDDEN start it afterwards
Unicode true
!include MUI2.nsh
!include FileFunc.nsh
!include LogicLib.nsh
!define APP "Backdrop"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Backdrop"
!define MARK "backdrop.installed" ; only a folder holding this file is ever moved or deleted
Name "${APP}"
OutFile "Backdrop-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Backdrop"
InstallDirRegKey HKCU "${KEY}" "InstallLocation"
RequestExecutionLevel user
SetCompressor /SOLID lzma
VIProductVersion "${VERSION}.0"
VIAddVersionKey ProductName "${APP}"
VIAddVersionKey ProductVersion "${VERSION}"
VIAddVersionKey FileVersion "${VERSION}"
VIAddVersionKey FileDescription "Backdrop setup"
VIAddVersionKey LegalCopyright "Backdrop"

Var Update
Var Open
Var Old

!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEFINISHPAGE_BITMAP "installer-side.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "installer-side.bmp"
!define MUI_WELCOMEPAGE_TITLE "Install Backdrop ${VERSION}"
!define MUI_WELCOMEPAGE_TEXT "Backdrop plays YouTube videos and your own video files as your desktop wallpaper.$\r$\n$\r$\nYou'll choose where it goes and which shortcuts you want. If Backdrop is already on this PC it will be updated, and your saved wallpapers and settings are kept.$\r$\n$\r$\nClick Next to continue."
!insertmacro MUI_PAGE_WELCOME
!define MUI_DIRECTORYPAGE_TEXT_TOP "Choose the folder for Backdrop. To use another folder or drive, click Browse. Backdrop always gets a folder of its own there."
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE CheckFolder
!insertmacro MUI_PAGE_DIRECTORY
!define MUI_COMPONENTSPAGE_SMALLDESC
!define MUI_COMPONENTSPAGE_TEXT_TOP "Choose the extras you want."
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "Backdrop is ready"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Backdrop.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open Backdrop now"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

!macro Flag name var value
  ClearErrors
  ${GetOptions} $0 "${name}" $1
  ${IfNot} ${Errors}
    StrCpy ${var} "${value}"
  ${EndIf}
!macroend
!macro CloseApp
  ; Not /T: that would also stop this installer when Backdrop itself started it for an update
  nsExec::Exec 'taskkill /F /IM Backdrop.exe'
  Pop $0
  Sleep 1200
!macroend

; Is $R0 a copy of Backdrop? (Version 2.0 had no marker, so look for its own files.) Answer in $R1.
Function IsOurs
  StrCpy $R1 0
  ${If} ${FileExists} "$R0\${MARK}"
    StrCpy $R1 1
  ${ElseIf} ${FileExists} "$R0\resources\app\src\wallpaper.html"
  ${AndIf} ${FileExists} "$R0\Uninstall.exe"
    StrCpy $R1 1
  ${EndIf}
FunctionEnd
; Backdrop only goes into a folder that is new, empty or already its own. Otherwise use a Backdrop folder inside it.
Function OwnFolder
  StrCpy $R0 $INSTDIR
  Call IsOurs
  ${If} $R1 == 0
  ${AndIf} ${FileExists} "$INSTDIR\*.*"
    ${DirState} "$INSTDIR" $R2
    ${If} $R2 == 1
      StrCpy $INSTDIR "$INSTDIR\Backdrop"
    ${EndIf}
  ${EndIf}
FunctionEnd
Function CheckFolder
  Call OwnFolder
  StrCpy $R0 $INSTDIR
  Call IsOurs
  ${DirState} "$INSTDIR" $R2
  ${If} $R1 == 0
  ${AndIf} $R2 == 1
    MessageBox MB_OK|MB_ICONEXCLAMATION "This folder already has other files in it:$\r$\n$INSTDIR$\r$\n$\r$\nPlease choose a different one."
    Abort
  ${EndIf}
  ; Can we write here without an administrator?
  ClearErrors
  CreateDirectory "$INSTDIR"
  FileOpen $R3 "$INSTDIR\write-test.tmp" w
  ${If} ${Errors}
    MessageBox MB_OK|MB_ICONEXCLAMATION "Windows doesn't let Backdrop put files in:$\r$\n$INSTDIR$\r$\n$\r$\nPlease choose a folder of your own, for example on another drive. Folders like Program Files need an administrator and would stop automatic updates."
    Abort
  ${EndIf}
  FileClose $R3
  Delete "$INSTDIR\write-test.tmp"
  RMDir "$INSTDIR" ; only goes if it's still empty
FunctionEnd

Function Reopen
  SetOutPath "$TEMP"
  ${If} $Open == "window"
    Exec '"$INSTDIR\Backdrop.exe"'
  ${ElseIf} $Open == "hidden"
    Exec '"$INSTDIR\Backdrop.exe" --hidden'
  ${EndIf}
FunctionEnd

Section "Backdrop (needed)" SecApp
  SectionIn RO
  ${If} $Update == 1
    Sleep 2500 ; give Backdrop a moment to close by itself
  ${Else}
    Call OwnFolder
  ${EndIf}
  StrCpy $R0 $INSTDIR
  Call IsOurs
  ${DirState} "$INSTDIR" $R2
  ${If} $R1 == 0
  ${AndIf} $R2 == 1
    SetErrorLevel 4
    Abort "That folder has other files in it."
  ${EndIf}
  !insertmacro CloseApp
  ; Move the old version aside first. If that fails nothing has been touched, and the old version keeps working.
  StrCpy $R0 "$INSTDIR.old"
  Call IsOurs
  ${If} $R1 == 1
    RMDir /r "$INSTDIR.old"
  ${EndIf}
  StrCpy $R0 $INSTDIR
  Call IsOurs
  StrCpy $2 0
  ${If} $R1 == 1
    ${Do}
      ClearErrors
      Rename "$INSTDIR" "$INSTDIR.old"
      ${IfNot} ${Errors}
        ${ExitDo}
      ${EndIf}
      IntOp $2 $2 + 1
      ${If} $2 > 25
        SetErrorLevel 2
        Call Reopen
        Abort "Backdrop's files are in use. Close Backdrop and try again."
      ${EndIf}
      Sleep 800
    ${Loop}
  ${EndIf}
  ClearErrors
  SetOutPath "$INSTDIR"
  FileOpen $3 "$INSTDIR\${MARK}" w
  FileWrite $3 "${VERSION}"
  FileClose $3
  File /r "dist\Backdrop-win32-x64\*.*"
  ${If} ${Errors}
    SetOutPath "$TEMP"
    RMDir /r "$INSTDIR"
    Rename "$INSTDIR.old" "$INSTDIR"
    SetErrorLevel 3
    Call Reopen
    Abort "Not enough space, or the files couldn't be written."
  ${EndIf}
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  StrCpy $R0 "$INSTDIR.old"
  Call IsOurs
  ${If} $R1 == 1
    RMDir /r "$INSTDIR.old"
  ${EndIf}
  ; Moved to a new folder? Clear the copy in the old one.
  ${If} $Old != ""
  ${AndIf} $Old != $INSTDIR
    StrCpy $R0 $Old
    Call IsOurs
    ${If} $R1 == 1
      RMDir /r "$Old"
    ${EndIf}
  ${EndIf}
  ${If} $Update != 1
    Delete "$SMPROGRAMS\Backdrop.lnk" ; made again below if still wanted
    Delete "$DESKTOP\Backdrop.lnk"
  ${EndIf}
  WriteRegStr HKCU "${KEY}" "DisplayName" "${APP}"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "Publisher" "${APP}"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\Backdrop.exe"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  WriteRegDWORD HKCU "${KEY}" "EstimatedSize" ${SIZEKB}
SectionEnd
; An update leaves shortcuts alone, so it can't bring back one you deleted.
Section "Start menu shortcut" SecMenu
  ${If} $Update != 1
    CreateShortcut "$SMPROGRAMS\Backdrop.lnk" "$INSTDIR\Backdrop.exe"
  ${EndIf}
SectionEnd
Section "Desktop shortcut" SecDesk
  ${If} $Update != 1
    CreateShortcut "$DESKTOP\Backdrop.lnk" "$INSTDIR\Backdrop.exe"
  ${EndIf}
SectionEnd
Section /o "Start with Windows" SecStart
  ${If} $Update != 1 ; the app reads this once and then keeps its own setting
    FileOpen $3 "$INSTDIR\start-with-windows" w
    FileClose $3
  ${EndIf}
SectionEnd
Section "-finish"
  ${If} $Update == 1
    Call Reopen
  ${EndIf}
SectionEnd

LangString D1 ${LANG_ENGLISH} "The app itself."
LangString D2 ${LANG_ENGLISH} "Find Backdrop in the Start menu."
LangString D3 ${LANG_ENGLISH} "Put a Backdrop icon on your desktop."
LangString D4 ${LANG_ENGLISH} "Your wallpaper comes back by itself when you turn on your PC. You can change this later in Settings."
!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecApp} $(D1)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecMenu} $(D2)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesk} $(D3)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecStart} $(D4)
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Function .onInit
  StrCpy $Update 0
  StrCpy $Open ""
  ReadRegStr $Old HKCU "${KEY}" "InstallLocation"
  ${GetParameters} $0
  !insertmacro Flag "/UPDATE" $Update 1
  !insertmacro Flag "/REOPEN" $Open "window"
  !insertmacro Flag "/HIDDEN" $Open "hidden"
  ${If} $Update == 1
  ${AndIf} $Old != ""
    StrCpy $INSTDIR $Old
  ${EndIf}
  ; Installing over an existing copy: start with the shortcuts it has now
  ${If} $Old != ""
  ${AndIf} ${FileExists} "$Old\Backdrop.exe"
    ${IfNot} ${FileExists} "$DESKTOP\Backdrop.lnk"
      !insertmacro UnselectSection ${SecDesk}
    ${EndIf}
  ${EndIf}
FunctionEnd

Section "Uninstall"
  !insertmacro CloseApp
  Delete "$SMPROGRAMS\Backdrop.lnk"
  Delete "$DESKTOP\Backdrop.lnk"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "app.backdrop.wallpaper"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.Backdrop"
  DeleteRegKey HKCU "${KEY}"
  SetOutPath "$TEMP"
  ${If} ${FileExists} "$INSTDIR\${MARK}"
    RMDir /r "$INSTDIR"
  ${EndIf}
  RMDir /r "$APPDATA\Backdrop\updates"
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Also delete your saved wallpaper list, settings and YouTube sign-in?$\r$\n$\r$\nYour own video files are never deleted." /SD IDNO IDNO keep
  RMDir /r "$APPDATA\Backdrop"
  keep:
SectionEnd
