# AlpineOffice Web 0.3.0 – Entwicklungs- und Freigabeplan

Status: IN ENTWICKLUNG / NICHT VERÖFFENTLICHEN.
Arbeitszweig: `experimental/libreoffice-030`. Die produktive `main`-Web-App bleibt unverändert.
Prinzip: Browser-first, keine Windows-Installer-Pflicht, lokale Dokumentverarbeitung.

## Reihenfolge und Abnahmekriterien

- [ ] **Native Writer-Eingabe:** Cursor an beliebiger Position setzen; fortlaufende Eingabe, Leerzeichen, Umlaute, Enter, Backspace und Delete. Nach jeder abgeschlossenen Eingabe exportieren, erneut importieren und den Text unabhängig prüfen.
- [ ] **Auswahl und Formatierung:** Selektion über Zeichen-, Wort- und Absatzgrenzen; Fett/Kursiv/Unterstrichen auf gemischte Runs; Undo/Redo nach jeder Aktion korrekt.
- [ ] **DOCX/ODT-Treue:** Import und Export echter Testdokumente; Tabellen, Bilder, Listen, Kopf-/Fußzeilen, Seitenumbrüche und Stile dürfen nicht unbeabsichtigt verschwinden. Vorher/Nachher-Vergleich mit Word und LibreOffice auf realen Geräten.
- [ ] **Tabellen/Bilder:** Zellen auswählen und bearbeiten; Bildposition, Größe und Textumbruch kontrollieren; round-trip Tests einschließlich PNG und JPEG.
- [ ] **Oberfläche:** Neue native Funktionen schrittweise in das vorhandene AlpineOffice-Design integrieren; AlpinePDF, Calc, Slides, Notes und Draw nicht beeinträchtigen.
- [ ] **Geräte:** Desktop-Browser, Android, iPhone, iPad, Touch-Tastaturen, Zoom und kleine Bildschirmgrößen real testen.
- [ ] **Offline und lokale Daten:** Offline-Kaltstart, Speicherkontingent, Export/Backup/Wiederherstellung und sichere Update-Wechsel testen; Datenverlust verhindern.
- [ ] **Sicherheit und Lizenzen:** WASM-Abhängigkeiten und modifizierten LibreOfficeKit-Worker samt entsprechendem Quellcode, Fonts, MPL-Pflichten, Makros und externen Ressourcen prüfen.
- [ ] **Build und QA:** Reproduzierbaren Web-Build und automatisierte Regressionen auf dem Firmen-Repository nachweisen; Testfehler sind Blocker.

## Explizite Veröffentlichungssperre

Keine Freigabe/Integration nach `main`, keine GitHub-Pages-Auslieferung der 0.3.0-alpha und keine Änderung der produktiven Version, bevor alle Abnahmekriterien erfüllt und die Veröffentlichung ausdrücklich freigegeben wurde. Der experimentelle Branch darf nicht als fertiges Produkt bezeichnet werden.

## Aktueller Befund

Der bisherige Prototyp hat 34 dokumentierte synthetische Prüfpunkte bestanden. Permanenter nativer Textcursor, beliebige Auswahl, umfassende Formatierung, echte Geräteabnahme und Sicherheits-/Lizenzprüfung sind weiterhin offen. Diese Checkliste ist ein Arbeitsplan, kein bestandener Test und keine Freigabe.
