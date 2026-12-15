; Blumi — Windows installer extras.
; Electron writes the "Start with Windows" entry under HKCU Run when the app
; launches (named after the app's AppUserModelId, com.blumi.desktop, or
; electron.app.Blumi on older builds). The uninstaller removes the install
; folder, shortcuts and app data on its own; this macro removes the startup
; entry, app notification settings and the cached installer too, so nothing
; is left behind.

!macro customUnInstall
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "com.blumi.desktop"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.Blumi"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Blumi"

  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "com.blumi.desktop"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "electron.app.Blumi"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "Blumi"

  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Notifications\Settings\com.blumi.desktop"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Notifications\Settings\electron.app.Blumi"

  ; App data and the installer copy kept for updates.
  RMDir /r "$APPDATA\blumi-desktop"
  RMDir /r "$APPDATA\Blumi"
  RMDir /r "$LOCALAPPDATA\blumi-desktop-updater"
!macroend
