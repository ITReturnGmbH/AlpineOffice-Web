# Lizenz- und Komponentenprüfung für 0.3.0

**Status offen.** Der Entwicklungsbuild erzeugt mit `inventory.py` eine maschinenlesbare Bestandsaufnahme in `results/inventory.json`. GitHub Actions bewahrt sie 14 Tage als `alpineoffice-development-inventory` auf. Zum Wiederholen mit vorbereitetem Build `python3 suite-030/inventory.py /workspace/alpine-current` aufrufen. Der Pfad muss die ausgepackte Basis, alle bei deren Bau installierten Pakete und das Hyphen-Archiv enthalten. Für die Schlussprüfung ist ein sauberer vollständiger Neuaufbau erforderlich.

## Umfang und Aussagekraft

Der lokale Probelauf erfasste 88 Installationen einschließlich Mehrfachinstallationen, Entwicklungswerkzeugen und den beiden Laboren. Er listete 413 Dateien im Build mit relativen Pfaden, Größen und SHA-256 sowie 61 mögliche Lizenz- oder Hinweisdateien. Paketversionen werden mit dem installierten npm-Verzeichnis abgeglichen. Die Liste der Pakete enthält auch Werkzeuge, die nicht an Browser ausgeliefert werden. Umgekehrt fehlen im npm-Bestand Abhängigkeiten aus alten vorgefertigten Bündeln und Teile innerhalb von WASM-Binärdateien. Die Ausgabe ist keine vollständige Stückliste der ausgelieferten Software.

`identicalWebFiles` weist bytegleiche Hinweistexte nach. Leere Listen erfordern eine inhaltliche Zuordnung, etwa bei kombinierten Lizenzdateien. Für zwölf Paketversionen fehlt im Probelauf eine separate Datei mit erkanntem Namen im Paketstamm. Das allein sagt nichts über eine mögliche Pflichtverletzung aus.

| Komponente im Probelauf | Lizenz laut Paket | Befund und weitere Prüfung |
|---|---|---|
| LibreOffice-Konverter 2.7.2 | MPL-2.0 | Kein eigenständiger Lizenztext im Paketstamm. Für die genaue WASM-Fassung, die lokale Worker-Anpassung und alle eingebundenen Komponenten den zugehörigen Quellstand, Bezugsweg, Lizenztexte und Änderungshinweise vor Auslieferung nachweisen. |
| JSZip 3.10.1 und 3.10.2 | MIT oder GPL-3.0-or-later | Bytegleicher Text in `licenses/jszip-LICENSE.markdown`. Unterschiedliche Abhängigkeitsstände der Labore und PDF-Werkzeuge beachten. |
| PDF.js 5.6.205, Tesseract.js 5.1.1 | Apache-2.0 | Bytegleiche Lizenztexte. OCR-Sprachdaten DEU, ENG, POL, RON und UKR sowie mögliche NOTICE-Pflichten gesondert klären. |
| PptxGenJS 3.12.0, flag-icons 7.3.2 | MIT | Bytegleiche Texte im Build. Weitere Inhalte der Bündel getrennt prüfen. |
| qpdf-WASM-Wrapper 0.1.0 | MIT | Lizenz und THIRD_PARTY_LICENSES bytegleich. Die enthaltenen Bibliotheken einzeln zuordnen. |
| @pdf-lib/fontkit 1.1.1 | MIT | Kein eigenständiger Text im Paketstamm gefunden. Fontkit und ausgelieferte Schriftdateien einzeln prüfen. |
| node-forge 1.7.0 | BSD-3-Clause oder GPL-2.0 | Bytegleiche Lizenzdatei. Gewählte Lizenz und Pflichten dokumentieren. |
| Hyphen 1.14.1 | ISC | Kombinierten Text und Sprachen mit den Originaldateien vergleichen. |

## Vor der Freigabe

1. Im endgültigen Build die vollständige Herkunft der Altbestandteile und der tatsächlich ausgelieferten Module belegen. Dazu gehören auch SheetJS, Wörterbücher, Übersetzungen, Vorlagen, Bilder, Schriften und OCR-Daten.
2. Pakettexte und Urheberhinweise abgleichen. Für jede Lizenz die zutreffenden Pflichten erfüllen, Quellen bereitstellen und die bereitgestellten Links aus einem unabhängigen Browser prüfen.
3. Verbleibende Funde ohne erkannten Text zuordnen. Darunter sind im Probelauf auch isarray, tr46, https, undici-types und das plattformspezifische esbuild-Paket. Die Verwendung im Browser separat nachweisen.
4. Die Versions- und Sicherheitsprüfung einschließlich der älteren Binärdateien getrennt dokumentieren. Abschließende Belege und Prüfsummen langfristig zusammen mit dem freigegebenen Artefakt sichern.

## Aktualisierung der PDF-Werkzeuge

Für den historischen lokalen PDF-Abhängigkeitsbaum meldete npm vier hoch eingestufte Pakete. Die direkten Hinweise betrafen node-forge 1.3.3 und image-size 1.2.1, die abhängigen Pakete waren @signpdf/signer-p12 und pptxgenjs. Der Befund gilt für diesen installierten Baum, nicht automatisch für jede Browserfunktion.

Der Web-Build verwendet jetzt `pdf-deps/package-lock.json`. node-forge 1.7.0 wird für alle vier Signatur-Worker verwendet. Der Build kontrolliert die aufgelösten Modulpfade. Die Node-Abhängigkeit image-size wird auf 2.4.0 gesetzt. Die lokale Web-App verwendet aus PptxGenJS nur das vorgefertigte Browserbündel. Die geänderte Node-API ist für einen zukünftigen serverseitigen Einsatz nicht geprüft. Das Browserbündel und seine eingebetteten Komponenten benötigen weiterhin eine eigenständige Prüfung.

Nach frischem npm ci meldete npm audit für diesen gesperrten Paketstand keine bekannten Treffer. Dies ist eine Momentaufnahme. Die fortlaufende CI-Prüfung schlägt ab Schweregrad high fehl. Die Lizenz- und Sicherheitsabnahme der gesamten Suite steht aus.
