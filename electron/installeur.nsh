; installeur.nsh — Textes de l'installeur de L'Orgue (NSIS, inclus par electron-builder).
; Les images (installeur-lateral.bmp, installeur-en-tete.bmp) sont déclarées dans
; package.json → build.nsis. Fichier en UTF-8 avec BOM : NSIS Unicode lit ainsi les accents.

!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Bienvenue dans l'installation de L'Orgue"
  !define MUI_WELCOMEPAGE_TEXT "L'Orgue ${VERSION} va être installé sur ce PC.$\r$\n$\r$\nVos données (data.json, bibliothèque, archives) ne sont jamais modifiées par l'installation ni par les mises à jour.$\r$\n$\r$\nCliquez sur Suivant pour continuer."
  !insertmacro MUI_PAGE_WELCOME
!macroend

!macro customHeader
  !define MUI_FINISHPAGE_TITLE "L'Orgue est installé"
  !define MUI_FINISHPAGE_TEXT "L'Orgue est prêt. Un raccourci a été placé sur le Bureau et dans le menu Démarrer.$\r$\n$\r$\nAllons trouver l'odeur des hortensias."
!macroend
