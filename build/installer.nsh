; Ajustes extra del instalador NSIS (electron-builder lo incluye solo desde build/installer.nsh).

; Siempre se instala solo para el usuario actual: sin permisos de administrador y sin la
; pantalla de "¿Para quién se instalará?". Los datos de la app viven en %APPDATA% de cada usuario.
!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend
