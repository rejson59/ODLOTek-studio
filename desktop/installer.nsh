; Instalator ODLOTek Studio — aktualizacja „w miejscu”.
;
; Nowy Setup.exe ma zastąpić starą wersję bez pytań i bez błędów o zajętych
; plikach. Dlatego na samym początku zamykamy działającą aplikację
; (taskkill jest częścią NSIS przez plugin nsExec; gdy aplikacja nie działa,
; polecenie po prostu nic nie robi).
;
; Dane użytkownika leżą w %APPDATA%\ODLOTek Studio i zostają — `deleteAppDataOnUninstall: false`.

!macro customInit
  nsExec::Exec 'taskkill /IM "ODLOTek Studio.exe" /F'
  Sleep 900
!macroend
