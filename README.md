# AlpineOffice Web

Öffentliche Web-App von AlpineOffice.

## Entwicklungszweig 0.3.0

[Interner Web-Build und Tests](suite-030/README.md) · [Stand und Freigabeprüfung](suite-030/STATUS.md) · [Funktionsmatrix](suite-030/MATRIX.md)

### Entwicklungsstand 0.3.0-alpha.1

**Keine Veröffentlichung.** Die gemeinsame Web-App enthält Writer, Calc, Slides, PDF, Notes und Draw. Der produktive Stand bleibt 0.2.13. Die [zwölf Freigabekriterien](suite-030/STATUS.md#zwölf-voraussetzungen-für-die-freigabe) sind noch nicht vollständig erfüllt.

- **Writer** nutzt im getrennten LibreOffice-Labor einen vorbereiteten Thread-Pool und startet ausschließlich LibreOfficeKit. Die [native Chromium-Prüfung](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52795152509) bestand einschließlich Dateikontrollen und drei Kaltstarts ohne Neustart. Die erste Seite erschien im CI-Test nach 2,43 bis 2,52 Sekunden. Beim Sprung auf Seite 50 und einer anschließenden Textänderung blieben 1.200 Absatzmarken und die Schlusstabelle in ODT und PDF erhalten. Offene Eingaben sind gegen unbeabsichtigtes Verwerfen geschützt. Das Labor erfordert COOP und COEP. Speicherbedarf, Mobilgeräte und Einsatz auf dem Zielserver bleiben offen.
- **Calc** berechnet Verweise über mehrere Blätter und aktualisiert sie beim Umbenennen. Ausgewählte Zahlenformate in XLSX und blattübergreifende ODS-Formeln wurden separat in LibreOfficeDev geprüft. CSV und TSV behandeln Kennungen und formelähnliche Felder als Text. Die [Formatgrenzen](suite-030/README.md#dateigrenzen) unterscheiden die XLSX-Datenkopie von der eingeschränkten Layoutkopie.
- **Slides und Draw** exportieren native Textfolien beziehungsweise eine Rasterkopie der Zeichenfläche als PDF. Poppler prüft Text, Reihenfolge, ausgeschlossene Sprechernotizen und Bildposition.
- **Slides** bietet eine schematische Ansicht zur Positionierung und proportionalen Skalierung geeigneter Bilder und Formen in einer PPTX-Kopie. Die Gegenprobe in Impress bestätigte die Position eines Testbildes im PDF.
- **Speicherung** bestätigt manuelle Sicherungen erst nach Abschluss der Transaktion. Der [Chromium-Absturztest](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52794633656) prüft einen abgebrochenen Schreibvorgang, „Erneut speichern“ und die Wiederherstellung einer älteren Notes-Kopie nach einem Prozessabsturz. Ein weiterer Test simuliert wiederholte Quotenfehler und prüft nach erneutem Öffnen den neuesten Text.

Die [Komponentenprüfung](suite-030/LICENSE-REVIEW.md) ordnet die eingebettete Core-Build-ID zu und erfasst 137 Schriftdateien. Für 40 stimmen die Inhalte mit den Culmus- und DejaVu-Archiven des Core-Quellstands überein. Vier zusätzliche Originalhinweise sind im Writer-Build enthalten. Herkunft, Lizenzbedingungen und Sicherheit sind für den gesamten Build noch nicht abschließend belegt. Die Rückkehrprobe nutzt eine lokal neu gebaute Vergleichsversion mit aktualisierten PDF-Werkzeugen und synthetischen Projekten. Vor einer Freigabe sind die endgültigen Artefakte und echte Geräte zu prüfen.

**Betrieb ohne COOP und COEP.** In einem lokalen Chromium-Test unter dem Pfad `/AlpineOffice-Web/` mit abgeschaltetem Service Worker funktionierten Texteingabe und lokales Speichern im Haupteditor auch ohne diese Header. Das getrennte Labor zeigte beim Start die fehlende Isolation an, bevor es WASM-Dateien anforderte. Die [letzte erfolgreiche Pages-Auslieferung](https://api.github.com/repos/ITReturnGmbH/AlpineOffice-Web/deployments/8959873458/statuses) gehört zu 0.2.13 auf `76bc476`. Der Abruf der öffentlichen Seite aus der Prüfumgebung ergab HTTP 403. Die tatsächlichen Header bleiben ungeprüft.

Der [Integrationslauf für 9437147](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52795152494) bestand unter Linux mit Chromium, Firefox und WebKit. Die Rückkehrprobe erhielt zwölf Projekte und die zugehörigen Sicherungseinträge online und offline. Die 24 lokalen Node-Tests bestanden. Bei der letzten Prüfung mit npm audit meldeten beide Labore und die PDF-Werkzeuge keine bekannten Schwachstellen. Die Prüfung umfasst nicht alle älteren Komponenten im Web-Archiv. GitHub meldet für mehrere Workflow-Aktionen veraltete Node-20-Zielversionen und führt diese bereits mit Node 24 aus.
