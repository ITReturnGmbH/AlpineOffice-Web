# Paketquellen im Entwicklungsbuild afcb0fb

Nach dem Linux-Build und der Inventarerstellung mit `suite-030/inventory.py` aus dem Repository-Stamm `node qa/package-scope.mjs` ausführen. Für einen zweiten Build dessen Repository-Verzeichnis als Argument angeben. Der Test vergleicht den tatsächlichen Code von Writer mit einem erneuten esbuild-Lauf und erfasst alle direkten npm-Eingaben mit einem Beitrag zur Ausgabe.

Im geprüften Build sind dies `jszip/dist/jszip.min.js` und `@matbee/libreoffice-converter/dist/browser.js`. Beide sind bereits zusammengefasste Dateien. Hinweise zu mitgelieferten Fremdkomponenten und die Herkunft der WASM-Dateien bleiben gesondert zu prüfen.

| Inventareintrag ohne eigene Lizenzdatei | Befund |
|---|---|
| @esbuild/linux-x64 0.25.0 | In beiden Installationen als Entwicklungsabhängigkeit erfasst. Version identisch mit dem jeweiligen esbuild-Paket. Die Prüfsumme des ausführbaren Programms kommt unter den 467 Webdateien nicht vor. |
| https 1.0.0 | Das installierte Paket enthält nur package.json. Diese Aussage betrifft ausschließlich das npm-Paket. |
| undici-types 5.26.5 | Enthält Typdeklarationen, README und Paketmetadaten. Keine ausführbare JavaScript-Datei im Paket. |
| isarray 1.0.0 | Die drei identischen README-Dateien enthalten den MIT-Text mit dem Urhebervermerk von Julian Gruber. Der Test prüft die SHA-256-Summe der README. Die index.js kommt als eigenständige Datei nicht bytegleich im Web-Build vor. |
| tr46 0.0.3 | Kein bytegleicher Treffer für index.js oder die Zuordnungstabelle. In 113 JavaScript-Dateien fand sich auch die Zeichenfolge `disallowed_STD3_valid` aus der Tabelle nicht. |

Umbenannte, komprimierte oder anderweitig eingebettete Teile können bei dieser Suche unentdeckt bleiben. Die zwölf Einträge ohne separate Lizenzdatei bleiben im Inventar sichtbar. Die weiteren sieben Einträge betreffen den Konverter, Fontkit und fünf Sprachpakete. Siehe [Lizenzprüfung](../suite-030/LICENSE-REVIEW.md). Die Ergebnisse reichen für eine Freigabe nicht aus.

## PPTX im Browser

`python3 qa/office-bundles.py` bestätigte die separaten JSZip- und SheetJS-Module aus dem früheren Webarchiv und verglich die Lizenztexte für JSZip und PptxGenJS mit den gesperrten npm-Paketen. Der neue PPTX-Generator enthält JSZip 3.10.2. Seine SHA-256-Prüfsumme ist `33caf1a975ff75ba146bf90b7c6559f5dbeeef705c8f574531dc621c343620af`. Gegenüber d4a0293 haben sich unter den 467 Webdateien nur der Generator und der Service Worker geändert. Die Prüfung umfasst keine vollständige Sicherheitsanalyse eingebetteter Abhängigkeiten.
