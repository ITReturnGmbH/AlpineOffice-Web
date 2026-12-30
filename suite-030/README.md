# AlpineOffice Web 0.3.0-alpha.1

Interner Web-Build im Entwicklungszweig. Ausschließlich Kopien und einen separaten lokalen Ursprung verwenden. Der Stand ist nicht für Produktivdaten freigegeben.

## Start

Node 22 oder neuer, Python 3.12, Git mit vollständigem Verlauf, Bash und Chromium verwenden. Im Repository-Stamm ausführen.

```sh
npm ci --prefix office-modules-lab
bash suite-030/base.sh
cd suite-030
PORT=4181 node ../libreoffice-lab/serve.mjs
```

Der Build liest den Web-Stand 76bc476 aus der Git-Objektdatenbank in ein temporäres Verzeichnis. Die festen Zeilenbereiche gehören genau zu diesem Commit. Die historischen Prüfungen brauchen OpenThesaurus und Chromium mit Zugriff auf lokale Druckvorlagen. Bei bereits vorhandenem 0.2.13-Web-Build sind nach `npm ci --prefix suite-030/pdf-deps --ignore-scripts`, `npm ci --prefix libreoffice-lab` und `npm run build --prefix libreoffice-lab` auch inkrementelle Aufrufe wie `python3 suite-030/build.py /workspace/alpine-current/site/dist` möglich. Dieser Aufruf prüft die Ausgangsversion und die Integrationsstellen, ersetzt aber keine vollständige Release-Prüfung. Bei Versionswechseln einen leeren Ausgabeordner verwenden.

Die sechs Module laufen in derselben Oberfläche auf Port 4181. Das separate Writer-Labor unter `/writer/index.html` benötigt COOP und COEP. Die Hauptanwendung verwendet den bestehenden direkt bearbeitbaren Writer. Sie lädt die zusätzliche WASM-Engine beim Start nicht. Der Dienst auf GitHub Pages garantiert die benötigten Header nicht.

## Prüfungen

In einer zweiten Shell im Verzeichnis `suite-030` nach Installation von openpyxl 3.1.5, XlsxWriter 3.2.9, python-pptx 1.0.2 sowie python-docx 1.2.0 und odfpy 1.4.1 ausführen. Für die PDF-Prüfung werden pdftotext und pdftoppm aus den Poppler-Werkzeugen benötigt. Für jeden Lauf einen frischen Browserkontext und frische Testdateien verwenden.

```sh
export CHROME_PATH=/usr/bin/chromium
export SUITE_URL=http://127.0.0.1:4181/
node --test *.test.mjs
python3 formats.py generate
node qa.mjs
python3 formats.py verify
node offline.mjs
node concurrent.mjs
node writer-keys.mjs
node accessibility.mjs
```

`node concurrent.mjs` prüft die parallele Bearbeitung desselben Writer-Projekts, `node writer-keys.mjs` die Zwischenablage, die Auswahl über Absätze und die Rückkehr zum gespeicherten Stand nach 160 weiteren Zeilen.

`node accessibility.mjs` prüft in Chromium die Startseite und die Startansichten der sechs Module auf hellem und dunklem Hintergrund. Der Test verwendet axe-core 4.14.1 mit den Regelgruppen WCAG 2.0 bis 2.2 auf Stufe A und AA bei 1366 × 900 Pixeln. Das Prüfwerkzeug wird nur im temporären Testprofil geladen. Eindeutige Verstöße lassen den Lauf scheitern. Die manuell zu prüfenden Befunde stehen in `results/accessibility.json` unter `incomplete`. Der Bericht enthält Ausschnitte der Testoberfläche. Nur mit synthetischen Testdaten ausführen.

Die Writer- und Modul-Labore haben zusätzliche eigene Tests. Die integrierte Oberfläche nutzt die mitgelieferten lokalen Bibliotheken SheetJS, JSZip und PptxGenJS. `build.py` ergänzt den kompilierten 0.2.13-Code an eindeutigen Stellen und bricht bei geänderten Ankern ab. Der Quellstand der ursprünglichen App liegt nur als versioniertes Build-Archiv mit Anpassungsskripten vor.

## Dateigrenzen

- Calc unterstützt im integrierten Raster maximal 200 Zeilen und 26 Spalten je Blatt. Der normale XLSX-Export erzeugt eine Datenkopie. Der zusätzliche Layout-Export arbeitet nur in der Importsitzung mit dem Originalpaket und unveränderter Blattstruktur. Er übernimmt geänderte Zahlen und einfache Texte in bestehenden Zellen desselben Typs. Direkt in der Zelle gespeicherte Texte und gemeinsam genutzte Zeichenfolgen werden unterstützt. Änderungen an mehrteilig formatierten Texten, Formeln, geschützten Blättern oder Zelltypen sind ausgeschlossen. Die Layoutkopie entfernt potenziell veraltete Formelwerte und überlässt die Neuberechnung der öffnenden Tabellenkalkulation. Diagrammdaten können bis zur Aktualisierung veraltet sein. Vorhandene versteckte Daten bleiben enthalten.
- Unter **Bearbeiten** fügen **Zeile einfügen** und **Spalte einfügen** eine leere Zeile oberhalb bzw. eine Spalte links von der aktiven Zelle ein. Löschen erfordert eine Bestätigung. Textkennzeichnungen, Zahlenformate und unterstützte A1-Bezüge einschließlich absoluter und blattübergreifender Bezüge wandern mit. Bereiche wachsen bei einer Einfügung im Inneren und schrumpfen bei einer Löschung. Verbleibende Formeln dürfen keinen vollständigen Bezug verlieren. Bei unsicheren Bezügen, dynamischen Adressen wie INDIREKT oder Überschreiten von Z200 bleibt die Arbeitsmappe unverändert. Zahlenargumente wie der Ergebnisindex eines SVERWEIS bleiben gleich. Für strukturelle Änderungen die XLSX- oder ODS-Datenkopie verwenden.
- Im Register **Format** lassen sich Zahlen, Tausendertrennung, Prozent, Euro und US-Dollar mit null bis sechs Dezimalstellen einstellen. Die Anzeige verwendet österreichisches Deutsch. Datumsformate zeigen Zahlen aus dem Excel-Kalender ab 1900 an. Bei der Bearbeitung erscheint der Rohwert, bei Formeln der Ausdruck. Arbeitsmappen mit dem Datumssystem 1904 werden abgewiesen. Über **Format auf Bereich** lässt sich das Format der aktiven Zelle z. B. auf B2:B20 übertragen oder mit Standard entfernen. Eine Änderung ist als Ganzes rückgängig zu machen.
- Die XLSX-Datenkopie unterstützt diese Zahlenmasken bei befüllten Zellen. Individuelle Fremdformate und Formatvorlagen für leere Zellen sind ausgenommen. Bei abweichenden Formatierungen blockiert Calc die Layoutkopie und verweist auf die Datenkopie. CSV übernimmt die Zellwerte ohne diese Darstellung. Für ODS gelten die unten beschriebenen Einschränkungen.
- Calc und XLSX unterstützen einzelne Zellen und Bereiche in anderen Blättern derselben Datei, etwa `=SUMME(Verkauf!$A$1:A20)`. Beim Umbenennen werden Verweise aktualisiert. Verwendete Blätter können erst nach Entfernen der Verweise gelöscht werden. Externe Arbeitsmappen und 3D-Bezüge sind nicht vorgesehen.
- Für eine exakte Suche nach einer Artikelnummer aus D2 in der ersten Spalte der Preisliste liefert `=SVERWEIS(D2;Preise!A2:B20;2;0)` den ersten passenden Preis. Eine Alternative ist `=INDEX(Preise!B2:B20;VERGLEICH(D2;Preise!A2:A20;0))`. Beim Austausch mit XLSX und ODS heißen die Funktionen VLOOKUP, MATCH und INDEX. Für die Suche ist der letzte Parameter 0 erforderlich. Näherungssuche, mehrdeutige Leerwerte und die Ausgabe ganzer Zeilen oder Spalten sind nicht abgedeckt. Der ODS-Export unterstützt als Formelergebnis Zahlen und Wahrheitswerte.
- **Bearbeiten → Bereich markieren** akzeptiert z. B. B2:D6. Alternativ die erste Zelle anklicken und mit Umschalt+Klick die zweite Ecke wählen. Esc hebt die Auswahl im Raster auf. **Format auf Bereich** schlägt die markierten Zellen vor. **Werte kopieren** hält die Werte in der geöffneten Arbeitsmappe bereit. Auf demselben oder einem anderen Blatt die Zielzelle anklicken und **Werte einfügen** wählen. Formelergebnisse werden als Werte kopiert. Leere Felder löschen vorhandene Werte erst nach Bestätigung. Das Zahlenformat am Ziel bleibt bestehen.
- Strg+C bei markiertem Bereich übergibt die Werte zusätzlich als tabgetrennten Text an die Zwischenablage. Text, der wie eine Formel beginnt, erhält dort ein schützendes Apostroph. Für die Übernahme der Zelltypen einschließlich Kennungen und einspaltiger Bereiche **Werte einfügen** verwenden. Das Verschieben ganzer Bereiche samt Formelbezügen wird noch nicht unterstützt. Strg+X schneidet bei einer Bereichsauswahl keine Inhalte aus.
- Strg+V in einer Rasterzelle verteilt tabgetrennten Text ab der aktiven Zelle. Alle Zeilen müssen gleich viele Felder haben. Vor dem Überschreiben fragt Calc nach. Leere Felder löschen Werte. Zahlenformate am Ziel bleiben erhalten. Kennungen mit führender Null und Formeln werden als Text eingefügt. Ohne Tabulator bleibt mehrzeiliger Text in einer Zelle. Der Verlauf umfasst höchstens 40 Schritte und vier Millionen Zeichen je Richtung. Calc lehnt Bereiche ab, die sich damit nicht rückgängig machen und wiederherstellen lassen.
- Calc sichert die Eingabe in der Zelle und in der Formelleiste auch vor dem Verlassen des Felds lokal. Vor dem Schließen „Lokal gespeichert“ abwarten. Mehrzeilige Rasterfelder zeigen bis zu fünf Zeilen und lassen sich für längere Inhalte scrollen. Die Neuberechnung der Anzeige folgt nach einer kurzen Schreibpause oder beim Verlassen des Felds. Die Arbeitsmappe fasst die Änderungen je Feldbesuch für Rückgängig zusammen.
- Alt+Eingabe fügt in einer Zelle oder der Formelleiste einen Zeilenumbruch ein. Eingabe übernimmt die Änderung. Im Raster wechselt Eingabe nach unten und Umschalt+Eingabe nach oben. XLSX- und ODS-Datenkopien vereinheitlichen Zeilenumbrüche zu LF.
- CSV und TSV erfordern UTF-8 und höchstens 32767 Zeichen pro Feld. Calc erkennt bei CSV zunächst das Trennzeichen unmittelbar vor oder nach einem in Anführungszeichen gesetzten Feld. Sonst prüft Calc konsistente Spaltenzahlen mit Semikolon oder Komma außerhalb von Anführungszeichen. Bei mehrdeutiger Trennung wird das Semikolon bevorzugt. Für eindeutige Trennung TSV verwenden. Einfache Dezimalzahlen mit bis zu 15 Ziffern und 12 Nachkommastellen werden als Zahlen behandelt. Kennungen mit führenden Nullen, lange Zahlenfolgen und Formeln bleiben Text. Der CSV-Export des aktiven Blatts schützt potenzielle Formeln mit einem vorangestellten Apostroph, der beim erneuten Einlesen sichtbar bleibt. XLSX erhält den Zellentyp ohne dieses zusätzliche Zeichen.
- ODS wird als Datenkopie mit bis zu 16 Blättern, jeweils 200 Zeilen und 26 Spalten, verarbeitet. Unterstützt sind Texte, einfache Zahlen, Wahrheitswerte und eine Teilmenge von OpenFormula mit Bezügen im selben oder einem anderen Blatt der Arbeitsmappe. Absolute und gemischte Zelladressen sind möglich. Zahlen, Tausendergruppen, Prozent, EUR und USD unterstützen bis zu sechs Nachkommastellen. Bei ODS liest Calc einfache Zellstile sowie Zeilen- und Spaltenvorgaben in `content.xml` und `styles.xml`. Fremdwährungen bleiben als Zahlen erhalten. Kalendertage von 1900 bis 9999 werden mit vier Datumsmasken unterstützt. Ungültige Tage, Uhrzeiten außer Mitternacht und der fiktive Excel-Tag 60 können nicht verlustfrei als ODS-Datum übertragen werden und führen zum Abbruch. Individuelle Stile, Objekte, ausgeblendete Zustände, Verweise auf externe Dateien und wiederholte Formeln bleiben ausgenommen. Importierte Wahrheitswerte werden wie bei XLSX als `=WAHR()` oder `=FALSCH()` geführt. Der Export schreibt den Wahrheitswert mit der zugehörigen Formel. Vor dem Download werden die erzeugten Tabellen erneut eingelesen und Zellwerte sowie Zahlenformate der numerischen Zellen verglichen.
- Im nativen Slides-Projekt stellen **Rückgängig** und **Wiederholen** Folien, Reihenfolge, Farben, Texte und Sprechernotizen wieder her. Mehrere Eingaben in demselben Textfeld bilden bis zum Verlassen einen Schritt. Der Verlauf gilt für die aktuelle Sitzung und speichert je Richtung höchstens 40 Schritte mit zusammen vier Millionen Zeichen. Beim Überschreiten des Speicherlimits kann eine Änderung ohne Rückkehrpunkt bleiben.
- **Folienfarben** zeigt sechs Farbvorschläge mit passender Schriftfarbe. **Farben übernehmen** ändert zunächst nur die aktive Folie. **Auf alle Folien anwenden** ändert alle bestehenden Folien in einem Schritt. **Hintergrund** bleibt für andere Farben verfügbar.
- Für einfarbige Folien in nativen Projekten wählt Slides anhand der relativen Helligkeit die kontrastreichere Schriftfarbe aus Schwarz und Weiß. Das gilt im Editor, beim Präsentieren und in HTML-, PPTX- und PDF-Exporten. Importierte PPTX-Designs behalten ihre eigenen Farben.
- Im Slides-Projekt öffnet **Präsentieren** die aktuelle Folie ohne Sprechernotizen. Die Pfeiltasten links und rechts sowie Bild auf und Bild ab wechseln die Folie. Pos1 und Ende springen zur ersten und letzten Folie. **Vollbild** nutzt die Browserfunktion. Bei Ablehnung füllt die Folie das Browserfenster aus. Über die Schaltfläche oder Escape kehrt man zur normalen Ansicht zurück. Der PPTX-Kopierdialog ist hiervon ausgenommen.
- Slides erstellt neue PPTX-Dateien mit Hintergrund, Titel, Text und Sprechernotizen. Der gesonderte PPTX-Dialog ändert Textabschnitte, Folienreihenfolge, Objektpositionen und vorhandene Sprechernotizen im importierten Paket. Enter fügt in Text und Notizen einen Zeilenumbruch innerhalb des Absatzes ein. Beim erneuten Öffnen erscheint jede neue Zeile als separater Textabschnitt. Der Export begrenzt die Gesamtzahl auf 5000 Abschnitte und sperrt Umbrüche bei speziellen Erweiterungen am Textabschnitt. Unter **Schrift für Text** lassen sich Fett, Kursiv und Unterstrichen für einen Textabschnitt ein- und ausschalten. **Geerbt** entfernt die direkte Vorgabe und überlässt die Darstellung dem Absatz oder der Folienvorlage. Das Eingabefeld zeigt die direkte Formatierung. Notizen sind abschnittsweise im Textbereich des Notizenplatzhalters bearbeitbar. Gesperrte Abschnitte, Seitenzahlen und Miniaturen sind ausgenommen. Es werden keine neuen Notizenseiten angelegt. Strg+S oder ⌘+S fordert den Download einer PPTX-Kopie an. Bei Abschnitten oder erweiterten Folienlisten ist das Verschieben deaktiviert. Die Bilddateien und Layoutvorlagen bleiben erhalten. Es gibt keine vollständige Layoutvorschau, keine automatische Sicherung dieses Dialogs und keine Garantie gegen Textüberlauf. Vor dem Schließen die Kopie herunterladen und prüfen.
- Eine schematische Ansicht zeigt bewegliche Bilder und Formen als beschriftete Rechtecke. Sie unterstützt Ziehen, Pfeiltasten in Schritten von 1 mm, Umschalt mit Pfeiltasten in Schritten von 1 cm sowie direkte Eingabe in Zentimetern. Die Größe lässt sich proportional in Prozent des importierten Originals einstellen. Zurücksetzen stellt die ursprünglichen Maße und die Position dieses Objekts wieder her. Berücksichtigt werden höchstens 100 direkt positionierte Objekte pro Folie. Gruppen, gedrehte, nicht vollständig innerhalb der Folie liegende und gegen Auswahl oder Bewegung gesperrte Objekte sind ausgenommen. Eine Größensperre bleibt wirksam.
- Der PDF-Export nativer Slides-Projekte schreibt eine 16:9-Seite je Folie mit durchsuchbarem Titel und Inhalt ohne Sprechernotizen. Der Export bricht bei Textüberlauf oder fehlenden Schriftzeichen vor dem Download ab. Die lokale Schrift DejaVu Sans kann vom Browserbild abweichen. Importierte PPTX-Pakete im separaten Dialog sind davon ausgenommen.
- Draw bettet eine Rasterkopie der Zeichenfläche mit 1800 × 1200 Pixeln auf einer PDF-Seite ein. Für spätere Bearbeitung das Projekt behalten.
- Im Dialog **Wiederherstellung** kann man automatische Wiederherstellungspunkte für alle sechs Module zusammen ausschalten. Der Schalter ist anfangs eingeschaltet und gilt im aktuellen Browserprofil für diesen Ursprung. Bereits gespeicherte Stände bleiben erhalten. Manuelle Sicherungen und das Speichern des aktuellen Projekts funktionieren weiterhin. Die separate Writer-Laboranwendung verwaltet ihre eigene Einstellung. 0.2.13 kennt den neuen Schalter nicht.
- Die Wiederherstellung überspringt unlesbare Einträge und zeigt deren Anzahl an. Sie öffnet geprüfte Projekte als Kopie. Sie prüft Struktur und Zuordnung zum Projekt. Neue Stände enthalten eine CRC-32-Prüfsumme für Zeitpunkt und Projektdaten. Ältere Stände sind als „Altbestand ohne Prüfsumme“ gekennzeichnet. Die Prüfsumme dient der Erkennung versehentlicher Beschädigung. Gegen absichtliche Änderungen bietet sie keinen Schutz. Die Löschfunktion entfernt alle manuellen und automatischen Wiederherstellungspunkte einschließlich unlesbarer Einträge.
- Notizen lassen sich über Titel, Inhalt und Abschnitt suchen. Die Wiederherstellung öffnet einen neuen Projektstand. Zeichnungen können auch als transparentes PNG gespeichert werden.
- Importe mit externen Beziehungen oder bekannten aktiven Inhalten werden für XLSX, ODS und PPTX abgelehnt. Keine vertraulichen Originale oder nicht vertrauenswürdigen Archive verwenden. Siehe [Status](STATUS.md).

## Office-Import und Grenzen

Der gemeinsame Import für DOCX, DOTX, ODT, XLSX, ODS und PPTX prüft ZIP-Verzeichnis, Pfade, tatsächliche entpackte Größen und CRC-32 vor der Weitergabe. Komprimierte Dateien benötigen `DecompressionStream('deflate-raw')`. Bei fehlender Unterstützung bleibt die Datei geschlossen. Der reguläre Import begrenzt Office-Dateien bereits vor dem Einlesen auf 25 MiB. Das separate Writer-Labor akzeptiert bis 30 MiB. Für beide gelten bis zu 2.000 Archiveinträge, 24 MiB je Eintrag, 96 MiB entpackt und 10 MiB für den Hauptteil.

Externe Office-Beziehungen einschließlich gewöhnlicher Weblinks können die Öffnung verhindern. Dasselbe gilt für externe ODT-Verweise, eingebettete Objekte, Signaturteile und erkannte aktive Inhalte. Die Prüfung deckt nicht sämtliche möglichen Dokumentfunktionen oder Schadsoftware ab. CRC-32 erkennt Übertragungsfehler und ist kein Echtheitsnachweis. Serielle Prüfung und die nachfolgende Verarbeitung durch den jeweiligen Importer können bei großen Dateien zusätzliche Zeit beanspruchen.

## Lokale Rückkehrprobe

Nach dem Erstellen der Alpha mit derselben Ausgangsversion im Repository-Stamm ausführen.

```sh
node suite-030/rollback.mjs /workspace/alpine-current/site/dist
```

Der Pfad muss auf den gebauten Web-Stand 0.2.13 zeigen. Das Skript startet einen kurzlebigen Server auf einer zufälligen Loopback-Adresse und Chromium mit einem leeren Profil. Es schaltet die Dateien am selben Ursprung von 0.2.13 auf die Alpha und wieder zurück. Der echte Service Worker muss jeweils die Kontrolle übernehmen. Nach der Rückkehr müssen Startseite und Versionsdatei auch offline wieder 0.2.13 ausweisen. Der Test erzeugt pro Version sechs Dokumente über die Oberfläche. Er bearbeitet Text, eine Tabellenzelle, einen Folientitel, eine Zeichnung und eine Notiz und erstellt ein PDF-Projekt im Ausgangszustand. Er vergleicht IDs, Titel, Modultypen und gespeicherte Dokumentdaten der zwölf Projekte in IndexedDB. Der Browser und der Server werden am Ende geschlossen. Es findet kein Deployment statt.

Die Probe ist auf synthetische Projekte und den simulierten lokalen Versionswechsel begrenzt. Für den produktiven Rückweg bleiben ein archiviertes, verifiziertes Auslieferungsartefakt, ein gesonderter Cache-Schlüssel für die Wiederveröffentlichung, eine Prüfung komplexer Bestandsdateien und Sicherungen sowie die Verifikation unter dem tatsächlichen Pages-Pfad erforderlich.

## Signaturprüfung

Der vollständige Entwicklungsbuild installiert die PDF-Werkzeuge aus dem separaten Lockfile. Auch der temporäre 0.2.13-Vergleichsbuild verwendet die aktualisierten Werkzeuge. Er ist keine bytegleiche Kopie des veröffentlichten Artefakts. Für inkrementelle Builds müssen die historischen Worker-Einstiegsdateien im Verzeichnis `pdf-local-tools` neben `site` verfügbar sein. Der Builder erstellt die vier Worker neu und aktualisiert den Service-Worker-Schlüssel.

Mit OpenSSL und Chromium im Repository-Stamm `CHROME_PATH=/usr/bin/chromium bash suite-030/signatures.sh` ausführen. Die historischen Browserprüfungen verwenden synthetische Dokumente und temporäre Testzertifikate. Sie prüfen einfache und mehrfache Signaturen mit unabhängiger CMS-Prüfung, Erhaltung früherer Revisionen und lokaler Vertrauensprüfung. Die Anwendung ist kein qualifizierter Vertrauensdienst.

## Browservergleich

Die Suite-Prüfung verwendet standardmäßig Chromium. Für zusätzliche Läufe die zur gesperrten Playwright-Version gehörenden Browser mit `office-modules-lab/node_modules/.bin/playwright-core install firefox webkit` installieren. Im Verzeichnis `suite-030` je Browser `python3 formats.py generate`, dann `SUITE_BROWSER=firefox node qa.mjs` oder `SUITE_BROWSER=webkit node qa.mjs` und anschließend `python3 formats.py verify` ausführen. Die Ergebnisdateien werden wiederverwendet, daher die Browser nacheinander prüfen. Der Vergleich untersucht die sechs Module und deren Testexporte. Der separate WASM-Worker, die Offline-Prüfung und das Rückkehrszenario werden weiterhin in Chromium getestet. WebKit unter Linux ist kein Gerätetest von Safari auf macOS oder iOS.

## Browserabsturz im Wegwerfprofil

Mit laufendem Entwicklungsserver auf Port 4181 im Verzeichnis `suite-030` den Befehl `(ulimit -c 0 && node crash-recovery.mjs)` ausführen. Der Test startet eine eigene Chromium-Instanz mit temporärem Profil und beendet sie gezielt über die DevTools-Methode `Browser.crash`. Er verwendet ausschließlich Testnotizen. Nach dem Neustart mit demselben Profil werden der letzte bestätigte Bearbeitungsstand und eine ältere Sicherung als eigenständige Kopie geprüft. Der Test benötigt Netzverbindung zum lokalen Server und blockiert Service Worker, um die Datenprüfung vom separaten Offline-Test zu trennen.


## Gegenprobe mit LibreOffice

Nach der Browserprüfung und `python3 formats.py verify` im Verzeichnis `suite-030` lässt sich mit `python3 office_check.py` der Austausch mit einem lokal installierten LibreOffice prüfen. Ausschließlich mit den synthetischen Testdateien aus diesem Lauf verwenden. Das Skript startet `soffice` mit einem temporären Profil, konvertiert zwei XLSX-Dateien in ODS und eine ODS-Datei in XLSX und kontrolliert Formeln, Werte und Zahlenformate. Diese lokale Zusatzprüfung erfordert kein Office-Programm auf den Geräten der Web-App und ist vom GitHub-Browsertest getrennt.


Die ergänzende Prüfung `python3 impress_check.py` verwendet dieselben synthetischen Testdateien, LibreOffice Impress und PyMuPDF (lokal 1.26.6). Sie vergleicht die Bildposition und -größe auf zwei von Impress ausgegebenen PDF-Seiten mit den erwarteten Werten. Pro Koordinate gilt eine Toleranz unter einem PDF-Punkt.
