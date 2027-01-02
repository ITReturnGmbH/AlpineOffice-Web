# Paketquellen im Entwicklungsbuild 633e133

Nach dem Linux-Build und der Inventarerstellung mit `suite-030/inventory.py` aus dem Repository-Stamm `node qa/package-scope.mjs` ausführen. Für einen zweiten Build dessen Repository-Verzeichnis als Argument angeben. Der Test vergleicht den tatsächlichen Code von Writer mit einem erneuten esbuild-Lauf und erfasst alle direkten npm-Eingaben mit einem Beitrag zur Ausgabe.

Im geprüften Build sind dies `jszip/dist/jszip.min.js` und `@matbee/libreoffice-converter/dist/browser.js`. Beide sind bereits zusammengefasste Dateien. Hinweise zu mitgelieferten Fremdkomponenten und die Herkunft der WASM-Dateien bleiben gesondert zu prüfen.

| Inventareintrag ohne eigene Lizenzdatei | Befund |
|---|---|
| @esbuild/linux-x64 0.25.0 | In beiden Installationen als Entwicklungsabhängigkeit erfasst. Version identisch mit dem jeweiligen esbuild-Paket. Die Prüfsumme des ausführbaren Programms kommt unter den 472 Webdateien nicht vor. |
| https 1.0.0 | Das installierte Paket enthält nur package.json. Diese Aussage betrifft ausschließlich das npm-Paket. |
| undici-types 5.26.5 | Enthält Typdeklarationen, README und Paketmetadaten. Keine ausführbare JavaScript-Datei im Paket. |
| isarray 1.0.0 | Die drei identischen README-Dateien enthalten den MIT-Text mit dem Urhebervermerk von Julian Gruber. Der Test prüft die SHA-256-Summe der README. Die index.js kommt als eigenständige Datei nicht bytegleich im Web-Build vor. |
| tr46 0.0.3 | Kein bytegleicher Treffer für index.js oder die Zuordnungstabelle. In 118 JavaScript-Dateien fand sich auch die Zeichenfolge `disallowed_STD3_valid` aus der Tabelle nicht. |

Umbenannte, komprimierte oder anderweitig eingebettete Teile können bei dieser Suche unentdeckt bleiben. Die zwölf Einträge ohne separate Lizenzdatei bleiben im Inventar sichtbar. Die weiteren sieben Einträge betreffen den Konverter, Fontkit und fünf Sprachpakete. Siehe [Lizenzprüfung](../suite-030/LICENSE-REVIEW.md). Die Ergebnisse reichen für eine Freigabe nicht aus.

## PPTX im Browser

`python3 qa/office-bundles.py` bestätigte die separaten JSZip- und SheetJS-Module aus dem früheren Webarchiv und verglich die Lizenztexte für JSZip und PptxGenJS mit den gesperrten npm-Paketen. Der neue PPTX-Generator enthält JSZip 3.10.2. Seine SHA-256-Prüfsumme ist `33caf1a975ff75ba146bf90b7c6559f5dbeeef705c8f574531dc621c343620af`. Zwischen d4a0293 und afcb0fb haben sich unter den 467 Webdateien nur der Generator und der Service Worker geändert. Die Prüfung umfasst keine vollständige Sicherheitsanalyse eingebetteter Abhängigkeiten.

## PDF.js 5.6.205

Die [npm-Metadaten](https://registry.npmjs.org/pdfjs-dist/5.6.205) nennen den Git-Stand `ada343803945d977b9a1be8e72184b0422f8e5d1`. Zum Prüfen das [veröffentlichte npm-Archiv](https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-5.6.205.tgz) lokal bereitstellen und nach dem Build im Repository-Stamm `python3 qa/pdfjs-package.py PFAD_ZUR_TGZ` ausführen.

Der Test bestätigte den SHA-512-Wert von npm und alle 200 Dateien in `assets/pdfjs`. 199 davon stimmen bytegenau mit dem Archiv überein, einschließlich des Workers und der elf Lizenztexte. Beim Hauptmodul ergab die Rücknahme der deklarierten Anpassung für WebKit exakt die Datei aus `legacy/build`. Das Archiv enthält keine separate Datei mit einem Namen, der mit NOTICE beginnt. Die Prüfung deckt weder die Herstellung der WASM-Bibliotheken aus Quellcode noch die vollständige rechtliche Beurteilung ab.

## qpdf im Browser

Die [npm-Metadaten](https://registry.npmjs.org/@arshad-shah%2fqpdf-wasm/0.1.0) von `@arshad-shah/qpdf-wasm` nennen den Git-Stand `dd46207dec805a81c073298821da276d0b9b7563`. Der Test `python3 qa/qpdf-package.py PFAD_ZUR_TGZ` prüft das [npm-Archiv](https://registry.npmjs.org/@arshad-shah/qpdf-wasm/-/qpdf-wasm-0.1.0.tgz) mit der veröffentlichten SHA-512-Prüfsumme. Die drei Dateien im Unterordner qpdf sowie der MIT-Text und THIRD_PARTY_LICENSES stimmen bytegenau mit dem Archiv überein.

Die mitgelieferten Hinweise nennen qpdf 12.2.0 (Apache 2.0), zlib 1.3.1 (zlib), libjpeg-turbo 3.1.0 (BSD/IJG) und die Emscripten-Laufzeit (MIT/NCSA). Der Hinweis auf die Arbeit der Independent JPEG Group ist enthalten. Die genaue Zuordnung aller statisch eingebundenen Komponenten zum WASM-Build bleibt offen.

Nach einem Webtest mit `suite-030/results/slides.pdf` prüft `node qa/offline-pdf-slides.mjs` gegen den lokalen Entwicklungsserver die elf PDF.js-Texte und beide qpdf-Hinweise in Chromium ohne Verbindung und bei deaktiviertem HTTP-Cache. Alle dreizehn Texte entsprachen dem lokalen Build.


## Herstellerpatch der Writer-Engine

`python3 qa/engine-patch.py --upstream` liest die öffentliche Wurzel des in `engine-sources.json` festgelegten LibreOffice-Quellbaums und die 29 vom Herstellerpatch geänderten Dateien. Die fünf hinzugefügten Pfade müssen in der vollständigen Wurzelliste fehlen. Alternativ prüft `python3 qa/engine-patch.py /pfad/zum/core` die passenden Dateien eines lokalen Quellbaums ohne Netzwerkzugriff.

Das Skript prüft zuerst den Patch selbst und jede Ausgangsdatei, wendet den Patch in einem temporären Verzeichnis an und prüft dann alle 34 Ergebnisse. Die [63 vollständigen SHA-256-Werte](engine-patch.sha256) ergänzen die neunstelligen Git-Blob-Präfixe aus dem Patch. Die Liste wurde aus dem lokalen Referenzbaum und den lokal erzeugten Patch-Ergebnissen erstellt. Der Abruf der Originale und die erneute Anwendung bestätigten sämtliche Werte. Das Verfahren führt keine Herstellerskripte aus und verändert den lokalen Quellbaum nicht. Die Ergebnisse belegen die Reproduzierbarkeit der Quelländerungen. Ein bytegleicher Neubau von `soffice.wasm` steht noch aus.

## Writer-Laufzeithinweise

Nach dem Web-Build und `python3 suite-030/engine_inventory.py` im Repository-Stamm führen zwei weitere Befehle den Vergleich mit öffentlichen Quellen über HTTPS aus. Dabei werden keine Dokumente hochgeladen.

- `python3 qa/runtime-sources.py` vergleicht 71 Hinweise im Quellarchiv und im durchsuchbaren Text mit den Quellen. Das Skript prüft 18 Dateien und zwei Kommentarblöcke an festgelegten Git-Revisionen. Für die beiden libxml2-Auszüge kontrolliert es zusätzlich die vollständigen Quelldateien anhand ihrer Git-Blob-IDs. 51 weitere Hinweise stammen aus den Archiven von Expat, HarfBuzz, zlib, OpenSSL, Pixman, libwebp, Little CMS, Graphite2, librevenge, libodfgen, libmwaw, libwps, Hunspell, MyThes, Hyphen, Raptor, Rasqal und Redland. Für die letzten sieben Archive werden zusätzlich je zwei Zeichenfolgen aus dem WASM-Inventar mit den Quelldateien verglichen. Für libxslt prüft es zwei weitere Zeichenfolgen und die Git-Blob-IDs beider Quelldateien am Commit zu v1.1.43. Das Skript vergleicht zunächst die Abhängigkeitsliste mit der Core-Revision und prüft dann die SHA-256-Werte der Archive vor dem Lesen der einzelnen Dateien.
- `python3 qa/config-resources.py` vergleicht die übrigen drei Hinweise mit den Quellarchiven von Fontconfig und liblangtag sowie die eingebetteten Konfigurations- und Sprachdaten mit den dokumentierten Quellen.

Der [lokale Inventartest](../suite-030/LICENSE-REVIEW.md) mit FontTools prüft alle 74 Texte ohne Netz. Der [Negativtest](../suite-030/engine-notices.test.mjs) prüft fehlende Einträge, abweichende Prüfsummen und unzulässige Quellenlinks. Für die einzelnen Komponenten sind die Belegarten und verbleibenden Unsicherheiten dort einzeln aufgeführt.

Die SHA-256-Prüfsumme von `writer/converter-sources.zip` ist `84a5f12af48a3d219d219004a85cda273bfa12a8db84974b935d232c7b8a5b18`. Die beiden Builds ergaben trotz unterschiedlicher Zeitzonen dieselben Dateien. Der Bytevergleich bestätigt die Herkunft der Hinweise. Er lässt offen, mit welchen Compileroptionen und weiteren Komponenten die WASM-Datei tatsächlich erstellt wurde.


## Ressourcen von LibreOffice

Der [Inventarbericht](../suite-030/LICENSE-REVIEW.md#eingebettete-libreoffice-daten) deckt das Datenpaket vollständig nach Bytebereichen ab. Nach dem Build prüft `python3 suite-030/engine_inventory.py` lokal die gespeicherten Zuordnungen. Anschließend gleicht `python3 qa/core-resources.py` die Git-Blob-IDs der zugeordneten Dateien mit den veröffentlichten Git-Bäumen des Core-Commits ab. Der Vergleich mit GitHub bestätigte 1.677 direkte Treffer und 4.526 Treffer innerhalb von Colibre. Das ist eine Inhaltsprüfung. Die Herkunft der übrigen Daten, Markenrechte und die Übersetzung der ausführbaren WASM-Datei sind damit nicht geklärt.


Nach der Inventarerstellung vergleicht `python3 qa/config-resources.py` die drei weiteren Hinweise mit den durch Core festgelegten Quellarchiven. Das Skript bestätigte außerdem 41 Fontconfig-Dateien und 14 XML-Dateien aus liblangtag bytegenau. Es reproduzierte zwei weitere Konfigurationen aus Vorlagen.

13 XML-Dateien und der zugehörige Lizenztext stimmen mit Unicode CLDR 41 überein. Das vierzehnte XML enthält das Sprachregister vom 16. Oktober 2023. Das Skript vergleicht es mit der Textfassung im selben liblangtag-Archiv. Es löst vier reservierte Bereiche auf und prüft je Eintrag Typ und alle Feldwerte einschließlich Wiederholungen. Aus 9.245 Einträgen entstehen so 9.851 passende Datensätze. Dieser Vergleich belegt weder die Herkunft aus einer unabhängigen IANA-Quelle noch die Nutzungsbedingungen des Registers. Die [Quellenprüfung](../suite-030/LICENSE-REVIEW.md#schriftkonfiguration-und-sprachdaten) beschreibt die Grenzen des Vergleichs.

Die [Prüfung erzeugter Dateien](generated-resources.py) ergänzt die Zuordnung für die übrigen 33 Einträge. Nach dem Inventarlauf prüft `python3 qa/generated-resources.py` 24 Quelldateien gegen festgelegte Prüfsummen, bevor GNU Make und Perl die sieben Startdateien und zwei Formattabellen erzeugen. Diese neun Dateien entsprachen dem Datenpaket. Zwei ZIP-Vergleiche stimmten unter Übernahme der Zeitstempel und bei Colibre auch der Bilddaten und Reihenfolge überein. Die separate [Dienstregisterprüfung](../suite-030/LICENSE-REVIEW.md#dienstregister-der-writer-engine) reproduzierte zwei der 22 Register aus 140 geprüften Core-Eingaben mit der beobachteten Reihenfolge und den Bibliotheksnamen. Die [lokale SDK-Probe](../suite-030/LICENSE-REVIEW.md#uno-typregister) bestätigte außerdem alle drei Typregister bis auf je zwei Bytes der Werkzeugversion. Die [XCD-Probe](../suite-030/LICENSE-REVIEW.md#vollständiger-xcd-vergleich) erzeugte alle 17 Konfigurationen mit den beobachteten Produktangaben bytegenau.

## Liberation Sans in Slides

`python3 qa/slide-fonts.py PFAD_ZUR_BASIS` prüft das dortige Archiv `pdfjs-dist-5.6.205.tgz` gegen den SHA-512-Wert aus den [npm-Metadaten](https://registry.npmjs.org/pdfjs-dist/5.6.205). Die vier TTF-Dateien für Normal, Fett, Kursiv und Fett kursiv sowie `LICENSE_LIBERATION` im Verzeichnis `assets/pdfjs/standard_fonts` stimmen bytegenau mit dem Archiv überein. Das Webpaket enthält den Hinweis auf die SIL Open Font License 1.1. Diese Prüfung betrifft die PDF.js-Dateien. Die Herkunft der in LibreOffice-WASM enthaltenen Schriften wird separat geprüft.

## npm-Quellen, Prüfsummen und Signaturen

Der [separate Workflow](../.github/workflows/package-audit-030.yml) läuft bei Änderungen der drei Paketlisten, der Lockdateien, des Prüfprogramms oder des Workflows auf `experimental/libreoffice-030`. Über `workflow_dispatch` lässt er sich auf diesem Zweig vor der Abnahme mit aktuellen Sicherheitshinweisen wiederholen. Er hat nur Lesezugriff auf das Repository. Sein Ergebnis ist getrennt von der Web-Integration zu prüfen.

| Projekt | Einträge ohne Wurzelpaket | Bekannte Schwachstellen laut lokalem npm audit |
|---|---:|---:|
| libreoffice-lab | 42 | 0 |
| office-modules-lab | 15 | 0 |
| suite-030/pdf-deps | 77 | 0 |

Die 134 Einträge enthalten Mehrfachzählungen und optionale Plattformpakete. Sechs Tests prüfen die Regeln für Paketlisten. `node qa/locked-packages.mjs VERZEICHNIS` kontrolliert direkte Versionsbindungen, Pfade, die Downloadadresse bei registry.npmjs.org und die Form der SHA-512-Angabe. Erst `npm ci --ignore-scripts --no-audit --no-fund` im jeweiligen Verzeichnis prüft die Integrität der tatsächlich heruntergeladenen Pakete. Für eine lokale Wiederholung ein separates Arbeitsverzeichnis verwenden, da npm ci die Installation ersetzt.

Anschließend prüft `npm audit --include=dev --audit-level=high` bekannte Hinweise und meldet ab hohem Schweregrad einen Fehler. `npm audit signatures` überprüft die Registry-Signaturen der unter Linux installierten Pakete und vorhandene Herkunftsbestätigungen. Lokal konnte npm die Sigstore-Metadaten nicht abrufen. Für die Signaturprüfung zählt deshalb der GitHub-Lauf.

Die Prüfungen belegen weder eine Herkunftsbestätigung für jedes Paket noch die vollständige Herkunft eingebetteter Komponenten. Insbesondere bleiben der Weg vom LibreOffice-Quellstand zum WASM-Binärprogramm, die separat archivierten Browserdateien und deren Lizenzbedingungen eigenständige Prüfpunkte.
