# AlpineOffice Web 0.3.0 – Entwicklungsstand

**Gesperrt für die Veröffentlichung.** Die bedingte Freigabe vom Auftrag für 0.3.0 greift erst nach Erfüllung aller zwölf Bedingungen. Keine Freigabe für andere Versionen. [Funktionsmatrix](MATRIX.md) und [Writer-Abnahme](../libreoffice-lab/ROADMAP-0.3.0.md) gehören zum Plan.

## Bestand und Reihenfolge

1. **Stabilität und Daten**. Basis des Experiments ist 49c38c7. Der letzte ausgewertete GitHub-Lauf 52764189584 für Calc und Slides war grün, 52764189709 scheiterte beim Chromium-Test. Keine Logfreigabe für den Einzeljob. Lokale Reproduktion zeigte eine unerfüllbare Statusprüfung nach Drag-and-drop sowie unabhängige sporadische Blockaden beim Start und beim ersten Dokumentzugriff. Erst die Wiederherstellung und mehrfache Kaltstarts stabilisieren. Keine Schreibaktion automatisch wiederholen.
2. **Gemeinsame Oberfläche**. Der experimentelle Zweig wurde vor dem Wartungsstand abgezweigt. Die Suite für 0.3 baut daher auf dem browserbasierten Stand 76bc476 auf. Dieser besteht aus einem aufgeteilten ZIP, nummerierten Anpassungen und einem gemeinsamen IndexedDB-Dokumentmodell. Writer besitzt bereits einen direkt bearbeitbaren DOM-Editor. Calc verwaltet mehrere Blätter und verarbeitet XLSX als Datenkopie. Slides und Notes verwenden dasselbe Seitenmodell. Das separate 12×8-Raster ersetzt diesen Stand nicht. Die optimierten Einzelmodule über kleine, überprüfte Schnittstellen erweitern.
3. **Kernfunktionen**. Writer mit direkter Eingabe, Unicode, Absatzwahl, Undo, Bildern und Tabellen gegen DOCX, ODT und PDF prüfen. LibreOffice nur bei Bedarf und mit geeigneter Isolation laden. Calc mit Blattverwaltung und verifizierten Zellwerten und Formeln. Bei XLSX Formatverluste vor Import ausweisen. Slides mit freier Reihenfolge, Notizen, Präsentation und geprüfter PPTX-Bearbeitung. Vorhandene Bilder, Positionen und Layouts schützen.
4. **Gemeinsame Dienste**. Versionierte Wiederherstellung als Kopie, Originalschutz, lokales Speichern, Fehler bei vollem Speicher, Offline-Neustart und Migration prüfen. PDF inklusive Schwärzung, Signaturen und Formulare separat prüfen. Notes und Draw inklusive Altbeständen prüfen.
5. **Abnahme**. Browser- und Dateitests aller sechs Module, unabhängige Öffnung in Desktop-Office, Geräte, Kontrast, Tastatur, Last, Sicherheit und Lizenzen dokumentieren. P0 und P1 der Matrix abschließen. Physische Geräte bleiben ohne Nachweis offen.
6. **Auslieferung**. Erst nach bestandener Abnahme unveränderliches Artefakt samt Prüfsumme erstellen. Vorversion und Datenexport sichern, Wiederherstellung auf separatem Ursprung testen. Keine Datenbankmigration ohne Rückweg. Erst dann kontrollierte Integration, Pages und Prüfung von Build, Caches, lokalen Altbeständen und allen Modulen. Bei Regression Vorartefakt mit neuem Cache-Schlüssel erneut ausliefern und Bestände kontrollieren.

## Später

0.3.x dient der Kompatibilität zusätzlicher Office-Varianten und Geräte. Für 0.4 sind erweiterte Berechnungen, Diagramme, anspruchsvollere Layouts und Objektbearbeitung vorgesehen. Pivot, Master, Animationen und komplexe Vektorbearbeitung folgen nach stabiler Dateitreue. P2 ist keine zugesagte Unterstützung in 0.3.0.
