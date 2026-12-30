# AlpineOffice 0.3: experimentelle Calc/Slides Browser-Vorschau
Noch nicht veröffentlicht. Calc: 12x8 Zellen, SUM und zwei Zellreferenzen, CSV lokal laden und speichern. Slides: einfache Folientitel/-texte, bis zu 20 Folien, JSON-Entwurf lokal laden und speichern. Keine XLSX/PPTX-Unterstützung, keine vollständigen Office-Funktionen und keine Cloud. Writer bleibt separates LibreOfficeKit-Labor. Diese Vorschau wird NICHT in den produktiven Branch integriert.

Automated acceptance now includes both Node model checks and a real Chromium browser UI flow (grid edits, calculated totals, CSV import/export, two-slide editing, JSON draft roundtrip, invalid-file retention, and a 390px mobile viewport). Real Excel and PowerPoint compatibility is still out of scope.

## Lokaler Start und OpenDocument-Export

Im Repository-Stamm mit `npm ci --prefix office-modules-lab` die festgeschriebenen Abhängigkeiten installieren. Der statische Testserver braucht die lokale JSZip-Datei. Start mit `python3 -m http.server 4174 --bind 127.0.0.1 --directory office-modules-lab`. Tests in einer zweiten Shell ausführen.

```sh
node office-modules-lab/test.mjs
CHROME_PATH=/usr/bin/chromium MODULES_URL=http://127.0.0.1:4174 node office-modules-lab/qa-browser.mjs
```

Calc exportiert ein ODS-Blatt mit dem sichtbaren Raster, Zahlen, Text und den unterstützten Formeln. CSV-Dateien mit mehr als 12 Zeilen, 8 Spalten oder Zeilenumbrüchen innerhalb einer Zelle werden zum Schutz vor Datenverlust abgewiesen. Slides exportiert Titel und Text in zwei festen Textrahmen je ODP-Folie. Lange Texte können den Rahmen überschreiten. Zum Weiterbearbeiten in diesem Labor weiterhin CSV beziehungsweise JSON verwenden. ODS- und ODP-Import sowie die visuelle Abnahme in Desktop-Office stehen aus.
