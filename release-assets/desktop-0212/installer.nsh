!macro AlpAssociate EXT ID DESC ICON
  WriteRegStr HKCU "Software\Classes\AlpineOffice.${ID}" "" "${DESC}"
  WriteRegStr HKCU "Software\Classes\AlpineOffice.${ID}\DefaultIcon" "" "$INSTDIR\resources\icons\${ICON}.ico,0"
  WriteRegStr HKCU "Software\Classes\AlpineOffice.${ID}\shell\open\command" "" '$\"$INSTDIR\AlpineOffice.exe$\" $\"%1$\"'
  WriteRegStr HKCU "Software\Classes\.${EXT}\OpenWithProgids" "AlpineOffice.${ID}" ""
  ReadRegStr $0 HKCR ".${EXT}" ""
  ${If} $0 == ""
    WriteRegStr HKCU "Software\Classes\.${EXT}" "" "AlpineOffice.${ID}"
  ${EndIf}
  WriteRegStr HKCU "Software\AlpineOffice\Capabilities\FileAssociations" ".${EXT}" "AlpineOffice.${ID}"
!macroend
!macro AlpRemove EXT ID
  ReadRegStr $0 HKCU "Software\Classes\.${EXT}" ""
  ${If} $0 == "AlpineOffice.${ID}"
    DeleteRegValue HKCU "Software\Classes\.${EXT}" ""
  ${EndIf}
  DeleteRegValue HKCU "Software\Classes\.${EXT}\OpenWithProgids" "AlpineOffice.${ID}"
  DeleteRegKey HKCU "Software\Classes\AlpineOffice.${ID}"
!macroend
!macro customInstall
  WriteRegStr HKCU "Software\AlpineOffice\Capabilities" "ApplicationName" "AlpineOffice"
  WriteRegStr HKCU "Software\AlpineOffice\Capabilities" "ApplicationDescription" "AlpineOffice – lokale Office-Suite"
  WriteRegStr HKCU "Software\RegisteredApplications" "AlpineOffice" "Software\AlpineOffice\Capabilities"
  WriteRegStr HKCU "Software\Classes\Applications\AlpineOffice.exe\shell\open\command" "" '$\"$INSTDIR\AlpineOffice.exe$\" $\"%1$\"'
  !insertmacro AlpAssociate "awriter" "Writer" "AlpineWriter-Dokument" "file-writer"
  !insertmacro AlpAssociate "acalc" "Calc" "AlpineCalc-Arbeitsmappe" "file-calc"
  !insertmacro AlpAssociate "aslides" "Slides" "AlpineSlides-Präsentation" "file-slides"
  !insertmacro AlpAssociate "anotes" "Notes" "AlpineNotes-Notizbuch" "file-notes"
  !insertmacro AlpAssociate "apdf" "PDF" "AlpinePDF-Dokument" "file-pdf"
  !insertmacro AlpAssociate "adraw" "Draw" "AlpineDraw-Zeichnung" "file-draw"
  WriteRegStr HKCU "Software\Classes\.docx\OpenWithProgids" "AlpineOffice.Writer" ""
  WriteRegStr HKCU "Software\AlpineOffice\Capabilities\FileAssociations" ".docx" "AlpineOffice.Writer"
  WriteRegStr HKCU "Software\Classes\.dotx\OpenWithProgids" "AlpineOffice.Writer" ""
  WriteRegStr HKCU "Software\AlpineOffice\Capabilities\FileAssociations" ".dotx" "AlpineOffice.Writer"
  WriteRegStr HKCU "Software\Classes\.odt\OpenWithProgids" "AlpineOffice.Writer" ""
  WriteRegStr HKCU "Software\AlpineOffice\Capabilities\FileAssociations" ".odt" "AlpineOffice.Writer"
  WriteRegStr HKCU "Software\Classes\.xlsx\OpenWithProgids" "AlpineOffice.Calc" ""
  WriteRegStr HKCU "Software\AlpineOffice\Capabilities\FileAssociations" ".xlsx" "AlpineOffice.Calc"
  WriteRegStr HKCU "Software\Classes\.ods\OpenWithProgids" "AlpineOffice.Calc" ""
  WriteRegStr HKCU "Software\AlpineOffice\Capabilities\FileAssociations" ".ods" "AlpineOffice.Calc"
  WriteRegStr HKCU "Software\Classes\.pptx\OpenWithProgids" "AlpineOffice.Slides" ""
  WriteRegStr HKCU "Software\AlpineOffice\Capabilities\FileAssociations" ".pptx" "AlpineOffice.Slides"
  WriteRegStr HKCU "Software\Classes\.odp\OpenWithProgids" "AlpineOffice.Slides" ""
  WriteRegStr HKCU "Software\AlpineOffice\Capabilities\FileAssociations" ".odp" "AlpineOffice.Slides"
  WriteRegStr HKCU "Software\Classes\.pdf\OpenWithProgids" "AlpineOffice.PDF" ""
  WriteRegStr HKCU "Software\AlpineOffice\Capabilities\FileAssociations" ".pdf" "AlpineOffice.PDF"
  WriteRegStr HKCU "Software\Classes\.txt\OpenWithProgids" "AlpineOffice.Writer" ""
  WriteRegStr HKCU "Software\AlpineOffice\Capabilities\FileAssociations" ".txt" "AlpineOffice.Writer"
  WriteRegStr HKCU "Software\Classes\.csv\OpenWithProgids" "AlpineOffice.Calc" ""
  WriteRegStr HKCU "Software\AlpineOffice\Capabilities\FileAssociations" ".csv" "AlpineOffice.Calc"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
!macro customUnInstall
  !insertmacro AlpRemove "awriter" "Writer"
  !insertmacro AlpRemove "acalc" "Calc"
  !insertmacro AlpRemove "aslides" "Slides"
  !insertmacro AlpRemove "anotes" "Notes"
  !insertmacro AlpRemove "apdf" "PDF"
  !insertmacro AlpRemove "adraw" "Draw"
  DeleteRegValue HKCU "Software\Classes\.docx\OpenWithProgids" "AlpineOffice.Writer"
  DeleteRegValue HKCU "Software\Classes\.dotx\OpenWithProgids" "AlpineOffice.Writer"
  DeleteRegValue HKCU "Software\Classes\.odt\OpenWithProgids" "AlpineOffice.Writer"
  DeleteRegValue HKCU "Software\Classes\.xlsx\OpenWithProgids" "AlpineOffice.Calc"
  DeleteRegValue HKCU "Software\Classes\.ods\OpenWithProgids" "AlpineOffice.Calc"
  DeleteRegValue HKCU "Software\Classes\.pptx\OpenWithProgids" "AlpineOffice.Slides"
  DeleteRegValue HKCU "Software\Classes\.odp\OpenWithProgids" "AlpineOffice.Slides"
  DeleteRegValue HKCU "Software\Classes\.pdf\OpenWithProgids" "AlpineOffice.PDF"
  DeleteRegValue HKCU "Software\Classes\.txt\OpenWithProgids" "AlpineOffice.Writer"
  DeleteRegValue HKCU "Software\Classes\.csv\OpenWithProgids" "AlpineOffice.Calc"
  DeleteRegValue HKCU "Software\RegisteredApplications" "AlpineOffice"
  DeleteRegKey HKCU "Software\AlpineOffice\Capabilities"
  DeleteRegKey HKCU "Software\Classes\Applications\AlpineOffice.exe"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
