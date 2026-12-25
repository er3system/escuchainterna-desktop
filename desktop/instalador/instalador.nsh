; Aspecto y textos del instalador. Los colores son los de la paleta «Bosque» en Día.
; Los textos propios se declaran después de los idiomas (customHeader); NSIS los resuelve al mostrar cada página.
!define MUI_BGCOLOR "FFFFFF"
!define MUI_TEXTCOLOR "1B2A3D"

!ifndef BUILD_UNINSTALLER
  !define MUI_FINISHPAGE_TITLE "$(eiFinishTitle)"
  !define MUI_FINISHPAGE_TEXT "$(eiFinishText)"
  !define MUI_FINISHPAGE_RUN_TEXT "$(eiFinishRun)"
!endif

!macro customWelcomePage
  !insertmacro skipPageIfUpdated
  !define MUI_WELCOMEPAGE_TITLE "$(eiWelcomeTitle)"
  !define MUI_WELCOMEPAGE_TEXT "$(eiWelcomeText)"
  !insertmacro MUI_PAGE_WELCOME
!macroend

!macro customUnWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "$(eiRemoveTitle)"
  !define MUI_WELCOMEPAGE_TEXT "$(eiRemoveText)"
  !insertmacro MUI_UNPAGE_WELCOME
!macroend

!macro customHeader
  !ifndef BUILD_UNINSTALLER
    LangString eiWelcomeTitle ${LANG_SPANISHINTERNATIONAL} "Te damos la bienvenida"
    LangString eiWelcomeTitle ${LANG_ENGLISH} "Welcome"
    LangString eiWelcomeText ${LANG_SPANISHINTERNATIONAL} "Vamos a instalar Escucha Interna en esta PC. Toma un par de minutos.$\r$\n$\r$\nTu consulta se guarda aquí, en tu equipo. Si ya usabas el programa, tus cuentas, pacientes y archivos se quedan como están.$\r$\n$\r$\nPulsa Siguiente para empezar."
    LangString eiWelcomeText ${LANG_ENGLISH} "We are going to install Escucha Interna on this PC. It takes a couple of minutes.$\r$\n$\r$\nYour practice is stored here, on your computer. If you already use the program, your accounts, patients and files stay as they are.$\r$\n$\r$\nPress Next to begin."
    LangString eiFinishTitle ${LANG_SPANISHINTERNATIONAL} "Ya está todo listo"
    LangString eiFinishTitle ${LANG_ENGLISH} "All set"
    LangString eiFinishText ${LANG_SPANISHINTERNATIONAL} "Escucha Interna ya está en tu PC. Lo encontrarás en el escritorio y en el menú Inicio."
    LangString eiFinishText ${LANG_ENGLISH} "Escucha Interna is installed. You will find it on the desktop and in the Start menu."
    LangString eiFinishRun ${LANG_SPANISHINTERNATIONAL} "Abrir Escucha Interna"
    LangString eiFinishRun ${LANG_ENGLISH} "Open Escucha Interna"
  !else
    LangString eiRemoveTitle ${LANG_SPANISHINTERNATIONAL} "Quitar Escucha Interna"
    LangString eiRemoveTitle ${LANG_ENGLISH} "Remove Escucha Interna"
    LangString eiRemoveText ${LANG_SPANISHINTERNATIONAL} "Se quitará el programa de esta PC.$\r$\n$\r$\nTu consulta no se borra: las cuentas, los pacientes y los archivos se quedan en su carpeta, por si vuelves a instalarlo.$\r$\n$\r$\nCierra el programa antes de continuar."
    LangString eiRemoveText ${LANG_ENGLISH} "The program will be removed from this PC.$\r$\n$\r$\nYour practice is not deleted: accounts, patients and files stay in their folder in case you install it again.$\r$\n$\r$\nClose the program before you continue."
  !endif
!macroend
