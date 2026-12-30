# AlpineOffice Web

Öffentliche Web-App von AlpineOffice.

## Entwicklungszweig 0.3.0

[Interner Web-Build und Tests](suite-030/README.md) · [Stand und Freigabeprüfung](suite-030/STATUS.md) · [Funktionsmatrix](suite-030/MATRIX.md)

### Entwicklungsstand 29f822c

**Keine Veröffentlichung.** Die gemeinsame Web-App enthält Writer, Calc, Slides, PDF, Notes und Draw. Der produktive Stand bleibt 0.2.13. Die [zwölf Freigabekriterien](suite-030/STATUS.md#zwölf-voraussetzungen-für-die-freigabe) sind noch nicht vollständig erfüllt.

- **Writer** nutzt im getrennten LibreOffice-Labor einen vorbereiteten Thread-Pool und startet ausschließlich LibreOfficeKit. Die [native Chromium-Prüfung](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52788501147) bestand einschließlich Dateikontrollen und drei Kaltstarts ohne Neustart. Lokal gelangen drei weitere Starts mit dem letzten Labor-Build in 11,3 bis 16,4 Sekunden. Das Labor erfordert COOP und COEP. Speicherbedarf, Mobilgeräte und Einsatz auf dem Zielserver bleiben offen.
- **Calc** berechnet Verweise über mehrere Blätter und aktualisiert sie beim Umbenennen. CSV und TSV behandeln Kennungen und formelähnliche Felder als Text. Die [Formatgrenzen](suite-030/README.md#dateigrenzen) unterscheiden die XLSX-Datenkopie von der eingeschränkten Layoutkopie.
- **Slides und Draw** exportieren native Textfolien beziehungsweise eine Rasterkopie der Zeichenfläche als PDF. Poppler prüft Text, Reihenfolge, ausgeschlossene Sprechernotizen und Bildposition.
- **Speicherung** bestätigt manuelle Sicherungen erst nach Abschluss der Transaktion. Der [Chromium-Absturztest](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52788807826) prüft in einem separaten Profil den letzten gespeicherten Notes-Stand und die Wiederherstellung einer älteren Kopie.

Die [Komponentenprüfung](suite-030/LICENSE-REVIEW.md) ordnet die eingebettete Core-Build-ID zu und erfasst 137 Schriftdateien. Herkunft, Lizenzbedingungen und Sicherheit sind für den gesamten Build noch nicht abschließend belegt. Die Rückkehrprobe nutzt eine lokal neu gebaute Vergleichsversion mit aktualisierten PDF-Werkzeugen und synthetischen Projekten. Vor einer Freigabe sind die endgültigen Artefakte und echte Geräte zu prüfen.

Der [Integrationslauf für 29f822c](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52789533305) bestand unter Linux mit Chromium, Firefox und WebKit. Die Rückkehrprobe erhielt zwölf Projekte und die zugehörigen Sicherungseinträge online und offline. Die 19 lokalen Node-Tests bestanden. Bei der letzten Prüfung mit npm audit meldeten beide Labore und die PDF-Werkzeuge keine bekannten Schwachstellen. Die Prüfung umfasst nicht alle älteren Komponenten im Web-Archiv. GitHub meldet für mehrere Workflow-Aktionen veraltete Node-20-Zielversionen und führt diese bereits mit Node 24 aus.
