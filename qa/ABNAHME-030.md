# Prüfbericht AlpineOffice Web 0.3.0-alpha.1

**Empfehlung für den Stand aabec74 – Veröffentlichung gesperrt.** Nur die Integration der sechs Web-Module ist als vollständiges Freigabekriterium nachgewiesen. Die [zwölf Einzelentscheidungen](../suite-030/STATUS.md#zwölf-voraussetzungen-für-die-freigabe) und die [Funktionsmatrix](../suite-030/MATRIX.md) bleiben maßgeblich. Dieser Zwischenbericht gilt für die Entwicklung auf `experimental/libreoffice-030`. Er enthält keine Freigabe und keine Prüfsumme eines Release-Builds.

## 1. Umgesetzt und im angegebenen Umfang geprüft

| Modul | Nachweis | Einschränkung |
|---|---|---|
| Writer | Direkte Eingabe, Tabellenzelle und Absatz, 600 Absätze mit Bildern und Tabellen, im lokalen Vergleich 24 Seiten mit gleichen Absatzanfängen in DOCX, ODT und PDF | Komplexe Seitenlayouts und mehrdeutige Einfügepositionen |
| Calc | 5.200 Zellen, Textersatz und Verschieben auf demselben Blatt mit Rücknahme, Blattbezüge, 41 Zahlenformate mit Datum, Zeitstempel und Uhrzeit, Schriftgestaltung, Umbruch und Diagrammexport. Ausgewählte Werte als XLSX-Tabelle mit Filtern | Einfache Datenkopie und eingeschränkte Layoutkopie haben unterschiedliche Grenzen |
| Slides | Folien, Notizen, Bild und bearbeitete Tabelle mit sechs Zellen in PPTX. Drei Formtypen in nativen Projekten, sieben Ausrichtungen, getrennte Maße und RGB-Füllung im PPTX-Dialog. Präsentation und Ausgaben ohne sichtbare Notizen in PDF und HTML | Pro nativer Folie ein Bild, eine Tabelle oder eine Form. Freie Layoutbearbeitung fehlt |
| PDF | Lokale Texterkennung in fünf Sprachen, Schwärzungsprobe, Signaturprüfung einschließlich mehrerer Revisionen | Synthetische Fälle decken nicht jede PDF-Struktur ab |
| Notes | Markdown, Tabelle, Bild, Verlauf, Wiederherstellung und Offline-Speichern | Ein Bild je Seite. Darstellung von Daten-URLs in externen Programmen und native Eingabe großer Textmengen offen |
| Draw | Formen, Füllungen und Stift, Beschriftungen und Auswahl per Liste, Vorder- und Hintergrund mit Rücknahme. Prüfung von SVG, PNG und PDF | Einzeiliger Text. Freies Bearbeiten bestehender Formen offen |

## 2. Offener Funktionsumfang

Neben den genannten Grenzen bleiben die Teilumfänge der Matrix zu prüfen. Nächste Schwerpunkte sind die [native Writer-Abnahme](../libreoffice-lab/ROADMAP-0.3.0.md), größere und fremde Office-Dateien sowie Tastatur- und Touchbedienung. Automatische Prüfungen einzelner Funktionen schließen keine ganze Kategorie ab.

## 3. Experimentelle Funktionen

Das optionale Writer-Labor benötigt eine isolierte Browserumgebung und beim ersten Laden eine Verbindung. Es prüft Änderungen vor der Übernahme. Die Wortlöschung reicht innerhalb eines Absatzes bis zum nächsten Sprungziel. Sie kann Leerzeichen und Satzzeichen einschließen. Die Mausauswahl unterstützt auch wiederholte Wörter auf einer Seite. Eine temporäre Textprobe ermittelt die Position. Bei leerem Eingabefeld prüft Writer die erste Pfeil- oder Löschtaste nach einem Klick zusätzlich anhand der Markierungsfläche eines Zeichens. Das erfordert weitere Dokumentöffnungen und kann bei komplexem Layout scheitern. Die Auswahl per Tastatur oder Maus ist auf 500 UTF-16-Codeeinheiten innerhalb eines Absatzes ohne Tabulator beschränkt. Die Auswahl erscheint auf der Dokumentseite und als Text im Eingabeformular. Bei fehlenden oder ungültigen Geometriedaten bleibt nur die Formularvorschau. Ein dauerhaft frei beweglicher nativer Cursor mit beliebiger Auswahl bleibt offen. Der Haupteditor ist getrennt nutzbar.

## 4. Testergebnisse

- Für aabec74 bestanden [Writer-Labor](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52882486406) und [Web-Integration](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52882486395) einschließlich der Browserprüfungen in Chromium, Firefox und WebKit unter Linux. Lokal bestanden 97 automatisierte Einzeltests, Offline-Neustart mit 381 Cache-Einträgen und Rückkehr zu 0.2.13. Die Positionsprüfungen vor „Wien Wien“ lösten keine automatische Speicherung aus. Nur die bestätigte Änderung und die Rücknahme schrieben je eine Fassung. Der japanische Entwurf blieb beim simulierten Ausfall des Workers erhalten und ließ sich nach dem Neustart übernehmen.
- Bei wiederholten Zeichen schloss das Writer-Labor die Eingabe bisher auch nach erfolgreicher Änderung, wenn der Text allein die Cursorposition nicht mehr eindeutig bestimmte. Der [Chromium-Test](../libreoffice-lab/mouse-selection.mjs) verzögert die Verarbeitung gezielt und merkt die nächste Eingabe vor. Nach „Ö“ vor „Österreich“ ergibt die vorgemerkte Eingabe „X“ in ODT und DOCX „ÖXÖsterreich“. Bei einer absichtlich nicht bestätigten zweiten Position bleibt „ÖX“ als Entwurf erhalten. In beiden Fällen stimmten die Dateibytes nach Abbruch beziehungsweise zwei Rücknahmen mit dem Ausgangsdokument überein.
- In der zusätzlichen lokalen Probe am Wortende ergaben „e“ und „X“ hinter „Grüße“ in beiden Formaten „GrüßeeX“. Die Positionsprüfung betrifft einzeilige Eingaben. Sie öffnet zwei weitere Dokumentkopien, wenn der eingefügte Text an mehreren Stellen dieselbe Zeichenfolge ergeben würde. Sie kann bei fehlender Cursorinformation oder abweichender Dokumentstruktur scheitern.

- Die [Web-Prüfung für fac269b](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52880907448) bestand unter Linux in Chromium, Firefox und WebKit, einschließlich des korrigierten Bildverschiebetests, der Formbearbeitung und der unabhängigen Dateiprüfung. Auch Signaturen, Rückkehr und Inventarvergleich waren erfolgreich.

- Die [Offline-Probe](offline-tables.mjs) exportierte bei deaktiviertem HTTP-Cache eine Calc-Tabelle und eine Präsentation mit Tabelle und Dreieck. Das Dreieck war als violette Form in der zweiten PPTX-Folie enthalten. In einer neuen Offline-Seite ließen sich die SVG-Daten aus der HTML-Ausgabe dekodieren. Die lokale Rückkehrprobe verglich alle zwölf Projekte und die wiederhergestellten Kopien einschließlich der Formdaten.

- Der [erste Lauf für 5e2fa40](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52880179729) scheiterte beim Ziehen eines Bildes. Die feste Fußleiste verdeckte bei 700 Pixel Fensterhöhe nach der Tastaturbewegung den Mittelpunkt des Bildes. Nach der Korrektur prüft der Test zuerst das Ziel unter dem Zeiger und dann die Positionsänderung.
- Die [Impress-Probe](office-shapes.py) öffnete vier PPTX-Kopien und bestätigte Formtyp, Füllfarbe und Maße nach der Konvertierung in ODP. Das bearbeitete Rechteck maß 6 × 2,5 cm. Aus dem nativen Slides-Projekt kamen drei einzeln bearbeitbare Formen mit den erwarteten Farben und Positionen an. Python prüfte zusätzlich die XML-Daten, die drei gerenderten PDF-Seiten und die Trennung der Notizen von der sichtbaren Ausgabe.
- Im ersten Touchversuch ging beim Farbwechsel die zuletzt eingegebene Höhe verloren. Farbe und Maße werden nun unabhängig aktualisiert. Die [Touchsimulation](touch-web.mjs) bestand bei 390 und 1024 Pixel Breite. In Chromium wurde außerdem die Speicherung per Strg+S direkt aus dem Maßfeld geprüft. Lokal bestanden 97 Einzeltests.

- Beim ersten Desktop-Lauf überschrieb die letzte erwartete Uhrzeit die Liste der erwarteten Summen im Prüfskript. Die unabhängig ausgelesenen Formelergebnisse waren korrekt. Nach der Trennung der beiden Sollwerte in [d9d8195](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52878612022) bestanden der Web-Lauf und lokal alle zwölf Konvertierungen mit `python3 suite-030/office_check.py` und LibreOfficeDev 26.8.0.0.alpha0. Der Test umfasst 40 bisherige Zahlenformate sowie die neue Uhrzeitmaske. Die ersten sechs Werte im Blatt Bericht lauteten 19, 11, 42, 50, 1 und 30. Die Korrektur betrifft nur den Test, der Web-Build bleibt auf dem Stand 2a2f43c.

- Die [erste Uhrzeitprüfung für 34c5c43](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52877402702) und die [Prüfung der Rundungskorrektur für 2a2f43c](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52877898996) bestanden unter Linux in Chromium, Firefox und WebKit. Die lokale Offline-Prüfung für 2a2f43c bestätigte 381 Cache-Einträge und fünf OCR-Sprachen. Das optionale Writer-Labor wurde seit bbe0c88 nicht geändert.

- Calc liest und speichert Uhrzeiten im Format `hh:mm:ss`. Die Dateiprobe vergleicht 00:00:00, 12:34:56 und 23:59:59 in ODS und XLSX. Der Zellwert bleibt ein Tagesanteil. Die Eingabe als Text mit Doppelpunkten, Zeitspannen ab 24 Stunden und Sekundenbruchteile sind nicht abgedeckt.
- Die [Desktop-Probe](desktop-import.mjs) verwendet die Datei `timestamp.ods` aus dem Browserlauf. LibreOfficeDev schrieb 12:34:56 beim XLSX-Export mit 15 signifikanten Stellen. Erst nach der Korrektur in 2a2f43c erkannte AlpineCalc die Zeit wieder als ganze Sekunde. Lokal bestanden 96 Einzeltests einschließlich aller 86.400 Tagessekunden in beiden Darstellungen. Die Korrektur gilt ausschließlich für numerische XLSX-Zellen mit der Uhrzeitmaske. Die Prüfung umfasst keine beliebigen Währungs- oder Mengenrundungen.

- Die [Web-Prüfung für bbe0c88](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52876151753) bestand in Chromium, Firefox und WebKit unter Linux einschließlich unabhängiger Dateiprüfungen. Auch die Signaturtests und die Rückkehrprobe waren erfolgreich. Lokal bestanden die Touch-Simulationen bei 390 und 1024 Pixel Breite, die Offline-Exporte aus Calc und Slides sowie PDF-Optimierung und Umwandlung in PPTX ohne Netz. Der [Austausch mit Desktop-LibreOffice](desktop-import.mjs) bestätigte Bild und Titel der bearbeiteten Präsentation sowie Tabellenblätter und neu berechnete Summe.

- Für bbe0c88 bestand das [Writer-Labor auf GitHub](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52876151814) einschließlich dreier Kaltstarts und der Bearbeitung von Absatz 1200. Lokal bestanden 94 Einzeltests. Der [Maustest](../libreoffice-lab/mouse-selection.mjs) prüft in Chromium die erste Pfeil- oder Löschtaste direkt nach einem Klick und das Ersetzen des ersten oder zweiten „Wien“ in „Wien Wien“. Die Prüfung vergleicht den XML-Text aus ODT und DOCX und nach Rückgängig die vollständigen Dateien. Eine simulierte Kollision mit der Positionsmarke und eine absatzübergreifende Auswahl müssen ohne Änderung abbrechen.

- Die [Sicherungsprobe](writer-autosave.mjs) erfasste in der gebauten App alle Schreibaufrufe der automatischen Sicherung. Bei Auswahl des ersten „Wien“ und beim ersten Pfeilschritt nach einem Klick gab es für ODT und DOCX keinen Schreibaufruf. Löschen und Rücknahme lösten jeweils genau einen aus. Die SHA-256-Werte der Arbeitskopien entsprachen den Downloads. Zum Wiederholen nach der Laborprüfung die Suite auf Port 4181 mit den Isolationsheadern starten und im Repository-Stamm `node qa/writer-autosave.mjs` ausführen.

- Mit `WRITER_URL=http://127.0.0.1:4181/writer/index.html node qa/writer-ime.mjs` blieben bei erzwungenem Worker-Ausfall Auswahl und laufende Texteingabe erhalten. Nach dem Neustart bestätigte die Probe den erneuten Export von DOCX und ODT und eine bytegenaue ODT-Rücknahme. Desktop-Writer öffnete sieben synthetische Eingabedateien und zehn Formatierungsbeispiele. Das belegt keine allgemeine Layouttreue.

- Die [Web-Integration für 5c0518c](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52873217903) prüfte die sechs Module in Chromium, Firefox und WebKit unter Linux. Die Probe hielt das Laden der Trennmuster an und setzte die Eingabe im zweiten Absatz fort. Beim Wechsel zur Startseite während des PDF-Abrufs blieb die Navigation nach dem Fortsetzen erhalten. Chromium prüfte auch den Ausfall beider Ressourcen. Mit fehlenden Trennmustern ließ sich der Text speichern. Bei fehlendem PDF-Modul blieb die Startseite erreichbar.

- Im [ersten Versuch](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52872347317) legte der Ladetest sechs Projekte in der zuvor leeren Datenbank an. Die unveränderte Prüfung abgebrochener Importe bestand [nach Trennung der Browserprofile](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52872802983) wieder. Ein abgelehnter XLSX- oder ODS-Import hinterließ kein Projekt.

- Die [lokale Exportprobe](writer-patterns.mjs) bestätigte, dass Writer die Trennmuster erst nach Aktivierung der Silbentrennung anfordert. Die automatische Trennung von „Donaudampfschifffahrtsgesellschaft“ blieb nach dem Neuladen sichtbar. Die ausgelesenen Texte aus DOCX, ODT und PDF enthielten keine zusätzlichen Trennzeichen.

- Bei den [lokalen Messungen](WEB-030.md) fiel die Datenmenge der Startseite ohne Service Worker. Die erste Aktivierung eines Moduls kann länger dauern. Neue Tabs luden die Trennmuster und das PDF-Modul ohne Netz über den Service Worker. Der Offline-Test erfasste 381 Einträge und las fünf Wörter in fünf Sprachen. 92 Einzeltests bestanden lokal.

- Die [Prüfung für 76f7baf](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52871822574) bestätigte den Link zum Firmen-Repository und die Versionsprüfung der Web-Vorschau. Für die simulierten Serverversionen 0.2.13, 0.3.0 und 0.3.0-alpha.2 bot die Vorschau keine Installation an. Eine ungültige Versionsangabe führte zur Fehlermeldung. Der Build schließt die Desktop-Dateiübergabe und den alten Windows-Download aus.

- Die [Web-Integration für da1de1a](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52871088261) prüfte Rechteck, Ellipse und Dreieck in geöffneten PPTX-Dateien. Nach Entfernung des Dreiecks blieben die beiden anderen Formen erhalten. Außerhalb der betroffenen Folie blieben alle Paketteile bytegleich. [Impress](office-shapes.py) übernahm Typ, Farbe und Position beider Testdateien. Die Größen wichen bei der Konvertierung nach ODP um bis zu 0,001 cm ab.

- Für 04145bf bestanden [Writer-Labor](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52870552153) und [Web-Integration](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52870552094). Die erste lokale ODT-Probe hatte eine direkte Zeichenformatierung am Absatz übersehen. Nach der Korrektur bestätigten die XML-Prüfung und das [PDF aus Desktop-Writer](office-writer-format.py) jeweils Fett, Kursiv und Unterstreichung für die ganze Auswahl in DOCX und ODT. Die Rücknahme stellte die Teilformatierung bytegenau wieder her. Vererbte Vorlagen und komplexe Textstrukturen bleiben offen.

- Die [Web-Integration für fb18c8e](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52869520560) prüfte die sechs Module unter Linux in Chromium, Firefox und WebKit. Die Calc-Probe schloss Esc, ein belegtes Ziel, eine abgebrochene Bestätigung, Rücknahme, Wiederholung und erneutes Öffnen ein. Chromium nutzte Strg+X und Strg+V. Firefox und WebKit nutzten die Schaltflächen. Lokal bestanden 91 Einzeltests, fünf OCR-Sprachen im Offlinebetrieb und die Rückkehr zu 0.2.13.

- Nach dem Browserlauf prüfte `python3 qa/office-move.py` mit Desktop-Calc beide Konvertierungen zwischen XLSX und ODS. Nach der Verschiebung von A1 bis C1 nach B3 bis D3 und der Änderung von C3 auf 7 enthielten beide Formate die Summe 10 in D3 und den doppelten Wert 20 auf dem Blatt Büro. Bereits referenzierte oder belegte Ziele außerhalb der Quelle, dynamische Formeln und teilweise betroffene Bereiche sperren die Verschiebung.

- Das Writer-Labor prüfte in Chromium die [Mausauswahl in beide Richtungen](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52868230276) und das [Ausschneiden mit bestätigter Zwischenablage](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52868596169). Bei verweigertem Schreibzugriff blieben Auswahl und Datei erhalten. Nach Ausschneiden und Einfügen stellten zwei Rücknahmen DOCX und ODT bytegenau wieder her. Auch die zugehörigen Webprüfungen für [0ba0f36](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52868230313) und [5d60f64](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52868596264) bestanden.

- Die [Web-Integration für 5640805](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52866577212) bestand die Prüfung aller sechs Module in Chromium, Firefox und WebKit unter Linux, unabhängige Dateikontrollen, PDF-Signaturtests, Rückkehr und Inventarvergleich. Die native Engine wurde in Chromium geprüft.

- Die erweiterte [Eingabeprüfung](writer-ime.mjs) für 5640805 hielt eine Auswahl kurz im Worker an und bestätigte den Erhalt eines währenddessen eingegebenen Entwurfs. Bei einer anschließenden Ersetzung wurde ein Worker-Ausfall simuliert. Die Notfall-ZIP enthielt die unveränderte ODT-Datei, den ausgewählten Text im Hinweis und den Entwurf separat. Nach Neustart und erneuter Bestätigung stand „Schnee · 雪“ genau einmal in DOCX und ODT. Einmaliges Rückgängigmachen stellte das alte ODT bytegenau wieder her.

- Die lokale Serverprobe mit `node isolation.mjs` im Ordner `suite-030` bestätigte für 5640805, dass der Haupteditor keine WASM-Dateien vorab lädt. Ohne Isolationsheader des Servers öffnete der Service Worker das Labor in einem eigenen isolierten Fenster. Das Labor erstellte ein ODT. Der ursprüngliche Entwurf blieb im Hauptfenster erhalten. Eine ausdrücklich abweichende Serverrichtlinie wurde respektiert.

- Das [Writer-Labor für 5640805](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52866577161) bestand den neuen Auswahltest, die unabhängige Prüfung der Dokumente und Tabellen, drei frische Starts ohne Wiederherstellung und die Bearbeitung des 1200. Absatzes.

- Der [DOCX-Test](word-selection.py) markierte zwei und vier lange Wörter in einer Tabellenzelle. Bei vier Zeilen meldete die Engine drei Flächen. Das mittlere Rechteck bedeckte beide vollständig markierten Zeilen. Die Prüfung kontrolliert Lage, Höhe und Breite. Ein simulierter Absatzwechsel zwischen Zellen wurde vor dem Speichern erkannt. Entwurf und Datei blieben erhalten.

- Für 5640805 bestanden lokal 86 Einzeltests. Der [ODT-Test](../libreoffice-lab/long-selection.mjs) markierte 500 UTF-16-Codeeinheiten vorwärts und rückwärts und prüfte den Inhalt der exportierten Datei vor und nach dem Ersetzen. Rücknahme und Wiederholung ergaben jeweils identische Dateien. Nach Verlängerung des Absatzes auf 510 Einheiten wurde die Auswahl bis zum Absatzanfang ohne Dateiänderung abgewiesen.

- Die [Web-Integration für a779267](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52865112419) bestand die Prüfungen in Chromium, Firefox und WebKit unter Linux einschließlich PDF-Text zu PPTX, der Dateiprüfung mit unabhängigen Lesern und des Abbruchs beim Tabellenimport. Auch Signaturprüfung, Rückkehr und Inventarvergleich bestanden. Damit ist der WebKit-Fehler aus afcb0fb für diesen Testfall behoben.

- [Writer-Eingabe](writer-ime.mjs) für a779267. Mit den lokalen Servern der Web-App und des LibreOffice-Labors prüft `node qa/writer-ime.mjs` mehrstufige japanische Eingabe über das Chromium-Entwicklerprotokoll. „東京 — Grüße aus Wien · 春“ blieb im Haupteditor nach Abbruch eines Zwischenstands, Rücknahme, Wiederholung, Neuladen und Öffnen beider Exportformate erhalten. Im Labor bestätigte die XML-Prüfung denselben Text in DOCX und ODT. Die Prüfung deckt weder die Darstellung aller Zeichen noch eine echte Bildschirmtastatur ab.

- Für a779267 bestanden zudem die simulierten Touch-Abläufe aller sechs Module bei 390 und 1024 Pixel Breite sowie der Tabellenexport aus Calc und Slides in getrennten Offline-Tabs.

- Stand a779267 bestand lokal 85 Einzeltests sowie die Offline- und Rückkehrprobe. Bei abgebrochenem XLSX- und ODS-Import blieb die Projektdatenbank leer. Nach Zustimmung wurden Werte aus dem verborgenen Blatt sowie der ausgeblendeten Zeile und Spalte sichtbar.

- Der [Offline-Test über die Oberfläche](offline-pdf-slides.mjs) exportierte zwei PDF-Seiten als bearbeitbaren PPTX-Text mit und ohne native asynchrone Stream-Iteration. Die PDF-Optimierung mit qpdf erzeugte eine andere Datei mit identischem Text und identischen PNG-Ausgaben beider Seiten bei 640 Pixeln Kantenlänge. Die [Paketprüfung](PAKETPRUEFUNG-030.md) weist die Herkunft von PDF.js und qpdf nach.

- Die [Web-Integration für afcb0fb](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52863893500) scheiterte in WebKit bei der PDF-Textübernahme in PPTX. Chromium, Signaturprüfung und Rückkehrprobe waren erfolgreich. Der Test bleibt verpflichtend.

- Für afcb0fb bestanden 81 Node-Tests, zwei identische Builds, die Rückkehrprobe und der Offline-Neustart mit 381 Cache-Einträgen. Offline waren drei Office-Lizenztexte lesbar. Das neue PPTX-Paket bestand die Tabellenprüfung mit Impress. Der [zusätzliche Impress-Test](office-pdf-slides.py) bestätigte bearbeitbare Textobjekte und dieselbe Wortfolge auf beiden Seiten nach PDF → PPTX → ODP bzw. PDF. Geprüft wurde ein synthetisches Dokument mit Umlauten und Eurozeichen.

- [Desktop-Import](desktop-import.mjs) für afcb0fb mit LibreOfficeDev 26.8 unter Linux. Nach `python3 suite-030/formats.py generate` bei laufendem lokalem Server `node qa/desktop-import.mjs` im Repository-Stamm ausführen. Impress und Calc speicherten die Testdateien erneut. Nach Bearbeitung in Chromium und erneutem Öffnen in der Web-App und in LibreOffice blieben zwei Folien, das Bild und beide Titel sowie zwei Tabellenblätter, die Formel und die neu berechnete Summe 12 erhalten.

- [LibreOfficeKit für d4a0293](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52862591299) bestand die native Bearbeitung, die unabhängige DOCX- und ODT-Prüfung, drei Kaltstarts und den Test mit 1200 Absätzen. Lokal bestanden 81 Node-Tests und die Offline-Prüfung mit 379 Cache-Einträgen. Der zusätzliche DOCX-Test bestätigte den Erhalt eines Entwurfs und die Ablehnung eines simulierten zusätzlichen Kursivstils in der Nachbarzelle. Die Änderung der drei direkten Zeichenattribute wurde in einfachen Absätzen getestet. Geerbte Stile und komplexe Absätze sind nicht vollständig abgedeckt.

- Die [Calc-Integration für 4219522](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52859189700) mit Warnung vor abweichenden historischen Datumswerten bestand den Durchlauf in Chromium, Firefox und WebKit, unabhängige Dateiprüfungen, Signaturtests, Rückkehrprobe und Inventarvergleich.
- Für 346680c bestanden 79 Node-Tests, die gezielte Bearbeitung der Folientabelle in Chromium, beide Touch-Simulationen (390 und 1024 Pixel Breite), Offline-Tabellenexporte, Offline-Neustart mit 379 Cache-Einträgen, Inventarvergleich und Rückkehrprobe. Bei zu langen Eingaben, leeren Überschriften und mehrzelliger Einfügung in eine Zelle blieb die Tabelle unverändert. Mehrere Änderungen ließen sich gemeinsam zurücknehmen. Eine in der Rasteransicht von „Wien“ auf „Graz“ geänderte Zelle blieb nach erneutem Öffnen und Export erhalten.
- Der lokale Calc-Test prüfte sekundengenaue Datumswerte in ODS und XLSX. Beim historischen Datum in D1 wurde der erste XLSX-Export abgebrochen, der zweite erzeugte nach Bestätigung eine Datei. openpyxl bestätigte den 28. Februar 1900 und den 29. Februar 2024 um 23:59:59 Uhr. Die unabhängige ODS-Prüfung bestätigte alle 40 Zahlenformate.

- [LibreOfficeKit für 1266c1c](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52857230893) bestand die native Bearbeitung, die unabhängige Strukturprüfung, drei Kaltstarts und den Test mit 1200 Absätzen. Lokal bestanden 77 Node-Tests.
- Die [DOCX-Probe](word-selection.py) simulierte beim Prüfen des nativen Ergebnisses eine Absatzverschiebung zwischen zwei Zellen. Obwohl Text und Objektzahlen gleich blieben, wies Writer die Änderung ab. Der Eingabeentwurf und die bisherige Datei blieben erhalten. Danach gelangen die reguläre Bearbeitung und die bytegenaue Rücknahme und Wiederholung in Tabellenzelle und Fließtext. Neue Absätze innerhalb einer Zelle werden vorsorglich abgelehnt. Die Prüfung deckt Zellformatierung und die Position ganzer Tabellen nur unvollständig ab.
- In einer weiteren DOCX-Tabelle mit fünf Zeilen und zwei Spalten blieben eine horizontale und eine vertikale Zellverbindung sowie „012“, „018“ und „030“ erhalten. python-docx prüfte Text und gemeinsame XML-Zellen vor und nach dem Ersetzen in einer anderen Zelle. Zwei weitere Proben bearbeiteten den Text direkt in einer horizontal und einer vertikal verbundenen DOCX-Zelle. Auswahl, Ersetzen, unveränderte Nachbarzellen, Verbindungen und bytegenaue Rücknahme und Wiederholung wurden bestätigt. Auch die ergänzenden ODT-Proben mit LibreOffice als Dateierzeuger bestätigten Eingabe und Ersetzen in beiden Arten verbundener Zellen, die XML-Zellspannen, überdeckte Zellen und bytegenaue Rücknahme und Wiederholung. Für diese beiden Fälle muss zusätzlich `soffice` verfügbar sein.
- Für 1266c1c bestanden lokal die Touch-Simulationen mit 390 und 1024 Pixel Breite, beide Offline-Tabellenexporte, die Offline-Prüfung mit 379 Cache-Einträgen, fünf OCR-Sprachen und die Wiederherstellung von zwölf Projektkopien unter 0.2.13.

- [LibreOfficeKit für 58760e0](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52855786301) mit sichtbarer ODT-Auswahl, Verkleinern der Markierung und Entfernen nach der Bearbeitung bestanden. Lokal bestanden 75 Node-Tests, der gezielte ODT-Test mit unabhängiger Dateikontrolle und der Offline-Test der Suite.
- Die Desktop-Probe bestätigte alle sieben Writer-Ausgaben und beide bytegenauen ODT-Vergleiche. Ausgangsdatei und Rücknahme müssen aus demselben Lauf stammen. Bei einem Vergleich verschiedener Läufe wichen ZIP-Zeitstempel trotz gleicher entpackter Inhalte ab.
- In der [DOCX-Probe](word-selection.py) lagen bei 650 und 1280 Pixel Fensterbreite sichtbare Zeichen unter der Markierung. Die relativen Koordinaten blieben beim Wechsel stabil. In einer schmalen Tabellenzelle erzeugte ein automatischer Zeilenumbruch zwei getrennte Markierungsflächen. Nach Ersetzen beider Wörter durch „Schiff“ blieben die Nachbarzellen unverändert. Rückgängig und Wiederholen stellten beide Dateistände bytegenau wieder her. Mehrere Absätze und gemischte Schreibrichtungen bleiben offen.
- [Web-Integration für d4a0293](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52862591260) bestand die Tests der sechs Module, die Dateiprüfungen in Chromium, Firefox und WebKit, Signaturtests, Rückkehrprobe und Inventarvergleich.
- [LibreOfficeKit für 970f314](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52854312231) bestand die native Bearbeitung, die unabhängige Strukturprüfung, drei Kaltstarts und die Änderung am letzten Absatz des langen Testdokuments.
- Für 970f314 bestanden lokal 74 Node-Tests, der gezielte LibreOfficeKit-Test in Chromium, die unabhängige ODT-Prüfung und die Offline-Prüfung der Web-App. Die Auswahl „ße“ wurde mit Strg+C aus dem ODT kopiert. Ersetzen, Löschen und Rücknahme wurden mit „Grüße“ geprüft.
- Der [DOCX-Test zur Vorwärtsauswahl](word-selection.py) markierte das letzte Zeichen von „Probe“, wies einen mehrzeiligen Ersatz unter Erhalt des Entwurfs ab und ersetzte dann „e“ durch „en“. Die Probe lief einmal im Fließtext und einmal in der ersten Zelle einer Tabelle mit zwei Zeilen und zwei Spalten. python-docx bestätigte die Änderung am Ziel und den unveränderten Inhalt der Nachbarzelle mit gleichem Ausgangstext sowie die führende Null in „012“. Rücknahme und Wiederholung stellten beide Dateistände bytegenau wieder her. Zum Wiederholen das gebaute Writer-Labor lokal auf Port 4173 starten und im Repository-Stamm `python3 qa/word-selection.py` ausführen.
- [Gemeinsamer Build 417c7aa](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52852708832) mit Calc-Textersatz und PPTX-Ausrichtung. Alle Schritte bestanden, einschließlich der Prüfung in Chromium, Firefox und WebKit, unabhängiger Dateikontrolle, Rückkehrprobe, Signaturtests und Inventarvergleich. Lokal bestanden 73 Node-Tests, der vollständige Chromium-Lauf, die unabhängige Dateiprüfung, der strenge Vergleich der Absatzseiten und die erweiterten Touch-Proben.
- [Textersatz in Calc](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52852422833) für cbae6ed in Chromium, Firefox und WebKit mit unabhängiger Kontrolle der XLSX- und ODS-Dateien bestanden.
- [Integration für 983cda1](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52850835224) mit sechs Modulen, Word-Seitenabständen, neuen Tabellen, Notizbildern und Beschriftungen. Firefox, WebKit und Chromium unter Linux, Rückkehrprobe, Signaturtests und Inventarvergleich bestanden.
- [LibreOfficeKit für 983cda1](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52850835240) mit Kaltstarts, Sprüngen zum Absatzanfang und -ende sowie Bearbeitung von Absatz 1200.
- [Kopf- und Fußzeilen für 191b3f0](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52850293683) in drei Browsern geprüft. Für diesen Stand bestanden lokal auch der vollständige Chromium-Lauf, die unabhängige Dateiprüfung, der strenge Vergleich der Absatzseiten sowie die Calc- und Impress-Tabellenprüfung.
- Lokal für 983cda1 bestanden 72 Node-Tests, der gezielte LibreOfficeKit-Test und die Touch-Simulation in Chromium mit 390 und 1024 Pixel Breite. Beim Offline-Neustart blieben 379 Cache-Einträge verfügbar. Calc und Slides exportierten die Testtabellen auch ohne Netzwerk. [Messwerte und Grenzen](WEB-030.md) sind getrennt nach Teststand dokumentiert.

Die [Prüfsummenliste des Entwicklungsbuilds](web-aabec74.sha256) enthält 467 Dateien. Zwei lokale Builds von aabec74 in unterschiedlichen Arbeitsverzeichnissen mit derselben archivierten Basis ergaben identische Dateien. Die SHA-256-Prüfsumme der Liste ist `81d44a79a9d5af239e1b42878bec769f11769cfef9922f1b02ca3a1c6f70ee68`. Zum Prüfen eines entsprechenden Builds im Ordner `suite-030/dist` den Befehl `sha256sum --quiet -c ../../qa/web-aabec74.sha256` verwenden. Der zusätzliche Inventarvergleich mit `python3 suite-030/verify_build.py` aus dem Repository-Stamm entdeckt auch hinzugekommene Dateien gegenüber dem beim Bau erstellten Inventar.

## 5. Browser und Geräte

Automatisiert geprüft werden ausgewählte Abläufe unter Linux mit Chromium, Firefox und WebKit. Die native Engine wurde in Chromium geprüft. Die Ergebnisse für WebKit allein belegen keine Freigabe für Safari. Reale Geräte mit Android, iOS und iPadOS, Bildschirmtastaturen, Stift und assistive Technik bleiben offen.

## 6. Dateiformate

Die [Testanleitung](../suite-030/README.md) beschreibt unterstützte Teilmengen und Warnungen. Word- und OpenDocument-Dokumente, CSV, XLSX, ODS, PPTX, PDF, HTML, Markdown, SVG und PNG wurden an Beispielen geprüft. LibreOfficeDev konvertierte die neue XLSX-Tabelle mit Filterbereich zu ODS und die PPTX-Tabelle mit allen sechs Zellen zu ODP. Der ODP-Test belegt die Konvertierung in Impress. AlpineSlides bietet damit keinen eigenen ODP-Export. Die Gegenprüfung in Microsoft Office steht aus.

### Gegenprobe mit LibreOfficeDev 26.8.0.0.alpha0

Die Desktop-Prüfungen laufen ausschließlich mit synthetischen Testdateien. Der Web-Build verlangt keine lokale Office-Installation. Die Skripte benötigen für die Gegenprobe `soffice` und Poppler. Sie verwenden ein temporäres Office-Profil. Der Textersatztest benötigt außerdem openpyxl.

| Prüfweg | Ergebnis |
|---|---|
| [Calc-Datum und Uhrzeit](../suite-030/office_check.py) | Vier XLSX- und acht ODS-Konvertierungen bestanden die Kontrollen für Formeln, Stile und Werte. Alle 40 ODS-Zahlenformate und der sekundengenaue Zeitwert wurden bestätigt. Bei der XLSX-Konvertierung nach ODS las LibreOffice den Excel-Wert 59 als 27. statt 28. Februar 1900. Calc warnt vor diesem Unterschied. |
| [Calc und Impress](office-tables.py) | Der Filterbereich und die Zahlen blieben in ODS erhalten. Die ODP-Tabelle behielt „012“ als Text. Die Notiz stand nur im Notizbereich. Der Browser und Impress erzeugten PDF-Seiten mit denselben sichtbaren Texten. |
| [Calc-Textersatz](office-replacement.py) | Nach dem Wechsel in beide Richtungen zwischen ODS und XLSX blieben „=1+2“ und „=1+2 und =1+2“ Text, die Zahl 7 numerisch und die Formel mit Ergebnis 14 aktiv. |
| [Formatierung der Auswahl](office-writer-format.py) | PyMuPDF bestätigte nach der Konvertierung in Desktop-Writer Fett und Kursiv auf „Grüße“ und die Lage der Unterstreichung unter diesem Wort. In DOCX blieben die kursiven Zeichen „be“ und der umgebende Text fett. |
| [Native Writer-Eingabe](office-writer-input.py) | Alle sieben Ausgaben mit Auswahlersatz, Auswahllöschung, Wortlöschung, wiederhergestelltem Text und mehrzeiliger Eingabe lieferten den erwarteten sichtbaren Text. Die letzte Rücknahme stellte das ursprüngliche ODT bytegenau wieder her. |
| [Writer mit 600 Absätzen](office-writer-volume.py) | Alle Wörter in der richtigen Reihenfolge einschließlich der letzten Änderung, ohne Vergleich des Leerraums. LibreOffice stellte in den drei Office-Dateien jeweils sechs Bilder dar. |

**Seitenumbruch im lokalen Vergleich.** Die vier Ausgaben haben das Letter-Format 612 × 792 Punkte. LibreOffice verwendete Caladea. Im Browser-PDF bezeichnet Helvetica die durchsuchbare Textebene. Der Browser zeichnet die sichtbaren Zeichen mit der verfügbaren Schrift. Die korrigierten Zellinnenabstände beseitigten die zusätzliche ODT-Seite. Die Messung der natürlichen Zeilenhöhe brachte das Browser-PDF von 22 auf 24 Seiten. Bei 621c178 begannen dennoch 133 Absätze auf einer anderen Seite. Nach Korrektur des oberen Seitenrands stimmen in dieser Umgebung alle 600 Absatzanfänge überein. Die Prüfung `python3 qa/office-writer-volume.py --strict-layout` vergleicht Seitenanzahl, Tabellenmarkierungen und Absatzseiten. Sie prüft keine pixelgenaue Übereinstimmung.

Der zusätzliche [Test für die Seitenabstände](word-distances.py) verwendet einen laufenden lokalen Entwicklungsserver auf Port 4181 und eigene synthetische Dokumente. Bei `python3 qa/word-distances.py` blieben explizite Nullen und die Kombination 815 und 375 Twips erhalten. Fehlte ein Abstand, galt nur für diesen Wert die Vorgabe von 200 Twips. Bei drei expliziten Abstandspaaren lagen die sichtbaren PDF-Ränder für einzeiligen Text im lokalen Vergleich höchstens einen Punkt von LibreOfficeDev entfernt. Der Test benötigt zusätzlich Pillow und Poppler. Mehrere Abschnitte und komplexe Inhalte müssen gesondert geprüft werden. Für die Abnahme sind ein Vergleich der Seiten- und Absatzformate sowie Proben mit weiteren Dokumenten erforderlich.

| Datei und Ausgabeweg | Seiten | Seiten mit Tabellenmarkierung |
|---|---:|---|
| DOCX-Original, mit LibreOffice gerendert | 24 | 2, 6, 10, 14, 18, 22 |
| DOCX-Kopie, mit LibreOffice gerendert | 24 | 2, 6, 10, 14, 18, 22 |
| ODT-Kopie, mit LibreOffice gerendert | 24 | 2, 6, 10, 14, 18, 22 |
| Direktes PDF aus dem Browser | 24 | 2, 6, 10, 14, 18, 22 |

Die Ausgangsdatei und die Downloads müssen aus demselben Testlauf stammen. Nach der Web-Prüfung mit `suite-030/qa.mjs` und dem nativen Durchlauf mit `libreoffice-lab/qa.mjs` die folgenden Befehle im Repository-Stamm ausführen.

```sh
python3 suite-030/office_check.py
python3 qa/office-tables.py
python3 qa/office-replacement.py
python3 qa/office-move.py
python3 qa/office-shapes.py
python3 qa/office-writer-input.py
python3 qa/office-writer-format.py
python3 qa/office-writer-volume.py --strict-layout
```

## 7. Sicherheit und Datenschutz

Archivgrenzen, abgelehnte externe Word-Felder und Beziehungen, inaktive HTML-Inhalte und synthetische Schwärzungen sind Teil der Tests. Für die drei npm-Installationen ergab die lokale Prüfung keine gemeldeten Sicherheitslücken. Vor Freigabe die ausgelieferten Fremdbibliotheken und aktiven Dokumentinhalte abschließend prüfen. Gesamtsicherungen und Notfall-ZIP können vertraulichen Klartext enthalten. Die Nutzer müssen die Dateien geschützt aufbewahren. Automatische Wiederherstellung bleibt lokal.

## 8. Lizenzen

Die [Komponentenprüfung](../suite-030/LICENSE-REVIEW.md) weist Eingabedateien, Hinweise und Teile des Quellstands nach. Die [Prüfung der Paketquellen](PAKETPRUEFUNG-030.md) hat das Writer-Skript bytegleich reproduziert und 113 JavaScript-Dateien mit dem Inventar abgeglichen. Die zwölf TypeScript-Dateien und lokalen Worker-Änderungen sind als ZIP abrufbar. Die Herkunft der vollständigen WASM-Übersetzung und Verpflichtungen für eingebettete Komponenten und Schriften sind noch nicht abschließend geklärt.

## 9. Risiken und Rückkehr

Vor einem Wechsel den letzten produktiven Stand `76bc476` samt Cache und Datensicherung auf separatem Ziel prüfen. Die lokale Probe für aabec74 und die GitHub-Probe für aabec74 erhielten alle zwölf synthetischen Projekte, die Sicherungseinträge und zwölf unabhängige Kopien einschließlich Folientabelle, Dreieck, Notizbild und Draw-Beschriftung. Alte Versionen können zusätzliche Eigenschaften speichern, ohne sie darzustellen. Keine produktiven Daten für den Test verwenden. Die Header auf dem Zielserver konnten aus der Cloud nicht verifiziert werden.

## 10. Entscheidung und Roadmap

Kein Versionswechsel, kein Tag und keine Pages-Auslieferung. Nach den offenen Prüfungen einen unveränderlichen Release-Build erzeugen, dessen Prüfsummen dokumentieren und alle Pflichtprüfungen einschließlich Rückkehr mit genau diesem Artefakt wiederholen. Die [Roadmap](../suite-030/STATUS.md#später) ordnet weitere Office-Varianten und Geräte 0.3.x zu. Erweiterte Berechnungen, Diagramme und Layoutbearbeitung sind für 0.4 vorgesehen.
