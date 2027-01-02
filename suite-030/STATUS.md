# AlpineOffice Web 0.3.0 – Entwicklungsstand

**Gesperrt für die Veröffentlichung.** Die bedingte Freigabe vom Auftrag für 0.3.0 greift erst nach Erfüllung aller zwölf Bedingungen. Keine Freigabe für andere Versionen. [Funktionsmatrix](MATRIX.md) und [Writer-Abnahme](../libreoffice-lab/ROADMAP-0.3.0.md) gehören zum Plan.

## Aktueller Prüfstand

### Writer-Labor – Entwurf nach abgebrochener Cursorbewegung

Bei einer blockierten LibreOffice-Anfrage mit „Probe“, vorgemerkter Pfeiltaste nach rechts und „雪“ blieb nach dem Abbruch zwar „Probe雪“ erhalten. Die nächste Sicherung enthielt jedoch nur die ursprüngliche Einfügestelle. Writer bewahrt jetzt den Hinweis auf die Trennung an UTF-16-Position 5 in der automatischen Entwurfssicherung und im manuellen ZIP. Bei abweichendem Text verlangt die Sicherung eine manuelle Zuordnung. Das Eingabefeld warnt vor der gemeinsamen Übernahme.

Der [Abbruchtest](../libreoffice-lab/worker-stop.mjs) prüft in ODT beide Sicherungswege, Änderung des Entwurfs, Neustart und erneute Bestätigung. Die [Cursorprobe](../libreoffice-lab/mouse-selection.mjs) prüft bei verworfenen Schritten und einer Absatzgrenze zusätzlich die manuelle ZIP mit unveränderter Arbeitskopie in ODT und DOCX.

### Slides – Objekte mit Abstand in PPTX platzieren

In der Objektansicht unter „Ausrichten an“ ein anderes Objekt wählen. „Links daneben“, „Rechts daneben“, „Darüber“ und „Darunter“ zentrieren die Auswahl an der jeweils anderen Achse. Der Abstand in Zentimetern gilt zwischen den Objektkästen. Bei 0 liegen die Kanten aneinander. Leere oder negative Werte und Ziele außerhalb der Folie sperren „Ausrichten“. Die Änderungen lassen sich zurücknehmen und wiederholen.

Die [Browserprobe](qa.mjs) platziert ein Textfeld und ein Bild, prüft die Grenzen und öffnet die gespeicherte Kopie. Die [Dateiprüfung](formats.py) vergleicht alle vier Platzierungen auf 5 mm Abstand und schützt die übrigen Inhalte durch einen Paketvergleich. Der Abstand gilt für die expliziten Objektmaße. Schatten und Außenkonturen zählen nicht mit. Die Funktion verschiebt nur das gewählte Objekt und erzeugt keine dauerhafte Verbindung.

### Calc – wiederholte Blattnamen beim ODS-Import

AlpineCalc akzeptiert jetzt auch in ODS einen Bereich mit demselben Blattnamen an beiden Enden. Schreibweise und Verankerung des Blatts müssen übereinstimmen. Einfache und in Apostrophe gesetzte Namen lassen sich kombinieren. Bezüge über verschiedene Blätter hinweg innerhalb eines Bereichs und externe Arbeitsmappen bleiben gesperrt.

Die [Browserprobe](qa.mjs) öffnet zwei Summen mit dem absichtlich falschen gespeicherten Wert 999. Die Bereiche auf „O’Brien & Co“ enthalten gemischte absolute und relative Zellbezüge sowie eine umgekehrte Reihenfolge. Beide Summen ergeben 8. Nach dem Verschieben von A1 bis A2 nach B3 bis B4, Rücknahme, Wiederholung und Änderung von B4 auf 7 ergeben beide 10. Die [Dateiprüfung](formats.py) vergleicht die Zellbezüge und Ergebnisse in XLSX und ODS.

### Writer-Labor – Bildschirmzeilen bei laufender Cursorprüfung

Nach zwei schnellen Pfeiltasten nach rechts, einer simulierten Löschung zum sichtbaren Zeilenanfang und der Bestätigung von „X“ enthielten ODT und DOCX zuvor „ÖsXterreich – Grüße“. Die Löschung hatte keine Wirkung und Writer verwendete die zweite Cursorposition. Jetzt verwirft Writer bei leerem Eingabefeld die wartenden Schritte und die automatische Übernahme. Der erste laufende Schritt wird noch geprüft. Das „X“ bleibt im Entwurf. Nach erneuter Bestätigung an der ersten Position ist „ÖXsterreich – Grüße“ zu erwarten.

Die [Browserprobe](../libreoffice-lab/mouse-selection.mjs) prüft beide Richtungen, eine ganze Bildschirmzeile und eine nicht abbrechbare Rücktaste samt Rücknahme auf die Originaldatei. Chromium kennt im Ereigniskonstruktor `deleteEntireSoftLine` nicht. Hier simuliert die Probe den Ereignistyp direkt. Nicht abbrechbare Ereignisse bleiben beim Browser, können aber die Warteschlange stoppen. Writer leitet aus sichtbaren Zeilenumbrüchen keine Löschbereiche im Dokument ab. Physische Bildschirmtastaturen sind noch zu prüfen.

### Writer – Hinweise zu RDF und XSLT

Writer liefert 20 weitere Originaltexte für Raptor, Rasqal, Redland und libxslt im Quellarchiv und im durchsuchbaren Hinweistext aus. Der Build verlangt alle 74 Einträge. Der [Quellenvergleich](../qa/runtime-sources.py) prüft für die vier Bibliotheken zusätzlich je zwei Zeichenfolgen aus dem WASM-Modul. Der vollständige Nachweis der kompilierten Versionen, Änderungen und Lizenzwahl bleibt [offen](LICENSE-REVIEW.md).

### Menüband – Fokus nach dem Einblenden der Pfeiltasten

Der [Integrationslauf für 8f27852](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/53281826367) brach beim Sichtbarkeitstest ab. Bei 320 Pixel Fensterbreite verkleinerten die nachträglich eingeblendeten Pfeile den Bereich für Befehle von 308 auf 226 Pixel. In Calc, Notes und Draw ragte der letzte fokussierte Befehl dadurch rund 74 Pixel über den rechten Rand hinaus.

Die Werkzeugleiste prüft den Fokus beim Eintritt und nach der Größenmessung. Beim manuellen Scrollen bleibt die gewählte Ansicht bestehen. Die Browserprobe setzt den Fokus unmittelbar beim Registerwechsel und misst die Lage des Befehls nach zwei Bildwechseln in Calc, Slides, Notes und Draw.

### Writer-Labor – geprüfte Einfügestellen nach einem Neustart

Die Entwurfssicherung und die Notfall-ZIP vermerken bei einer bereits geprüften Einfügemarke die Seite und die UTF-16-Position im Dokument. Vorher reichte dieselbe Arbeitskopie mit einem beliebigen leeren Eingabefeld. Jetzt prüft Writer bei einem neuen Klick die Position anhand einer temporären Dokumentkopie. Erst eine separate Bestätigung übernimmt den Text ins Dokument. Sicherungen aus einem noch ungeprüften ersten Klick und ältere Sicherungen enthalten nur einen Seitenhinweis. Hier bleibt die manuelle Wahl mit ausdrücklicher Bestätigung möglich.

Die Chromium-Probe verwendet zwei identische Absätze und einen Prozessabsturz. Sie prüft den falschen Absatz, einen abgebrochenen Ladevorgang, den Klick am Anfang des zweiten Absatzes und das Ergebnis nach erneuter Bestätigung. Sie vergleicht die wiederhergestellten Bytes nach Rücknahme mit der ursprünglichen Arbeitskopie.

### Writer-Labor – virtuelle Löschtasten während einer laufenden Prüfung

Ein simuliertes `beforeinput` für die Rücktaste im leeren Feld wurde während einer Cursorprüfung ignoriert. Nach zwei Schritten nach links und schneller Bestätigung von „X“ wurde „Mit GrüßXen“ gespeichert. Jetzt verwerfen abbrechbare Löschereignisse für Zeichen, Wörter und Absatzbereiche die noch wartenden Schritte. Der laufende Schritt wird geprüft. Text bleibt bis zur erneuten Bestätigung im Entwurf.

Die Browserprobe verzögert eine echte Worker-Anfrage und prüft virtuelle Rücktaste, Wortlöschung sowie Löschung bis zum Absatzanfang mit vorgemerkter Gesamtauswahl. Sie vergleicht den Text nach der manuellen Bestätigung und die vollständigen Dateibytes nach der Rücknahme in DOCX und ODT. Nicht abbrechbare Ereignisse, Umwandlungseingaben und die lokale Bearbeitung eines gefüllten Feldes bleiben beim Browser. Die Prüfung mit physischen Mobilgeräten ist offen.

### Slides – ausgeblendete Objekte in PPTX

Der Dialog berücksichtigte die Sichtbarkeit einer Folie, zeigte aber ausgeblendete Objekte mit Namen, Text und Alternativtext. Jetzt bleiben direkt mit `p:cNvPr/@hidden` markierte Objekte und ihre untergeordneten Texte aus dem Dialog und der Positionsvorschau heraus. Ausgeblendete Notizfelder werden übersprungen. Explizites `false` oder `0` an einem Kind hebt die Ausblendung der Gruppe nicht auf.

Die Probe bearbeitet einen sichtbaren Text und die Beschreibung eines sichtbaren Bildes, nimmt die letzte Änderung zurück und wiederholt sie. Nach erneutem Öffnen bleiben die ausgeblendeten Inhalte geschützt. Der Paketvergleich prüft die Folie mit kanonischem XML und alle übrigen Teile byteweise. Die Kopie enthält weiterhin die ausgeblendeten Daten. Bei `hidden=" true "` mit Leerzeichen zeigte LibreOffice Impress den Text aus Original und Kopie in PDF. `hidden="true"` und `hidden="1"` blendeten ihn aus. Slides erhält die ursprünglichen Attribute und warnt vor der Weitergabe. Sichtbarkeit aus Animationen und geerbte Eigenschaften von Layouts oder Mastern werden hier nicht ausgewertet.

### Calc – Blattnamen an beiden Bereichsgrenzen

Calc erkennt wiederholte Blattnamen auch bei abweichender Großschreibung, Apostrophen im Namen und Leerzeichen hinter dem Ausrufezeichen. Der ODS-Export akzeptiert Leerzeichen am Doppelpunkt. Die Browserprobe öffnet eine XLSX-Datei, ergänzt eine Formel im Raster und fügt eine Zeile mit dem Wert 7 sowie eine Spalte ein. Die Summe steigt von 8 auf 15 und fällt nach dem Löschen wieder auf 8. Die Datenkopien behalten die gemischten absoluten und relativen Koordinaten. Unterschiedliche Zielblätter, externe Arbeitsmappen und 3D-Bezüge bleiben ausgeschlossen.

### Writer – verbundene Tabellenzellen

Beim DOCX-Import überspringt Writer die Fortsetzung senkrechter Verbindungen und berücksichtigt die Breite waagerechter Verbindungen. Bei ODT summiert er die direkt definierten absoluten Spaltenbreiten. Der Test ändert Text und Breite in der vierten Spalte neben einer senkrechten Verbindung und prüft DOCX sowie DOCX → ODT → DOCX. Die erste Zeile enthält eine Verbindung über zwei Spalten. Für ein vollständiges DOCX-Spaltenraster benötigt Writer je Spalte mindestens eine einzeln bemessene Zelle. Unregelmäßige Raster, gruppierte ODT-Spalten und relative Breiten bleiben offen.

### Writer – vertikale Ausrichtung in DOCX- und ODT-Tabellen

Die Breite 3,048 cm blockierte den Formatdialog durch die bisherige Schrittweite von 0,1 cm. Bei einer reinen Änderung der Ausrichtung schreibt Writer die Spaltenbreite jetzt nur dann neu, wenn auch der Zahlenwert geändert wurde. Der ODT-Export speichert oben, mittig und unten ausgerichtete Zellen. Der Import folgt bis zu 20 Zellvorlagen und beendet die Suche bei Zyklen, anderen Vorlagenarten und expliziter automatischer Ausrichtung. Die ursprüngliche Vorlagenhierarchie wird beim Export nicht rekonstruiert.

Für eine fünfspaltige Tabelle prüft der Browser eine Ausrichtungsänderung und das erneute Öffnen über DOCX → ODT → DOCX. Die unabhängige [Desktop-Prüfung](../qa/office-writer-table.py) vergleicht die Textpositionen der drei gespeicherten Dateien in von LibreOffice erzeugten PDFs. Die mittigen Zellen standen jeweils auf Höhe der dritten von fünf Zeilen und die untere auf Höhe der fünften. Komplexe verbundene Zellen und unterschiedliche Standardausrichtungen anderer Office-Programme bleiben offen.

### Writer – Auswahl und Cursor nach Änderungen in Tabellen

Wenn die Rücknahme des Browsers den Zellinhalt unverändert lässt, kann der Haupteditor die letzte zusammenhängende Texteingabe in einer einfachen Zelle wiederherstellen. Bisher sprang die Einfügemarke dabei ans Zellende. Writer merkt sich jetzt beide Auswahlenden innerhalb der jeweiligen Text- und Formatierungselemente. Der vorhandene Vergleich mit dem aktuellen Zellinhalt schützt weiterhin vor dem Überschreiben späterer Änderungen.

Der [Chromium-Test](../qa/writer-table-history.mjs) prüft den normalen Browserverlauf und simuliert anschließend einen wirkungslosen Browserbefehl. Er ersetzt eine rückwärts markierte Textstelle, prüft zwei Zyklen mit Rücknahme und Wiederholung und schreibt mitten in der Zelle weiter. Eine weitere Auswahl umfasst ein Emoji sowie fett und kursiv formatierten Text. Auch nach Tab und Umschalt+Tab stimmen die Formatierung und beide Auswahlenden. Die Probe deckt keine beliebig langen Eingabeverläufe oder komplexen Tabellen mit eingebetteten Objekten ab.

### Gemeinsames Menüband für Calc, Slides, Notes und Draw

Die vier Module gruppieren die vorhandenen Bedienelemente nach Aufgabe. Sie teilen sich Symbole für häufige Befehle, eine kompakte Titelleiste am Desktop und dieselbe Gliederung unter Datei. Die Reihenfolge und die ursprünglichen Schaltflächen bleiben erhalten. Writer und PDF verwenden weiterhin ihre eigenen Werkzeuggruppen.

Der [Chromium-Test](command-groups.mjs) prüft 109 Bedienelemente auf elf Registern bei 320 px mit Touch-Emulation im Dunkelmodus sowie bei 1366 px im Hellmodus. Jedes Element lässt sich vollständig ins Menüband holen. Der Test prüft die Rückkehr zum Anfang und den Fokus auf dem letzten verfügbaren Werkzeug des Startregisters. Die Prüfung deckt keine echten Mobilgeräte oder Screenreader ab.

### Slides – interne Foliensprünge und Aktionsprüfung

Bisher konnte eine unbekannte DrawingML-Aktion ohne externe Beziehung in die PPTX-Kopie gelangen. Der Import prüft jetzt die Aktionsattribute von `hlinkClick`, `hlinkHover` und `hlinkMouseOver` in den üblichen und strikten DrawingML-Namensräumen. Nur definierte Navigationsaktionen werden akzeptiert. Direkte Foliensprünge brauchen eine eindeutige interne Folienbeziehung und eine vorhandene XML-Datei am unterstützten Pfad. Unübliche Pfade und weitere Aktionen können auch bei gültigen Präsentationen zur Ablehnung führen.

Der [lokale Importtest](../qa/office-import-policy.mjs) umfasst Folie, Layout und Master. Im Bearbeitungstest bleibt der Sprung auf Folie 2 nach Umbenennen des verknüpften Textfeldinhalts, Rücknahme, Wiederholung, Export und erneutem Öffnen erhalten. Die unabhängige Prüfung liest das Ziel mit python-pptx und vergleicht die Paketdateien. Ein Wiedergabetest in PowerPoint und die vollständige Sicherheitsprüfung bleiben offen.

### Calc – Summen und Mittelwerte an einer Betragsgrenze

Zehnmal 0,10 ergab sichtbar 1, während die Bedingung `SUMME(A1:A10)>=1` falsch blieb. Calc verwendet jetzt kompensierte Summation nach Neumaier, auch für Mittelwerte und Varianten mit einer oder mehreren Bedingungen. Der Vergleich bleibt unverändert. Im [Browser-Test](../qa/calc-cents.mjs) erreichen alle sechs Varianten bei 100 Cent die Grenze und unterschreiten sie bei 99 Cent. Der Test prüft Formeln und gespeicherte Ergebnisse in XLSX und ODS vor dem Reimport und berechnet die Grenze nach einer Änderung erneut.

Die Aktualisierung führt keine exakte Dezimalarithmetik ein. Bei der Folge 100 Billionen, 0,01 und −100 Billionen erhält AlpineCalc den Cent. LibreOffice Desktop lieferte in der lokalen XLSX-Probe für diese Summe null. Solche Gegenbuchungen bleiben eine Kompatibilitätsgrenze.

### Writer-Labor – Rückgängig am Dokumentende

Nach dem Leeren eines Entwurfs setzte bereits der Versuch einer Cursorbewegung den Schutz des Dokumenttexts zurück. Im Chromium-Test griff die virtuelle Rückgängig-Taste nach Strg+Ende am Dokumentende auf den ODT-Verlauf zu. Writer behält den Schutz jetzt bis zum bestätigten Positionswechsel und berücksichtigt zwischenzeitliche Eingaben.

Der Test in `libreoffice-lab/virtual-keyboard.mjs` kombiniert Strg+Ende, sofortiges Strg+A und einen abgewiesenen Schritt nach rechts. Die Rücktaste lässt den Dokumenttext stehen. Strg+Z holt den Entwurf zurück. Der anschließende ODT-Download stimmt bytegenau mit dem Ausgangsstand überein. Das virtuelle Ereignis ist simuliert. Ein Gerätetest steht aus.

### Slides – geschützte Textbereiche in PPTX

Verweist eine Animation auf feste Zeichenpositionen, lässt der Dialog die Texte des gesamten Zielobjekts unverändert. Damit bleiben auch Bereiche über zwei Textabschnitte erhalten. Bei alternativen Darstellungen schützt Slides beide Zweige. Die Sperrwerte für Auswahl und Textbearbeitung berücksichtigen umgebenden Leerraum, auch bei Sprechernotizen.

In Chromium ließ sich das unabhängige Textfeld derselben Folie bearbeiten, zurücknehmen, wiederherstellen und nach dem Download erneut öffnen. Die XML-Prüfung verglich die Folie bis auf diese Änderung und alle anderen Paketteile. LibreOffice Impress zeigte beim lokalen PDF-Export vor und nach der Änderung „Bergsee“, „Gesperrt“ und die Ersatzdarstellung „Ersatz“. Nur „Tal“ wurde zu „Tal & Höhe“. Die Wiedergabe der Animation selbst und der Vergleich in PowerPoint stehen aus.

### Writer – Bildtitel und Alternativtext

Der Webeditor trennt die beiden Felder von der sichtbaren Beschriftung. Chromium öffnete eine DOCX mit einem eingebetteten PNG, änderte beide Felder, lud den lokalen Stand erneut und prüfte DOCX und ODT vor und nach dem Leeren. Nur für ältere ODT-Dateien mit dem Generator AlpineWriter dient der Objektname als Ersatz für fehlende Bildtexte. Die XML-Prüfung umfasst Sonderzeichen und mehrzeiligen Text. Bei der lokalen Konvertierung mit LibreOffice Desktop blieben die bearbeiteten Werte in beiden Richtungen erhalten.

Die Zuordnung in DOCX setzt passende Reihenfolge und Anzahl der importierten Bilder voraus. Ursprüngliche Objektnamen werden beim Export neu vergeben. Gruppierte Zeichnungen, alternative Darstellungen und die Wiedergabe mit Screenreadern sind offen.

### Slides – Bildbeschreibungen in importierten Präsentationen

Im PPTX-Dialog lassen sich Alternativtexte pro Bild bearbeiten, ergänzen und entfernen. Die Beschreibung wird am jeweiligen Bildobjekt gespeichert. Bildtitel und eingebettete Medien bleiben erhalten. Die Eingabe teilt sich die Zeichenumwandlung mit Texten und Notizen. Vorläufige Eingaben gelangen weder in die Datei noch in den Verlauf.

In einer Testfolie mit sechs Bildern übernahm Impress die Beschreibungen der drei bearbeitbaren Objekte samt Zeilenumbruch und getrenntem Bildtitel. Die verknüpfte, die dekorative und die gegen Auswahl gesperrte Grafik behielten ihre ursprünglichen Angaben. Nach Rücknahme waren alle entpackten Dateien bytegleich. Eine von PowerPoint für Mac erzeugte Vorlage wurde in Chromium offline bearbeitet und erneut geöffnet. Eine Abnahme in PowerPoint selbst steht aus.

### Calc – Standardabweichung und Varianz

Die vier Funktionen STABW, STABWN, VARIANZ und VARIANZEN berücksichtigen Zahlen in Bereichen und unterscheiden Stichproben von Grundgesamtheiten. Tests prüfen auch verschiedene Zelltypen, Direktwerte, den Blattwechsel, Fehler, Zirkelbezüge sowie große und kleine Größenordnungen. Bei zu wenigen Zahlen meldet Calc `#DIV/0!`.

Die Browserprüfung liest eine XLSX-Datei mit den vier modernen Excel-Namen, speichert ODS, ändert einen Messwert und öffnet die exportierte XLSX-Datei erneut. Der Export verwendet die klassischen Formeln. LibreOffice Calc bestätigte die Ergebnisse auch nach Entfernen der vorberechneten Werte. Beim direkten Wechsel von Excel nach ODS schreibt LibreOffice Erweiterungsnamen wie `COM.MICROSOFT.STDEV.S`. Eine so erzeugte Datei wurde lokal in Chromium bearbeitet und erneut als ODS und XLSX gespeichert. Eine Prüfung in Microsoft Excel selbst steht aus.

### Writer-Labor – gesamten einfachen Text markieren

Bei verzögerter Antwort des Workers konnte Strg+A während einer Cursorbewegung verloren gehen. Eine bereits bestätigte Folgeeingabe wurde dann an der Zwischenposition eingefügt. Strg+A und ⌘A warten nun gemeinsam mit den Pfeiltasten auf den geprüften Ausgangspunkt. Bei einer Auswahl verbleibt der Ersatztext bis zur erneuten Bestätigung im Entwurf. Der Test hält eine Worker-Nachricht gezielt zurück und prüft Auswahl, Übernahme und bytegenaue Rücknahme in ODT und DOCX.

Bei leerem Eingabefeld markiert Strg+A oder ⌘A den einfachen Dokumenttext bis 500 UTF-16-Einheiten. Writer prüft beide Textgrenzen in Arbeitskopien. Die Tastenkombination gilt bei gefülltem Feld nur für den Entwurf. Nach dem Leeren bleibt dessen lokale Rücknahme geschützt.

Der Chromium-Test markierte ein ODT aus einer Teilmarkierung heraus, ersetzte den Text und prüfte Rücknahme und Wiederholung bytegenau. Über der Grenze blieb die Datei ohne Teilmarkierung erhalten. Der DOCX-Test prüfte die Befehlstaste als Meta-Ereignis unter Linux. Offline übernahm die Zwischenablage drei Absätze einschließlich der Leerzeile. Strukturen wie Tabellen und eingebettete Objekte, freie native Auswahl in langen Dokumenten und eine reale Apple-Tastatur sind damit nicht abgenommen.

### Slides – bearbeitbare Präsentation für das Publikum

Im nativen Projekt erzeugt Slides eine eigene PPTX aus den sichtbaren Folien. Die Archivprüfung suchte in jedem Bestandteil nach dem Titel und dem Text der ausgeblendeten Folie sowie den Notizen einer ausgeblendeten und einer sichtbaren Folie. Alle vier Prüftexte fehlten. Die anschließend aus demselben Projekt gespeicherte vollständige Fassung enthielt alle drei Folien mit den zugehörigen Notizen. `python3 qa/office-slide-visibility.py` bestätigte Reihenfolge, Notizen und Druckausgabe in LibreOffice Impress. Die Prüfung umfasst keine Bereinigung eingebetteter Bilddaten oder importierter Fremddateien.

### Calc – Ausblendungen bei der Weitergabe

Nach bestätigtem Import zeigt Calc die Inhalte zur Bearbeitung. Einfache Ausblendungen innerhalb des Rasters bleiben nun nach Speichern, Neuladen und Export in XLSX und ODS erhalten. Im Test verschoben sich Zeile 2 und Spalte B auf Zeile 3 und Spalte C. Bei einem vorangestellten besonders ausgeblendeten Excel-Blatt meldete openpyxl das sichtbare zweite Blatt als aktiv. Die letzte sichtbare Tabelle ist vor dem Löschen geschützt. Unter **Start → Ausblendungen aufheben** lässt sich das aktuelle Blatt für Datenkopien freigeben. Rücknahme und Wiederholung wurden geprüft.

Die Formatprüfung liest beide XLSX- und beide ODS-Kopien mit openpyxl und odfpy. Die separate Prüfung `python3 qa/office-calc-visibility.py` rendert sie mit LibreOffice als PDF. Nur der öffentliche Zellwert soll dort erscheinen. Die interne Zeile, die Spalte und das Blatt bleiben im Dateipaket. Ausblendungen sind kein Zugriffsschutz. ODS kennt keine Excel-Stufe `veryHidden`. Gruppierungen, aktive Filterregeln, ausgeblendete Formatvorlagen für Zellinhalte und die Prüfung in Microsoft Excel bleiben offen. CSV, Druck und Auswahlwerkzeuge können die im Editor sichtbaren Daten ausgeben.

### Writer – laufende Seitenzahlen in der Kopfzeile

Der Haupteditor übernimmt eine einzelne laufende Seitenzahl aus einer einfachen Kopfzeile. Sie kann allein stehen, dem Text folgen oder mit Tabulatoren getrennt ausgerichtet sein. Die DOCX-Übernahme berücksichtigt ausdrücklich ausgeschaltete Fett- und Kursivschrift. In ODT werden auch einfache Textabschnitte um das Feld gelesen. Bei der unabhängigen Briefvorlage blieben „Akten 24“ und die Formatierung erhalten, der zuletzt gespeicherte Seitenwert 7 wurde nicht zum festen Text.

Der Chromium-Test geht über DOCX → ODT → DOCX und entfernt anschließend das Feld. Die lokale Prüfung mit `python3 qa/office-writer-pages.py` bestätigte alle 18 Seiten der sechs neuen Dateien sowie die bisherigen Fußzeilen. Zusätzlich wurden die drei DOCX-Dateien lokal von LibreOffice nach ODT konvertiert und im Haupteditor erneut als DOCX gespeichert. Alle drei enthielten weiter ein PAGE-Feld. Die Übernahme behandelt die Kopfzeile als einheitlich formatiert. Verschiedene Zeichenstile innerhalb derselben Kopfzeile, Rahmen, mehrere Felder und abweichende Vorlagen für gerade und ungerade Seiten bleiben offen.

### Writer – Seitenränder über DOCX und ODT

Der ODT-Import folgt der Seitenvorlage der ersten Masterseite. Aus dem Außenrand und der Mindesthöhe der Kopf- oder Fußzeile rekonstruiert Writer den Textrand. Beim Export bleibt der Abstand zur Blattkante getrennt erhalten, wenn er kleiner als der Textrand ist. Eine eigene Absatzvorlage verhindert zusätzlichen Abstand unter der Fußzeile.

Mit `python3 qa/office-writer-pages.py` endeten die drei Seiten bei allen sechs Kopien nach Absatz 26, 52 und 75. Die Unterkante der Seitenzahl lag in LibreOffice bei 36,03 bis 36,04 Punkt Abstand. Beim Dokument mit Bild und Tabelle blieben Kopfzeile, Textbeginn und Fußzeile in beiden Formaten jeweils innerhalb eines Punkts der Sollwerte 0, 72 und 40,75. Die Formatprüfung liest zusätzlich ein ODT mit vorangestellter Standardvorlage und abweichender benannter Briefvorlage. Seitenwechsel zwischen verschiedenen Vorlagen, überlappende Ränder, abweichende Schriften und mehrzeilige Inhalte bleiben gesondert zu prüfen.

### Writer-Labor – nach der ersten Eingabe weiterarbeiten

Nach einer bestätigten Einfügung per Klick in ein gefülltes Dokument verlor Strg+Z den Tastaturfokus. Die Rücknahme speichert jetzt auch die ursprüngliche Klickstelle ohne ungeprüfte Zeichenposition. Bei ODT und DOCX mit 130 Absätzen konnten zwei verschiedene Texte nacheinander an derselben Stelle eingefügt und jeweils bytegenau zurückgenommen werden. Die Gegenprobe mit `node qa/writer-footer-pages.mjs` benötigt die Ergebnisse von `suite-030/qa.mjs` und das lokale Labor auf Port 4173. Nach Eingabe, Rücknahme und Wiederholung zeigten beide Dokumente in LibreOffice die 75 Absätze mit der Ergänzung sowie die drei richtigen Seitenzahlen.

### Writer – Seitenzahl im eigenen Fußzeilenabsatz

Der Haupteditor übernimmt ein einfaches PAGE-Feld im letzten Absatz einer Standardfußzeile. Bei den von LibreOffice neu gespeicherten DOCX- und ODT-Dateien blieb die rechtsbündige Seitenzahl nach dem Browserimport dynamisch. Der zwischengespeicherte Wert 3 im DOCX erschien nicht als zusätzlicher Text. Der Browser prüft alle drei Ausrichtungen und das Entfernen der Seitenzahl. Der Text „Archiv PAGE 12“ bleibt dabei unverändert. Nach dem Browserlauf prüft `python3 qa/office-writer-pages.py` mit einer separaten LibreOffice-Installation und Poppler alle sechs ODT- und DOCX-Kopien. Lokal zeigten alle 18 Seiten die richtige Nummer und Ausrichtung. Vor der Korrektur der Seitenränder endete bei 75 Absätzen die erste ODT-Seite nach Absatz 25 und die erste DOCX-Seite nach Absatz 26. Der vertikale Abstand zur Blattkante unterschied sich ebenfalls. Offen bleiben Layouttreue, komplexe Felder, Abschnitte und die Prüfung in Microsoft Word.

### Writer-Labor – Laufzeithinweise und Herkunft

Der Build liefert 54 geprüfte Texte im Quellarchiv und im durchsuchbaren Lizenzhinweis aus. Die 14 zusätzlichen Texte für libwps, Hunspell einschließlich MySpell, MyThes und Hyphen sind nach einem Offline-Neustart verfügbar. Acht Zeichenfolgen im WASM-Modul stimmen mit Literalen in den vier Quellarchiven überein. Für Pixman, libwebp, Little CMS, Graphite2, librevenge, libodfgen und libmwaw wurden 15 Texte anhand der von Core vorgegebenen Archivprüfsummen abgeglichen. Der Abgleich erfasst auch die gesonderten libxml2-Hinweise und die Lizenzalternativen für Cairo und FreeType. Die [Komponentenprüfung](LICENSE-REVIEW.md#laufzeitkomponenten-der-writer-engine) trennt Versionszeichenfolgen, Archivvergleiche und indirekte Hinweise aus dem Binärmodul. Die vollständige Verbindung zwischen den Quellen und dem kompilierten WASM-Modul bleibt offen.

### Slides – Breite eines Textfelds direkt auf der Folie ändern

Jedes native Textfeld hat im Editor einen eigenen Breitenregler. Der Griff am rechten Rand verändert die Breite bei gleichbleibender linker Kante. Erst das Loslassen erzeugt einen Eintrag im Verlauf. Escape, ein abgebrochener Zeigerkontakt und der Verlust des Fensterfokus verwerfen die Vorschau. Tasten für kleine und große Schritte, Pos1 und Ende stehen am fokussierten Griff zur Verfügung.

Die Untergrenze verwendet die im Browser gemessene Schriftbreite mit zehn Punkt Rand je Seite. Bei abweichenden Schriftmaßen auf anderen Geräten bleibt die bisherige Breite zunächst erhalten. Solange die Schrift noch lädt, kann der Griff das Feld nur erweitern. Der PDF-Export prüft die tatsächliche Breite mit der eingebetteten Schrift gesondert. Importierte PPTX-Dateien behalten ihren eigenen Bearbeitungsdialog.

Im Offline-Test mit 390 CSS-Pixeln Breite gelangen langsames Ziehen, Rücknahme, Wiederholung und erneutes Öffnen mit zwölf Textfeldern. Bei einer sehr schnellen synthetischen Bewegung mit nur einem Zwischenschritt erhielt die Schaltfläche für Rückgängig beim nächsten Tippen Zeigerereignisse, aber kein Klickereignis. Das trat auch auf einer leeren Testseite mit nur einer Schaltfläche und einer Ziehfläche auf. Der Editor unterbindet während einer aktiven Ziehbewegung mit einem Finger die Standardaktion des Browsers für abbrechbare Bewegungsereignisse. In zwei Offline-Durchläufen funktionierte das erste Tippen auf Rückgängig anschließend bei langsamer und schneller Bewegung. Die Abnahme auf echter Touch-Hardware bleibt offen.

### Writer-Labor – Wiederholtes Ausschneiden im Eingabefeld

Nach dem Ausschneiden des gesamten Ersatztexts konnte ein zweites Strg+X die darunterliegende Dokumentauswahl entfernen und den Inhalt der Zwischenablage überschreiben. Solange das zuvor bearbeitete Eingabefeld leer bleibt, schützt Writer die Auswahl auch bei Strg+C und den Kürzeln für Fett, Kursiv und Unterstreichen. Der Hinweis nennt Strg+Z für den lokalen Verlauf und das erneute Setzen der Einfügemarke für die Dokumentbearbeitung.

Die ODT-Probe prüft nach dem Ausschneiden des Entwurfs den Inhalt der Zwischenablage, die Auswahl, die Wiederherstellung im Eingabefeld und den bytegleichen Export. Die DOCX-Probe verwendet eine Auswahl über zwei Absätze. Beide Tests laufen in Chromium unter Linux. Die mit Meta simulierten Kürzel ersetzen keine Abnahme unter macOS.

### Calc – Leere Suchzellen beim Export

Bei der linearen Näherungssuche mit XVERWEIS überspringt AlpineCalc leere Einträge. LibreOfficeDev lieferte in fünf von neun Vergleichsfällen mit einer Lücke andere Werte. Vor dem Export einer ODS- oder XLSX-Datei einschließlich der XLSX-Layoutkopie nennt Calc beim ersten erkannten Fall Blatt und Formelzelle. Der Abbruch lässt die Arbeitsmappe geöffnet. Die Prüfung wertet die Formel aus und berücksichtigt dadurch auch Blattbezüge und bedingte Verzweigungen. Sie deckt nur ausführbare Formeln des AlpineCalc-Rechenwerks ab.

Der Browsertest verwirft alle drei Exporte und prüft dann den bestätigten Wechsel von XLSX zu ODS und zurück. openpyxl und odfpy prüfen die neun Formeln und ihre gespeicherten Ergebnisse. Nach Eintragen von −2 in A2 ändert sich der fünfte Wert von 77 auf 20 und der Hinweis entfällt. Das Leeren der Zelle stellt das ursprüngliche Ergebnis wieder her.

### Writer – Leere Absätze und einzelne Zeilenumbrüche

Beim Öffnen von DOCX und ODT kennzeichnet Writer Platzhalter für die Einfügemarke in leeren Absätzen. Nach Enter berücksichtigt er bei einfacher Eingabe auch neu angelegte Platzhalter. Erzeugt der Browser nach einmaligem Umschalt+Enter zwei neue Umbrüche am Absatzende, kennzeichnet Writer den zweiten als Platzhalter. Beim Export entfernt er den markierten Platzhalter nur aus der Kopie eines sonst leeren Absatzes oder am Ende einer Umbruchfolge. Unmarkierte Umbrüche in älteren Projekten bleiben erhalten.

Die Tabellenprobe vergleicht sieben Absätze nach lokaler Speicherung und nach erneutem Öffnen der DOCX- und ODT-Kopien. Darunter sind ein importierter leerer Absatz, ein Absatz mit einem einzelnen manuellen Umbruch und ein mit Enter eingefügter leerer Absatz. Nach dem letzten Wort folgen zweimal Umschalt+Enter. Die externe Prüfung mit LibreOffice verwendet für jede Ausgabe ein eigenes Verzeichnis.

### Writer – Formatierung über manuelle Zeilenumbrüche in DOCX

Der Haupteditor ordnet Word-Absätze anhand des Textes einschließlich manueller Zeilenumbrüche zu. Ein einfaches Textstück mit Umbrüchen erhält seine direkten Zeichenattribute nur bei exakter Übereinstimmung mit der sichtbaren Zeichenfolge. Word-Seitenwechsel, Spaltenwechsel, Textumfluss und komplexere Elemente werden auf diesem Weg nicht als einfache Zeilenumbrüche rekonstruiert.

Die Probe unterscheidet „Nord Süd“, „NordSüd“ und dieselben Wörter in zwei Zeilen. Eine weitere Zelle enthält zwei aufeinanderfolgende Umbrüche und längeren ergänzten Text. Nach der Browserprüfung lässt sich mit `python3 qa/office-writer-lines.py` aus dem Repository-Stamm der Inhalt beider Exporte über LibreOffice und python-docx kontrollieren.

### Import – Eingebettete Dokumente in ODT und ODS

Die gemeinsame Prüfung für die Web-Suite und das Writer-Labor weist `draw:object` und `draw:floating-frame` auch mit anderen XML-Präfixen ab. Die Prüfung umfasst neben dem Inhalt die Formatvorlagen und weitere XML-Dateien. Im Manifest werden Unterdokumente mit OpenDocument-, älteren Sun-XML- und OLE-Medientypen abgelehnt. Gewöhnliche Bildrahmen bleiben zulässig. Die Prüfung ist konservativ, kann legitime eingebettete Diagramme ausschließen und ersetzt keinen vollständigen Sicherheitstest.

### Writer-Labor – Entwurf bei unmittelbar folgender Zeichenumwandlung

Begann die nächste Zeichenumwandlung innerhalb der 450 ms bis zur freiwilligen lokalen Sicherung, konnte der vorher bestätigte Text fehlen. Bei aktivierter Sicherung verwendet Writer jetzt den Stand vor der laufenden Umwandlung. Weitere Zwischenstände starten die Wartezeit nicht neu. Die Anzeige nennt ausdrücklich den gesicherten Stand. Beim Verlassen bleibt die Warnung aktiv, auch wenn der Zeichenvorschlag das Feld vorübergehend leert oder beim Wortersatz wieder dem ursprünglichen Wort entspricht. Der Schutz greift nach erfolgreichem Schreiben in IndexedDB. Ein Absturz davor kann weiterhin die letzte Eingabe verlieren.

### Slides – Eingabe in nativen Textfeldern

Der Dialog behält auch Eingaben über 80 UTF-16-Codeeinheiten und Zeilenumbrüche zur Korrektur. Erst nach der Korrektur lassen sich diese Texte übernehmen oder kopieren. Während der Zeichenumwandlung sind Übernehmen, Kopieren, Entfernen und der Feldwechsel gesperrt. Die Auswahlliste verwendet den vollständigen Text. Die Beschriftung auf der Folie bleibt einzeilig.

### Slides – Textfelder direkt öffnen und als Kopie einfügen

Doppelklick, Enter oder F2 öffnen das gewählte Textfeld auf der nativen Folie und markieren seinen Text. Die Kopie übernimmt die Eingaben im Dialog, lässt das Original unverändert und bildet einen eigenen Schritt im Verlauf. Slides sucht oberhalb oder unterhalb des Felds Platz in derselben Spalte. Bei Platzmangel können andere Textfelder verdeckt werden. Bilder und Titel fließen nicht in die Platzsuche ein. Das Limit von zwölf Feldern pro Folie bleibt bestehen. Der separate PPTX-Dialog ist unverändert.

### Calc – Numerische Preisstaffeln mit XVERWEIS

Bei linearer Suche bevorzugen die Vergleichsmodi −1 und 1 exakte Treffer und suchen sonst den nächsten kleineren oder größeren Zahlenwert. Bei gleichen Zahlen entscheidet die Suchrichtung. Der Ersatzwert wird erst bei fehlendem Treffer ausgewertet. Text im Suchbereich führt bei diesen Modi zu `#WERT!`. Leere Suchzellen werden übersprungen. In LibreOfficeDev ergaben sich bei einer Lücke in einem unsortierten Bereich abweichende Ergebnisse. Für den Austausch nur lückenlose Zahlenbereiche verwenden. Die Suche mit Textmustern bleibt ein eigener Modus.

Mit dem sechsten Argument 2 oder −2 prüft Calc zuerst, ob der gesamte Suchbereich streng aufsteigend beziehungsweise absteigend sortierte Zahlen enthält. Die binäre Suche unterstützt exakte und benachbarte Werte. Mehrdeutige Schlüssel und Lücken ergeben `#WERT!`. Der Aufwand der Vorprüfung wächst linear mit der Bereichsgröße.

### Writer-Labor – Schutz nach dem Leeren eines Entwurfs

Nach dem Löschen des letzten Zeichens im Entwurfsfeld bleiben Rücktaste und Entf mit und ohne Strg sowie die sechs unterstützten Löschereignisse der Bildschirmtastatur im leeren Feld. Der Dokumenttext und eine darunterliegende Auswahl bleiben erhalten. Strg+Z erreicht weiterhin den lokalen Verlauf des Felds. Nach erneutem Setzen der Einfügemarke sind Löschungen im Dokument wieder möglich. Die Tests verwenden Chromium mit simulierten Bildschirmtastaturereignissen.

### Writer-Labor – Bildschirmtastatur und Absatzgrenzen

Bei leerem Eingabefeld verarbeitet Writer die abbrechbaren Eingabeereignisse `deleteHardLineBackward` und `deleteHardLineForward`. Ohne Auswahl reicht die Löschung höchstens bis zum nächsten festen Umbruch in der gewählten Richtung. Direkt an der Grenze bleibt der Text unverändert. Die Einschränkungen für die Auswahl gelten weiterhin, darunter maximal 500 UTF-16-Codeeinheiten. Bei laufender Zeicheneingabe, offenem Entwurf und während einer anderen Operation übernimmt Writer diese Befehle nicht. Automatische Zeilenumbrüche und physische Mobilgeräte bleiben offen.

### Gesamtsicherung aller sechs Module

Bei einem sofortigen Fehler im vierten Schreibvorgang blieben zuvor drei Kopien zurück. Die Wiederherstellung bricht jetzt die gesamte IndexedDB-Transaktion ab. In Chromium blieben bei simulierter Speicherknappheit und bei einem echten Schlüsselkonflikt alle sechs Originale unverändert und keine Kopie zurück. Der anschließende Versuch erzeugte sechs unabhängige Kopien. Die Prüfung umfasst auch ein ungültiges sechstes Projekt in einer älteren Sicherung. Ungültiges UTF-8 und beschädigte Feldnamen auf oberster Ebene führen zur Ablehnung. Das ursprüngliche Format von 0.2.13 ohne Prüfsumme bleibt nach Warnung lesbar. Eine vollständig entfernte Prüfsumme lässt sich von diesem Format nicht unterscheiden.

### Writer-Labor – Entwurf aus einer Notfall-ZIP laden

[Writer](../libreoffice-lab/README.md) kann einen offenen Textentwurf auch ohne lokale Sicherung aus einer aktuellen Notfall-ZIP laden. Der Import prüft Archivaufbau, Prüfsummen und die Übereinstimmung mit der bereits geöffneten Arbeitskopie. Der Text kommt erst nach Bestätigung ins Eingabefeld. Bei einer Auswahl müssen Text und beide Grenzen übereinstimmen. Bei nicht bestätigten Bewegungen oder Momentaufnahmen während der Prüfung bleibt die manuelle Zuordnung erforderlich. Die ZIP enthält vertraulichen Klartext. Die separate Sicherung mit Original und Arbeitskopie im Format `.alpinebackup` bleibt unverändert.

### Rückkehr – Abgebrochene Aktualisierung in beiden Richtungen

Die [lokale Rückkehrprobe](README.md#lokale-rückkehrprobe) verwendet den Unterpfad `/AlpineOffice-Web/` ohne Isolationsheader. Beim Abbruch der Installation in der letzten Downloadgruppe blieben die 355 vorab geladenen Dateien der Version 0.2.13 beziehungsweise die 385 Dateien der Alpha bytegleich zum aktiven Build. Nach der erfolgreichen Rückkehr startete Chromium mit demselben Testprofil bei abgeschaltetem Server offline in 0.2.13. Die zwölf Projekte und die geprüften Wiederherstellungspunkte blieben erhalten. Die portable Sicherung lieferte zusätzlich zwölf eigenständige Kopien. Die Probe belegt weder das Verhalten des echten Pages-Servers noch die Darstellung neuer Funktionen in 0.2.13.

### Tastatur – Vom Dokument zum Menüband und zurück

Alt+F10 fokussiert bei sichtbaren Registern das aktive Register. Escape auf einem Register oder Werkzeug bringt den Fokus ins Dokument zurück, auch aus der Dateiansicht. Die Rückkehr endet bei Aktivierung eines Befehls, einer Eingabe oder beim Verlassen des Menübands. Die Browserprobe erweitert nach dem Rücksprung eine rückwärts markierte Textstelle in Writer, Calc, Slides und Notes und ersetzt sie anschließend. Bei 320 px prüft Chromium mit erzwungenen Systemfarben Tab und Umschalt+Tab sowie die sichtbaren Fokusringe. Writer gleicht die Verkleinerung der Werkzeuggruppen bei der Umrandung aus. In Draw und PDF prüft sie die Rückkehr zur Zeichenfläche im Verschiebemodus beziehungsweise zur ersten Schaltfläche im Dokumentbereich. Dialoge, laufende Zeichenumwandlungen und vom Betriebssystem belegte Tastenkombinationen sind ausgenommen. Die Bildschirmleser- und Geräteabnahme bleibt offen.

### Calc – ODS-Vorlagen mit leeren Zellen

Auch leere Zellen im ODS-Dokument übernehmen die unterstützten Zahlen- und Schriftformate ihrer Zeile oder Spalte. Wiederholte Zellen können dabei mehrere Spalten mit unterschiedlichen Vorgaben überspannen. Ein eigener Zellstil geht vor, auch wenn er keine Formatierung enthält. Die Datenkopie schreibt die aufgelösten Zellformate einzeln. Fehlende Zellen und später neu angelegte Zeilen erhalten keine dynamischen Vorgaben.

Die Browserprobe prüft die erste Eingabe, ODS- und XLSX-Datenkopien und das erneute Öffnen. Bei 1.048.576 wiederholten Leerzeilen mit je 16.384 Spalten werden nur die 5.200 Formatierungen bis Z200 angelegt. Die Leerzellen erhalten keine Werte.

### Writer-Labor – Manuelle Sicherung bei laufender Eingabeprüfung

Bei einer noch ungeprüften Cursoränderung öffnet Strg+S die ZIP-Sicherung für den abgeschickten Text und die weitere Eingabe. Der Download benötigt keine Antwort von LibreOffice. Die Arbeitskopie bleibt vom Entwurf getrennt. Hinweise kennzeichnen unbestätigte Zielpositionen und den Beginn von Folgetext nach vorgemerkten Cursorbewegungen. Die unverschlüsselte ZIP-Datei erfordert einen manuellen Abgleich mit dem aktuellen Dokumentstand. Die Funktion deckt weder einen Browserabsturz vor dem Download noch unbestätigte Eingabemethoden ab.

### Writer-Labor – Formatierung eines eindeutigen Suchtreffers

Die drei Schaltflächen Fett, Kursiv und Unterstrichen unterstützen bei leerer Auswahl auch ODT und unterschiedlich formatierte Textteile. Beide Wege überprüfen nach dem Speichern auf einer Kopie den Text, die Absatzgrenzen, die Tabellenstruktur und alle drei direkten Zeichenattribute im Dokumenttext. Mehrdeutige Treffer einschließlich Überlappungen bleiben gesperrt.

Die Probe vergleicht den gemischten, vollständig fett formatierten und anschließend nur unterstrichenen Treffer „Muster“ sowie die kursive Nachbarstelle in DOCX und ODT. Rückgängig und Wiederholen stellen die jeweiligen Dateien bytegenau wieder her. Nicht geprüft sind vererbte Formatvorlagen und komplexe Textobjekte.

### Calc – Wahrheitswerte in Rechenfunktionen

SUMME, MITTELWERT, MIN, MAX, ANZAHL, PRODUKT und MEDIAN unterscheiden direkte Argumente von Zellbezügen. Zuvor lieferte `=SUMME(6;WAHR())` fälschlich 6. Der Test mit zehn Formeln prüft nach Eingabeänderung die Neuberechnung sowie die Formeln und Ergebnisse in XLSX und ODS. MIN und MAX verarbeiten im Rechentest 80 Bereiche mit jeweils 2.000 Zahlen ohne Überschreitung der JavaScript-Argumentgrenze.

Die Behandlung direkt angegebener Zahlentexte und logisch typisierter Zellbezüge orientiert sich an Excel. In LibreOffice können diese beiden Fälle abweichen. Für die Dateiprüfung werden Zahlen als Zahlen und Wahrheitswerte direkt oder als Vergleich übergeben. Eine Kontrolle mit Microsoft Excel steht aus.

### Slides – Schriftschnitte in freien Textfeldern

Die neuen Optionen Normal, Fett, Kursiv und Fett kursiv nutzen die bereits mit PDF.js ausgelieferten vier Liberation-Sans-Dateien. Die Vorschau misst neue Felder mit dem gewählten Schnitt. Bestehende Felder ohne diese Angabe behalten DejaVu Sans. Die Auswahl gilt für das gesamte Feld.

Chromium prüft den Wechsel, Rücknahme, Wiederholung, erneutes Öffnen, HTML, PDF und PPTX. Die Offline-Probe verwendet Fett kursiv. Impress bestätigte alle vier Schnitte sowohl nach der Erstausgabe als auch nach einer weiteren Bearbeitung der PPTX-Kopie. HTML und PPTX benötigen eine passende Schrift am Zielgerät. Komplexe Zeichenfolgen und die Anzeige in Microsoft PowerPoint bleiben offen.

### Writer-Labor – Dokumentanfang und Dokumentende

Strg+Pos1 und Strg+Ende nutzen bei leerem Eingabefeld die direkten LibreOffice-Befehle. Vor dem Anzeigen des Cursors wird die gemeldete Position in einer temporären Kopie erneut angeklickt. Ein zufälliger Prüftext muss dort genau am erwarteten Rand erscheinen. Die Arbeitskopie bleibt unberührt.

ODT und DOCX mit 130 Absätzen über drei Seiten bestanden den Sprung an beide Ränder, die Eingabe, den Vergleich aller Absätze und die bytegenaue Rücknahme. Bei der Auswahl mit Umschalt prüft Writer weiterhin den vollständigen ausgewählten Text und die Absatzübergänge. Die Grenze von 500 UTF-16-Codeeinheiten gilt für die Auswahl. Abweichende Seitenlayouts, komplexe Dokumente und Mobilgeräte sind weiter zu prüfen.

### Calc – Zahlenformate vor der ersten Eingabe

Eine unabhängige XLSX-Vorlage verlor beim Öffnen das Prozentformat einer leeren Zelle. Calc übernimmt jetzt direkt gesetzte, unterstützte Zahlenformate auch ohne Zellwert. Der ODS-Export liest alle Formate vor dem Download zum Vergleich zurück.

Chromium prüft den Weg XLSX → ODS → XLSX mit Eingaben nach jedem Öffnen. openpyxl vergleicht 41 verschiedene Formate in leeren Zellen mit der Vorlage. Das eingebaute lokalisierte XLSX-Datumsformat 14 wird dabei als `mm-dd-yy` behandelt, die explizite Maske `m/d/yy` bleibt separat. Der Test bestätigt außerdem leere Werte in B2, D4 und Z200, die Datumsmaske mit Fettschrift sowie den unveränderten Text mit Zahlenformat in A1. Die Probe erfasst keine über ganze Spalten vererbten Formate und keine freie Excel-Formatierung.

### Writer-Labor – Klick in einen leeren Absatz

In einem leeren Absatz konnte die Wortauswahl von LibreOfficeKit ein Wort aus dem Nachbarabsatz melden. Writer lehnte dann die Eingabe ab. Das Labor erfasst jetzt die Cursorposition vor der Wortauswahl und kann den leeren Standardabsatz mit zwei temporären Kopien bestätigen. Maßgeblich sind der Abstand zum Klick, die tatsächliche Absatzposition und der vollständige Text nach der Änderung.

Die [Chromium-Probe](../libreoffice-lab/mouse-selection.mjs) verwendet in ODT und DOCX eine Leerzeile zwischen zweimal „Berg“ sowie leere Anfangs- und Endabsätze. Liegt der Klick bereits auf der Ausgangsposition, kann eine Bewegungsmeldung fehlen. Writer bewegt in der temporären Sitzung die Einfügemarke kurz ans Ende und prüft dann den ursprünglichen Klick erneut. Ein Klick weit neben dem Zeilenanfang verändert die Datei nicht. Bei absichtlich fehlgeschlagenem Nachweis der Endposition bleibt die Eingabe erhalten. Nach erneutem Bestätigen, Weiterschreiben, Rücknahme und Wiederholen stimmen die Dokumente bytegenau mit den erwarteten Ständen überein. Tabellenzellen und Listen bleiben ausgenommen.

### Slides – Absatzausrichtung in importierten PPTX-Dateien

Im PPTX-Dialog ändert die Ausrichtung am ersten Textabschnitt den gesamten Absatz. Sie lässt sich zurücknehmen, wiederholen und auf die geerbte Einstellung zurücksetzen. Lokale Schriftattribute und Absatzabstände bleiben erhalten. Tabellen, Notizen, Absätze mit berechneten Feldern und spezielle Ausrichtungen sind ausgenommen.

Die Browserprobe verwendet sechs Absätze mit sieben editierbaren Textabschnitten. Die unabhängige Paketprüfung vergleicht alle XML-Inhalte der Folie nach Abzug der erwarteten Ausrichtung und alle übrigen Dateiteile bytegenau. Die [Impress-Probe](../qa/office-slide-alignment.py) misst die Positionen nach Export in PDF. Blocksatz wurde anhand des gespeicherten Absatzattributs geprüft. Die schematische Ansicht zeigt keinen verbindlichen Zeilenumbruch.

### Calc – auf Zehner oder Nachkommastellen runden

Der [lokale Vergleich mit LibreOfficeDev](../qa/calc-rounding.mjs) erzeugt mit `node qa/calc-rounding.mjs` eine externe Testdatei. Für alle Zahlenpaare aus ganzen Zahlen von 0 bis 1000, deren Differenz auf die Ziffer 5 endet, prüft er `ROUND(a/100-b/100,1)` und `ROUND(a/1000-b/1000,2)`. Die 100.200 Zeilen dienen ausschließlich der externen Nachrechnung. Die Web-App prüft die Rechenfunktion direkt, die Auswertung im Raster und der Dateiaustausch werden separat an einer kleinen Arbeitsmappe geprüft.

In allen 200.400 Vergleichen stimmten die Ergebnisse mit LibreOfficeDev überein. Beide Programme wichen bei 2.436 Rechnungen mit Centbeträgen und 1.562 Rechnungen mit Tausendsteln von der exakten dezimalen Rundung ab. Das ist eine gezielte Auswahl von Grenzfällen. Für entsprechend sensible Berechnungen Beträge als ganze Cent führen und erst nach der Differenzbildung in Euro umrechnen.

Bei `=RUNDEN(1,15-1;1)` ergab eine kleine binäre Abweichung vor der Korrektur 0,1. Calc rundet jetzt auf 0,2 und bei umgekehrter Subtraktion auf −0,2. Der benachbarte Wert 0,149999999999999 bleibt beim Runden auf eine Nachkommastelle bei 0,1. Die Berechnung verwendet weiterhin Gleitkommazahlen. Bei starker Auslöschung wie `=RUNDEN(1,005-1;2)` kann sich das Ergebnis von exakter Dezimalrechnung unterscheiden. Hier liefern sowohl die Web-App als auch das geprüfte LibreOfficeDev 0.

AUFRUNDEN erhöht bei einem Rest den Betrag, ABRUNDEN verringert ihn. So ergeben `=AUFRUNDEN(-12,341;2)` und `=ABRUNDEN(-12,341;2)` die Werte −12,35 und −12,34. Die Stellenzahl −1 rundet auf Zehner. Calc verschiebt den Dezimalpunkt mit 15 signifikanten Stellen, damit kleine binäre Rechenabweichungen an einer Dezimalgrenze das Ergebnis nicht um eine ganze Einheit verändern.

Beim Austausch mit XLSX und ODS bleiben die Funktionen als ROUND, ROUNDUP und ROUNDDOWN erhalten. Die Browserprobe liest 18 Formeln, ändert die Ausgangswerte und prüft nach erneutem Öffnen die Ergebnisse. Der Rechentest vergleicht alle drei Rundungsarten für 24.691 Werte auf Hundertstel, ganze Zahlen und Zehner. Die [unabhängige Nachrechnung](../qa/office-arithmetic.py) entfernt die gespeicherten Ergebnisse vor dem Öffnen in LibreOffice Calc.

### Writer-Labor – erste Eingabe nach leerem DOCX-Export

Beim erneuten Öffnen eines leeren DOCX-Exports verhinderte die vorhandene Standardformatierung das Schreiben auf die leere Seite. Writer erkennt jetzt auch einen einzelnen leeren Absatz mit den geprüften Formatangaben und einem leeren Textlauf. Absätze mit Feldern, Zeichnungen, Umbrüchen oder Listen bleiben von dieser Sonderbehandlung ausgeschlossen.

Die [DOCX-Probe](../libreoffice-lab/blank-docx.mjs) exportiert das neue Dokument, öffnet es wieder, schreibt „Österreich“ und vergleicht nach der Rücknahme alle Bytes. Danach prüft sie zwei Absätze sowie das wortweise Löschen per simulierter Bildschirmtastatur in beiden Richtungen. An der Absatzgrenze bleibt die Datei unverändert.

### Writer-Labor – Wörter mit der Bildschirmtastatur löschen

Bei leerem, fokussiertem Eingabefeld verarbeitet Writer abbrechbare `beforeinput`-Ereignisse für wortweises Löschen in beiden Richtungen. Es gelten dieselben Absatzgrenzen und Positionsprüfungen wie für Strg+Rücktaste und Strg+Entf. Während einer Eingabeumwandlung, bei vorhandenen Entwürfen und während laufender Änderungen bleiben diese Ereignisse ohne Wirkung auf die Datei.

Der Chromium-Test löscht in „Mit Grüßen“ aus beiden Richtungen „Grüßen“, prüft das verbleibende „Mit“ im ODT-Export und vergleicht nach der Rücknahme die vollständigen Dateibytes. Die Löschereignisse sind simuliert. Tests mit echten Gerätetastaturen stehen aus.

### Writer – Unicode-Sprachdaten

Writer enthält den Lizenztext von Unicode CLDR 41. Das Inventar prüft alle 13 eingebetteten CLDR-Dateien. Der separate Abgleich mit dem Unicode-Repository ist in der [Lizenzprüfung](LICENSE-REVIEW.md) beschrieben. Die Bedingungen des IANA-Sprachregisters und der vollständige WASM-Build bleiben offen.

### Writer-Labor – Entwurf bei verzögerter Cursorbewegung

Bei aktiver Entwurfssicherung konnte während einer laufenden Bewegung ohne vorherige Texteingabe der Sicherungsplatz leer bleiben. Writer sichert den Folgetext nach der Schreibpause zusammen mit den zuletzt bestätigten Dokumentbytes. Solange die Zielposition ungeklärt ist, bleibt der Entwurf nur über die ZIP-Datei verfügbar. So wird er keiner unbestätigten Einfügestelle zugeordnet.

Die Chromium-Probe verzögert die Worker-Antwort und beendet nach bestätigter Sicherung den Browserprozess. Nach dem Neustart vergleicht sie die DOCX- und ODT-Arbeitskopie sowie den mehrzeiligen Entwurf und prüft die Ladesperre. Eine [zweite Probe](../qa/writer-moving-draft.mjs) prüft den Übergang von einer bestätigten Eingabe zur nächsten. Die Sicherung ist freiwillig, lokal und unverschlüsselt. Bis zum Abschluss des Schreibens kann die letzte Eingabe verloren gehen.

### Draw – eigene SVG-Dateien als bearbeitbare Zeichnung öffnen

Über die gemeinsame Dateiauswahl übernimmt Draw ein begrenztes SVG-Format. Die App erzeugt ausschließlich lokale Zeichenobjekte aus geprüften Zahlen, Farben und Texten. Das XML wird nicht in die Ansicht eingefügt. Die [Formatgrenzen](README.md#zeichnen) schließen auch einige größere eigene Zeichnungen aus.

Chromium prüft Reihenfolge, verschiebbare Objekte, Rücknahme, Wiederholen und Speicherung. Die XML-Prüfung vergleicht Geometrie, Konturen, Text und Füllung nach dem erneuten Export. Fünf abgelehnte Testdateien hinterlassen kein Teilprojekt. Eine [Offline-Probe](../qa/offline-draw.mjs) öffnet, bearbeitet und speichert eine exportierte Ellipse nach Abschalten des Testservers.

### Slides – Größen von PPTX-Objekten übernehmen

Im PPTX-Dialog können bewegliche Objekte die Breite oder Höhe eines anderen Objekts übernehmen. Einfache Formen und rechteckige Textfelder erlauben auch beide Maße in einem Schritt. Bilder werden proportional skaliert. Maßgeblich sind die Originaleinheiten der Datei. Die linke obere Ecke bleibt fest. Der Editor respektiert Größensperren und verhindert Änderungen über den Folienrand hinaus.

Der Chromium-Test prüft einzelne und kombinierte Maße, Sperren, Verlauf und erneutes Öffnen. Die Dateiprüfung vergleicht alle Paketteile nach Rücknahme sowie den XML-Inhalt bis auf die erwarteten Maßangaben nach einer Änderung. Die Vorschau bleibt schematisch. Der Textumbruch kann sich in der Zielanwendung ändern.

### Calc – Monatsverschiebungen und Wochentage

EDATUM, MONATSENDE und WOCHENTAG unterstützen den Wechsel zwischen XLSX und ODS. Bei einem kürzeren Zielmonat begrenzt EDATUM den Tag auf das Monatsende. Der Monatsabstand muss ganzzahlig sein. Es gelten die bisherigen Grenzen von März 1900 bis Dezember 9999. Für WOCHENTAG sind die Modi 1, 2, 3 und 11 bis 17 vorgesehen.

Im Browser wechselt die Testmappe nach dem ODS-Import von 2024 auf 2023. Der XLSX-Export und das erneute Öffnen prüfen den kürzeren Februar und die geänderten Wochentage. Die [Kalenderprüfung](../qa/calc-calendar.mjs) vergleicht 97.198 Monatsenden mit Python, einschließlich Verschiebungen zum vorherigen und nächsten Monat.

### Writer-Labor – wortweise über Absatzgrenzen

Am bestätigten Absatzrand führen Strg+← und Strg+→ zum benachbarten Wortanfang. Mit Umschalt schließt die Auswahl den Absatzwechsel ein. Writer prüft den Zieltext mit LibreOffice und bestätigt die Position nach dem Übergang in einer separaten Arbeitskopie. Der Schritt bleibt auf 64 UTF-16-Codeeinheiten begrenzt. Tabulatoren und nicht bestätigte Grenzen bleiben gesperrt. Strg+Rücktaste und Strg+Entf verbinden ohne Auswahl keine Absätze.

Der Chromium-Test verwendet 130 nummerierte Absätze. Er ermittelt den automatischen Seitenwechsel aus der gerenderten Vorschau und prüft beide Richtungen, den genauen Auswahltext und die unveränderten Dateibytes nach abgewiesenen Löschversuchen in DOCX und ODT.

### Import – eingebettete Pakete und Datenverbindungen

Die gemeinsame Vorprüfung wertet auch interne Office-Beziehungen, Inhaltstypen, Excel-Pfade, Word-Importteile und deklarierte OpenDocument-Datenquellen aus. Im Chromium-Test bleiben fünf präparierte Dateien (DOCX, XLSX, PPTX, ODS und ODT) ohne neues Projekt. Das Writer-Labor vergleicht nach abgewiesener ODT-Datei die geöffneten Dokumentbytes mit dem Ausgangszustand. Normale Textpassagen mit denselben Begriffen bleiben zulässig. Die Regeln können legitime Spezialdateien ablehnen und ersetzen keine vollständige Sicherheitsprüfung.

### Writer-Labor – Auswahlentwurf nach Browserabsturz auf zwei Seiten laden

Die freiwillige Entwurfssicherung vermerkt beide Seiten in Leserichtung. Nach dem Neustart kann dieselbe Tastaturauswahl über einen automatischen Seitenwechsel auch in Gegenrichtung markiert werden. Writer vergleicht Dateibytes, Seiten, Text und beide UTF-16-Positionen. Das Laden setzt eine Bestätigung voraus und ändert nur den Eingabeentwurf. Bereiche mit der Kennzeichnung „Nur kopieren“ stehen für das Laden und Ersetzen nicht zur Verfügung. Ältere Auswahlentwürfe mit nur einer Seitenangabe erfordern bei einem Seitenwechsel weiterhin die ursprüngliche Markierungsrichtung.

### Writer-Labor – Ausschneiden und mehrzeilig ersetzen am Seitenwechsel

Bei einer Tastaturauswahl über genau einen einfachen Absatzwechsel auf zwei benachbarten Seiten lässt Writer Strg+X und Ersatz mit bis zu zwölf Absätzen zu. Vor dem Löschen muss der Browser den Schreibzugriff auf die Zwischenablage bestätigen. Kann Writer die Änderung danach nicht prüfen, bleibt das Dokument erhalten. Die Zwischenablage kann bereits den kopierten Text enthalten.

Der Worker liefert die Seitenrechtecke ab dem Beginn der Auswahl in Leserichtung. So kann die Einfügemarke nach einer rückwärts markierten Auswahl wieder auf einer späteren oder neu entstandenen Seite liegen. Die Übernahme erfordert eine eindeutige Position und bei einem Absatz- oder Seitenwechsel eine Textprobe auf einer temporären Kopie. Manuelle Seitenumbrüche und geschützte Absatzgrenzen bleiben vom Ersetzen und Ausschneiden ausgenommen.

### Calc – Text suchen und ersetzen

FINDEN, ERSETZEN und WECHSELN unterstützen verschachtelte Formeln und den Austausch mit XLSX und ODS. Der Test liest „Büro-042“ ein, speichert die Arbeitsmappe in beiden Formaten und ändert den Ausgangswert nach dem ODS-Import in „Seil-1270“. Die Prüfung vergleicht 16 Formeln und ihre Ergebnisse vor und nach dem erneuten Öffnen. Positionen zählen ab 1 in Unicode-Codepunkten. Bei leerem Suchtext folgt FINDEN dem Fehlerverhalten von LibreOffice Calc. Abweichungen zu Excel sind möglich.

### Slides – Größe auf der Folie ändern

Frei platzierte Bilder und Formen lassen sich direkt am runden Griff mit Maus oder Tastatur proportional skalieren. Die Vorschau verändert die gespeicherten Daten erst beim Loslassen. Escape verwirft den Zug. Die linke obere Ecke bleibt fest und die Folienränder begrenzen die verfügbaren Stufen. Das Projektformat bleibt unverändert. Die drei Größenstufen und die Beschränkung auf ein Bild oder eine Form je Folie bleiben bestehen.

### Writer-Labor – Formatieren über einen automatischen Seitenwechsel

Bei Tastaturauswahl über genau eine einfache Absatzgrenze zwischen zwei benachbarten Seiten prüft Writer beide Enden in temporären Kopien. Die Prüfung akzeptiert leere ODT-Layoutmarken ohne Attribute. Manuelle Umbrüche bleiben geschützt. Bei unklarer Position bleibt die Arbeitskopie unverändert.

Chromium und die unabhängige XML-Prüfung bestätigen Fett, Kursiv und Unterstrichen in ODT und DOCX. Die Browserprobe prüft auch Rückgängig und Wiederholen sowie eine gestörte zweite Positionsprüfung und die Sperre bei mehreren Absatzwechseln.

### Writer-Labor – Zeichenstile über Absatzgrenzen kombinieren

Bei einfachen direkten Zeichenstilen lässt sich derselbe Bereich erneut markieren. Die Anzeige „Kopieren oder formatieren“ kennzeichnet eine geschützte Auswahl. Ersetzen, Löschen und Ausschneiden bleiben gesperrt. Die damalige Beschränkung auf eine Seite wurde für den oben beschriebenen Fall aufgehoben.

Die Chromium-Probe kombiniert in DOCX und ODT Fett, Kursiv und Unterstreichen und entfernt anschließend nur Fett. Die unabhängige XML-Prüfung vergleicht den markierten Teil des dritten Absatzes, den vollständigen vierten Absatz und den unmarkierten Text. Nach vier Rücknahmen stimmen die Dateibytes mit dem Ausgangsstand überein. Komplexe Vorlagen und abweichende Unterstreichungen wie Doppellinien bleiben außerhalb dieses Umfangs.

### Writer-Labor – Zeichenformatierung über einfache Absatzgrenzen

Fett, Kursiv und Unterstreichen lassen sich auf derselben Seite über einfache benachbarte Absätze anwenden. Writer prüft die Absatzgrenzen vor der Änderung. Danach vergleicht es die einzelnen Absatztexte und die drei direkten Zeichenattribute im Dokument. Die Trennzeichen bleiben bei der Berechnung des gewünschten Formats unberücksichtigt.

Die Chromium-Probe wählt aus zwei gleichen Absatzpaaren den zweiten Treffer, lässt das erste „W“ von „Wien“ aus und formatiert „ien“ sowie das folgende „Graz“. Eine unabhängige XML-Prüfung liest alle sechs DOCX- und ODT-Dateien. Rücknahme und Wiederholen vergleichen die Dateibytes. Bei bereits formatierten Absätzen ist erneutes Markieren über die Absatzgrenze weiterhin eingeschränkt. Seitenübergreifende Formatierung bleibt gesperrt.

### Writer-Labor – Wiederholte Absätze mit der Maus auswählen

Writer bestimmt bei mehrfach vorkommenden Absatzfolgen die Position mit einer temporären Einfügung in einer separaten Kopie. Nur ein bestätigter Treffer mit zulässigen Absatzgrenzen im Original und übereinstimmender nativer Markierung lässt sich bearbeiten. Die bisherige Einschränkung für wiederholte mehrzeilige Treffer entfällt damit für überprüfbare Bereiche auf derselben Seite.

Die Chromium-Probe ersetzt in ODT und DOCX das erste Absatzpaar „Wien“ und „Graz“ vorwärts und das zweite rückwärts jeweils durch „Linz“. Der andere Treffer bleibt erhalten. Vor der Übernahme und nach Rücknahme sind die Dateibytes unverändert. Bei einem nicht bestätigten Treffer bleibt die Auswahl gesperrt.

### Writer-Labor – Mit der Maus über Absatzgrenzen markieren

Auf derselben Seite kann eine eindeutige Auswahl direkt benachbarte einfache Textabsätze umfassen. Writer prüft jede Absatzgrenze anhand der Dokumentstruktur. Die native Auswahl muss in beiden Richtungen denselben Text liefern. Zusätzlich müssen Endpunkt und Markierungsflächen beim Nachvollziehen mit Tastaturschritten übereinstimmen.

Die Chromium-Probe zieht in ODT und DOCX über zwei Absätze vorwärts und rückwärts, ersetzt den Bereich durch „Alpen“ und „Büro“ in zwei Absätzen und prüft nach Rücknahme die vollständigen Dateibytes. Wiederholte mehrzeilige Treffer, Tabellenwechsel, weiche Umbrüche und manuelle Seitenwechsel bleiben gesperrt. Zeichenformatierung im Labor bleibt auf einen Absatz beschränkt.

### Calc – Einzelne Rahmenkanten

Unter **Format → Zellgestaltung → Rahmen** lassen sich alle 15 Kombinationen der vier Zellseiten wählen und entfernen. Die Einstellung gilt für jede ausgewählte Zelle. Bestehende Projekte behalten den bisherigen Wert für alle vier Kanten.

Die Browserprobe liest eine mit openpyxl erzeugte XLSX-Datei, prüft Raster und Druckelemente, ändert und entfernt Kanten, nimmt beides zurück und öffnet die ODS- und XLSX-Kopien erneut. odfpy und openpyxl prüfen die Seiten einzeln. Nach lokalem Speichern der ODS-Kopie als XLSX in Desktop-LibreOffice blieben alle 15 Kombinationen samt Farbe erhalten. Die Prüfung umfasst dünne Linien in `#475569`. Andere Stile und Microsoft Excel sind offen.

### Calc – Schreibweise und Textbereinigung

GROSS, KLEIN, GLÄTTEN und SÄUBERN funktionieren im Zellmodell und als UPPER, LOWER, TRIM und CLEAN in XLSX und ODS. Die Browserprobe öffnet eine mit openpyxl erzeugte Datei, schreibt ODS und XLSX, ändert nach dem Öffnen der ODS-Datei die Quelle und liest die neue XLSX-Kopie erneut ein. openpyxl und odfpy prüfen Formeln und gespeicherte Ergebnisse.

Desktop-LibreOffice speicherte beide Ausgaben lokal als XLSX mit unveränderten Formeln und erwarteten Werten. Die Schreibweise folgt der Unicode-Umwandlung des Browsers. Sprachabhängige Sonderregeln und Microsoft Excel sind nicht geprüft.

### Writer-Labor – Fokusverlust während der Zeichenumwandlung

Bei simuliertem Fokusverlust ohne Abschlussereignis schrieb die freiwillige Entwurfssicherung den Zwischenstand „Wien仮“ statt „Wien“. Das Labor merkt sich nun Text, Auswahlgrenzen und Auswahlrichtung beim Beginn der Umwandlung. Bei einem Abbruch stellt es diesen Stand vor der nächsten Sicherung und vor der Verarbeitung einer wartenden Engine-Antwort wieder her.

Die Chromium-Probe prüft freie Eingabe, Wortersatz und den Folgetext während einer zurückgehaltenen Auswahlersetzung. Die Unterbrechung wird simuliert. Ein realer Prozessabsturz prüft anschließend die Wiederherstellung. Physische Mobilgeräte bleiben offen.

### PPTX – Bestätigte Eingaben in Text und Sprechernotizen

Vor der Korrektur gelangte in Chromium der Vorschlag „仮“ durch ein simuliertes Strg+S ohne Umwandlungskennzeichen in die Notizen der heruntergeladenen Kopie. Jetzt bleiben Vorschläge im Feld. Der Dialog sperrt den Download bis zum Ende der Umwandlung. Ein Abbruch ohne Abschlussereignis stellt den vorherigen Text wieder her.

Der lokale Chromium-Test prüfte Folientext und Notizen einschließlich Rücknahme, Wiederholen und Download nach Bestätigung. Nach dem erneuten Öffnen las auch python-pptx den unveränderten Titel und beide Notizzeilen mit dem bestätigten „雪“. Physische Mobilgeräte und Microsoft PowerPoint bleiben offen.

### Slides und Notes – Vorläufige Zeichen bleiben im Eingabefeld

Chromium schrieb den unbestätigten Folientitel „Wienゆき“ in die lokale Datenbank. Jetzt übernimmt der gemeinsame Seiteneditor die Änderung erst beim Abschluss der Umwandlung. Ein Abbruch durch Fokusverlust ohne Abschluss stellt den letzten bestätigten Inhalt wieder her.

Der lokale Chromium-Test prüfte die Datenbankschreibvorgänge für Titel und Inhalt beider Module sowie Sprechernotizen und Abschnitt. Nach dem Prozessabsturz während des nächsten Vorschlags blieb der bestätigte Folientitel „Wien雪“ erhalten. Der Test betrifft native Projekte. Die separate PPTX-Bearbeitung und physische Mobilgeräte sind damit nicht geprüft.

### Calc – Zeichenumwandlung in Zelle und Formelleiste

Während eines Eingabevorschlags zeigte Chromium bisher „Lokal gespeichert“, obwohl die Datenbank noch den letzten bestätigten Stand enthielt. Jetzt weist Calc auf die ausstehende Bestätigung hin. Fehlt beim Fokusverlust das Abschlussereignis, stellt Calc vor der normalen Zellberechnung den bestätigten Rohwert wieder her.

Der lokale Chromium-Test bestätigte „雪“ in B3 und „雨“ in der Formelleiste. Nach einem Prozessabsturz während des Vorschlags „仮“ enthielten beide Felder und die Datenbank „Wien雪雨“. Der simulierte Abbruch in beiden Feldern erhielt die Formel `=1+2`. Diese Prüfung deckt keine physischen Mobilgeräte ab.

### Writer – Bestätigte Zeicheneingabe und manueller Sicherungsstand

Der Haupteditor speicherte bislang schon den unbestätigten Vorschlag „ゆき“ in der lokalen Datenbank. Während einer Zeichenumwandlung bleiben jetzt der bestätigte Projektinhalt und die vorherigen Wiederherstellungspunkte erhalten. Unter „Überprüfen“ lässt sich zusätzlich ein manueller Sicherungsstand anlegen. Die [Absturzprobe](crash-recovery.mjs) sichert „Wien“, bestätigt die Eingabe „雪“ und beendet den isolierten Chromium-Prozess während der nächsten Zeichenumwandlung. Nach dem Neustart enthält das Projekt „Wien雪“. Die Wiederherstellung öffnet „Wien“ als unabhängige Kopie. Die [Browserprobe](qa.mjs) protokolliert die Datenbankschreibvorgänge bei synthetischen Eingabeereignissen. Unbestätigte Zeichen gehen bei einem Absturz weiterhin verloren.

### Writer – Entwurf während der Prüfung einer Ersetzung

Bei eingeschalteter Entwurfssicherung kann nach der Schreibpause auch eine noch ausstehende Änderung mit dem anschließend eingetippten Text gesichert werden. Die [Absturzprobe](../libreoffice-lab/draft-recovery.mjs) hält die nächste Anfrage an den Worker zurück. Writer sichert den Ersatz „Grü“ für das erste „A“ in „ABA“ und anschließend „ße“. Die ZIP-Datei enthält die unveränderte Arbeitskopie und bei einer vorgemerkten Cursorbewegung einen Hinweis auf die Trennstelle. Nach Abbruch der Bewegung und einem Prozessabsturz während einer Zeichenumwandlung bleibt „Grüße“ ohne vorläufigen Vorschlag erhalten. Die Wiederherstellung lehnt das zweite „A“ ab und ergibt nach Bestätigung am ursprünglichen Ort „GrüßeBA“. Die Option bleibt standardmäßig aus. Vor dem Abschluss des lokalen Schreibvorgangs ist ein Verlust weiterhin möglich.

### Slides – Schriftfarbe in importierten PowerPoint-Dateien

Unter „Schrift für Text“ kann jeder bearbeitbare Abschnitt eine eigene deckende RGB-Farbe erhalten oder zur Vorlage zurückkehren. Die [Browserprobe](qa.mjs) stellt „Abendrot“ ein, nimmt den Schritt zurück, wiederholt ihn und öffnet die gespeicherte Kopie erneut. [Impress](impress_check.py) bestätigte den Farbwert im PDF. Die [Dateiprüfung](formats.py) bestätigt beim Einfügen eines Zeilenumbruchs „Tanne“ und die Schriftart Carlito auf beiden Zeilen. Der folgende kursive Text behält seinen Verweis auf die zweite Akzentfarbe des Designs. Farbverläufe und Transparenz bleiben bei Änderungen an Text und Fettschrift erhalten. Diese komplexen Füllungen lassen sich im Dialog nicht umfärben.

### Calc – Text auf mehreren Blättern gemeinsam ersetzen

„Text ersetzen“ bietet neben dem aktiven Blatt die gesamte Arbeitsmappe an. Die Vorschau nennt bis zu zwölf Zelladressen mit Blattnamen. Teiltreffer in zusammengesetzten Zeichen oder ein überschrittenes Verlaufslimit verhindern die Änderung aller Blätter. Die [Browserprobe](qa.mjs) stellt „Wien“ und „Graz“ gemeinsam wieder her und prüft das Wiederholen nach dem Wechsel zum zweiten Blatt. Die [Dateiprüfung](formats.py) bestätigt nach dem Neuladen und Export in XLSX und ODS, dass „=1+2“ als Text erhalten bleibt und die vorhandenen Formeln weiter 14 und 15 ergeben.

Der XLSX-Import löst numerische XML-Verweise auf Zeichen oberhalb U+FFFF vor der Übergabe an den Tabellenleser auf. Bei einer openpyxl-Datei hatte der Leser den oberen Teil der Zeichennummer abgeschnitten. Geprüft sind dezimale Verweise direkt in der Zelle, hexadezimale Verweise in der gemeinsamen Zeichenfolgentabelle und ein wörtlicher Text mit derselben Schreibweise. Die Originaldatei bleibt für Layoutkopien erhalten.

### Writer – Zusammengesetzte Zeichen bei Suche und Ersetzung

Das Labor prüft alle Treffer an den Zeichengrenzen des gesamten Absatztexts. Bei „A“ als Einzelbuchstaben und als Teil eines zerlegten Umlauts bleibt die gesamte Datei unverändert. Die native Auswahl zählt auch vor dem Treffer vollständige Zeichen einschließlich Emoji-Folgen. Der Worker vergleicht vor dem Bearbeiten weiter die genaue Auswahl mit dem Suchtext. Die [Chromium-Probe](../libreoffice-lab/page-cursor.mjs) ersetzt in DOCX und ODT „👩‍💻 Ende“ durch „Neu“ und prüft nach Rücknahme die ursprünglichen Bytes. Die [XML-Prüfung](../libreoffice-lab/verify.py) bestätigt die unveränderten Zeichen vor der Ersetzung. Eine automatische Gleichsetzung verschiedener Unicode-Schreibweisen findet nicht statt.

### Slides – Schriftgröße einzelner PowerPoint-Textabschnitte

Die [Browserprobe](qa.mjs) stellt eine Titelgröße von 32 Punkt ein, nimmt sie zurück, wiederholt sie und lädt die Präsentation neu. „Geerbt“ entfernt die Größenangabe wieder. Beim Einfügen eines Zeilenumbruchs bleiben beide Zeilen in 24 Punkt und der benachbarte kursive Text in 17,5 Punkt erhalten. Die [Dateiprüfung](formats.py) vergleicht auch die Notizen und die unveränderten Paketbestandteile. Lokal bestätigte [Impress](impress_check.py) die Größe von 32 Punkt im PDF. Die Bearbeitung ändert weder die Rahmenabmessungen noch die Schriftgröße des Eingabefelds. Ein automatischer Ausgleich bei Überlauf fehlt.

### Writer – Pfeiltasten zwischen Absätzen mit formatierten Zeichen

Das Writer-Labor erlaubt den Wechsel über eine Absatzgrenze bei einfachen ODT-Textspannen und direkten DOCX-Auszeichnungen für Fett, Kursiv und Unterstreichung. Die Engine prüft die Zielposition an einer Kopie. Absatzübergreifendes Markieren und Verbinden bleibt in diesem Fall gesperrt. Die [Chromium-Probe](../libreoffice-lab/page-cursor.mjs) navigiert in beide Richtungen, ergänzt „Neu “ vor „Graz“ und prüft nach Rücknahme die vollständige Eingabedatei. Nach dem Wiederöffnen der bearbeiteten Kopie bestätigt die [XML-Prüfung](../libreoffice-lab/verify.py) in beiden Formaten die erhaltene Fettschrift auf „en“ in „Wien“.

### Calc – Bezugsdatum beim Import von ODS und XLSX

Calc prüft das ODS-Bezugsdatum vor dem Lesen der Zellen und die XLSX-Eigenschaft `date1904` vor der Übergabe an den Excel-Parser. Eine automatische Verschiebung aller Zahlen um 1.462 Tage würde auch Mengen und Preise verändern. Deshalb bleiben abweichende Datumsbasen gesperrt. Die [Browserprobe](qa.mjs) prüft beide Formate mit dem System 1904, doppelten Angaben und einem ungültigen Excel-Schalter. In Chromium entstand bei keinem dieser fünf Importe ein lokales Projekt. Bei expliziter Standardbasis erschien der 29. Februar 2024 sowohl als ODS-Datumswert als auch als Ergebnis einer Excel-Formel.

### Writer – Absätze vor einem manuellen Seitenanfang kürzen und ersetzen

Bei normalen Absatzwechseln vor einer geschützten Seitengrenze berücksichtigt das Labor auch entfernte und ersetzte Absätze. Das vorherige Verhalten blockierte ein korrektes Zusammenführen, weil sich der Index des folgenden Seitenanfangs änderte. Beim DOCX-Export kann außerdem der letzte Absatz der Seite selbst den Umbruch tragen. Nur die Grenze dahinter bleibt geschützt. Die Browserprobe verbindet „Wien“ mit „Zusatz“, nimmt das Ergebnis zurück, ersetzt den Absatzwechsel durch einen zusätzlichen Absatz und prüft erneut die exakten Ausgangsbytes. Die unabhängige XML-Prüfung und LibreOfficeDev als PDF-Export bestätigen in DOCX und ODT, dass „Graz“ auf der zweiten Seite bleibt. Eine [Dreiseitenprobe](../qa/writer-manual-pages.mjs) bestätigt zusätzlich die Reihenfolge „WienZusatz“, „Graz“, „Linz“ nach Entf, Rücknahme und Wiederholung in beiden Formaten. Wenn LibreOffice bei DOCX den Abstand vor und nach einem Absatz explizit auf null setzt, bleibt die Navigation über die beiden manuellen Seitenanfänge möglich. Listen, Tabellen und komplexe Absatzstile sind weiterhin vom Verbinden ausgenommen.

### Writer – manuelle Seitenanfänge

Die native Eingabe erkennt beim DOCX-Speichern einen Seitenumbruch am Ende des vorigen Absatzes als gleichwertig zu `pageBreakBefore` am folgenden Absatz. Das gilt nur direkt zwischen Absätzen im Dokumentkörper. Die ODT-Probe verwendet einen automatischen Absatzstil mit `fo:break-before="page"`. Pfeiltasten und Strg+↓ wechseln über diese Grenze, während Rücktaste, Entf und die Auswahl über den Umbruch gesperrt bleiben. Geprüft werden beide Dateistrukturen nach einer Texteingabe auf Seite zwei und die Originalbytes nach Rücknahme. Neue Absätze vor einem erkannten Seitenanfang werden bei verifizierter Einfügestelle berücksichtigt. Der Vergleich prüft alle einzelnen Absatztexte und die erwartete Verschiebung der folgenden Seitenanfänge. Andere Verschiebungen blockieren die native Übernahme. Umbrüche innerhalb eines Absatzes, geerbte Formatierungen und komplexe Layouts bleiben offen.

### Writer – erster Textblock über drei Seiten

Bei zwölf Absätzen mit sehr breiten Zeichen schloss das Labor das Eingabefeld auf Seite eins, obwohl die Eingabe auf Seite drei endete. Die Cursorprüfung wertet jetzt bis zu zwölf Folgeseiten aus. Bei einem Seitenwechsel muss die Textposition auf einer separaten Kopie mit dem erwarteten Einfügeende übereinstimmen. Auch im leeren Dokument gilt diese Prüfung. Nach Rückgängig bis zum leeren Dokument wird der erste Klick wiederhergestellt, ohne dessen Koordinaten als bestätigten Textversatz zu behandeln. Die Browserprobe vergleicht alle Absätze einschließlich vorgemerktem Folgetext, die ursprünglichen Bytes, den Fokus und die Zielseite nach Wiederholen in DOCX und ODT.

### Slides – PPTX-Textabschnitte und Sprechernotizen

Enthielt ein einzelner Textabschnitt zwei Textelemente, konnte ein zusätzlicher Zeilenumbruch den zweiten Text in der Kopie verdoppeln. Der Import prüft jetzt die Abschnitte auf Folien und Notizenseiten vor dem Bearbeiten. Auch mehrere Folienlisten, falsche Folienstrukturen und doppelte Beziehungs-IDs auf dem Hin- oder Rückweg zwischen Folie und Notiz werden abgewiesen. Sechs Fehlerproben ergänzen die bisherigen Prüfungen. Bei zwei regulären Abschnitten blieb der zweite kursiv und genau einmal erhalten, auch nach Umbrüchen im Titel und in der Notiz. Die Probe mit python-pptx vergleicht zusätzlich alle unveränderten Paketteile. Keine automatische Reparatur beschädigter Präsentationen.

### Calc – Text in ODS-Zellen

Der Import hat CDATA-Abschnitte übergangen. Im reproduzierten Fall war die Zelle mit dem wörtlichen Text `=1+2` nach dem Öffnen leer. Calc liest solche Abschnitte jetzt innerhalb der Absätze und Textspannen in Dokumentreihenfolge. Die Browserprobe führt wiederholte Zeilen über XLSX zurück nach ODS. openpyxl und odfpy prüfen den Text und den Zelltyp. Lose Zeichen direkt in der Zelle, überlange Texte, fehlende Typangaben bei Wertattributen und leere Formelattribute führen in den vier Fehlerproben zum Abbruch ohne lokales Projekt. Eine originalgetreue Übernahme von Formatwechseln innerhalb desselben Textes ist weiterhin offen.

### Writer – Weiterschreiben nach einem automatischen Umbruch

Bei der Absatzeingabe am Seitenende liefert LibreOfficeKit auch die Grenzen der Folgeseite. Vor einem Seitenwechsel prüft Writer die tatsächliche Seitenzahl und die Einfügestelle in einer separaten Kopie. Der Browsertest in `libreoffice-lab/page-cursor.mjs` prüft DOCX und ODT mit bestehender und neu entstehender Folgeseite, sichtbarer Marke, Fokus, Folgetext, Absatzinhalt und Rückkehr zu den Originalbytes. Ein absichtlich kollidierender Prüftext muss den Entwurf erhalten und darf keinen Undo-Schritt erzeugen. Die Probe deckt einfache Textabsätze ab. Komplexer Satz bleibt offen.

### Writer – erzeugte Dateien und Register

Das [Inventar](LICENSE-REVIEW.md#erzeugte-dateien-im-datenpaket) ordnet alle 1.904 Einträge einer Prüfart zu. Die separate Probe reproduziert sieben Startdateien und zwei Formattabellen aus den Core-Regeln. Zwei ZIP-Dateien stimmen beim Zusammensetzen mit beobachteten Metadaten überein. Für die 22 Register sind die Struktur und die Build-Regeln geprüft. Die vollständige Regeneration der Register und des WASM-Moduls bleibt offen.

### Writer – Schriftkonfiguration und Sprachdaten

Die [Quellenprüfung](LICENSE-REVIEW.md#schriftkonfiguration-und-sprachdaten) bestätigt 55 identische Archivdateien sowie zwei aus Vorlagen reproduzierbare Konfigurationen. 33 Einträge im Datenpaket sind weiterhin nicht vollständig zugeordnet. Drei ergänzende Originaltexte zu Fontconfig und liblangtag sind im Quellarchiv und in den Writer-Lizenzhinweisen auch nach einem Offline-Neustart verfügbar. Die Veröffentlichung bleibt gesperrt.

### Writer – vollständige Bereichsprüfung des Datenpakets

Die [Lizenzprüfung](LICENSE-REVIEW.md#eingebettete-libreoffice-daten) erfasst jetzt alle 1.904 Dateibereiche einschließlich einer in Exponentialschreibweise angegebenen Grenze. Der Abgleich mit den Git-Daten der LibreOffice-Build-ID bestätigte 1.677 Dateien und zusätzlich 4.526 Dateien innerhalb des Symbolarchivs. Die 137 Schriften werden gesondert geprüft. Der Prüfstand ändert keine ausgelieferten Programmdateien. Die Lizenzfreigabe bleibt offen.

### Slides – Weiterschaltung und Geschwindigkeit in PPTX

Der PPTX-Dialog trennt visuellen Effekt, Geschwindigkeit und Folienwechsel. Die Auswahl unterstützt Klick, Zeitsteuerung und beide zusammen. Bei Änderung der Geschwindigkeit allein bleiben die importierten 4,5 Sekunden und die Klicksperre der Testfolie erhalten. Der Wechsel zurück zu „Nur per Klick“ löscht die Zeitangabe. Rücknahme, Wiederholen und Verschieben sind in den Verlauf eingebunden.

Die Browserprobe prüft die drei Menüs auch bei 390 Pixel Breite. Der Paketvergleich prüft die Reihenfolge der Elemente und die Attribute für jede geänderte Folie. Ton, Erweiterungen, unbekannte Effekte und ungültige Attribute sperren die drei Menüs. Die sechs geschützten Folien bleiben bytegleich. Geprüft ist die gespeicherte Kopie. Wiedergabe im Browser und tatsächliche Laufzeit in PowerPoint bleiben offen.

### Calc – Rangwerte in Zellbereichen

KGRÖSSTE und KKLEINSTE zählen wiederholte Zahlen einzeln. Die Berechnung sortiert eine eigene Liste der Zahlen, damit die Reihenfolge im Quellbereich erhalten bleibt. Der Parser und die Konvertierung unterstützen auch die Eingabe „kgrößte“. Der Rang kann aus einer Zelle stammen. Bruchzahlen als Rang sind ausgeschlossen.

Die Browserprobe öffnet XLSX, speichert als ODS, ändert nach erneutem Öffnen eine Zahl und den Rang und prüft die neu gespeicherte XLSX-Datei. Geprüft werden auch die Formeln LARGE und SMALL mit festen und relativen Bezügen und ihre gespeicherten Werte. Der Einzeltest umfasst zusätzlich Blattverweise und Zirkelbezüge.

### Writer-Labor – Auswahl über einen automatischen Seitenumbruch bearbeiten

Bei Umschalt mit ← oder → und Strg+Umschalt mit ↑ oder ↓ berechnet Writer den Bereich von der ursprünglichen Seite aus. Die aktive Seite folgt dem beweglichen Ende, auch beim Zurücknehmen der Markierung. Auf zwei benachbarten Seiten zeigt das Formular den vollständigen Auswahltext ohne farbige Flächen im Dokument. Die Grenze bleibt bei 500 UTF-16-Codeeinheiten. Bei genau einem Übergang zwischen einfachen Standardabsätzen unterstützt Writer Löschen, Ausschneiden und mehrzeiliges Ersetzen. Vor einer Änderung prüft Writer die Position beider Enden in temporären Kopien. Die Übernahme erfordert den erwarteten Text aller Absätze, den Strukturvergleich, die überprüfte Folgeposition und eine verfügbare Zielseite.

Der [Chromium-Test](../libreoffice-lab/page-cursor.mjs) prüft in ODT und DOCX die Zwischenablage vorwärts per Strg+C und rückwärts per Schaltfläche einschließlich des Absatzwechsels. Er kontrolliert außerdem den Schutz der Zwischenablage bei Strg+X, den Entwurf nach abgewiesenem mehrzeiligen Ersetzen und den Schutz bei zwei Absatzwechseln. Er vergleicht alle Absätze nach Löschen, rückwärts markiertem Ersetzen, Wiederholen und Folgeeingabe sowie die Seite und die ursprünglichen Bytes nach Rücknahme.

### Writer-Labor – Cursor über einen automatischen Seitenumbruch bewegen

Der Worker übermittelt bei einem Tastenschritt auch das Rechteck der direkt benachbarten Seite in Bewegungsrichtung. Liegt die Einfügemarke dort, prüft Writer die Textposition mit einer temporären Kopie und vergleicht Seitenindex und Seitenanzahl der neuen Vorschau. Erst dann wechselt die sichtbare Seite. Die Navigation verändert keine Dokumentdaten. Mehrdeutige Positionen werden abgewiesen.

Der [Chromium-Test](../libreoffice-lab/page-cursor.mjs) erzeugt je eine ODT- und DOCX-Datei mit 130 nummerierten Absätzen und ermittelt die Zeilenzahl der ersten Seite am gerenderten Bild. Er prüft → zur zweiten Seite, ← zurück und Strg+↓ zum Ende des ersten Absatzes auf Seite 2. Anschließend kontrolliert er den eingefügten Text in allen 130 Absätzen und die exakten Ausgangsbytes nach Rücknahme. Manuelle Umbrüche und Auswahlen über mehr als zwei Seiten sind nicht abgedeckt.

### Writer-Labor – Absatzsprünge mit der Tastatur

Bei leerem Eingabefeld springen Strg+↑ und Strg+↓ zunächst zum Anfang oder Ende des aktuellen Absatzes. Am entsprechenden Rand kann die Einfügemarke zum Anfang des vorherigen beziehungsweise Ende des nächsten einfachen Textabsatzes wechseln. Mit Umschalt wird die Auswahl erweitert. Writer prüft die Grenze in der Dokumentstruktur, vergleicht den von LibreOffice ausgewählten Text und kontrolliert die neue Position anhand einer temporären Kopie. Sprünge über Tabellenzellen, Tabulatoren und eingebettete Zeilenumbrüche bleiben gesperrt. Die Grenze von 500 UTF-16-Codeeinheiten schließt den Absatzwechsel ein.

Der Chromium-Test in `libreoffice-lab/mouse-selection.mjs` verwendet DOCX und ODT mit Umlauten. Er prüft beide Richtungen, Ersetzen mit Absatzwechsel und bytegenaues Rückgängigmachen. Eine dauerhafte native Sitzung bleibt offen. Für den geprüften automatischen Seitenwechsel gelten die oben beschriebenen Einschränkungen.

### Projekte – geänderte Zieldatei schützen

Beim erfolgreichen Schreiben oder Öffnen einer verknüpften Projektdatei über die Startwarteschlange speichert die App die SHA-256-Prüfsumme der betreffenden Bytes mit dem Dateizugriff in den lokalen Einstellungen. Sie vergleicht den Dateiinhalt vor dem Schreiben und erneut vor dem Abschließen des Schreibstroms. Auch eine erneute Auswahl derselben verknüpften Datei über „Speichern unter“ prüft den letzten bekannten Stand. Ältere Verknüpfungen ohne Vergleichswert werden beim Start nicht automatisch übernommen.

`node qa/linked-project.mjs` prüft mit echten Dateien im privaten Browser-Dateisystem von Chromium einen gleich langen Textersatz, das Sichern unter neuem Namen, das erneute Öffnen und eine ältere Verknüpfung. Systemauswahl und Startwarteschlange sind simuliert. Ein Einzeltest prüft einen Wechsel während des Schreibens. Der Browser wird um einen exklusiven Schreibstrom gebeten. Die letzte Prüfung und das Abschließen sind getrennte Schritte. Ein Restrisiko durch gleichzeitig schreibende externe Programme bleibt. Die Kontrolle umfasst keine normalen Downloads.

### Projekte – bestehende Datei beim Speichern schützen

Der gemeinsame Speicherdialog prüft die tatsächliche UTF-8-Größe der Projektdatei einschließlich Metadaten vor der Dateiauswahl. Der direkte Schreibzugriff auf eine verknüpfte Datei prüft die Größe ebenfalls vor dem Öffnen des Schreibstroms. Über 85 MiB wird das reguläre Speichern als Projektdatei abgewiesen. Der gesonderte Download einer Notkopie bei vollem Browser-Speicher behält seine Warnung und die ausdrückliche Bestätigung. Beim Schreiben über die Dateischnittstelle muss die Endung zum Modul passen oder `.alpine` sein. Eine passende Endung allein erkennt keine zwischenzeitlich geänderte Datei.

`node qa/project-save.mjs` vergleicht für alle sechs Module eine echte Datei im privaten Dateisystem von Chromium mit den Projektdaten eines Downloads. Die Dateiauswahl wird im Test ersetzt. Bei einem Ziel mit der Endung `.docx` blieb der vorherige Testinhalt erhalten. `node qa/writer-size-boundary.mjs` ergänzt 40.000 Umlaute in einem Writer-Projekt knapp unter der Grenze. Die größere Fassung wurde vor dem erneuten Schreibzugriff und vor der erneuten Dateiauswahl abgewiesen. Größe und Änderungszeit der gespeicherten Datei blieben gleich. Betriebssystemdialoge und physische Datenträger wurden damit nicht geprüft.

### Writer – große Notkopie wieder öffnen

Eine DOCX mit 21.861.706 Byte und sechs Bildern wurde als Projektdatei mit 29.091.939 Byte gespeichert. Die bisherige Grenze für `.awriter` von 25 MiB verhinderte das Öffnen. Alle sechs nativen Dateiendungen teilen sich jetzt die 85-MiB-Grenze des allgemeinen Projektformats. Die Prüfung des Dokumenttyps bleibt erhalten. Reguläre Office-Dateien bleiben auf 25 MiB und PDF auf 60 MiB begrenzt.

`python3 qa/writer-media.py --rescue` erzeugt einen simulierten Speicherfehler nach der Texteingabe und öffnet die Notkopie in einem getrennten Chromium-Profil. Der Vergleich von DOCX und ODT nach dem Öffnen prüft alle Pixel, Bildreihenfolge, Beschriftungen und die abschließende Eingabe. Die Einzeltests prüfen die Größenwerte an der Grenze und ein Byte darüber. `node qa/writer-size-boundary.mjs` öffnete in Chromium eine mit einem ungenutzten JSON-Feld aufgefüllte Datei mit genau 85 MiB. Ein weiteres Byte führte zur Ablehnung. Nach einer Änderung und dem Abbrechen der zu großen Notkopie blieb der Entwurf offen. Eine Prüfung mit 85 MiB tatsächlich gerenderten Inhalten und auf Mobilgeräten steht aus.

### Projekte – Download bei erschöpftem Browser-Speicher

Bei einem QuotaExceededError zeigt die gemeinsame Statusleiste die Ursache an. Ein eigener Download speichert eine unverschlüsselte Projektkopie mit dem Namenszusatz „Notkopie“. Der Download verwendet keinen vorhandenen Dateizugriff und lässt den ungesicherten Status bis zum erfolgreichen lokalen Speichern bestehen. Andere Speicherfehler und Konflikte behalten ihre bisherige Behandlung.

Mit `node qa/writer-quota.mjs` im Repository-Stamm lässt sich die Prüfung gegen den lokalen Build auf Port 4181 wiederholen. Chromium begrenzt den Speicher für eine frische Sitzung auf 256 KiB. Der Test beobachtet den vom Browser gemeldeten Transaktionsabbruch, öffnet den alten Stand in einem zweiten Tab und die heruntergeladene Writer-Kopie in einem getrennten Profil. Danach hebt er das Limit auf, wiederholt das Speichern und prüft das Ergebnis in einem neuen Tab. Der Test bei 390 Pixeln Breite ersetzt keine Geräteprüfung.

### Writer – Abbruch beim Speichern einer bildreichen DOCX

Der Test bricht eine IndexedDB-Transaktion nach erfolgreichem Schreibauftrag und vor der dauerhaften Übernahme ab. Bei einer DOCX mit rund 19 MB Bilddaten bleiben im Haupteditor das gespeicherte Projekt und im Labor die automatisch gesicherten Arbeitsdaten unverändert. Beide warnen vor dem Verlassen der Seite. Erst nach erfolgreicher Wiederholung wird die Warnung aufgehoben. Nach dem Neuladen enthalten beide Exporte die letzte Eingabe, sechs Beschriftungen und sechs pixelgleiche Bilder in gleicher Reihenfolge.

Das Labor verwirft eine portable Sicherung mit einem veränderten letzten Byte. Ein DOCX-Download danach stimmt bytegenau mit dem noch geöffneten Original überein. Die gültige Sicherung stellt die bearbeitete Kopie wieder her. Ein Abbruch der Transaktion simuliert keinen Stromausfall. Bei ungesicherten Änderungen sollte die Seite bis zur erfolgreichen Wiederholung geöffnet bleiben.

### Slides – Übergänge in bestehenden PPTX

Überblenden, Schieben und Wischen lassen sich ändern, entfernen und rückgängig machen. Beim Verschieben bleibt der Effekt bei seiner Folie. Tonaktionen, erweiterte Attribute und unbekannte Effekte sperren die Auswahl. Die XML-Prüfung vergleicht Klicksteuerung, Zeit und Geschwindigkeit mit der Vorlage und kontrolliert die Reihenfolge vor dem Animationsblock.

Impress importierte die Effekte. Bei der ODP-Konvertierung wurden sowohl aus der Vorlage als auch aus der bearbeiteten Kopie 4 statt 4,5 Sekunden und die Geschwindigkeit „schnell“ statt „mittel“. In der PPTX bleiben 4500 Millisekunden und die mittlere Geschwindigkeit erhalten. Die Wiedergabe in PowerPoint und Übergänge in der Browserpräsentation bleiben offen.

### Calc – Uhrzeiten berechnen und auslesen

ZEIT, STUNDE, MINUTE und SEKUNDE arbeiten mit numerischen Tagesbruchteilen ohne lokale Zeitzone. ZEIT verwendet ganze Argumente zwischen 0 und 32767. Stunden über 23 sowie Minuten und Sekunden über 59 werden weitergezählt. Nach Mitternacht beginnt die Uhr wieder bei null. Sekundenbruchteile und lokalisierte Zeittexte bleiben ausgenommen.

Die [Rechentests](references.test.mjs) prüfen alle 86.400 Sekunden des Tages als Uhrzeit sowie mit zwei Datumswerten. Die [Browserprobe](qa.mjs) öffnet eine XLSX-Datei, speichert ODS, ändert nach erneutem Öffnen eine Stunde und liest die exportierte XLSX-Kopie zurück. Die [Dateiprüfung](formats.py) vergleicht neun Formeln mit ihren Ergebnissen und Datentypen einschließlich eines Zeitstempels am 29. Februar 2024.

### Writer – Zeilen und Spalten verschieben

Unter **Einfügen → Tabellenwerkzeuge** tauscht der Haupteditor die aktuelle Zeile oder Spalte mit ihrem Nachbarn. Der Verlauf behält die tatsächlichen Zellen. Dadurch bleibt eine nach dem Verschieben vorgenommene Texteingabe auch beim Zurücknehmen und Wiederholen des Tauschs erhalten. Die Aktion setzt eine regelmäßige Tabelle ohne verbundene Zellen voraus. Zeilen dürfen nicht zwischen verschiedenen Kopf-, Haupt- oder Fußabschnitten verschoben werden.

Die [Browserprobe](qa.mjs) prüft vier Richtungen, Cursorposition, Tabellenrand, verbundene Zellen, Abschnittsgrenzen, Texteingabe, Rücknahme, Wiederholung und Neuladen. Die [Dateiprüfung](formats.py) vergleicht Inhalte, Spaltenbreiten von 5,08 und 10,16 cm und Bildanzahl in DOCX und ODT sowie Fettdruck in DOCX.

### Writer – Start bei langsamer Dateiübertragung

Die erste Initialisierung konnte nach 45 Sekunden trotz laufender Übertragung abbrechen. Die Frist für Stillstand beginnt jetzt bei nachweislich steigender Bytezahl des aktiven Startauftrags erneut. Eine zusätzliche Obergrenze von 140 Sekunden beendet auch eine fortwährend langsame Initialisierung. Die [Zeitprüfungen](../libreoffice-lab/safety.test.mjs) simulieren Fortschritt, veraltete Meldungen, die absolute Obergrenze, eine Bearbeitung und manuellen Abbruch. Das Zeitlimit für Bearbeitungen bleibt bei 40 Sekunden.

Die [Kaltstartprobe](../libreoffice-lab/cold-start.mjs) vergleicht den vom Worker gemeldeten Empfang von `soffice.data` mit der Dateigröße. Sie protokolliert auch abgebrochene Browseranfragen. Chromium meldete lokal bei gedrosseltem Transfer `ERR_ABORTED` trotz vollständiger 99.735.918 Bytes im Worker. Für einen erfolgreichen Kaltstart müssen die Datenmenge stimmen und die Testseite ohne automatischen Neustart gerendert werden. Der frühere Einzelbefund bei der Notenprobe lässt sich ohne damalige Bytezählung nicht abschließend zuordnen.

### Writer – nativer DOCX-Titel mit Fuß- und Endnoten

Beim Ersetzen des Titels wählte die Engine in der Probe Zeichen aus der zweiten Fußnote aus. Der Textvergleich verhinderte das Speichern. Der native Editor springt für die Suche und die Formatierung zweimal zum Dokumentanfang und prüft die Auswahl weiterhin exakt.

Beim Öffnen löst Writer die DOCX-Verweise auf die zugehörigen Notentexte auf. Vor der Übernahme einer nativen Änderung vergleicht er Notenart und Absatztexte in der Reihenfolge der Verweise. Geänderte interne Nummern sind erlaubt. Die [Browserprobe](../libreoffice-lab/qa.mjs) ersetzt den Titel, öffnet danach eine Datei mit doppelter Fußnoten-ID und prüft, dass die vorherige Kopie unverändert bleibt. Die [Dateiprüfung](../libreoffice-lab/verify.py) kontrolliert den Titel, zwei Fußnoten und eine Endnote in DOCX und PDF. Die exakten Zeichenpositionen der Verweise, Notenformatierung und eingebettete Objekte sind damit nicht abgesichert. Das Bearbeiten der Noten selbst bleibt offen.

### Slides – PPTX-Objekte aneinander ausrichten

Ein bewegliches Objekt lässt sich an der Kante oder Mitte eines zweiten beweglichen Objekts ausrichten. Als Bezug dient dessen aktueller Rahmen. Ragt das Ergebnis über den Folienrand, bleibt die Schaltfläche gesperrt. Die [Browserprobe](qa.mjs) richtet ein Textfeld am Bild und ein Bild am Textfeld aus. Sie prüft Randüberschreitung, Auswahlwechsel, Rücknahme, Wiederholung und erneutes Öffnen.

Die [Dateiprüfung](formats.py) vergleicht das Folien-XML einschließlich Schriftformatierung, Größen und Reihenfolge sowie alle anderen Paketbestandteile. Nur die beiden Koordinaten des Textfeldes dürfen sich ändern. Nach vollständiger Rücknahme müssen alle entpackten Teile bytegleich sein. Gedrehte und gruppierte Objekte sowie das Verteilen mehrerer Objekte bleiben offen.

### Calc – gespeicherte Excel-Ergebnisse und gemeinsame Formeln

Bei einer Matrixformel blieb B2 nach der Änderung von A2 von 3 auf 9 auf dem gespeicherten Wert 6 stehen. Eine gemeinsame Formel ohne Ausgangsformel wurde zum Festwert. SUMME ignorierte einen importierten Fehlerwert als Text. Der XLSX-Import stoppt jetzt vor dem Anlegen des Projekts bei Matrixformeln, Excel-Datentabellen, nicht auflösbaren gemeinsamen Formeln und Fehlerwerten ohne Formel. Diese Fälle bleiben funktionale Einschränkungen.

Die [Browserprobe](qa.mjs) prüft zusätzlich eine gültige gemeinsame Formel, den Text „#DIV/0!“ und eine Formel mit veraltetem Fehlerergebnis. Beide Exportvarianten zeigen nach Bearbeitung und erneutem Öffnen 18 statt 6 in B2 sowie 5 in D1. Die [Dateiprüfung](formats.py) liest beide Kopien mit openpyxl und prüft Formeltexte, Zelltyp und gespeicherte Ergebnisse.

### Writer – native Textpositionen bei DOCX-Tabstopps

Die Positionsberechnung zählte früher auch Tabstopps aus den Absatzeinstellungen als Text. In der Probe verweigerte Writer die Titeländerung und markierte vom Suchwort „Ziel“ nur „el“. Die Auswahlprüfung verhinderte das Speichern. Der native Editor zählt jetzt nur einen Tabulator im Textlauf. Die [Browserprobe](../libreoffice-lab/qa.mjs) ersetzt den Titel und ein Wort nach einem echten Tabulator. Die [XML-Prüfung](../libreoffice-lab/verify.py) kontrolliert den Text, den eingegebenen Tabulator und beide Tabstopps bei 1440 und 2880 Twips. Diese Probe deckt keine neuen Tabstopps über das Lineal ab.

### Writer – ausgeblendete ODT-Absätze

Vor der Korrektur erschien in der Browserkopie hinter „Talblick“ der ausgeblendete Absatz „InternAbsatzInternDanach“. Desktop-LibreOffice zeigte nur „Talblick“. Der Haupteditor berücksichtigt jetzt den gespeicherten Zustand von `text:hidden-paragraph` im nächsten umgebenden Absatz oder in der Überschrift. Die Position des Felds innerhalb des Absatzes spielt dabei keine Rolle. Writer wertet den Bedingungsausdruck nicht neu aus.

Die Browserprobe prüft die Rückfrage mit einem einzelnen verschachtelten Feld sowie eine Datei mit ausgeblendeten Zeichen, einem sichtbaren und einem ausgeblendeten Absatz. Für diese Datei folgen Abbruch, Übernahme, Bearbeitung, Neuladen und die Prüfung von DOCX, ODT und PDF.

### Slides – benachbarte Objekte in PPTX-Dateien anordnen

Der PPTX-Dialog kann zwei direkt benachbarte bewegliche Objekte auf derselben Folie tauschen. Dabei bleibt das gewählte Objekt aktiv. Die [Browserprobe](qa.mjs) prüft Textfelder, Bilder und Formen sowie das Entfernen und Wiederherstellen eines neu eingefügten Textfeldes auf einer mittleren Ebene. Die [Dateiprüfung](formats.py) vergleicht Objekt-IDs, XML der ursprünglichen Objekte und die übrigen Paketbestandteile. Nach vollständiger Rücknahme muss auch das Folien-XML bytegleich sein.

Platzhalter, Gruppen und andere ausgelassene Objekte begrenzen den Tausch. Folien mit Zeitsteuerung oder doppelten Objekt-IDs sind für Ebenenänderungen gesperrt. Die schematische Ansicht zeigt nur bewegliche Objekte.

### Slides – Reihenfolge überlappender Textfelder

Im nativen Dialog **Textfelder** bestimmt die **Textfeldebene**, welches Feld vorne liegt. Die Vorschau markiert das gewählte Feld auch bei Überdeckung. Die Reihenfolge wird im vorhandenen Feldverzeichnis der Folie gespeichert. Ältere Projekte behalten ihre bisherige Anordnung. Abbrechen verwirft die Vorschau. Rücknahme und Wiederholung behandeln eine Änderung von Text und Ebene gemeinsam.

[Die Browserprobe](qa.mjs) legt das zweite Feld hinter das erste und holt es mit verändertem Text nach vorne. Nach Neuladen und beim Präsentieren muss dieselbe Reihenfolge gelten. Die [Dateiprüfung](formats.py) liest die Anordnung der editierbaren PPTX-Objekte und prüft die Farbe der Überlappung im PDF. Die Ebenenauswahl gilt nur für native Textfelder untereinander. Überdecken entfernt keine Inhalte.

### Calc – Kalenderfunktionen in XLSX und ODS

DATUM, JAHR, MONAT und TAG verwenden numerische Argumente und UTC-Kalendertage. Die [Browserprobe](qa.mjs) öffnet eine Arbeitsmappe mit dem letzten Februartag 2024 und wechselt über ODS auf 2023. Nach dem XLSX-Rückimport müssen das formatierte Datum, die Bestandteile und die Tagesdifferenz zum 1. Januar übereinstimmen. [Die unabhängige Prüfung](formats.py) liest Formeln, Datentyp und gespeicherte Ergebnisse. Eingaben vor März 1900, zweistellige Jahreszahlen, Datumstexte und das Excel-Datumssystem 1904 werden von diesen Funktionen nicht unterstützt.

### Slides – Ausrichtung und Unterstreichung für native Textfelder

Jedes Feld hat eine eigene Ausrichtung und optional eine einfache Unterstreichung. Fehlen diese Angaben, bleibt der Text zentriert und ohne Linie. Die Vorschau, die Folie, der Präsentationsmodus und HTML verwenden dieselbe SVG-Darstellung. Die PDF-Ausgabe verwendet die gemessene Schriftbreite. PPTX speichert Ausrichtung, Rand und Unterstreichung als bearbeitbare Eigenschaften.

Die Browserprobe prüft zwei unterschiedlich formatierte Felder, Rücknahme, Wiederholung, Duplizieren, Verschieben und Neuladen. Die Dateiprüfung liest die PPTX-Eigenschaften und misst die Textposition und Linie im gerenderten PDF. Die Impress-Probe prüft nach Umwandlung in ODP Absatz- und Zeichenformatierung. Der native Editor formatiert jeweils das gesamte einzeilige Feld. Unterschiedliche Schriftmetriken können das Erscheinungsbild verändern.

### Calc – lange Formelketten über mehrere Blätter

Zuvor brach eine Folge ab A101 mit `#LIMIT!` ab. Dasselbe geschah bei einem Kreis über 200 Zellen. Calc verfolgt nun angeforderte Bezüge in Abschnitten von 32 Formeln. Die Zelladressen der unterbrochenen Schritte bleiben bei der Kreisprüfung aktiv. Die Berechnung verwendet das Ergebnis oder den Fehler der angeforderten Zelle beim Fortsetzen erneut. WENN überspringt unbenutzte Zweige. WENNFEHLER kann Rechenfehler abfangen, während Zirkelbezüge und Grenzen sichtbar bleiben.

Die Browserprobe verbindet zwei Blätter über 201 Formeln. Sie erzeugt einen Zirkelbezug, nimmt ihn zurück, wiederholt und korrigiert ihn und prüft Änderungen nach dem Öffnen von XLSX und ODS. `formats.py` liest sämtliche 201 Formeln und gespeicherten Werte in beiden Dateien. Der Rechentest deckt auch die Grenze von 512 gleichzeitig verfolgten Formeln ab. Pro Ergebnis sind höchstens 512 zusätzliche Abschnitte erlaubt. Stark verzweigte Abhängigkeiten können diese Grenze erreichen, bevor die maximale Tiefe erreicht ist.

### Calc – wiederholte Bereiche beim Aktualisieren des Rasters

Für eine einzelne synchrone Aktualisierung merkt sich Calc bis zu 256 Bereiche mit zusammen höchstens 40.000 Zellwerten. Nur direkt in einer Formel gelesene Bereiche ohne weitere Formeln kommen dafür infrage. Die nächste Eingabe, der Wechsel des Blatts und die Rücknahme einer Änderung beginnen mit einem leeren Speicher. Export und Druck berechnen weiter unabhängig davon. Die Wartezeit von 250 ms während der Eingabe bleibt bestehen. Beim Verlassen einer geänderten Zelle rechnet Calc sofort.

Die Tests prüfen gleiche Adressen auf verschiedenen Blättern, die Breite zweidimensionaler Bereiche, als Text erfasste Formeln, Zirkelbezüge und die Trennung zwischen Aktualisierungen. Mit `CALC_TIMINGS=1 node qa/calc-averages.mjs` im Repository-Stamm lässt sich die Aktualisierung nach Fokusverlust in Chromium messen. Ein lokaler Testserver auf Port 4181 und openpyxl werden benötigt.

### Calc – bedingte Mittelwerte

MITTELWERTWENN und MITTELWERTWENNS verwenden dieselben Kriterien und Bereichsgrenzen wie die bedingten Summen. Der Divisor zählt nur passende Zahlen. Der Rechentest umfasst Null, negative Zahlen, Leerzellen, als Text erfasste Zahlen, fehlende Treffer, einzelne Zellbezüge, falsche Bereichsformen und WENNFEHLER.

Die Browserprobe dupliziert ein Blatt mit beiden Formeln, ändert eine Zahl und benennt die Kopie um. Nach dem Wechsel über XLSX und ODS prüft sie die Originalwerte und die Neuberechnung der Kopie. `formats.py` liest die Formeln und Ergebnisse separat. Die Desktop-Probe in `qa/office-sheet-copy.py` entfernt vor der Neuberechnung gespeicherte Ergebnisse in temporären Kopien.

### Writer – Zeilen, Spalten und Zellwechsel im Haupteditor

`word-table.mjs` prüft die Auswahl und setzt den Cursor nach einer Änderung in die neue oder benachbarte Zelle. Das Löschen erfordert eine Bestätigung. Bei einer Auswahl über mehrere Zellen und bei verbundenen Zellen bleibt die Tabelle unverändert. Tab und Umschalt+Tab wechseln innerhalb derselben Tabelle. An den äußeren Grenzen übernimmt der Browser.

Die [Browserprobe](qa.mjs) erweitert eine importierte Tabelle auf drei Zeilen und drei Spalten, prüft Abbruch und Bestätigung, lädt das Projekt neu und öffnet DOCX und ODT erneut. Eine zusätzliche Probe trennt verschachtelte Tabellen und sperrt Änderungen bei verbundenen Zellen. [Die Dateiprüfung](formats.py) vergleicht neun Zellinhalte, das Bild und die Breiten. In der Testdatei bleiben insgesamt 15,24 cm erhalten, auch bei DOCX über ODT. Automatische oder gemischte Breiten sind nicht zugesichert.

Für jede Tabelle merkt sich Writer bis zu 20 Änderungen an Zeilen und Spalten. Die Rücknahme verwendet die ursprünglichen Zellen. Vor jedem Schritt prüft Writer Reihenfolge, Zugehörigkeit, Breite und verbundene Zellen. Der Verlauf endet beim Neuladen. Nach einer Texteingabe greifen die normalen Textbefehle. Die Tabellenwerkzeuge bleiben für eine gezielte Rücknahme verfügbar.

Wenn der Browser nach der Texteingabe in einer Zelle den Rücknahmebefehl ohne Wirkung lässt, hält Writer eine zusammenhängende Eingabe zur Rücknahme und Wiederholung bereit. Das gilt für einfache Zellen mit höchstens 8.192 UTF-16-Einheiten und begrenztem Markup, ohne eingebettete Bilder und Untertabellen. Writer vergleicht vor der Änderung die Zelle mit ihrem letzten Zustand. Diese Ergänzung umfasst weder Zwischenablageoperationen noch laufende Eingabekompositionen oder einen vollständigen Textverlauf.

Die Browserprobe entfernt eine Spalte, ändert den Nachbartext und stellt die Spalte samt Inhalt wieder her. Sie prüft auch den Abbruch einer Wiederholung, die Rückkehr zur Texteingabe, das Menüband, die Grenze von 20 Schritten und den Schutz nach einem Zeilentausch. Die unabhängige Prüfung liest nach dem Neuladen neun Zellpositionen einschließlich leerer Zellen und das Bild aus DOCX und ODT.

### Office-Import – Dateityp und Hauptdokument prüfen

Die [gemeinsame Archivprüfung](../libreoffice-lab/archive.mjs) kontrolliert bei DOCX, DOTX, XLSX und PPTX die Hauptverknüpfung im Paket, eindeutige Beziehungskennungen auf dieser Ebene, den zugehörigen Inhaltstyp und das XML-Hauptelement. Bei ODT und ODS müssen MIME-Typ, Dokumentkörper und die Angaben im vorhandenen Manifest übereinstimmen. Ein fehlendes Manifest ist für ältere Datenkopien weiterhin zulässig. Die Prüfung deckt die unterstützten Standardpfade ab. Sie ersetzt weder eine vollständige Formatvalidierung noch die Abnahme fremder Dateien.

`formats.py` erzeugt sieben Fälle mit widersprüchlichen Angaben und eine gültig deklarierte DOTX-Vorlage. `qa.mjs` prüft die Ablehnung vor dem Anlegen eines Projekts und die Textübernahme aus der Vorlage. Die [Probe im Writer-Labor](../libreoffice-lab/qa.mjs) öffnet eine mehrseitige ODT-Datei und versucht anschließend, eine Datei mit abweichender Manifestangabe zu laden. Der ursprüngliche Name und die heruntergeladene Arbeitskopie bleiben unverändert.

### Slides – Hintergründe in importierten Präsentationen

Der PPTX-Dialog bietet für einfache RGB-Füllungen und Folien ohne eigene Farbe dieselbe Palette wie das native Projekt. Eine abweichende Originalfarbe bleibt auswählbar. Der Wechsel zur Layoutvorgabe entfernt die lokale Füllung. Textfarben ändern sich nicht. Bei einer geerbten Farbe zeigt die Positionsansicht ein neutrales Raster. Die Darstellung des Masters muss im Zielprogramm geprüft werden.

Die Browserprobe in `qa.mjs` kombiniert Hintergrund, Rücknahme, Wiederholung, Textänderung, Reihenfolge und erneutes Öffnen. `formats.py` vergleicht Objektpositionen und alle Paketbestandteile. Nach Rücknahme stimmen sämtliche Einträge mit der Vorlage überein. Bei einem Farbwechsel bleibt die zweite Folie mit Verlauf bytegleich. Die [Impress-Probe](../qa/office-slide-background.py) prüft in vier PDF-Ausgaben je zwei Randpunkte beider Folien. Die weiße Layoutfarbe gilt für die Testvorlage.

### Writer – Cursor vor abschließenden ODT-Tabellen

Die erste Pfeiltaste nach dem Anklicken eines Absatzes konnte scheitern, weil LibreOffice bereits beim Speichern der temporären Positionsprobe einen Absatz hinter der letzten Tabelle anlegte. [Der Absatzvergleich](../libreoffice-lab/safety.mjs) berücksichtigt genau einen neuen, vollständig leeren Absatz direkt nach der abschließenden ODT-Tabelle. Die Folgeprüfung der Cursorposition verwendet die vollständige gespeicherte Datei. Die Prüfungen von Text, Tabellenstruktur und Objektsignatur bleiben aktiv.

Die [Chromium-Probe](../libreoffice-lab/mouse-selection.mjs) prüft im letzten Textabsatz vor einer Tabelle die erste Pfeiltaste, eine rückwärts markierte Auswahl mit mehrzeiligem Ersatz, die bytegenaue Rücknahme, Kursivschrift und ein doppeltes Zeichen mit Rücktaste. Eine unabhängige XML-Prüfung liest den Absatztext einschließlich beider Tabellenzellen aus dem exportierten ODT. Komplexe Tabellen und Auswahlen über Zellgrenzen bleiben außerhalb dieser Probe.

### Writer – Einfügetext, Wortänderung und Auswahlersatz nach Browserabsturz wieder laden

Das Writer-Labor prüft den gesicherten Entwurf und das Office-Paket. Eine Übernahme setzt eine bytegleiche Datei im selben Format voraus. Für Einfügetext die ursprüngliche Stelle ohne Auswahl wählen. Für einen einzeiligen Wortersatz das ursprüngliche, eindeutig erkannte Wort auf derselben Seite doppelt anklicken. Für eine Auswahl speichert Writer die beiden Grenzen im Dokumenttext zusammen mit der Seite oder dem Seitenpaar und dem ausgewählten Text in der prüfsummengeschützten Notiz. Die neu markierte Passage muss damit übereinstimmen. Ältere Auswahlentwürfe ohne Positionsangabe bleiben über die ZIP-Sicherung lesbar. Auch vorübergehende eigene Änderungen sperren das Eingabefeld für das Laden. Writer kontrolliert die Stelle vor und nach dem Datenbankzugriff. Erst nach Bestätigung erscheint der Text im Eingabefeld. Die eigentliche Dokumentänderung benötigt eine weitere Aktion. Der Sicherungsplatz wird weder gelöscht noch für automatisches Überschreiben freigegeben.

[Die Chromium-Probe](../libreoffice-lab/draft-recovery.mjs) beendet das Testprofil abrupt und prüft nach dem Neustart den ZIP-Download vor dem Engine-Start, Abbruch, die Übernahme in die ursprüngliche ODT-Datei und das Ergebnis im exportierten XML. Der Worttest prüft außerdem eine falsche Einfügestelle und konkurrierende Eingaben. Beim Wortersatz in ODT erlaubt die Prüfung genau einen zusätzlichen leeren Absatz direkt hinter einer abschließenden Tabelle. Text, Tabellenstruktur und Objektsignatur werden weiterhin verglichen. Die geänderte Arbeitskopie wird für eine erneute Übernahme abgelehnt. Die Sicherung bleibt freiwillig. Die Probe mit „ABA“ lehnt das zweite „A“ ab und ersetzt das erste erst nach Bestätigung durch „Grüße“. Die ursprüngliche Cursorposition, Markierungen und laufende Zeichenumwandlungen werden nicht automatisch wiederhergestellt.

### Calc – Bereiche zwischen Blättern verschieben

Calc prüft die komplette Arbeitsmappe vor der Bestätigung. Formeln im verschobenen Bereich behalten Verbindungen zum Quellblatt. Direkte Verweise auf die verschobenen Zellen folgen zum Ziel, auch mit festen Spalten oder Zeilen. Unklare Bereiche, dynamische Adressen, belegte oder bereits referenzierte Ziele verhindern die Änderung. Grenzen bleiben A1 bis Z200 und direkte unterstützte Bezüge innerhalb einer Arbeitsmappe.

Die Browserprobe in `qa.mjs` verschiebt Mengen A1:D1 nach Büro B3:E3, prüft Abbruch, Rücknahme, Wiederholung, Neuberechnung und erneutes Öffnen von XLSX und ODS. Nach Strg+V konnte das alte Eingabefeld beim Neuaufbau des Rasters seinen Inhalt nach A1 schreiben. Das Feld verliert jetzt vor dem Bestätigungsdialog den Fokus. Der Test kontrolliert zusätzlich den vorhandenen Text in A1 und die Rücknahme in genau einem Schritt.

`references.test.mjs` prüft auch zitierte Blattnamen, Bereichsgrenzen und die unveränderte Mappe bei Fehlern. `formats.py` liest die Exporte unabhängig aus. `../qa/office-sheet-copy.py` entfernt gespeicherte Ergebnisse vor der Neuberechnung in LibreOffice Calc. Beide Formate ergaben auf Mengen B2 den Wert 34 und auf Büro D3, E3 und B1 die Werte 8, 17 und 51.

### Writer – Abbruch einer blockierten Engine-Anfrage

Bei einem unbekannten Antworttyp mit gültiger Kennung entfernte der Konverter die Anfrage aus seiner Liste, ohne sie abzuschließen. Selbst nach Beenden des Workers blieb die Bedienung gesperrt. Die Überwachung hält jetzt eigene Verweise auf alle wartenden Anfragen und beendet bei einem Fehler auch diese Wartevorgänge. Eine verspätete Antwort des alten Workers darf kein Dokument verändern.

Nach drei Sekunden Wartezeit bietet Writer den Abbruch mit Rückfrage an. Er beendet den Worker und verlangt einen manuellen Neustart. Die letzte geprüfte Arbeitskopie bleibt erhalten. Der automatische Neustart nach einem Zeitlimit beim Initialisieren oder bei der Vorschau bleibt davon getrennt. Bearbeitungsbefehle müssen bewusst erneut bestätigt werden.

Die [Browserprobe](../libreoffice-lab/worker-stop.mjs) unterbricht einen Start und ersetzt eine echte Antwort der Engine durch einen unbekannten Antworttyp. Sie prüft beide Entscheidungen der Rückfrage, die Zeitgrenze, während der Wartezeit ergänzten Text, die ODT-Kopie und das Ergebnis eines erneuten Versuchs. Die [Einzeltests](../libreoffice-lab/safety.test.mjs) prüfen auch überlappende Anfragen und ungültig gewordene Abbruchaktionen.

### Slides – erste Sprechernotizen in importierten PPTX-Dateien

Bei Präsentationen ohne Notizenteile legt Slides auf Wunsch eine einfache Vorlage mit Folienbild und Textplatzhalter an. Sie nutzt das verknüpfte Design und die vorgegebene Seitengröße. Erst eine nicht leere Notiz erzeugt beim Download die benötigten Paketbestandteile. Vorhandene Vorlagen werden weiterverwendet, sofern sie eindeutig und geeignet sind. Das Anpassen der Vorlage bleibt offen.

Die [Browserprobe](qa.mjs) verschiebt zwei Folien, speichert zwei Notizen, stellt die Reihenfolge wieder her und lädt weitere Kopien mit einer und keiner Notiz herunter. Die [Dateiprüfung](formats.py) vergleicht Zuordnung, Notizenzahl, erneute Bearbeitung und die unveränderten Bestandteile einschließlich der Bilder. Nach vollständigem Zurücksetzen stimmen alle einzelnen Paketdateien mit dem Original überein. Die [Impress-Probe](impress_check.py) prüft die Notizen in ODP und schließt ihre Sichtbarkeit im exportierten Präsentations-PDF aus. Die bearbeitbare PPTX enthält den Notiztext. Eine Prüfung in Microsoft PowerPoint steht aus.

### Calc – eindeutige XLSX-Zuordnung

Bei zwei Einträgen für A1 las der bisherige Import den letzten Wert 99 und verlor den ersten Wert 3. Zeigten zwei Blattverweise auf dieselbe XML-Datei, stand in beiden Blättern 3, obwohl die zweite Blattdatei „Graz“ enthielt. Calc prüft jetzt die Blattverweise und gleicht die XML-Zellen vor dem Öffnen des Projekts mit der eingelesenen Datenkopie ab. Die Layoutkopie verwendet dieselbe Prüfung der Blattverweise.

Sechs [synthetische Arbeitsmappen](formats.py) prüfen doppelte Zelladressen, doppelte Werte, doppelte Blattnummern, doppelte Verknüpfungskennungen, identische Zielpfade und einen falschen Verknüpfungstyp. Die [Browserprüfung](qa.mjs) erwartet jeweils einen sichtbaren Hinweis und einen unveränderten leeren Projektspeicher. Explizite Zelladressen und der übliche Arbeitsblattordner werden vorausgesetzt. Die Prüfung deckt keine vollständige Excel-Kompatibilität ab.

### Writer-Labor – Schutz offener Entwürfe

Beim fortlaufenden Schreiben und beim Ersetzen eines Wortes verwerfen Escape und „Abbrechen“ einen geänderten Entwurf nur nach Bestätigung. Nach Ablehnung bleiben der Text, seine Auswahlrichtung und die Zielposition erhalten. Ein geleertes Ersatzwort gilt ebenfalls als Änderung. Ein unverändertes Wort und ein leeres Einfügefeld schließen ohne Rückfrage. Während der Worker eine Eingabe prüft, bleibt die bisherige Funktion von Escape zum Abbrechen vorgemerkter Schritte erhalten.

Die Tests verwenden eine ODT-Datei mit mehrzeiligem Entwurf und eine DOCX-Datei mit Wortersatz. Sie prüfen auch einen Ausfall der Engine vor dem Herunterladen der Notfallsicherung. Mit Strg+S lässt sich der offene Text separat als ZIP sichern.

Optional speichert Writer den letzten offenen Entwurf nach einer Schreibpause im Browser. Die [Chromium-Probe](../libreoffice-lab/draft-recovery.mjs) prüft den Neustart nach einem Prozessabsturz mit demselben temporären Profil. Vor dem Engine-Start sind Text und Arbeitskopie getrennt als ZIP abrufbar. Die Übernahme erfolgt manuell. Ein noch laufender Schreibvorgang, vorläufige Zeichen einer Eingabemethode und gelöschte Browserdaten bleiben Risiken. Auch bereits verworfene Entwürfe können in dieser freiwilligen Sicherung verbleiben. Hinweise zum Löschen stehen in der [Writer-Anleitung](../libreoffice-lab/README.md).

### AlpineSlides – freie Bildposition

Die Option „Bild frei positionieren“ im Dialog „Folienbild“ aktiviert Koordinaten und direkte Bewegung auf der Folie. Die Bildgröße bleibt proportional. Bei einem Wechsel des Bildes oder der Größe muss der neue Bildrahmen vollständig auf die Folie passen. Die bisherige Kopie bleibt bei einem Fehler erhalten. Während der Bildverarbeitung sind die Eingaben gegen parallele Änderungen gesperrt.

Die Browserprobe platziert ein Panorama, verwirft eine Bewegung, prüft die Rücknahme, lehnt ein zu hohes Ersatzbild ab und vergleicht Präsentation und HTML nach dem Neuladen. Die unabhängige Prüfung vergleicht Bilddaten und Alternativtext in PPTX sowie die tatsächliche Farbfläche im PDF. Die Rückkehrprobe kontrolliert beide Bildkoordinaten. AlpineNotes behält sein eigenes Layout ohne freie Koordinaten. Auf kleinen Bildschirmen können sich Text und frei angeordnete Bilder überdecken.

### AlpineSlides – freie Position einer Folienform

Rechteck, Ellipse und Dreieck können ihre linke obere Ecke als ganzzahlige Punktkoordinaten speichern. Bestehende Formen ohne Koordinaten behalten die Aufteilung links oder rechts. Beide Koordinaten müssen zusammen vorliegen und die ganze Form muss auf 960 × 540 Punkte passen. Eine größere Form benötigt gegebenenfalls angepasste Koordinaten. Die Folie unterstützt weiterhin eine Form, ein Bild oder eine Tabelle sowie bis zu zwölf Textfelder.

Die Browserprobe prüft eine ungültige Position, Ziehen mit Abbruch, Rücknahme, Wiederholung, Tastatur, Umschalten des Layouts und Präsentation nach Neuladen. Die Dateiprüfung vergleicht das verschobene Dreieck in PPTX und PDF. Die Rückkehrprobe enthält eine Folie mit frei platzierter Form und Textfeld. 0.2.13 zeigt die neuen Elemente nicht an. Überlagerungen von Form und Text können je nach Ausgabe unterschiedlich aussehen.

### AlpineSlides – Textfelder direkt auf der Folie bewegen

Native Textfelder lassen sich mit der Maus oder einem Finger direkt verschieben. Der Editor rechnet die Bildschirmposition in Folienpunkte um und hält das ganze Feld innerhalb der 960 × 540 Punkte. Das Loslassen speichert eine Bewegung als einen Schritt. Escape, abgebrochene Zeigerereignisse und Fokusverlust des Fensters verwerfen die Vorschau. Die Pfeiltasten bewegen das fokussierte Feld um einen Punkt, mit Umschalt um zehn. Für überdeckte Felder bleiben die Auswahlliste und die Koordinateneingabe erhalten.

Die Präsentation und der HTML-Export enthalten keine Bedienelemente für die Bewegung. Die Dateiprüfung vergleicht die Position nach Rücknahme, Wiederholung, Tastatureingabe und Neuladen mit PPTX und PDF. Der Desktop-Test vergleicht zusätzlich die Geometrie in Impress nach ODP-Konvertierung. Die Touch-Prüfung in Chromium ersetzt keinen Test auf einem Mobilgerät.

### AlpineCalc – mehrere Kriterien und Form der Zellbereiche

SUMMEWENNS und ZÄHLENWENNS prüfen mehrere Bedingungen an derselben Position. SUMMEWENN prüft jetzt auch die Form der beteiligten Bereiche. Eine Zeile und eine Spalte mit gleicher Zellzahl werden nicht mehr stillschweigend paarweise verrechnet. Die Eingabe und das ODS- und XLSX-Dateiformat verwenden dieselben Rechenregeln. Andere Programme können ungleich große Bereiche automatisch erweitern. Diese Variante unterstützt AlpineCalc nicht.

Die Browserprobe dupliziert ein Blatt mit einem ausdrücklich benannten Summenbereich, ändert die erste Zahl und benennt die Kopie um. Nach dem XLSX-Import wird die Zahl erneut geändert und die Arbeitsmappe in ODS übertragen. Der unabhängige Test prüft Funktionsnamen, Blattbezüge und gespeicherte Ergebnisse. Für einen Desktop-Vergleich entfernt `python3 qa/office-sheet-copy.py` in temporären Kopien die gespeicherten Ergebnisse vor der Neuberechnung.

### Writer-Labor – laufende Zeicheneingabe und Bildschirmtastatur

Während einer laufenden Umwandlung übernimmt Writer keine provisorische Schreibweise über das Formular. Die Tastenkürzel des Editors warten bis zum Ende der Umwandlung, auch wenn ein einzelnes Tastaturereignis das Kennzeichen für die laufende Eingabe nicht trägt. Damit kann die Eingabemethode Escape selbst behandeln.

Bei leerem, fokussiertem Eingabefeld kann Writer Löschungen über abbrechbare `beforeinput`-Ereignisse ohne vorherigen Tastendruck verarbeiten. Dabei gelten die bisherigen Prüfungen von Cursorposition, Text und Dokumentstruktur. Während LibreOffice arbeitet, werden weitere Löschungen nicht vorgemerkt. Im Entwurf bleibt das Löschen dem Browser überlassen.

`libreoffice-lab/virtual-keyboard.mjs` kombiniert eine Chromium-Zeichenumwandlung mit simulierten Tasten- und Löschereignissen. Der Test kontrolliert ODT-Inhalt und Rücknahme in beiden Richtungen. Mobilgeräte, deren Tastatur bei leerem Feld kein solches Ereignis sendet, bleiben offen.

### AlpinePDF – Seitenauswahl im Verlauf

Bei einer Änderung speichert AlpinePDF die bisherige Seitennummer zusammen mit dem PDF im lokalen Arbeitsspeicher. Rückgängig und Wiederholen stellen die Position wieder her. Die Grenze bleibt bei fünf Rücknahmeschritten und 120 MiB im Rücknahmestapel. Der Verlauf endet beim Schließen des Dokuments.

Die Browserprobe verschiebt die erste von zwei Slides-Seiten, prüft die aktive Miniatur nach Rücknahme und Wiederholung und dreht die Seite nach rechts. Sie öffnet die gespeicherte PDF erneut, dreht die Seite zurück und extrahiert sie. Poppler prüft unabhängig Text, Reihenfolge und Rasterbilder. Die Probe belegt weder beliebige PDF-Strukturen noch die Sicherheit von Signaturen oder Schwärzungen.

### Draw – Objekte direkt verschieben

Das Werkzeug „Verschieben“ wählt ein Objekt auf der Zeichenfläche aus. Die Bewegung bleibt bis zum Loslassen eine Vorschau. Escape und ein abgebrochenes Zeigerereignis verwerfen die Vorschau. Formen und Stiftpfade bleiben mit ihren Koordinaten innerhalb der Zeichenfläche. Wie beim Objektdialog kann die halbe Konturstärke überstehen. Beschriftungen berücksichtigen die lokal gemessenen Schriftmaße. Die Objektliste bleibt für überdeckte Objekte verfügbar.

Die Browserprobe verschiebt ein Rechteck bis zum Rand, nimmt die Bewegung zurück, wiederholt sie und korrigiert die Position mit Pfeiltasten. Nach Neuladen vergleicht die Dateiprüfung die SVG-Geometrie und die Füllung an alter und neuer Position in PNG und PDF. Der Test für Stiftpfade prüft die Verschiebung aller Punkte ohne Änderung des Originals. Mehrfachauswahl ist nicht enthalten.

### Notes – große Eingaben und Aufgabenlisten

Die mehrzeilige Ersetzung greift jetzt auch für abbrechbare direkte Texteingaben ab 8.192 Zeichen. Kürzere Eingaben, laufende Zeichenumwandlung, Autokorrektur und nicht abbrechbare Ereignisse bleiben beim Browser. Die Chromium-Probe fügte 2.500 Zeilen über die Tastaturschnittstelle ein und prüfte Rücknahme, Wiederholen, anschließende Eingabe, Seitenwechsel, Neuladen und Markdown. Für Firefox und WebKit nutzt der Test ein synthetisches Eingabeereignis. Echte Mobilgeräte und große Eingaben über andere Eingabemethoden bleiben offen.

Der gemeinsame Verlauf für Notes und Slides sowie der Calc-Verlauf verweigern eine Rücknahme, wenn der aktuelle Stand nicht mehr in den Gegenverlauf passt. Die [Chromium-Grenzprobe](../qa/notes-volume.mjs) bestätigte den Schutz und das exakte Neuladen einer Notiz mit 4.089.300 UTF-16-Codeeinheiten. Die Eingabe mit Inhaltsvergleich dauerte im lokalen Probelauf rund 20 Sekunden. Das ist keine Leistungszusage.

Aufgabenlisten und Kontrollkästchen verwenden das bestehende Markdown-Textfeld. Die Vorschau ändert jeweils nur das Statuszeichen. Die Probe prüft mehrere Zustände, eine vorangestellte Tabelle, wörtliche HTML-Zeichen, Rücknahme und getrennte Seiten. Das bisherige Datenformat bleibt erhalten.

### Slides – direkte Zielposition in PPTX

„An Position verschieben“ setzt die ausgewählte Folie in einem rücknehmbaren Schritt an die gewählte Stelle. Die dazwischenliegenden Folien behalten ihre relative Reihenfolge. Der Dialog unterstützt weiter bis zu 200 Folien. Bei Abschnitten oder erweiterten Folienlisten bleibt die Reihenfolge geschützt. Der Import weist doppelte Foliennummern, doppelte Verknüpfungs-IDs in der Präsentation und Verweise mit falschem Beziehungstyp zurück.

Die Browserprobe verschiebt die zweite Folie mit Notiz ausgeblendet ans Ende und anschließend an den Anfang. Sie prüft auch Rückgängig, Wiederholen und erneutes Öffnen. Die Dateiprüfung vergleicht alle fünf Folienkennungen und Notizenzuordnungen. Nur die Präsentationsreihenfolge, die Sichtbarkeit der zweiten Folie und die Anzahl ausgeblendeter Folien in den Dokumenteigenschaften ändern sich. Alle übrigen entpackten Bestandteile bleiben bytegleich. Die Folie bleibt mit Notizen im bearbeitbaren PPTX enthalten.

### Calc – unabhängige Blattkopien und Blattauswahl

Beim Duplizieren verweisen ausdrücklich mit dem eigenen Blattnamen versehene Zell- und Bereichsbezüge jetzt auf die Kopie. Bezüge auf andere Blätter, Formeln im Original, Textzellen und Zeichenketten bleiben erhalten. Die Anpassung erfolgt vor dem Einfügen. Würde die neue Formel länger als 2000 Zeichen ohne Gleichheitszeichen, bleibt die Arbeitsmappe unverändert. Beim Hinzufügen eines leeren Blatts merkt sich der Verlauf das zuvor aktive Blatt.

Die Browserprobe dupliziert „Büro“, verwirft „bÜRO“ als doppelten Namen und benennt die Kopie in „Tabelle 6“ um. Das nächste Blatt heißt „Tabelle 7“. Rückgängig führt zu „Büro“, Wiederholen zum neuen Blatt. Die unabhängige Dateiprüfung liest Formeln, gespeicherte Werte und Blattreihenfolge in XLSX und ODS. Das Original ergibt 49, die Kopie erst 57 und nach einer weiteren Änderung 62. Das gilt für unterstützte Zellbezüge im Datenmodell. Externe Arbeitsmappen und benannte Bereiche sind nicht abgedeckt.

### Writer – manuelle Sicherung in mehreren Tabs

Das LibreOffice-Labor schützt auch die manuelle Sicherung. Jeder Tab merkt sich getrennt für beide Plätze den zuletzt gespeicherten oder geöffneten Stand. Erst der Abschluss einer IndexedDB-Transaktion aktualisiert diese Zuordnung. Wenn sich der manuelle Platz geändert hat, fragt Writer vor dem Überschreiben oder Löschen nach. Eine Änderung während der Rückfrage führt zum Abbruch.

Die [Zwei-Tab-Probe](../libreoffice-lab/autosave-conflict.mjs) bricht eine Transaktion nach erfolgreichem Schreibzugriff ab. Die bisherige Sicherung bleibt bytegleich und der nächste Versuch erfordert erneut eine Bestätigung. Auch nach abgelehntem Löschen und bei einer Löschung während der Rückfrage bleibt die getrennte automatische Sicherung unverändert. Die Prüfung greift beim nächsten Schreib- oder Löschversuch. Einen Live-Abgleich zwischen Tabs gibt es nicht.

### Writer – automatische Sicherung in mehreren Tabs

Das LibreOffice-Labor vergleicht beim Schreiben und Löschen den zuletzt selbst gespeicherten oder geöffneten Stand mit der automatischen Sicherung in IndexedDB. Vergleich und Änderung erfolgen in derselben Transaktion. Für Sicherungen mit Prüfsumme dient diese als Kennung. Ältere Stände werden anhand von Dateiname, Format, Original und Arbeitskopie verglichen. Ein Engine-Neustart übernimmt keine fremde Sicherung.

Die [Chromium-Probe](../libreoffice-lab/autosave-conflict.mjs) verwendet zwei echte Writer-Tabs mit verschiedenen ODT-Dateien. Sie prüft Abbruch und Bestätigung, die Warnung beim Verlassen, eine zwischenzeitliche Löschung bei offenem Dialog und ältere Sicherungen mit identischem Namen. Das Labor behält einen einzigen automatischen Platz. Bei einem Konflikt bleibt die eigene Arbeitskopie bis zur Sicherung oder zum Download nur im Speicher. Ältere Programmversionen können Änderungen aus anderen Tabs weiterhin überschreiben.

### LibreOffice – Quellen und Schnittstellen

Das Quellarchiv im Writer-Labor enthält jetzt auch den Herstellerpatch und vier Builddateien. Der Offline-Test liest die fünf Dateien nach dem Browserneustart bei abgeschaltetem Server und vergleicht sie byteweise. Die [Lizenzprüfung](LICENSE-REVIEW.md) beschreibt den Abgleich mit 29 Core-Dateien und 56 WASM-Funktionen. Vier dieser Funktionen haben keinen JavaScript-Aufruf im Paket. Der Nachweis der vollständigen Übersetzungskette bleibt offen.

### Writer – Auswahl durch mehrere Absätze ersetzen

Im LibreOffice-Labor ersetzt Strg+Enter eine geprüfte Auswahl in einfachen Standardabsätzen auch durch mehrzeiligen Text. Vor und nach dem Ersetzen prüft Writer die Position auf einer separaten Kopie. Die Arbeitskopie ändert sich erst nach dem Vergleich sämtlicher Absatztexte sowie der erfassten Tabellen und Objekte. Neue Absatzgrenzen in Tabellenzellen, Listen und komplexen Formatierungen bleiben beim Ersetzen gesperrt.

Chromium prüfte in ODT und DOCX eine Leerzeile in der Mitte, Umbrüche an beiden Enden und einen einzelnen Umbruch. Die Folgeeingabe stand vor dem unberührten Rest. Rücknahme und Wiederholen stellten die Dateien bytegenau wieder her. In ODT bestand auch der Grenzfall mit zwölf Absätzen und 1800 UTF-16-Codeeinheiten. Die Begrenzung der ursprünglichen Markierung auf 500 Codeeinheiten bleibt bestehen.

### Slides – Rücknahme im PPTX-Dialog

Ein gemeinsamer Verlauf hält bis zu 30 Änderungen im geöffneten Dialog. Er speichert die vorherigen Werte und die betroffenen XML-Elemente. So lässt sich auch ein entferntes neues Textfeld samt Zeilenumbrüchen wiederherstellen. Der Verlauf endet beim Schließen und ersetzt keine gespeicherte Kopie.

Die Browserprobe nahm acht Änderungen nach einem Download zurück und wiederholte sie. Sämtliche entpackten Bestandteile stimmten jeweils bytegenau mit dem Ausgangspaket und der geänderten Kopie überein. [Desktop-Impress](../qa/office-slide-history.py) übernahm Titel, Textfeld, Reihenfolge und zugehörige Notizen. Seine PDF-Ausgabe ließ die ausgeblendete Folie und die Notizen weg. Die Touch-Simulation mit 390 und 1024 Pixel Breite stellte Text und Breite nach dem Entfernen wieder her. Echte Geräte bleiben offen.

### Calc – Exponenten und Rechenfunktionen in ODS

Der ODS-Export schrieb für die Zahl `1E3` bisher eine 1 mit anschließendem Zellbezug auf E3. Die Übersetzung erkennt jetzt den gesamten Zahlenwert einschließlich Vorzeichen im Exponenten. Im Test liefert `=1E3+E3` zuerst 1008 und nach Änderung von E3 auf 9 den Wert 1009. MEDIAN, GANZZAHL, WURZEL und POTENZ lassen sich zwischen XLSX und ODS übertragen.

Der Browsertest öffnet die ODS-Kopie, ändert zwei Eingabezellen und prüft die Ergebnisse nach einem erneuten XLSX-Export. Die [separate LibreOffice-Probe](../qa/office-arithmetic.py) entfernt zuvor die gespeicherten Formelergebnisse aus temporären Kopien, damit Desktop-Calc die Werte selbst berechnen muss.

### Writer – Tastaturauswahl zwischen einfachen Absätzen

Der [Browsertest](../libreoffice-lab/mouse-selection.mjs) verbindet in ODT und DOCX zwei Absätze per Rücktaste und nimmt die Änderung zurück. Anschließend ersetzt er den letzten Buchstaben des ersten Absatzes, den Umbruch und den ersten Buchstaben des zweiten Absatzes gemeinsam durch „X“. Rücknahme und Wiederholen stellen die jeweiligen Dateien bytegenau wieder her. Desktop-LibreOffice hat beide Ergebnisse als PDF mit der erwarteten Zeile „ÖWieXrazsterreich – Grüße“ ausgegeben.

Writer lässt den Wechsel nur zwischen direkt benachbarten einfachen Absätzen im Dokumentkörper zu. Er prüft die Position in einer temporären Kopie. Absatzübergreifende Mausauswahl und Zeichenformatierung, komplexe Vorlagen und seitenübergreifende Auswahl bleiben offen.

### Sichtbarkeit von Folien

Native Projekte und der separate PPTX-Dialog kennzeichnen ausgeblendete Folien in der Auswahl. Die Sichtbarkeit lässt sich umschalten und im nativen Projekt auch über den Verlauf zurücknehmen. Vortrag und Publikumsformate überspringen diese Folien. PPTX speichert den Zustand in der Folie und aktualisiert den Zähler in den vorhandenen Dokumenteigenschaften. Ein erneuter Download nach Rückkehr zur ursprünglichen Sichtbarkeit übernimmt die ursprünglichen XML-Teile, sofern sie sonst unverändert blieben.

Die Probe prüft Schutz der letzten sichtbaren Folie, Neuladen, Vortrag ab einer ausgeblendeten Folie, Navigation, Druckinhalt, HTML, PDF und vier PPTX-Kopien. Nach dem Verschieben bleibt die Notiz der richtigen Folie zugeordnet. Die PPTX-Kopie enthält weiterhin alle Inhalte. Benutzerdefinierte Bildschirmpräsentationen, Hyperlinks direkt zu ausgeblendeten Folien und die Vorführung in Microsoft PowerPoint bleiben ungeprüft.

### Calc mit Textergebnissen

Bisher blockierten selbst berechenbare Textformeln die ODS-Ausgabe. XLSX verlor den gespeicherten Ergebniswert bei Texten mit führendem Doppelkreuz. Der Dateiexport unterscheidet jetzt Rechenfehler von Text und unterstützt zusätzlich LINKS, RECHTS, TEIL und LÄNGE. Der ODS-Export prüft das Zahlenformat einer Formel auch dann, wenn ihr aktuelles Ergebnis Text ist.

Die Browserprobe öffnet XLSX, speichert ODS und XLSX, ändert nach ODS-Import die Quelle und öffnet die neue XLSX-Kopie. Geprüft sind acht Formeln, führende Nullen, XML-Sonderzeichen, leere Ergebnisse, „#Intern“, „=1+2“ als Text sowie der Wechsel von „offen“ zu 7,50. Eine Division durch null verhindert den ODS-Export. Unterschiedliche Regeln anderer Programme für Unicode und sprachabhängige Umwandlungen bleiben offen.

### Ausgeblendete Texte im Writer-Haupteditor

Der frühere Import machte ausgeblendete Wörter in DOCX und ODT sichtbar, auch im PDF. Die neue Prüfung arbeitet vor der HTML-Konvertierung auf einer temporären Kopie des geprüften Archivs. Der Nutzer kann die Übernahme abbrechen. Bei Zustimmung entfallen die erkannten versteckten Texte. Ein ausdrücklich wieder sichtbarer Word-Text bleibt erhalten.

Die beiden Quelldateien zeigen in Desktop-LibreOffice „Talblick“. Die Browserprobe prüft Abbruch, Übernahme, Bearbeitung und Neuladen. Die unabhängige Prüfung sucht nach den ausgeblendeten Testwerten in allen XML-Teilen der vier Office-Ausgaben und vergleicht den Text der beiden PDF-Dateien. Die Übernahme verborgener Inhalte als editierbare, wieder einblendbare Elemente ist weiterhin offen.

### DOCX-Kommentare

Der frühere Export markierte selbst bei einem punktuellen Kommentar den gesamten Absatz. Writer ordnet jetzt einfache, eindeutige Textstellen präzise zu. Eine Probe mit drei Kommentaren prüft Bearbeiten, lokales Neuladen und die Positionen in der Word-Datei. Geprüft sind ein Bereich mit Fettschrift, ein Kommentar mitten im Wort und ein doppeltes Suchwort. Bei mehrdeutigen Zitaten, Zitaten ab 500 UTF-16-Einheiten oder komplexen Zielabsätzen wie Hyperlinks verwendet Writer einen Hinweis ohne Textauswahl. Auch kurze Zitate können bei späteren Änderungen eine andere Bedeutung bekommen. Verschachtelte Diskussionen, mehrere Absätze und Word selbst bleiben offen.

### Writer und interne Kommentare

In einer ODT-Datei mit einem Kommentar mitten in „Bergland“ erschien der interne Kommentar bislang als eigener Absatz. Der Haupteditor überspringt jetzt die Anmerkung und warnt vor dem Anlegen einer unvollständigen Kopie. Die Browserprobe prüft Abbruch und Übernahme für ODT-Kommentare und DOCX-Revisionen. Nach dem Weiterschreiben prüft formats.py bei beiden Eingaben die XML-Dateien der DOCX- und ODT-Ausgabe und den PDF-Text. Der strukturierte Erhalt von ODT-Kommentaren, Revisionen und Noten bleibt offen.

### Formeln in Calc kopieren

**Bereich kopieren** ersetzt **Werte kopieren**. Die interne Kopie lässt sich als Werte oder mit Formeln einfügen. Die Systemzwischenablage erhält bei markierten Bereichen weiterhin nur tabgetrennte Werte. Für das Einfügen mit Formeln werden alle Adressen vor der ersten Änderung überprüft. Die Rücknahme umfasst den gesamten Bereich.

Die Browserprobe kopiert zwei Formeln in ein anderes Blatt, bricht ein Überschreiben ab und prüft nach Änderungen an beiden Blättern die Ergebnisse in XLSX und ODS. Weitere Prüffälle betreffen überlappende Bereiche, als Text importierte Formeln, geschützte Adressteile und Zelladressen innerhalb von Textkonstanten. Das Kopieren von Zellformaten und das Nachführen einer Kopie bei späteren Strukturänderungen bleiben offen.

### PPTX-Sprechernotizen

Im PPTX-Dialog lassen sich leere Notizen befüllen und mit einer eindeutigen vorhandenen Notizenvorlage neue Notizenseiten anlegen. Slides prüft Folienverweis und Rückverweis. Jede Kopie wird aus dem eingelesenen Original aufgebaut. Das Leeren neu angelegter Notizen vor dem zweiten Download entfernt ihre zusätzlichen Verweise aus dieser Kopie. Bestehende Notizenseiten werden dabei nicht gelöscht.

Die Browserprobe verwendet fünf Folien mit gemischten Notizentypen sowie eine zweite Präsentation an der Grenze von 5000 Textabschnitten. Die unabhängige Prüfung vergleicht Inhalte, Dateiliste und unveränderte Paketteile. Das Erstellen eigener Notizenvorlagen, komplexe Platzhalter und die Prüfung in PowerPoint bleiben offen.

### Offline-Paket für das LibreOffice-Labor

Der normale Start lädt keine WASM-Engine. Im isolierten Labor lässt sich ein eigenes Paket mit 42 Dateien installieren. Der Service Worker prüft die vom Build vorgegebenen SHA-256-Werte beim Download und übernimmt alle Dateien gemeinsam. Beim Aktivieren einer neuen Version werden ältere Laborpakete desselben Projektpfads bereinigt. Der Wechsel löst kein automatisches Neuladen des Labortabs aus.

Die lokale Probe unter dem Projektpfad simuliert einen statischen Server ohne Isolationsheader. Sie prüft einen falschen Dateiinhalt, die erneute Installation, einen neuen Labortab bei getrennter Verbindung, Eingabe und ODT-Export sowie das Entfernen des Pakets. Andere Browser, mobile Speichergrenzen und die reale Verteilung über Pages bleiben offen. Browser können Cache-Daten verwerfen. Vor einer Rückkehr zu einer älteren Suite ohne Paketverwaltung das optionale Paket über seine Schaltfläche entfernen, wenn der Speicherplatz wieder frei werden soll.

### Writer bei unterbrochener Zeicheneingabe

Bei einem Fehler im LibreOffice-Labor wartet die Wiederherstellung des abgelehnten Textes auf die laufende Zeichenumwandlung im Eingabefeld. Vorher konnte etwa die japanische Lautschrift neben dem bestätigten Zeichen stehen bleiben. Der Cursor und eine vorhandene Markierung werden beim Voranstellen des ursprünglichen Textes entsprechend verschoben. Die Dokumentkopie bleibt getrennt vom offenen Entwurf. Die Chromium-Proben simulieren eine Eingabemethode. Tests mit physischen Geräten und weiteren Browsern stehen aus.

### Bedingungen im ODS-Austausch

AlpineCalc überträgt WENNFEHLER, SUMMEWENN und ZÄHLENWENN sowie einzeilige Textkonstanten. Die Browserprobe öffnet XLSX, speichert ODS, ändert zwei Zellen und öffnet die daraus erzeugte XLSX erneut. Die unabhängige Prüfung vergleicht die vier Formeln und ihre gespeicherten Ergebnisse. Textausgaben von Formeln und allgemeine Kompatibilität der Suchmuster bleiben offen.

### Textfelder im nativen Slides-Projekt

Bis zu zwölf einzeilige Textfelder ergänzen den Folieninhalt. Sie lassen sich über die Positionsvorschau, Tasten und Punktwerte verschieben. Bearbeitung, Entfernen, Duplizieren und Rücknahme verwenden den gemeinsamen Folienverlauf. Der PPTX-Export erzeugt eigenständige Textfelder und prüft auch Tabellen auf späteren Folien auf doppelte Objektnummern. PDF enthält durchsuchbaren Text und lehnt zu breite Felder sowie unbekannte Schriftzeichen ab. HTML nutzt eine lokale SVG-Ebene.

Die Vorschau zeigt nur Textfelder. Überdeckungen mit dem übrigen Inhalt werden nicht automatisch verhindert. Schriftmetriken und die Darstellung im flexiblen Browserlayout können vom Export abweichen. Mehrzeilige Felder und die freie Platzierung der übrigen nativen Elemente bleiben offen.

### Eindeutige Objektnummern auf der ersten Tabellenfolie

Der Offline-Test mit einer in AlpineSlides erstellten Präsentation deckte eine doppelte ID für Titel und Tabelle auf. PptxGenJS 3.12 vergibt für die erste Tabelle die Foliennummer plus eins. Auf der ersten Folie entsprach das der ID des Titels. Der Export korrigiert diese Kollision ausschließlich in der gerade erzeugten ersten Tabellenfolie und behält die Lesereihenfolge bei. Fremde Dateien werden nicht umnummeriert. Bei doppelten IDs bleibt das Einfügen gesperrt. Die Browserprobe öffnet den eigenen Export und fügt ein Textfeld hinzu. Die unabhängige Prüfung erfasst die IDs, den Zellwert „012“ und die Sprechernotizen.

### Frei positionierbare Textfelder in geöffneten PPTX-Dateien

Der Dialog erzeugt bearbeitbare DrawingML-Textfelder mit expliziter Position und Größe. Die Positionsansicht zeigt die ersten 100 Zeichen als Orientierung. Der separate Texteditor unterstützt Zeilenumbrüche und Schriftgestaltung. Das zuletzt eingefügte Objekt der aktuellen Folie kann bis zum Schließen wieder entfernt werden. Gesperrte Seitenverhältnisse und Bewegungen bleiben geschützt. Textfelder zählen zu den bestehenden Grenzen von 20 neuen Objekten pro Folie und 5000 Textabschnitten insgesamt.

Der Browserlauf prüft Einfügen, Positionieren, Speichern, Entfernen, erneutes Öffnen und Ändern. Ein unabhängiger PPTX-Leser prüft die Maße, beide fett gesetzten Zeilen und die unveränderten Paketbestandteile außerhalb der bearbeiteten Folie. Impress übernahm beide Zeilen, Position und Größe. Im nativen Projekt bleiben Titel und Grundlayout fest. Die schematische Ansicht prüft weder Textüberlauf noch Kontrast zum Folienhintergrund.

### Schnelle Pfeiltasten im Writer-Labor

Vor „Österreich“ erreichte ein bestätigtes X nach drei schnellen Rechtspfeilen nur die Position nach dem Ö. Wartende Pfeiltasten wirkten auf das leere Eingabefeld. Jetzt prüft das Labor bis zu acht wartende Bewegungen nacheinander an den von LibreOffice bestätigten Positionen. ODT und DOCX ergaben im Chromium-Test „ÖstXerreich“. Ein fehlgeschlagener Schritt stoppt die automatische Textübernahme. Abbrechen mit Esc betrifft nur ausstehende Aktionen. Löschbefehle werden während einer laufenden Prüfung bei leerem Eingabefeld verworfen. Jeder Schritt benötigt eine eigene Sitzung. Reaktionszeiten in großen Dokumenten bleiben offen.

### Bestehende Zeichenobjekte bearbeiten

In Draw lassen sich einzelne Linien, Rechtecke, Ellipsen und Stiftpfade nach dem Öffnen über die Objektliste verschieben, skalieren und gestalten. Die Änderung betrifft genau ein Objekt und bleibt gemeinsam rücknehmbar. Der Browser prüft abgelehnte Koordinaten, die Übernahme, Rücknahme, Wiederholung und erneutes Öffnen. Unabhängige Kontrollen lesen die Geometrie im SVG und die Füllfarbe im PNG. Die Eckpunkte müssen im Zeichenbereich liegen. Konturen können am Rand beschnitten sein. Freies Ziehen, Drehung und Mehrfachauswahl bleiben offen.

### Calc und ISO-Zeitstempel aus LibreOffice

Die über Desktop-Calc nach XLSX umgewandelte Kalenderprobe verlor beim Wiederöffnen die Anzeige von Datum und Zeitstempel. AlpineCalc erkennt jetzt die beiden von Calc geschriebenen ISO-Masken mit maskierten Trennzeichen. Nur bei exakter Übereinstimmung mit der 15-stelligen Darstellung einer ganzen Sekunde stellt der Import den entsprechenden Zeitwert wieder her. Der Browser prüft den Schalttag 2024 um 23:59:59 einschließlich ODS-Ausgabe und erneutem Öffnen. Tests prüfen jede Sekunde an drei Tagen. Zeitspannen, abweichende Masken, das System 1904 und die Kalenderabweichung vor März 1900 bleiben gesonderte Grenzen.

### Wiederholte Zeichen bei der ersten Writer-Eingabe

Beim Einfügen von „Ö“ vor „Österreich“ schloss das Labor bisher nach der bestätigten Eingabe die Einfügemarke. Aus „ÖÖsterreich“ allein lässt sich der genaue Einfügeort nicht ableiten. Bei einer mehrdeutigen einzeiligen Eingabe prüft die Engine jetzt auf getrennten Kopien die ursprüngliche und die neue Position. Der Test in ODT und DOCX merkt während der Prüfung „X“ vor und liest „ÖXÖsterreich“ aus der exportierten Datei. Zwei Rücknahmen stellen die ursprünglichen Bytes wieder her. Eine simulierte Kollision der zweiten Prüfmarke lässt „ÖX“ als Entwurf stehen. Das Verfahren setzt gültige Cursorinformationen voraus und kann bei komplexem Layout abbrechen.

### Formen in nativen Slides-Projekten

Eine Form je Folie ist neben dem Text möglich. Die Form belegt den Bildbereich, mit drei Größen und zwei Positionen. Freie Anordnung und mehrere Objekte bleiben im nativen Editor offen. Die drei exportierten PPTX-Objekte wurden in Impress als Rechteck, Ellipse und Dreieck erkannt. In der PDF-Probe liegen die Farben auf den erwarteten Seiten, die Notizen bleiben ausgeblendet.

Beim ersten GitHub-Lauf für den erweiterten PPTX-Dialog verdeckte die Fußleiste das Bild nach einer Tastaturbewegung. Die Position war lokal bei 700 Pixel Fensterhöhe reproduzierbar. Slides scrollt das Objekt jetzt bei Bedarf über die Fußleiste. Die Prüfung kontrolliert vor dem Ziehen, ob der Zeiger tatsächlich das Bild trifft.

### Bestehende Formen in PPTX bearbeiten

Einfache Rechtecke, Ellipsen und Dreiecke ohne Text unterstützen unabhängig einstellbare Maße und vier Füllfarben. Die Rücknahme der Farbe lässt die Geometrie unverändert und umgekehrt. Bei der ersten Touchprobe ging eine Höhenänderung beim sofortigen Farbwechsel verloren. Die Farbsteuerung aktualisiert nun nur ihre eigenen Felder. Bei Objektwechsel und Strg+S übernimmt Slides offene Maße vor der Aktion. Der Chromium-Test liest die PPTX-Kopie erneut ein. Python und Desktop-Impress bestätigen die Änderung auf 6 × 2,5 cm mit orangefarbener Füllung. Platzhalter, Text, Gruppen, Drehungen und komplexe Füllungen sind von der neuen Farbbearbeitung ausgenommen. Diese Werkzeuge betreffen den PPTX-Dialog.

### Uhrzeiten ohne Datum in Calc

Calc führt Uhrzeiten als Tagesanteil und bietet die Maske `hh:mm:ss` an. Der ODS-Export verwendet den Zelltyp `time`. Der Einzeltest prüft alle 86.400 ganzen Sekunden, die Dateiprobe Mitternacht, 12:34:56 und 23:59:59. Bruchteile einer Sekunde und Zeitspannen außerhalb eines Tages werden beim ODS-Austausch mit dieser Maske abgewiesen. Im Eingabefeld ist ein numerischer Tagesanteil erforderlich.

Desktop-Calc schrieb bei der Konvertierung nach XLSX für 12:34:56 den Wert 0,524259259259259. Die erste Prüfung wies diesen Wert wegen der verkürzten Dezimaldarstellung ab. Beim XLSX-Import erkennt Calc nun für Zellen im Format `hh:mm:ss` auch die exakte Darstellung einer ganzen Sekunde mit 15 signifikanten Dezimalstellen. Die Prüfung umfasst alle 86.400 Uhrzeiten, unformatierte Kontrollwerte und das Öffnen der konvertierten Datei in Chromium.

### Erste Taste nach einem Klick im Writer-Labor

Bei leerem Eingabefeld kann Writer die Einfügestelle schon für die erste Pfeil- oder Löschtaste bestimmen. Eine temporäre Textprobe liefert den Offset. LibreOffice muss daneben ein vollständiges Zeichen markieren und eine zur Klickposition passende Fläche melden. Die Prüfung benötigt zusätzliche Dokumentöffnungen. Sie kann bei komplexem Layout scheitern. Die Chromium-Probe prüft Löschen an beiden Zeilenenden, Markieren, Bewegung und einen Klick rechts außerhalb der Textzeile.

### Wiederholte Wörter im Writer-Labor

Beim Ziehen mit der Maus kann Writer jetzt auch gleichlautende Wörter unterscheiden. Die Engine ermittelt die Position auf einer verworfenen Kopie und prüft die Auswahl auf dem unveränderten Dokument erneut. Der Chromium-Test ersetzt in „Wien Wien“ getrennt das erste und das zweite Wort durch „Linz“, liest die XML-Datei aus ODT und DOCX und vergleicht nach der Rücknahme alle Bytes. Die Grenze bleibt bei 500 UTF-16-Codeeinheiten innerhalb eines Absatzes auf einer Seite.

### Startseite und nachgeladenes Werkzeug

Writer lädt die Trennmuster erst bei aktiver automatischer Silbentrennung. AlpinePDF lädt seine Werkzeuge beim ersten Öffnen. Die ZIP-Bibliothek und die Objektpositionierung in PPTX werden erst bei Bedarf importiert. Das Offline-Paket enthält diese Dateien weiter. Der lokale Chromium-Vergleich ohne Service Worker erfasste vor der Änderung 2.973.994 Byte und danach 1.667.562 Byte an Startressourcen ohne das HTML-Hauptdokument. Die erste Modulaktivierung kann dadurch länger dauern.

Beim ersten Versuch blockierte das Laden der Trennmuster den Writer-Start. In drei lokalen Messungen stieg der Median der Zeit bis zum sichtbaren Werkzeugbereich von 602 auf 2.104 ms. Im aktualisierten Ablauf bleibt der Editor während des Ladens aktiv. Ein laufender Textabsatz ist vor dem Einfügen von Trennzeichen geschützt. Auch ein erster Text direkt im Editor kann getrennt werden, während der Cursor im Folgeabsatz bleibt. Der direkte PDF-Export wartet bei aktiver Silbentrennung auf die Muster.

Die Browserprobe verzögert das Laden der Trennmuster, schreibt „Österreich“ in den zweiten Absatz und setzt nach der Trennung von „Donaudampfschifffahrtsgesellschaft“ im ersten Absatz mit „ – Grüße“ fort. Beim Wechsel zur Startseite während des PDF-Abrufs bleibt diese nach dem Fortsetzen sichtbar und der nächste Aufruf öffnet den Editor. Bei fehlenden Trennmustern erlaubt Writer weiterhin Texteingabe und lokale Speicherung. Wenn AlpinePDF nicht geladen werden kann, bleibt die Navigation nutzbar. Neue Tabs konnten beide Module ohne Netzwerk über den Service Worker starten. Dieser Test umfasst den Writer-Haupteditor. Das getrennte LibreOffice-Labor benötigt weiterhin beim ersten Start eine Verbindung.
Der erste [GitHub-Lauf](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52872347317) legte vor der Prüfung abgebrochener Importe sechs Testprojekte an. Die Datenschutzprüfung erwartete zu Recht eine leere Datenbank. Die Modulstarts laufen nun in einem eigenen Browserkontext. Die unveränderte Prüfung bestätigte lokal für XLSX und ODS jeweils null gespeicherte Projekte nach Abbruch und anschließend die Übernahme nach Zustimmung.

### Hilfe und Updateprüfung im Web-Build

Die Hilfe verweist auf das Firmen-Repository und nennt die unterstützten Formate. Der Entwicklungsbuild entfernt den alten Desktop-Dateiempfang und den Windows-Download aus der archivierten Eingabe. Die Startwarteschlange der Web-App und ihr Service Worker bleiben erhalten. Bei einer geänderten Basis stoppt der Build, bis die beiden entfernten Abschnitte erneut geprüft wurden.

Die Vorschau akzeptiert die eigene Alpha-Versionsnummer. Eine andere Versionsnummer auf dem Server führt zu einem Hinweis. Ein Wechsel zu einer stabilen oder anderen Alpha-Version ist über diese Prüfung gesperrt. Die Probe prüft die lokale Versionsdatei und simuliert 0.2.13, 0.3.0, eine weitere Alpha-Version und ungültige Daten. Ein erfolgreicher Vergleich der Versionsnummern sagt nichts über die Prüfsummen einzelner Dateien aus.

### Formen in geöffneten PPTX-Dateien

Slides fügt auf einer importierten Folie Rechtecke, Ellipsen und Dreiecke mit vier Füllfarben ein. Es sind bis zu 20 neue Formen pro Folie und Sitzung möglich. Auf Folien mit mindestens 100 direkten Bild- oder Formobjekten ist das Einfügen gesperrt. Die zuletzt eingefügte Form kann wieder entfernt werden. Vorhandene Formen, Bilddateien und Beziehungen bleiben erhalten. Die Funktion ist auf den PPTX-Dialog beschränkt.

Der Chromium-Test fügte drei Formen ein, verschob das Rechteck und halbierte die Größe der Ellipse. Er speicherte eine Kopie mit allen Formen und eine zweite ohne Dreieck. Beim erneuten Öffnen blieben die Objekte beweglich und vor dem Entfernen geschützt. python-pptx bestätigte Positionen, Größen, Farben und eindeutige Kennungen. Alle Paketteile außerhalb der geänderten Folie stimmten bytegenau mit dem Original überein.

Desktop-Impress übernahm beim Umwandeln beider Dateien in ODP die erwarteten Formen. Das Rechteck blieb bei 2 cm und 3 cm. Die Abmessungen von 5,08 cm und 3,81 cm wurden als 5,079 cm und 3,809 cm gespeichert. Die [Touch-Simulation](../qa/touch-web.mjs) bestätigte Einfügen und Entfernen bei 390 und 1024 Pixel Breite. Echte Touchgeräte und Microsoft PowerPoint bleiben offen.

### Gemischte Zeichenformatierung im Writer-Labor

Ist nur ein Teil der Auswahl fett, kursiv oder unterstrichen, setzt der entsprechende Befehl das Attribut für die ganze Auswahl. Bei durchgehender Formatierung entfernt er es. Der Vergleich prüft alle drei direkten Attribute je Zeichen, bevor die Arbeitskopie geändert wird.

Die erste ODT-Probe zeigte, dass LibreOfficeKit die Formatierung einer ganzen Zeile am Absatz statt an einzelnen Textteilen speichern kann. Writer berücksichtigt nun automatische Absatzstile auf Basis von „Standard“ und lokale Abweichungen. Beliebige geerbte Vorlagen und komplexe Stile bleiben offen.

Chromium formatierte in ODT und DOCX zuerst „Grüße“ und danach „Österreich – Grüße“. Alle sechs Kombinationen bestanden einschließlich bytegenauer Rücknahme und Wiederholung. Eine unabhängige XML-Prüfung bestätigte jeweils das gewünschte Attribut ohne die beiden anderen. 92 Einzeltests bestanden lokal.

### Zellbereiche in Calc verschieben

Auf demselben Blatt lassen sich Zellen einschließlich Zahlenformat, Schrift und Textkennzeichnung verschieben. Die Quelle bleibt bis zur Bestätigung erhalten. Calc prüft vorab alle Blätter und passt direkte Bezüge einschließlich absoluter Adressen an. Die Änderung ist in einem Schritt rückgängig zu machen. Ein belegtes Ziel außerhalb der Quelle, ein nur teilweise umziehender Formelbereich oder ein dynamischer Bezug führt zum Abbruch. Zwischen verschiedenen Blättern lassen sich weiterhin Werte kopieren.

Die Probe verschiebt A1 bis C1 nach B3 bis D3 und ändert danach C3. Die Summe in D3 steigt von 8 auf 10 und die abhängige Formel auf dem Blatt Büro von 16 auf 20. XLSX und ODS werden erneut geöffnet und unabhängig auf Formel und Ergebnis geprüft.

### Ausschneiden und Einfügen im Writer-Labor

Bei leerem Eingabefeld schneidet Strg+X markierten Text aus. Vor der Löschung muss der Browser den Schreibvorgang in die Zwischenablage bestätigen. Danach prüft Writer die native Änderung. Scheitert diese Prüfung, bleibt die Arbeitskopie erhalten, die Zwischenablage kann bereits den Text enthalten. Strg+V fügt unformatierten Text als Entwurf ein. Strg+Enter übernimmt den Entwurf.

Der Chromium-Test simuliert eine verweigerte Berechtigung und prüft, dass Auswahl und Originaldatei erhalten bleiben. Anschließend verwendet er die Browser-Zwischenablage. In ODT und DOCX blieb nach dem Ausschneiden von „Grüße“ das vorangehende Leerzeichen erhalten. Das Einfügen stellte den ursprünglichen Absatz wieder her. Zwei Rücknahmen führten bytegenau zur Ausgangsdatei.

### Mit der Maus im Writer-Labor markieren

Die linke Maustaste markiert eindeutigen Text in einem Absatz von DOCX oder ODT. Nach dem Loslassen liest LibreOfficeKit den ausgewählten Text in beiden Richtungen. Writer sucht genau eine passende Stelle im Dokument, prüft die Zeichengrenzen und wiederholt die Auswahl vom ermittelten Startpunkt mit nativen Tastaturbefehlen. Text, Endposition und Markierungsflächen müssen übereinstimmen. Erst dann erscheint das Eingabefeld. Ein offener Entwurf verhindert das Wechseln der Auswahl.

Der [Chromium-Test](../libreoffice-lab/mouse-selection.mjs) markierte „Österreich – Grüße“ in DOCX und ODT in beiden Richtungen. Er prüfte das Verkleinern und Erweitern per Tastatur, den Schutz eines offenen Entwurfs und den exportierten Ersatztext. Rückgängig und Wiederholen ergaben bytegenau denselben Stand. Eine mehrdeutige Auswahl und ein Versuch über eine Absatzgrenze hinweg ließen das ODT unverändert.

Die Vorschau markiert erst nach der Prüfung. Die Mausauswahl unterstützt bis zu 500 UTF-16-Codeeinheiten innerhalb einer Seite, ohne Tabulator oder Absatzwechsel. Bei mehreren Vorkommen desselben Textes ist mehr Kontext nötig. Freies Markieren mit Touch, gemischte Schreibrichtungen und komplexe Layouts bleiben offen.

### Längere Textauswahl im Writer-Labor

Strg+Umschalt+↑ und Strg+Umschalt+↓ markieren bei leerem Eingabefeld bis zum jeweiligen Absatzrand. Absatzsprünge und Auswahlen unterstützen bis zu 500 UTF-16-Codeeinheiten. Die Vorschau lässt sich bei langen Texten mit der Tastatur scrollen. Wortsprünge und die unmittelbare Wortlöschung bleiben auf 64 Einheiten je Schritt begrenzt. Mehrdeutige Mausauswahl, Absatzwechsel und Markieren über Tabulatoren bleiben offen.

Der [Chromium-Test](../libreoffice-lab/long-selection.mjs) prüft in einem neuen ODT einen umgebrochenen Absatz mit 500 Einheiten in beiden Richtungen, das Aufheben der Auswahl, eine schmale Ansicht mit 390 Pixeln, Ersetzen und bytegenaue Rücknahme und Wiederholung. Eine zusätzliche Eingabe verlängert den Absatz über die Grenze. Writer weist den Sprung ab und lässt die Datei unverändert. Die exportierten Absatztexte werden unabhängig mit Python geprüft.

### Markierten Text im Writer-Labor formatieren

Mit leerem Eingabefeld schalten die Schaltflächen oder Strg+B, Strg+I und Strg+U Fett, Kursiv und Unterstreichung für die Tastaturauswahl um. LibreOfficeKit bestätigt den ausgewählten Text vor der Änderung. Die Prüfung der gespeicherten DOCX- und ODT-Daten vergleicht den Absatztext sowie die drei direkten Attribute innerhalb und außerhalb der Auswahl. Danach muss die Einfügestelle wegen möglicher Änderungen am Umbruch erneut angeklickt werden.

Im Chromium-Test erhielt nur „Grüße“ im ODT die jeweilige Formatierung. In einer DOCX-Tabellenzelle blieb die Änderung auf das ausgewählte „e“ beschränkt. Ein simulierter zusätzlicher Kursivstil in der Nachbarzelle wurde abgewiesen. Die Datei blieb bytegleich, die Auswahl blieb erhalten. 81 Node-Tests bestanden lokal. Vererbte Formatierungen und komplexe Textstrukturen bleiben offen. Die Auswahl ist jetzt auf 500 UTF-16-Codeeinheiten innerhalb eines Absatzes beschränkt.

### Folientabellen als Raster bearbeiten

Der Dialog wechselt zwischen Text mit Tabulatoren und einzelnen Eingabefeldern. Bei leerem Inhalt erzeugt „Zellen bearbeiten“ eine Vorlage mit zwei Spalten. Vor dem Übernehmen lässt sich der Dialog ohne Änderung der Folie schließen. Chromium bestätigte Navigation mit Eingabe, Pfeil und Tab, abgewiesene mehrzellige Einfügung in eine Einzelzelle, leere Überschrift, überlangen Entwurf, gemeinsame Rücknahme und Neuladen. Die Touch-Simulation änderte in beiden Fenstergrößen einen Ort und prüfte ihn in der Präsentation. python-pptx las die geänderte Zelle und die Notizen. pdftotext bestätigte alle sichtbaren Inhalte ohne Notizen. Maximal sechs Zeilen und vier Spalten, keine Bilder zusammen mit der Tabelle. Eine freie Größenänderung und Formatierung von Zellen bleiben offen.

### Datum mit Uhrzeit in Calc

Calc übernimmt ODS-Datumswerte mit ganzen Sekunden ohne Zeitzonenverschiebung. Die neue Maske ist auch im Menü Format verfügbar. Chromium zeigte nach dem Einlesen, Speichern und erneuten Öffnen von ODS und XLSX jeweils `2024-02-29 23:59:59`. Die 79 lokalen Node-Tests umfassen Tagesgrenzen, Sommerzeitwechsel, ungültige Datumsangaben und den Excel-Schalttagsfehler. Bruchteile von Sekunden, reine Uhrzeiten, Zeitzonen und das Excel-Datumssystem 1904 bleiben ausgenommen.
Beim Gegenlesen beider Formate mit LibreOfficeDev 26.8 blieb der Zeitwert erhalten. LibreOffice interpretierte die XLSX-Seriennummer 59 bei der Konvertierung nach ODS als 27. Februar 1900. In Excel bezeichnet sie den 28. Februar 1900. Vor dem Export einer Arbeitsmappe mit einem solchen Datum zeigt Calc die erste betroffene Zelle und bietet Abbruch an. Ein automatisches Verschieben der Seriennummer würde die Anzeige in Excel verfälschen.

### Eingabe in verbundenen Writer-Zellen

Die lokale Chromium-Probe mit LibreOfficeKit bearbeitete horizontal und vertikal verbundene Zellen in DOCX und ODT. Die Gegenprüfung las die XML-Zellspannen, überdeckten Zellen und Nachbarwerte im ODT. Beide Dateiformate bestanden die bytegenaue Rücknahme und Wiederholung. Für die ODT-Testdateien benötigt `python3 qa/word-selection.py` zusätzlich eine lokale Installation von LibreOffice.

### Schutz der Tabellenstruktur im Writer-Labor

Native Änderungen werden vor der Übernahme zusätzlich auf Zellgrenzen, Absatzanzahl in Zellen, Verschachtelung und Verbindungen geprüft. 77 Node-Tests bestanden lokal. In Chromium wies Writer die simulierte Verschiebung eines DOCX-Absatzes in die Nachbarzelle zurück. Die heruntergeladene Arbeitskopie blieb bytegleich, der Entwurf blieb verfügbar. Ohne die simulierte Verschiebung waren Ersetzen, Rücknahme und Wiederholung erfolgreich. Zusätzliche Absätze innerhalb einer Zelle werden vorsorglich abgewiesen. Komplexe verbundene Tabellen aus Fremddateien und die Erhaltung der Zellformate bleiben zu prüfen.

### Sichtbare Auswahl im Writer-Labor

Die Tastaturauswahl erscheint jetzt über den gerenderten Zeichen. LibreOfficeKit meldet die Rechtecke in Dokumentkoordinaten. Writer zieht den Seitenursprung ab und berechnet die Position für die aktuell dargestellte Seitengröße neu. Fehlen Angaben oder liegt ein Rechteck außerhalb der Seite, bleibt nur die Vorschau im Formular. Die Markierung verändert die Datei nicht.

Chromium bestätigte in ODT die Position an der Einfügemarke, die Breitenänderung zwischen „e“ und „ße“ sowie das Entfernen der Markierung bei Aufhebung, Ersetzen und Löschen. Die DOCX-Probe prüft zusätzlich Schriftpixel unter der Markierung und die Position bei 650 und 1280 Pixel Fensterbreite. 75 Node-Tests bestanden lokal. Bei automatischem Zeilenumbruch in einer DOCX-Zelle bestätigte Chromium zwei getrennte Markierungsflächen. Gemischte Schreibrichtungen bleiben zu prüfen.

### Tastaturauswahl im Writer-Labor

Nach verifizierter Eingabe markieren Umschalt+← und Umschalt+→ Zeichen, mit Strg auch Wortbereiche. Die Auswahl erscheint als Textvorschau am Eingabefeld. Vor einer Änderung markiert LibreOfficeKit den Bereich ausgehend vom ursprünglichen Anker erneut und vergleicht den Text. Der Browser überprüft anschließend den gesamten Absatztext des Dokuments, die Anzahl der Absätze und die Objekte. Bei einer Abweichung bleibt die Arbeitskopie unverändert.

Der erste Chromium-Test zeigte eine falsche Cursorposition nach Rücknahme. Der Verlauf stellt jetzt den Ausgangspunkt der Auswahl wieder her. Chromium bestätigte Verkleinern, Aufheben, Kopieren von „ße“, Ersetzen von „Grüße“ durch „Wien“, Löschen und Rücknahme. Die ODT-Dateiprüfung verglich auch das verbleibende Leerzeichen. 74 Node-Tests bestanden lokal. Die native Auswahl ist auf 500 UTF-16-Codeeinheiten innerhalb eines Absatzes ohne Tabulator beschränkt. Mehrdeutige Mausauswahl und Absatzwechsel bleiben offen. Die direkte Zeichenformatierung ist im aktuellen Prüfstand beschrieben.

### Bilder und Formen an der Folie ausrichten

Die PPTX-Bearbeitung bietet für bewegliche Objekte sieben Ausrichtungen. Seitenränder und einzelne Achsen ändern nur die gewählte Koordinate. Die Folienmitte zentriert beide Achsen. Chromium prüfte alle sieben Varianten nach Skalierung auf 150 Prozent sowie das Zurücksetzen. python-pptx bestätigte die exakte Mitte bei unveränderter Objektgröße. Die übrigen Objekte behielten ihre Geometrie, alle Paketteile außerhalb der geänderten Folie blieben bytegleich. Die unabhängige Impress-Probe bestätigte Position und Abmessungen von Bild, zentriertem Bild und zurückgesetztem Bild mit weniger als einem PDF-Punkt Abweichung pro Wert. Die schematische Ansicht zeigt ausschließlich unterstützte Objekte.

Die ergänzende Desktop-Prüfung mit LibreOfficeDev 26.8 bestätigte auch die zehn Tabellenkonvertierungen aus dem vorherigen Chromium-Gesamtlauf. Dazu gehören die 39 Zahlen- und Datumsmasken, die Berechnung nach Verschieben von Zellen und Bezüge zwischen Blättern. Diese Probe ist getrennt von der Prüfung des neuen Textersatzes mit openpyxl und odfpy.

### Text in AlpineCalc ersetzen

Die Vorschau zählt die betroffenen Zellen des aktiven Blatts und nennt die ersten zwölf Adressen. Änderungen am Such- oder Ersatztext verwerfen die Vorschau. Die Übernahme prüft den Arbeitsmappenstand und die Größenlimits vor dem ersten Schreibzugriff. Zellgestaltung und Zahlenformate bleiben erhalten. Die gesamte Aktion ist gemeinsam rückgängig zu machen.

Ein erster lokaler Versuch blockierte den Modulstart durch einen Namenskonflikt in der Zahlenerkennung. Die Integration bindet die Funktion nun im selben Gültigkeitsbereich wie die Formelberechnung. Chromium bestätigte den Modulstart, Abbruch, erneute Vorschau, mehrere Treffer pro Zelle, Rücknahme, Wiederholung und lokales Öffnen. openpyxl und odfpy lasen den Ersatz „=1+2“ als Text, die Zahl 7 als Zahl und die Formel mit Ergebnis 14 als Formel. 73 Node-Tests bestanden lokal. Groß- und Kleinschreibung sind relevant. Das Ersetzen von Formeln und der blattübergreifende Ersatz sind nicht enthalten.

### Navigation im Writer-Labor

Nach verifizierter Eingabe springen Strg+↑ und Strg+↓ bei leerem Eingabefeld zum Anfang oder Ende desselben Absatzes. Die Engine muss den gesamten übersprungenen Text bestätigen und eine gültige Cursorposition liefern. Ein Tabulator, eine andere Absatzgrenze oder ein Weg von mehr als 500 UTF-16-Codeeinheiten verhindert den Sprung. Ein vorhandener Entwurf behält die normale Tastaturbedienung des Eingabefelds.

Im lokalen Chromium-Test bestätigte LibreOfficeKit den Sprung an den Anfang und zurück zum Ende eines ODT-Absatzes mit Umlauten. Danach funktionierten Rücknahme, Wiederholung und beide Wortlöschungen. Der gezielte Test prüfte auch die fortgesetzte Eingabe in DOCX. Die Node-Suite bestand mit 72 Tests. Sprünge über Absätze und die freie native Auswahl sind offen.

### Kopf- und Fußzeilen im direkten Writer-PDF

Der direkte PDF-Export setzte Text trotz unterschiedlicher Word-Abstände an dieselbe Position. Bei importierten Einzelabschnitten nutzt er nun den jeweiligen Abstand vom Blattrand, rechnet ihn für die Textgrundlinie um und begrenzt ihn auf den verfügbaren Seitenrand. Fehlt der Abstand, bleibt die bisherige PDF-Position erhalten. Ein einfacher Kopf- und Fußzeilentext blieb in DOCX, im ODT-Seitenstil, nach erneutem DOCX-Export und in der PDF-Suche erhalten.

Sichtbarer Abstand vom oberen und unteren Blattrand im lokalen Rastertest bei 72 dpi, in Punkten

| Word-Vorgaben in Twips | LibreOfficeDev | Browser vor der Änderung | Browser nach der Änderung |
|---|---|---|---|
| 0 und 0 | 2 und 2 | 41 und 24 | 3 und 2 |
| 720 und 720 | 38 und 38 | 41 und 24 | 39 und 38 |
| 815 und 375 | 43 und 21 | 41 und 24 | 44 und 20 |

Die sichtbaren Pixel hängen auch von Zeichen und Schriften ab. In diesen drei Beispielen unterscheiden sich die Abstände höchstens um einen Punkt. Mehrzeilige Inhalte, sehr schmale Ränder, abweichende erste Seiten und mehrere Abschnitte bleiben offen. 71 Node-Tests bestanden lokal.

### Oberer Seitenrand nach automatischem Seitenwechsel

Bei 621c178 fiel der Abstand nach dem letzten Absatz mit dem oberen Abstand des nächsten Absatzes zusammen. Das verschob die erste Zeile auf Folgeseiten um zehn Punkte nach oben. Writer misst die Position nach dem Verschieben erneut und gleicht den Fehlbetrag aus. Die Pixelprüfung im lokalen Chromium-PDF findet den ersten sichtbaren Text auf den Seiten 1, 2 und 4 jeweils bei 74 Punkten, zuvor bei 74, 64 und 64. Der obere Rand beträgt 72 Punkte.

Mit `python3 qa/office-writer-volume.py --strict-layout` stimmen lokal alle 600 Absatzanfänge, sechs Tabellenmarkierungen und 24 Seiten in den vier Ausgaben überein. Das gilt für die getestete Schriftumgebung und dieses Dokument. Andere Schriften, mehrspaltige Texte und Absätze über Seitengrenzen benötigen eigene Tests.

### Zeilenhöhe in Writer und im Browser-PDF

Bei importierten Absätzen mit Schriftart, Punktgröße und Zeilenfaktor misst Writer die normale Zeilenhöhe der Schrift im Browser. Der Faktor bleibt getrennt davon für den Office-Export erhalten. Auch die einheitlichen Zellinnenabstände gelten jetzt im Editor und im PDF. Chromium bestätigte die Messung vor und nach dem lokalen Wiederöffnen. In DOCX blieben 276 Einheiten und in ODT 115 Prozent erhalten.

Im Zwischentest für 621c178 ergaben alle vier Ausgaben 24 Seiten mit den sechs Tabellen auf denselben Seiten. Der [Absatzvergleich](../qa/office-writer-volume.py) zeigt jedoch, dass im Browser-PDF 133 von 600 Absätzen auf einer anderen Seite beginnen, erstmals Absatz 101. In den beiden von LibreOffice gerenderten Kopien beträgt die Abweichung null. Alle Wörter und die Schlussänderung sind vorhanden. Die anschließende Korrektur ist oben beschrieben.

### Tabellenabstände und Seitenumbruch

Die ersten beiden Absätze hatten in der DOCX- und ODT-Ausgabe von LibreOffice jeweils 24,8 Punkt Zeilenabstand. Die erste Abweichung zeigte sich an der Tabelle nach Absatz 50. Word verwendete aus der Standardvorlage vertikal 0 und horizontal 108 Twips. Der ODT-Export setzte an allen Seiten 0,1 cm ein. Eine Gegenprobe mit ausschließlich geänderten Bildabständen ergab weiterhin 25 Seiten. Die Korrektur der Zellinnenabstände allein ergab 24 Seiten.

Der Haupteditor übernimmt jetzt einheitliche Abstände aus der Word-Standardvorlage oder direkt an allen Tabellen gesetzte Werte. Er schreibt sie in DOCX und ODT. Die Gegenprobe DOCX → ODT → DOCX bestätigte auch nach erneutem Einlesen die vier Werte. Gemischte Tabellen und abweichende Zellen wurden im Chromium-Test von der Übernahme als gemeinsamer Standard ausgeschlossen. 70 Node-Tests bestanden lokal. Im langen synthetischen Test erhielten Original, DOCX-Kopie und ODT-Kopie in LibreOfficeDev jeweils 24 Seiten. Alle sechs Tabellenmarkierungen standen auf den Seiten 2, 6, 10, 14, 18 und 22. Das Browser-PDF blieb bei 22 Seiten. Identische Seitenzahlen belegen keine vollständige Layouttreue. Komplexe Vorlagen und unterschiedliche Zellabstände bleiben offen.

### Abstände von Kopf- und Fußzeilen in DOCX

Der [Prüfbericht zu 5b3400f](../qa/ABNAHME-030.md) zeigte feste Abstände von 200 Twips nach dem Export. Der Haupteditor übernimmt jetzt für Word-Dateien mit einem Abschnitt beide vorhandenen Abstände getrennt als ganze Twips von 0 bis 31.680. Bei fehlenden oder ungültigen Werten sowie mehreren Abschnitten gilt weiterhin die bisherige Vorgabe. Der Offline-Cache berücksichtigt Änderungen des Word-Exportmoduls.

Chromium und python-docx bestätigten nach Bearbeitung, Speichern und erneutem Öffnen die Kombination 0 und 815 sowie im langen DOCX-Dokument zweimal 720. Die Desktop-Gegenprobe fand weiterhin alle Wörter und sechs Bilder. Die 24 DOCX-Seiten, 25 ODT-Seiten und 22 Seiten im Browser-PDF blieben unverändert. Mehrere Abschnitte, tatsächlicher Kopfzeileninhalt und identischer Umbruch über die Formate bleiben offen.

### Importprüfung für Feldanweisungen

Der gemeinsame Import prüft jetzt auch Word-Felder in Dokument und Kopfzeile sowie weitere aktive OpenDocument-Elemente. Die lokale Chromium-Probe prüfte normale Seitenfelder, ein Seriendruckfeld und Text als positive Fälle. Eine externe Bildanweisung, ein aufgeteiltes Textfeld zum Nachladen und eine DDE-Verbindungsdeklaration wurden abgelehnt. Die Beispiele enthalten keine aktiven Nutzdaten. Andere Namensräume und Feldvarianten sind nicht vollständig geprüft.

Das Writer-Labor bestätigte mit LibreOfficeKit DOCX-Folgetext und ODT mit Wortlöschung sowie Rücknahme. Die separate Browserprüfung für lokale Daten meldete ausschließlich GET-Anfragen an denselben Ursprung und keine Testmarkierung in URLs oder Kopfzeilen. Das ausgewählte Original blieb erhalten. 68 Node-Tests bestanden lokal.

Zwei Builds von ecec5db mit derselben archivierten Basis und getrennten npm-Installationen ergaben 466 bytegleiche Dateien. Der SHA-256-Wert der Prüfsummenliste lautet `601de35871fb10d8c580eb0b7945b45153124860ee3438b9f00763e9ad4a5cc8`. Er gilt nur für diesen Entwicklungsstand vor der erweiterten Feldprüfung. Alle drei npm-Audits waren ohne Befund. [Wiederholungsmessung und Offline-Tabellen](../qa/WEB-030.md) sind getrennt dokumentiert.

### Beschriftungen in Draw

Einzeiliger Text ist in der Objektliste wählbar und über den Dialog änderbar. Beschriftungen liegen getrennt vom alten Formenfeld und tragen ihre Position in der Reihenfolge. Lokal bestanden 68 Node-Tests. Chromium prüfte abgelehnte Platzierung außerhalb der Fläche, Bearbeitung, Rücknahme, Wiederholung, Anordnung und erneutes Öffnen. Die XML-Prüfung bestätigte Text und Reihenfolge im SVG. Pillow fand die Beschriftung im PNG. Der Rückwechsel auf 0.2.13 mit Textobjekt, Notizbild und Folientabelle erhielt alle zwölf Projekte und die wiederhergestellten Kopien. Die alte Darstellung kennt diese Merkmale nicht. Schriftunterschiede zwischen Systemen können die Textbreite verändern.

Die [GitHub-Prüfung für Slides](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52843376025) und die [für Calc](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52843735804) bestanden einschließlich Firefox und WebKit. Die Matrix enthält weiterhin Teilumfänge. Die Existenz einer Basisfunktion bedeutet keine Abnahme.

### Ein lokales Bild je Notizseite

Der Notizeditor verwendet die Größen- und Typprüfung der Folienbilder. Nur die normalisierte PNG-Kopie wird gespeichert. Die Vorschau zeigt sie separat vom als Text behandelten HTML. Der Markdown-Export kodiert Sonderzeichen im Alternativtext und bettet die Bilddaten ein. Unterstützung durch fremde Markdown-Programme ist offen.

Lokales Chromium prüfte Entfernen, Rücknahme, erneutes Öffnen, Vorschau, Markdown und die vorhandene Textbearbeitung mit 2.500 Zeilen. Pillow las aus der Markdown-Datei ein PNG mit 480 × 240 Pixeln und der erwarteten Farbe. Die Rückkehrprobe mit Notizbild erhielt alle zwölf Projekte, die Sicherungseinträge und die Inhalte der zwölf wiederhergestellten Kopien. Bilder werden im alten Notizeditor nicht angezeigt.

### Rückkehr und Touch für die neuen Tabellen

Der [aktuelle Prüfbericht](../qa/ABNAHME-030.md) ordnet Funktionen und Nachweise den zehn Berichtsbereichen zu. Der erweiterte lokale Test für a47694d bestätigte beim Wechsel auf 0.2.13 zwölf unveränderte Projekte und die Wiederherstellung als zwölf unabhängige Kopien. Dazu gehörten eine Folientabelle mit führender Null und die geänderte Stapelreihenfolge in Draw. Die Datenprüfung belegt keine Darstellung der neuen Merkmale in der alten Version. Die [simulierte Touch-Bedienung](../qa/WEB-030.md) bestand mit Folientabelle und Rückkehr zur Textfolie in beiden Größen.

### Auswahl als Excel-Tabelle

Der Export baut eine separate Arbeitsmappe nur aus den Werten des gewählten Bereichs. Der Test wählte C2 bis D4 und prüfte mit openpyxl den Tabellennamen „Daten“, den Filter A1 bis B3, die Überschriften, das Streifenmuster und das numerische Ergebnis 10. Das nicht gewählte Feld A1 fehlte in allen Teilen der Ausgabedatei. Die Formel blieb in Calc bearbeitbar. LibreOfficeDev konvertierte die Datei zu ODS mit gleichem Datenbankbereich, eingeschalteten Filtern und denselben Werten. Lokal bestanden 67 Node-Tests. Die Tabellenstruktur bleibt auf den Export beschränkt. Strukturierte Verweise und Tabellenfilter im Editor sind offen.

### Tabellen aus Calc in Slides

Die native Folie speichert die Tabelle als tabulatorgetrennten Text mit einer zusätzlichen Darstellungsoption. Das vermeidet einen zweiten Datenbestand. Das Dialogfeld prüft fehlende Spalten, Überschriften und Größen vor der Übernahme. Bild und Tabelle schließen sich aus. Die [Bedienung und Grenzen](README.md) gelten für die native Folie. Eine allgemeine Bearbeitung importierter Tabellen ist offen.

Lokales Chromium bestätigte eine abgelehnte unvollständige Zeile, Umwandlung zu Text, Rücknahme, erneutes Öffnen, Präsentation und HTML-, PPTX- und PDF-Ausgabe. python-pptx las sechs Tabellenzellen und die getrennte Notiz. Impress wandelte die PPTX-Datei unabhängig in ein PDF und eine ODP-Datei um. Beide PDF-Dateien enthielten dieselben sichtbaren Werte ohne Notiz. Das ODP-XML enthielt sechs Zellen mit identischen Zeichen einschließlich der führenden Null in „012“. 66 Node-Tests bestanden lokal.

### Browserprüfungen und Quellarchiv

Der [Lauf für 03f068a](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52841836203) bestätigte den Zeilenumbruch nach der zweiten Messung auch in Firefox und WebKit. Der [native Lauf für 491dbf8](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52842432291) bestätigte das Löschen von Wortbereichen und die Prüfung beider ODT-Dateien. Das [Quellarchiv](LICENSE-REVIEW.md#quellarchiv-für-browser-und-worker) für den Konverter ist lokal in Chromium abrufbar. 65 Node-Tests, der Abgleich der zwölf TypeScript-Dateien und der statische Start mit neuem ODT bestanden. Der vollständige Lizenznachweis bleibt offen.

### Wortbereiche im Writer-Labor löschen

Strg+Rücktaste und Strg+Entf wirken bei leerem Eingabefeld nach einer bestätigten Einfügung bis zum Ziel des jeweiligen Wortsprungs. Vor dem Löschen muss die native Auswahl exakt stimmen. Danach müssen Absatztexte, Absatzanzahl und erfasste Objekte der erwarteten Änderung entsprechen. Keine Überschreitung von Absatzgrenzen oder Tabulatoren, höchstens 64 UTF-16-Codeeinheiten. Satzzeichen und Leerraum innerhalb des Bereichs werden mit entfernt.

Lokales Chromium mit LibreOfficeKit löschte „Grüße“ aus „Österreich – Grüße“ von beiden Seiten. Der separate XML-Test beider ODT-Downloads bestätigte den übrigen Text einschließlich des Leerzeichens hinter dem Gedankenstrich. Strg+Z stellte den Bearbeitungsstand mit Cursor wieder her. Mehrdeutige Einfügepositionen und komplexe Layouts bleiben offen.

### Zeichenobjekte auswählen und anordnen

Draw zeigt die Objekte von hinten nach vorne in einer Liste. Neue Striche und Änderungen der Reihenfolge teilen sich einen Verlauf. Die Projektdaten behalten ihr bisheriges Format. Der lokale Chromium-Test prüfte Auswahl, beide Richtungen, Rückgängig, Wiederholen und erneutes Öffnen. Ein unabhängiger XML-Test prüfte die Reihenfolge im SVG ohne Auswahlmarkierung. Alle 64 Node-Tests bestanden. Freies Verschieben, Drehen und Mehrfachauswahl bleiben offen.

### Offline-Speicher und Leistung

Die Offline-Einrichtung speicherte die vier Tesseract-Module doppelt. Der Build vergleicht Worker und alle vier eingebetteten Binärdateien mit den festgelegten npm-Paketen. Der Cache enthält nur die vier eigenständig lauffähigen Skripte. Die separaten WASM-Dateien bleiben auf dem Server. Die Summe der unkomprimierten Dateien für den Cache sank lokal von 65.080.932 auf 52.447.447 Bytes, also um 19,4 Prozent. Die tatsächliche Übertragungs- und Speichergröße hängt vom Browser und vom Server ab.

Eine veränderte Testkopie stoppte den Build. Der Offline-Test mit 377 Einträgen bestätigte Texterkennung in fünf Sprachen, Folien-PDF und eine gespeicherte Notiz. Die Rückkehrprobe erhielt alle zwölf Projekte und Sicherungseinträge. Die [lokale Messreihe](../qa/WEB-030.md) dokumentiert 18 Starts, zehn bearbeitete Folien je Lauf und simulierte Berührungen in allen sechs Modulen.

### Zweite Messung für Calc in Firefox

Der [Folgelauf](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52840874127) zeigte bei 53 Zeichen eine erste Messung von 32 Pixeln und danach 85 Pixel Inhalt in der weiterhin 32 Pixel hohen Zelle. Die Zelle hatte keinen Fokus. Calc misst jetzt einmal im nächsten Bild nach. Abgeschalteten Umbruch, zwischenzeitliche Änderungen und entfernte Felder überspringt die zweite Messung. Der Node-Test simuliert die verzögerte Höhenänderung, der Chromium-Test prüft die tatsächliche Zelle.

### Textumbruch nach Rückkehr in das Eingabefeld

Im [Browserlauf für a0b15c1](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52839697986) überschritt Firefox im Test für Zellgestaltung die Wartezeit für die geänderte Zellenhöhe. Chromium und WebKit meldeten dort keinen Fehler. Die Aktualisierung ließ die fokussierte Zelle aus, um Entwürfe zu schonen. Jetzt wird beim Formatwechsel auch ihre Höhe gemessen, ohne den Entwurf durch einen berechneten Wert zu ersetzen. Der Test kontrolliert nach zwei Bildwechseln dieselbe Mindesthöhe und gibt bei Abweichung die tatsächlichen Maße aus. Ein Regressionstest simuliert eine fokussierte Zelle mit abweichendem Entwurf. Alle 63 Node-Tests bestanden lokal.

### Vergleich der Entwicklungsbuilds

Bei zwei Builds in verschiedenen Verzeichnissen unterschieden sich vier Signatur-Worker und dadurch der Cache-Schlüssel in `sw.js`. esbuild schrieb relative Pfade zum temporären Archiv in Kommentare und einen Funktionsnamen. Der Build vereinheitlicht diese Angaben für die vorab geprüften Quelldateien. Zwei lokale Ausgaben auf derselben Linux-Maschine mit verschiedenen Verzeichnissen enthielten danach dieselben 464 Dateien. SHA-256 der lokalen Liste `web.sha256` war `2f96cf96ad7fe7f892bcaf82cff1e4de91e3b61c1c162f6da8d0a65aacc5de5c`. Der Vergleich mit dem ursprünglichen Build erkannte alle fünf Abweichungen. Die Prüfung ist auf diese Entwicklungsfassung begrenzt.

Die Signaturtests mit synthetischen Schlüsseln bestanden für einzelne und mehrere Revisionen einschließlich unabhängiger Kontrolle mit OpenSSL. Das lokale Inventar erfasste 89 Installationen und 92 Hinweispfade. In zwölf Paketversionen fehlte ein eigenständiger Hinweis im Paketstamm. Die [Lizenzprüfung](LICENSE-REVIEW.md) bleibt offen. npm audit meldete für beide Labore und die PDF-Werkzeuge keine bekannten Treffer. Der [Draw-Integrationstest](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52838968974) bestand.

### Calc-Diagramme und automatischer Textumbruch

Chromium erzeugte Balken und eine Linie aus einer Auswahl mit den Werten −5, 0 und einem berechneten Ergebnis von 10. Die unabhängige SVG-Prüfung bestätigte Beschriftungen, Nulllinie und Größenverhältnisse. Das Ergebnis ist eine eigenständige Grafik. Eine Einbettung in Arbeitsmappen und die Bearbeitung fremder Diagramme bleiben offen.

Der automatische Textumbruch ließ den Zellwert beim Umschalten unverändert. ODS, XLSX und die Konvertierung mit LibreOfficeDev 26.8 von ODS nach XLSX erhielten die Einstellung zusammen mit Schrift, Farben, Rahmen, Ausrichtung, Formel und Zahlenformat. 62 Node-Tests bestanden lokal. Der [Notes-Lauf](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52838566959) war erfolgreich.

### Draw und lange Stiftbewegungen

Ab 5.000 Messpunkten überschrieb Draw beim Weiterzeichnen bisher den zweiten Punkt des Stiftpfads. Die Korrektur reduziert bei Bedarf die Zahl der Zwischenpunkte. Ein Test über 25.000 Punkte prüfte Reihenfolge, Anfangsrichtung und Endpunkt. Dabei können Details eines sehr langen Strichs vereinfacht werden. Die lokale Suite bestand alle 60 Node-Tests.

Chromium prüfte die gestrichelte Kontur eines gefüllten Rechtecks, Rücknahme, Wiederholen, erneutes Öffnen und einen gepunkteten Stiftstrich. Die SVG-Struktur, die Pixel des PNG und das mit Poppler gerenderte PDF bestätigen Füllung und Strichlücken. Die spätere Bearbeitung einzelner Objekte ist oben beschrieben.

Der [GitHub-Test mit den beiden Schwärzungsverfahren](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52837792314) war erfolgreich.

### Markdown und lange Notizen

Notes speichert die [neuen Formatierungen](README.md#notizen) im bisherigen Textfeld. Bei 2.500 Zeilen überschritten sowohl das direkte Befüllen als auch der Tastatureingabetest die Testfrist. Große mehrzeilige Einfügungen ab 8.192 Zeichen nutzen jetzt eine eigene Ersetzung im markierten Bereich. Das simulierte Einfügeereignis mit CRLF dauerte in Chromium lokal unter einer Sekunde. Eingabe über andere Wege und die echte mobile Zwischenablage sind damit nicht geprüft.

Die Probe bestätigte den verbleibenden Text hinter der Auswahl, Rücknahme, Wiederholen, zwei Seiten nach erneutem Öffnen, Markdown-Vorschau, Tabelle, unverändert sichtbare HTML-Zeichen, Export und die bestehende Wiederherstellung nach einer abgebrochenen Sicherung. Alle 59 lokalen Node-Tests bestanden. Die [GitHub-Prüfung der Folienbilder](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52837042807) und die [Offline-Prüfung der Lizenzhinweise](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52837400795) waren erfolgreich.

### Schwärzung in AlpinePDF

Zwei entgegengesetzt gezogene Markierungen verdeckten Text und Formularfeld in einem synthetischen PDF. Die gespeicherte Bildkopie enthielt keine extrahierbare Schrift, die OCR-Kopie nur das sichtbare Wort PUBLIC. Poppler und Pillow bestätigten schwarze Pixel sowohl beim Rendern als auch im extrahierten Seitenbild. Formularfeld, Annotation, ursprünglicher Titel und Anhang waren in beiden Kopien nicht mehr vorhanden. Die Quelldatei blieb bytegleich. Gedrehte Seiten, abweichende Ausschnitte, Ebenen und weitere Sprachen sind separat zu prüfen.

Der [Calc-Integrationstest](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52836573423) einschließlich der neuen Farben und Rahmen war erfolgreich.

### Offline-Hinweise zur PDF-Schriftbibliothek

Der [Bündelvergleich](LICENSE-REVIEW.md#pdf-schriftbibliothek) bestätigte den unveränderten Stand und wies eine abweichende Testkopie ab. Im lokalen Offline-Test standen die Lizenzhinweise nach der Installation zur Verfügung. Chromium speicherte eine Notiz, erzeugte ein Folien-PDF mit lokaler Schrift und erkannte fünf Testwörter in fünf Sprachen. Die Offline-Prüfung deckt weder alle Browser noch den realen Pages-Server ab.

### Bildposition und Größe in Slides

In Chromium wechselte das Bild von rechts nach links. Rücknahme und Wiederholen stellten 100 und 75 Prozent wieder her. Nach erneutem Öffnen zeigte der Editor die gewählten 50 Prozent links vom Text, ebenso die Präsentation und HTML. python-pptx und Poppler bestätigten die neue Position, das unveränderte Seitenverhältnis und den Abstand zum Text. Das 480 × 240 Pixel große Bild blieb in PPTX mit Alternativtext erhalten. Im PDF ergab sich ein Bildrechteck von 184 × 92 Punkten. Freies Ziehen nativer Bilder und mehrere Bilder pro Folie bleiben offen.

Die [LibreOffice-Prüfung](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52835793205) und die [Web-Integration](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52835793285) für die Wortsprünge waren erfolgreich.

### Farben und Rahmen in Calc

Unter **Format → Zellgestaltung** sind fünf Schriftfarben, fünf Hintergrundfarben und ein dünner Rahmen um jede ausgewählte Zelle verfügbar. Alle 25 Kombinationen erreichen mindestens 4,5 zu 1 Kontrast. Chromium prüfte Bereich, gemischte Auswahl, Zurücksetzen, Rücknahme, ODS und XLSX. openpyxl und odfpy bestätigten Schrift, Füllung, Rahmen und die Formel mit Prozentdarstellung. Bei der Konvertierung mit LibreOfficeDev 26.8 von XLSX nach ODS änderte sich die dünne Linie von 0,75 auf 0,74 Punkt und fehlte beim erneuten Öffnen. Beide Werte werden jetzt erkannt. Nach der Korrektur zeigten beide Konvertierungsrichtungen im Browser den Rahmen, beide Farben und 300,00 Prozent.

Die lokale Rückkehrprobe erhielt zwölf Projekte einschließlich des neuen Calc-Stils und ihrer Sicherungen. 0.2.13 zeigt die neuen Formate nicht an. 57 Node-Tests bestanden. Der [Writer-Importtest](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52835463694) bestand in allen drei Linux-Browsern.

### Wortweise Navigation im LibreOffice-Labor

Strg+← und Strg+→ bewegen die Einfügemarke im leeren Eingabefeld nach bestätigter Eingabe. Die Engine selektiert den Weg in einer temporären Sitzung. Nur bei exakter Textübereinstimmung und gültigem Cursorrechteck wird die Position übernommen. Die Arbeitskopie bleibt beim Sprung unverändert. Tabulatoren, Absatzgrenzen und mehr als 64 UTF-16-Codeeinheiten begrenzen die Bewegung. Gedrückthalten, gemischte Schreibrichtungen und physische Mobilgeräte bleiben offen.

Der lokale Chromium-Test sprang im neuen ODT über „Österreich“ und über „die“ im letzten Absatz von „Über die“ in beide Richtungen. Die Marke kehrte jeweils zur Ausgangsposition zurück. Die anschließende Eingabe und das Rückgängigmachen bis zum leeren Dokument wurden geprüft. 56 lokale Node-Tests bestanden. Der [Lauf für lange Dokumente](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52834401914) bestand unter Linux in Chromium, Firefox und WebKit.

### Längere Writer-Dokumente und beschädigte Bilder

Bei einem fehlenden Medieneintrag im DOCX legte Writer bisher trotz Bildverlust eine lokale Kopie an. Der [Vergleich beim Import](README.md#office-import-und-grenzen) erkennt in der Probe null von einem erwarteten Bild. Chromium prüfte Abbruch ohne neuen Eintrag sowie bewusstes Öffnen mit vollständigem Schlussabsatz. Eine solche Kopie enthält das fehlende Bild auch nach erneutem Speichern nicht.

Vor der Korrektur erzeugte der Haupteditor aus einem DOCX mit defektem PNG ein PDF ohne das Bild. Der Direktexport prüft jetzt alle enthaltenen Bilder vor der Seiteneinteilung. Bei einem Dekodierungsfehler nennt Writer die Bildnummer im Abschnitt und bricht ohne Download ab. Die Prüfung umfasst Bilder, die nach dem Import im Editor vorhanden sind.

Auch ODT meldete Erfolg trotz des defekten Bilds. DOCX und DOTX brachen mit einer englischen Browsermeldung ab. Writer prüft jetzt auch für diese drei Formate und HTML den für die Ausgabe vorgesehenen Inhalt. In Chromium stoppte jeder der fünf Downloads mit einer konkreten Fehlermeldung. Nach dem Löschen per Entf bestätigte odfpy den vollständigen Text und die vier Tabellenzellen in der ODT-Kopie.

Chromium öffnete ein DOCX mit 600 nummerierten Absätzen, sechs Tabellen und sechs Bildern im lokalen Versuch in 2,6 Sekunden. Nach der Schlussänderung, lokalem Wiederöffnen und drei Exporten verstrichen insgesamt 16 Sekunden. python-docx, odfpy und Poppler bestätigten alle 600 Markierungen in Reihenfolge, die Umlaute und den neuen Schluss. DOCX und ODT enthielten jeweils alle Tabellen und Bilder. Das PDF hatte 22 Seiten. Dies ist ein Test der Dokumentstruktur mit kleinen Bildern, kein Nachweis für große Medienbestände.

LibreOfficeDev 26.8 konvertierte im gemeinsamen Prüflauf drei XLSX- und sieben ODS-Dateien einschließlich der neuen Schriftprobe. Der [GitHub-Test mit abgeschirmten HTML-Ausgaben](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52832963262) bestand.

### Lokale Verarbeitung und Browserzugriff

Der Test `node local-data.mjs` startete alle sechs Module in einem frischen Chromium-Profil ohne freigegebene Berechtigungen. Eingaben in Writer, Calc, Slides und Notes lösten keine beobachteten HTTP-Schreibzugriffe oder Anfragen an fremde Server aus. Der synthetische Text erschien weder in URLs noch in den kontrollierten Anfrageköpfen. Nur die beabsichtigte DOCX-Auswahl öffnete den Dateidialog. Der Export enthielt Änderungen, die ausgewählte Quelldatei blieb bytegleich.

Der Test blockiert Service Worker, überwacht Zugriffe auf Datei- und Ordnerauswahl, Zwischenablage, dauerhaften Speicher, Medien und Benachrichtigungen und bricht unerwartete Netzwerkanfragen ab. Er deckt keine bewussten Freigaben, direkten Schreibzugriffe über Dateihandles, weiteren Browser oder alle Funktionen ab.

### Gemeinsame Sicherung aus mehreren Tabs

Der alte Export las ausschließlich die beim Laden des Tabs gefüllte Projektliste. Nachträglich in anderen Tabs gespeicherte Dokumente konnten fehlen. Die Gesamtsicherung liest jetzt direkt aus IndexedDB. Nach Bestätigung können zusätzlich die noch ungespeicherten Entwürfe des aktuellen Tabs aufgenommen werden. Der Download ist unverschlüsselt. Fremde Sicherungen bleiben auch mit Prüfsumme ein Risiko.

Der Chromium-Test öffnete zuerst die Einstellungen und erstellte anschließend in einem zweiten Tab sechs Projekte. Ein unabhängiger Vergleich mit Node bestätigte die SHA-256-Prüfsumme und den vollständigen Inhalt. Eine geänderte Datei wurde abgelehnt, eine alte Sicherung nach Warnung abgebrochen und die gültige Datei als sechs zusätzliche Kopien übernommen. Die Originaldaten blieben unverändert. Alle 55 Einzeltests bestanden, darunter Ablehnung falscher Reihenfolge, fehlender Dokumente und ungültiger Prüfsummen sowie die getrennte Sicherung ausstehender Schreibvorgänge.

Nach der Rückkehr zu 0.2.13 las die ältere Version offline eine neue Gesamtsicherung und legte zwölf unabhängige Kopien mit identischem Inhalt an. Die älteren Versionen prüfen die neue Prüfsumme nicht. Der Test vergleicht gleichnamige Projekte anhand ihres Inhalts, da zufällig erzeugte IDs die Reihenfolge ändern.

Die [GitHub-Integration der Schrifthinweise und Folienbilder](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52832251848) und der [Durchlauf mit aktualisierten Entwicklungsworkflows](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52832542230) bestanden.

### HTML-Ausgabe und Entwicklungsworkflows

Die eigenständigen HTML-Dateien von Writer und Slides begrenzen durch eine Content Security Policy unter anderem Skripte, externe Ressourcen, Basisadressen und Formularversand. Inline-Stile und eingebettete Bilder bleiben zulässig. Der Chromium-Test liest die exportierten Dateien und stellt ihren Inhalt in einem leeren Offline-Kontext dar. Text mit spitzen Klammern blieb Text, beide PNG-Dateien waren lesbar. Die Präsentation enthielt den Alternativtext und keine Sprechernotizen. Es gab keine HTTP-Anfragen. Der direkte Start über `file://` war in der Cloud gesperrt. Die Prüfung deckt weder alle Browser noch die gesamte Importverarbeitung ab.

Nach dem [Fehllauf im kombinierten Testskript](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52831947161) haben die Bildtests einen eigenen Gültigkeitsbereich für Variablen. GitHub prüft die Syntax vor dem Build. Der vollständige lokale Chromium-Durchlauf einschließlich aller unabhängigen Formatprüfungen bestand.

Die Entwicklungsworkflows verwenden feste Commit-IDs der offiziellen GitHub-Aktionen mit Node 24, Lesezugriff auf Inhalte und keine dauerhaft gespeicherten Checkout-Zugangsdaten. Die [Engine](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52832542149), der [Calc- und Slides-Test](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52832542164) und der [Schriftabgleich](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52832542207) bestanden damit. Der produktive Pages-Workflow blieb unverändert.

### Quellenhinweise im Writer-Labor

Der Fußbereich verlinkt ein durchsuchbares [Verzeichnis der eingebetteten Schriftdateien](../libreoffice-lab/licenses/Embedded-fonts.txt). Die Prüfung gleicht die 137 Einträge mit der verteilten Engine ab. Fehlende Lizenzfelder sind im Verzeichnis gekennzeichnet. Die [Lizenzprüfung](LICENSE-REVIEW.md) bleibt offen. Der [GitHub-Test des Haupteditors](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52831128980) mit Bild, Tabelle und bearbeiteten Dokumenten bestand.

### Bilder in nativen Präsentationen

Chromium wies eine als PNG bezeichnete SVG-Datei ab, fügte ein PNG ein und prüfte Entfernen, Rücknahme, lokales Öffnen, Präsentation und Wechsel auf ein JPEG. Das Hochformat wurde von 600 × 1200 auf 512 × 1024 verkleinert. PPTX und das gerenderte PDF zeigten das Testbild im Seitenverhältnis 2 zu 1 rechts neben dem Text. Die Notiz stand in der PPTX-Datei und blieb in Präsentation, HTML und PDF verborgen. HTML enthielt das Bild und PPTX den Alternativtext. Die Rückkehrprobe erhielt die Testprojekte samt Bild und Zellgestaltung auch nach Offline-Start der älteren Version. 0.2.13 zeigt die neuen Eigenschaften nicht an. Bearbeitung der neuen Daten in älteren Versionen ist nicht abgenommen.

Alle 53 Einzeltests und der [XLSX-Integrationstest](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52830608558) bestanden. Die lokale Gesamtprüfung der sechs Module mit frisch erzeugten Daten bestätigte auch die Writer-Dateien.

### Haupteditor von Writer mit bearbeiteter Tabelle

In Chromium öffnete Writer ein synthetisches DOCX mit Umlauten, fettem und kursivem Text, vier Tabellenzellen und einem PNG. Die Ergänzungen in der letzten Zelle und im Schlussabsatz blieben nach dem lokalen Wiederöffnen und nach dem Export in DOCX und ODT erhalten. python-docx und odfpy prüften die Dokumentstruktur. Poppler bestätigte den durchsuchbaren Text und die Bildfarbe im gerenderten PDF. Der Test deckt ein einseitiges Dokument ab. Komplexere Layouts und umfangreiche Fremddateien bleiben offen.

Der [ODS-Test der Schriftgestaltung](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52830077110) bestand auf GitHub. Bei der lokalen Prüfung nach erneuter Erzeugung der Eingabedateien müssen auch alle Browserausgaben neu erzeugt werden. Der Vergleich unveränderter XLSX-Bestandteile erfasst auch abweichende Erstellungszeiten in den Metadaten.

### Direkte XLSX-Datenkopien mit Schriftgestaltung

Chromium und openpyxl bestätigten Schriftart, Größe, Fett, Kursiv, Unterstreichung und Ausrichtung in der direkten XLSX-Datei. Geprüft sind auch das berechnete Ergebnis einer Prozentformel sowie eine formatierte leere Zelle außerhalb des befüllten Bereichs auf dem zweiten Blatt. LibreOfficeDev konvertierte die erste Datei in ODS. Die Formel, der Zahlenwert 3 und die Schrifteigenschaften blieben in der Datei erhalten. Der Import berücksichtigt eine begrenzte Auswahl an expliziten Zellstilen. Die separate Layoutkopie lehnt neue Schriftgestaltung weiterhin ab. Der [GitHub-Test der nativen Gestaltung](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52829435500) bestand.

### ODS mit Schriftgestaltung

Calc kombiniert Zahlen- und Textstile und prüft vor der Ausgabe die unterstützten Eigenschaften durch Wiedereinlesen. Chromium und odfpy bestätigten einen zentrierten Titel, eine rechtsbündige Prozentformel und eine rechtsbündige Leerzelle. LibreOfficeDev 26.8 übernahm im ersten Versuch die Ausrichtung der Formel als Automatik. Mit expliziter fester Ausrichtung und den ODF-Werten `start` und `end` bestätigte openpyxl nach der LibreOffice-Konvertierung alle drei Ausrichtungen, Georgia mit 16 pt, Fett, Kursiv, einfache Unterstreichung, Formel und Prozentformat. Komplexe ODS-Stilvererbung bleibt offen.

### Calc-Schriftgestaltung im Projekt

Chromium prüfte Schriftart, Größe, Fett, Kursiv, Unterstreichung und horizontale Ausrichtung auf einem Bereich mit Text und Formel. Die Druckelemente erhielten die Formatierung ebenfalls. Die Probe umfasste Rückgängig, Wiederholen, lokales Wiederöffnen, gemischte Ausrichtung und Zurücksetzen. Die Formel lieferte durchgehend 3. CSV warnt vor dem Verlust der Schriftgestaltung. Die visuelle Druckabnahme bleibt offen. 51 automatisierte Einzeltests bestanden, darunter ungültige Projektdaten und das Verschieben der Formatierung mit Zeilen und Spalten.

LibreOfficeDev 26.8 konvertierte drei XLSX- und sechs ODS-Dateien. Die Überprüfung bestätigte Zeilenumbrüche, Wahrheitswerte, verschobene Bezüge, blattübergreifende Formeln, 39 Zahlenmasken und Datumswerte.

Die lokale Rückkehrprobe überschritt bei gleichzeitigem Neubau des Testverzeichnisses die Wartezeit für die Versionsanzeige. Ein weiterer Durchlauf mit unverändertem Build bestätigte die Rückkehr zu 0.2.13 einschließlich Offline-Start und unveränderten zwölf Projekten samt Sicherungen. Auch die erweiterte Wiederholung mit einer fett formatierten Calc-Zelle bestand.

### Writer auf statischen Webservern

Der [GitHub-Test mit statischem Projektpfad](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52828836417) bestand einschließlich Offline-Probe und Rückkehr.

Chromium startete das Labor über **Datei** unter dem lokalen Projektpfad `/AlpineOffice-Web/` ohne serverseitige COOP- und COEP-Header. Der Service Worker ergänzt die fehlenden Header gezielt für die Laborseite und ihre Worker. Die Hauptanwendung blieb ohne Isolation und lud beim Start keine Engine. Das Labor erstellte im separaten Tab ein ODT ohne Zugriff auf das Hauptfenster. Der ursprüngliche Text blieb in Writer erhalten. Explizite Servervorgaben blieben unverändert. Ein Erstaufruf des Labors ohne Isolation blockierte den Start vor dem Laden der Engine. Pages und weitere Browser sind gesondert zu prüfen.

Für den vorherigen Stand bestätigten GitHub Actions die [Slides-Bearbeitung](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52827145888), die [Entwurfssicherung](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52827569896) und die [Integration aller Module](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52827569877).

### Offene Eingabe im Writer-Labor sichern

Bei einem Entwurf bietet Strg+S die separate Sicherung an. Der Download beginnt erst nach Auswahl der Schaltfläche. Der Chromium-Test erzeugte einen für die native Übernahme zu langen Entwurf. Die Arbeitskopie im ZIP blieb bytegleich, der Text stimmte vollständig mit der Eingabe überein und die unabhängig berechnete SHA-256-Prüfsumme passte. Danach blieben Fokus und Entwurf erhalten. Bei einem simulierten Worker-Ausfall blieb die Sicherung ebenfalls verfügbar. Die ZIP-Datei ist unverschlüsselt und erfordert zur Wiederaufnahme eine manuelle Übernahme des Texts.

Die [GitHub-Integration](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52825097757) bestätigte den Barrierefreiheitstest. Auch [Bereichsauswahl](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52825655267) und [Speichern vor einem Fokuswechsel](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52826163467) bestanden die Integrationsläufe.

### Verlauf und Folienfarben in Slides

Chromium stellte die Reihenfolge nach dem Verschieben wieder her, entfernte ein Duplikat und holte eine gelöschte Folie einschließlich Sprechernotizen zurück. Eine neue Änderung verwarf die Wiederholung. Eine Zeichenfolge in den Notizen wurde als ein Schritt rückgängig gemacht und wiederholt. Abbrechen im Farbdialog beließ den Hintergrund unverändert. Nach dem Einfärben aller Folien und einem Folienwechsel stellte Rückgängig beide ursprünglichen Farben und die zuvor bearbeitete Folie wieder her.

Der Test exportierte den wiederhergestellten Stand als HTML, PDF und PPTX. Die neuen Funktionen betreffen das native Folienprojekt. Der gesonderte PPTX-Dialog behält seine eigenen Funktionen. Der Verlauf ist durch 40 Schritte und vier Millionen Zeichen je Richtung begrenzt. Das Speichern und Wiederöffnen des Projekts überträgt keinen Verlauf.

### Neuberechnung im vollen Calc-Raster

Chromium öffnete eine synthetische CSV-Datei mit 200 Zeilen und 26 belegten Spalten. Nach einer Eingabe in Z200 änderten sich A1 und die davon abhängige Zelle B1, während der Fokus in Z200 blieb. Nach dem Neuladen enthielten B1, Y200 und Z200 die erwarteten Werte 26, 5198 und 12. Vom Einlesen bis zur Verfügbarkeit des letzten Zellwerts vergingen in einem lokalen Lauf 1.334 ms. Das ist eine Einzelmessung ohne Leistungszusage.

Bei der Eingabe aktualisiert Calc die aktive Zelle und die Formeln. Format- und Strukturänderungen lösen weiterhin eine vollständige Aktualisierung aus. Für häufige Spracheinstellungen verwendet die Anzeige denselben Zahlenformatierer erneut. Der Test mit 5.200 Werten und zwei Formeln lässt keine Aussage über 5.200 voneinander abhängige Formeln zu.

### Speichern während der Eingabe in Calc

Vor der Korrektur zeigte die aktive Zelle B3 „Entwurf Ö“ und der Status „Lokal gespeichert“. Nach dem Neuladen war B3 leer. Jetzt stößt jede abgeschlossene Eingabe im Raster und in der Formelleiste die lokale Speicherung an. Der Chromium-Test wartet auf die Bestätigung, prüft den Fokus und lädt ohne vorherigen Zellwechsel neu. B3 und die Formel in A1 blieben erhalten. Ein mehrstelliges Ergänzen der Formel ließ sich in einem Schritt rückgängig machen und wiederholen. Die Rückkehr zum ursprünglichen Text =1+2 einer CSV-Zelle erhielt dessen Texttyp auch nach erneutem Laden.

Die neue Prüfung gilt nach Abschluss der lokalen Transaktion. Laufende Eingabekompositionen auf echten Mobilgeräten und die Schreiblast bei großen Arbeitsmappen bleiben zu prüfen.

### Bereichsauswahl und Kopieren in Calc

Der Chromium-Test markiert B2 bis D2 in umgekehrter Richtung per Umschalt+Klick. Strg+C liefert geschützten tabgetrennten Text, Strg+X löscht keine Einzelzelle aus der Markierung. Die Übernahme in ein neues Blatt erhält 00123 und den wörtlichen Text =1+2. Rückgängig und Wiederholen erfassen den ganzen Block. Die Bereichseingabe schlägt E3 bis F3 für die Zahlenformatierung vor und überträgt das berechnete Ergebnis 14 als Wert. Auch die Auswahl Y199 bis Z200 und das Aufheben mit Esc sind geprüft.

Die Bereichskopie gilt innerhalb einer geöffneten Arbeitsmappe für Werte. Die Übernahme relativer Formeln und das sichere Ausschneiden mit Nachführung von Bezügen sind offen. Bei der weiteren Entwicklung müssen überlappende Quell- und Zielbereiche, Blattwechsel und ein Abbruch vor dem Überschreiben berücksichtigt werden.

### Bedienbarkeit und Barrierefreiheit

Der erste Chromium-Lauf bei 1366 × 900 Pixeln meldete unter anderem 29 zu kleine Ziele im Writer-Startmenüband und ein Kontrastverhältnis von 2,81 zu 1 für Speichern im dunklen Modus in fünf Modulen. Das Startmenüband bleibt auf dem Desktop größer und lässt sich horizontal scrollen. Die Werkzeugnamen umfassen die Kurzbeschriftungen. Die Zoomangabe gehört zum zugänglichen Namen. Der scrollbare Dokumentbereich ist per Tab erreichbar.

Nach den Änderungen meldete axe-core für die Startseite und die sechs Startansichten in beiden Farbschemata keine eindeutigen Verstöße. Für Kontraste, ARIA-Attribute und Beschriftungen enthält das Protokoll manuelle Prüfpunkte. Screenreader, Dialoge, Mobilgeräte und weitere Ansichten bleiben offen. Die Tastaturnavigation durch die Register bestand erneut bei 390 Pixel Breite.

### Rückkehr und Abhängigkeiten

Der [Integrationslauf](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52824029098) bestand für `e48d598`. Auch lokal blieben alle zwölf synthetischen Projekte und Sicherungen nach der Rückkehr zur offline verfügbaren 0.2.13-Vergleichsversion unverändert. Die [Quellenprüfung](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52823466562) bestätigt die Zuordnungen in core-fonts.json.

### PDF-Signaturen und Paketprüfung

Die synthetischen Signaturtests bestanden lokal mit Einzel- und Mehrfachsignaturen. OpenSSL bestätigte beide Revisionen getrennt. Die vorherigen Bytes und beide Zertifikatsfelder blieben erhalten. Die lokale Prüfung erkannte die geänderte Testdatei. Chromium las die ergänzten Lizenzhinweise bei abgeschaltetem Netzwerk. Die drei lokalen Aufrufe von npm audit in libreoffice-lab, office-modules-lab und suite-030/pdf-deps meldeten jeweils null bekannte Schwachstellen. Dieser Befund ist eine Momentaufnahme für die geprüften Abhängigkeitsstände.

Der [Writer-Lauf](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52822664275) und die [Integration der sechs Module](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52822664259) bestanden für `956b11a`. Die [Schriftprüfung](LICENSE-REVIEW.md) ordnet 135 Dateien Archivquellen und zwei Kopien dem OpenSymbol-Prüfwert zu. Die rechtliche und technische Abnahme bleibt offen.

### Textkontrast auf Folien

Eine weiße Hintergrundfarbe machte den weißen Text bisher im Editor und in Exporten unsichtbar. Chromium prüft jetzt die Textfarbe im Editor und beim Präsentieren sowie die Farbangabe im HTML-Export. python-pptx las weiße Schrift auf der dunkelblauen und schwarze auf der weißen Folie. Die mit Poppler gerenderten PDF-Seiten zeigten ebenfalls weiße und schwarze Textpixel auf den jeweiligen Hintergründen. Das betrifft native Projekte mit deckender Hintergrundfarbe. Importierte Präsentationen wurden dabei nicht umgefärbt.

### Zwischenablage in Calc

In Chromium fügte Strg+V einen tabgetrennten Bereich in B2 bis C3 ein. Die Kennung 00123 und der Text =1+2 blieben unverändert. Abbrechen erhielt die Werte. Nach Bestätigung ließ sich der gesamte Bereich in einem Schritt zurücksetzen und wiederherstellen. Der Versuch, rechts von Z2 weitere Spalten einzufügen, wurde vollständig abgelehnt. Die Firefox- und WebKit-Tests simulieren das Einfügeereignis. Die native Zwischenablage auf diesen Plattformen bleibt zu prüfen.

### Mehrzeilige Calc-Zellen

Ein Klick mit anschließendem Tab entfernte bisher einen importierten Zeilenumbruch, auch in der heruntergeladenen XLSX-Datei. Der Chromium-Test liest ein zitiertes CSV-Feld mit CRLF ein, verlässt es unverändert und ergänzt zwei weitere Zellen über Alt+Eingabe im Raster und in der Formelleiste. Nach dem Export und erneutem Öffnen enthalten alle drei Zellen in XLSX und ODS jeweils zwei Zeilen. LibreOffice las die ODS-Datei und schrieb die drei Werte mit Umbrüchen nach XLSX. Die Prüfung umfasst die Datenkopien. Die Übernahme von Zeilenhöhen und Umbruchformatierungen fremder Arbeitsmappen bleibt offen.

### Rückgängig und Wiederholen im Writer-Labor

Der Verlauf merkt sich Dokumentbytes, Seite und die zuletzt bestätigte Einfügeposition. Strg+Z und Strg+Umschalt+Z stellten im Chromium-Test die vorherige und die nächste Cursorposition wieder her. Der Strg+S-Download entsprach der per Schaltfläche exportierten ODT-Datei. Ein Entwurf ließ sich mit Strg+Z leeren und mit Strg+Y wiederherstellen, ohne das Dokument zu ändern.

Bei drei Seiten mit demselben Wort wurde nur die dritte Seite bearbeitet. Nach dem Wechsel zur ersten Seite brachte Rückgängig die dritte Seite der Ausgangsdatei zurück. Wiederholen öffnete die erste Seite der bearbeiteten Fassung. Beide Dateien stimmten bytegenau mit dem jeweiligen Vergleichsstand überein. Die Zoomstufe blieb bei 75 Prozent. Betriebssystemübergreifende Tastaturtests und nicht bestätigte Positionen bleiben offen.

### Lokale Sicherung bei beschädigten Einträgen

Beim Schreiben eines neuen Stands prüft die Suite die zur Übernahme vorgesehenen Einträge des jeweiligen Projekts. Beschädigte Prüfsummen, unpassende Projektkennungen, falsche Module und fehlende PDF-Daten belegen keinen Platz im neuen Verlauf. Die Obergrenzen von drei Ständen beziehungsweise zwei bei PDF und die Größenbeschränkungen bleiben bestehen. Erst der erfolgreiche Abschluss der gemeinsamen Transaktion ersetzt den Verlauf. Eine unbekannte höhere Versionsnummer oder ein beschädigter Verlaufscontainer verhindert das Überschreiben.

Auch bei identischem Änderungszeitpunkt vergleicht die automatische Sicherung den Inhalt. Bei PDF werden die Dateidaten getrennt von den Metadaten verglichen. Die Anwendung prüft beim Öffnen weiterhin die modulspezifische Struktur. Ältere Stände ohne Prüfsumme bieten keine Gewähr für unveränderten Inhalt.

### Integrität der gemeinsamen Wiederherstellungspunkte

Neue Einträge enthalten die Version 1 und eine CRC-32-Prüfsumme. Sie umfasst den Speicherzeitpunkt und alle serialisierten Projektdaten. Bei PDF-Projekten fließt der Base64-Inhalt mit Längenangabe separat in die Prüfsumme ein. Das vermeidet eine zusätzliche vollständige JSON-Kopie der PDF-Daten. Die Prüfung erfolgt synchron und kann bei großen Dateien das Öffnen des Dialogs verzögern. Die Sicherungen sind weder verschlüsselt noch signiert.

Der Chromium-Test änderte Titel und Inhalt einer ansonsten gültigen Notiz in IndexedDB. Der Dialog schloss diese Kopie und zwei strukturell beschädigte Einträge aus. Die intakte Version öffnete sich als separate Kopie. Die Node-Tests vergleichen Unicode und PDF-Prüfsummen mit zlib. Alte Einträge bleiben lesbar und werden als ungeprüfter Altbestand gekennzeichnet.

### Bildschirmpräsentation in AlpineSlides

Chromium unter Linux zeigte die aktive Folie im Vollbild an. Der Test wechselte mit Tasten und Schaltflächen zwischen zwei Folien und prüfte nach dem Schließen, dass die ausgeblendeten Sprechernotizen im Editor erhalten blieben. Bei simulierter Ablehnung durch den Browser füllt die Präsentation das Browserfenster. Eine Sichtprüfung deckte einen 20 Pixel breiten Rand auf. Die korrigierte Ansicht nutzt im Test alle 390 × 844 Pixel. Native Vollbildfunktionen auf weiteren Systemen und echte Touchgeräte sind offen.

### Zeilen und Spalten in AlpineCalc

Im aktiven Blatt lassen sich ganze Zeilen und Spalten einfügen und nach Bestätigung löschen. Calc berechnet zuerst alle Änderungen an Werten, Zelltypen, Formaten und Bezügen. Erst danach übernimmt es die Arbeitsmappe. Bei ungültigen Bezügen und Überlauf über die Rastergrenzen bleibt sie unverändert. Dynamische Referenzen und nicht unterstützte Formelsyntax sind ausgenommen.

Chromium prüfte eine Arbeitsmappe mit vier Blättern, einen zusätzlichen Zwischenraum in einem Summenbereich und eine neue Spalte links der Ausgangsdaten. Nach Rückgängig und Wiederholen, XLSX-Export, ODS-Rückimport und Löschen der eingefügten Zeile und Spalte stimmten die sechs Berechnungen. Eine weitere Löschung hätte einen direkten Bezug ungültig gemacht und wurde blockiert. openpyxl prüfte die Formeln und gespeicherten Werte beider XLSX-Exporte. Die lokale Node-Prüfung umfasst 41 Tests.

Die GitHub-Prüfungen für den [Writer-Sicherungskopf](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52816667615), die [integrierte Suite](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52816667560) und die [gemeinsame Wiederherstellung](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52817291747) bestanden. Bei der Rückkehrprobe waren die Sicherungen beider Generationen vor dem Versionswechsel lesbar. Die anschließende Rückkehr mit ausgeschalteter Automatik erhielt alle zwölf Projekte und Sicherungsstände.

### Gemeinsame Wiederherstellung

Die bisher eingeschalteten automatischen Wiederherstellungspunkte lassen sich jetzt für alle sechs Module zusammen deaktivieren. Die Einstellung und das Schreiben der automatisch erzeugten Stände nutzen denselben IndexedDB-Speicher. Eine Transaktion prüft die Einstellung unmittelbar vor dem Anlegen eines Stands. Die lokale Speicherung des aktuellen Projekts bleibt davon unabhängig.

In Chromium blieb die Einstellung nach Neuladen erhalten. Der Test verglich den Verlauf vor und nach einer Bearbeitung mit ausgeschalteter Automatik, erstellte einen manuellen Stand und prüfte nach dem Einschalten die nächste automatische Sicherung. Ein leerer Eintrag und ein Projekt mit ungültigen Daten verhinderten das Öffnen des neuesten gültigen Stands als Kopie nicht. Der Dialog meldete beide Fehler. Bei alten Ständen bleibt eine inhaltlich veränderte, strukturell gültige Kopie ohne Prüfsumme möglicherweise unerkannt.

### Portable und automatische Sicherungen in AlpineWriter

Ältere portable Dateien aus dem Labor enthalten Prüfsummen für beide Dokumentstände, aber keine für ihren Namen. Neue Dateien ergänzen die Kopfprüfsumme bei gleichem ALPINEWB1-Aufbau. Der Chromium-Test verändert nacheinander den Namen, den Prüfsummenschlüssel und jeweils ein Byte in beiden Dokumenten. Anschließend muss die Arbeitskopie bytegleich exportierbar sein. Python prüft die Prüfsummen unabhängig. Namen, die der frühere Leser zurückweist, erhalten beim Export einen neutralen Ersatz. Die Sicherung ist weder signiert noch verschlüsselt.

Ein abgebrochener Schreibvorgang in IndexedDB ließ zuvor eine alte Erfolgsmeldung stehen. Der Test bricht eine laufende Transaktion ab, vergleicht den alten Stand und prüft nach erneutem Sichern die vollständige bearbeitete ODT-Datei. Der lokale automatische Speicherplatz gilt für das gesamte Writer-Labor. Gleichzeitige Zugriffe mehrerer Laborfenster und der Gerätewechsel bleiben offen.

### Nachweise für den aktuellen Entwicklungsstand

Die Prüfungen für den Writer-Entwurf bestanden im [LibreOffice-Labor](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52813735735) und in der [integrierten Suite](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52813735757). Der [Lauf für CSV und PPTX](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52814341755) bestand in Chromium, Firefox und WebKit unter Linux. Lokal bestanden 33 Node-Tests. Der Offline-Test las die ergänzten Lizenzhinweise der Silbentrennung. Die [Quellenprüfung](LICENSE-REVIEW.md#silbentrennung-im-writer) bestätigt die deutschen und US-englischen Trennmuster einschließlich Ausnahmen. Die Prüfung weiterer Schriftquellen bleibt offen.

### CSV-Trennzeichen und Zeilenumbrüche in PPTX

Calc lehnte gültige CSV-Dateien mit gleicher Anzahl von Kommas und Semikolons teilweise ab. Der Test mit `"Öl",3;EUR` schlug vor der Korrektur fehl. Jetzt erkennt Calc das Komma am schließenden Anführungszeichen und liest „3;EUR“ als ein Feld. Dateien ohne eindeutiges Signal bleiben mehrdeutig.

Die mehrzeiligen PPTX-Felder erhalten Umbrüche beim Einfügen. Chromium und python-pptx prüften einen Titel mit Leerzeile, fett formatierte Notizen, die Rückkehr zum einzeiligen Titel und unveränderte übrige Paketteile. Impress übernahm beide Umbrüche im Titel und den Umbruch in den Notizen in ODP. Nach erneutem Öffnen lassen sich die Zeilen einzeln bearbeiten. Das Zusammenführen bestehender Abschnitte und die Sichtkontrolle auf Überlauf bleiben offen.

### Weiterschreiben am bestätigten Cursor

Das Writer-Labor verwendet die letzte Positionsmeldung von LibreOfficeKit nach dem Einfügen. Die sichtbare Marke skaliert mit der Seite. Die nächste Einfügung wird am zuvor verifizierten Textindex geprüft. Für die DOCX-Probe fügt Chromium im ersten Wort „CursorXY“ ein, bewegt die Marke mit beiden Pfeiltasten und löscht Y mit Entf sowie X mit Rücktaste. Ohne erneuten Klick folgt „Probe“. Die unabhängige Prüfung verlangt im exportierten DOCX genau eine Änderung zu „CursorProbe“ im ursprünglichen Wort sowie unveränderte Absatz-, Tabellen- und Zeichnungsanzahl. Bei einem neuen ODT prüft der Test die Fortsetzung der Eingabe in einem Absatz und nach einer Leerzeile, den ODT- und DOCX-Export und zwei Rücknahmen bis zur bytegleichen Ausgangsdatei.

Die Tastenschritte im Dokument funktionieren bei leerem Eingabefeld und bestätigter Cursorposition. Jedes Kommando öffnet eine eigene Sitzung. Das begrenzt die Geschwindigkeit. Während der Prüfung bleibt das Feld für den Folgetext offen. Bei einem Abbruch führt Writer die noch nicht übernommenen Teile wieder zusammen. Der Chromium-Test hält die erste Nachricht an den Worker zurück, tippt weiter und löst beim Senden einen Fehler aus. Er vergleicht den Unicode-Entwurf und die unveränderte ODT-Datei im Notfall-ZIP. Nach dem Neustart prüft er, dass beide Eingaben in der richtigen Reihenfolge genau einmal im Dokument stehen. Strg+Enter bestätigt den Folgetext auch während der vorigen Prüfung. Weiteres Tippen und Esc heben diese Vormerkung auf. Bei einem Fehler erfolgt keine automatische Wiederholung. Bereichsauswahl, Schriftwechsel und Geräteeingaben brauchen weitere Tests. Das getrennte Labor bleibt experimentell.

### Offline-Texterkennung

Der lokale Chromium-Test lädt nach dem Wechsel in den Offlinebetrieb die mitgelieferte Tesseract-Bibliothek. Je ein neuer Worker verarbeitet je ein synthetisches Wort auf Deutsch, Englisch, Polnisch, Rumänisch und Ukrainisch. Alle fünf Wörter wurden korrekt erkannt. Das prüft den Betrieb der Modelle ohne Netz. Die Genauigkeit bei eingescannten Dokumenten, Layouts mit mehreren Spalten und gemischten Sprachen ist weiter offen. Die [Quellenprüfung](LICENSE-REVIEW.md#sprachdateien-für-die-texterkennung) umfasst nun auch die unveränderten Lizenztexte und den Vergleich mit den Ausgangsmodellen.

### Direkte Schriftformatierung in PPTX

Der Test in Chromium setzt Fett, Kursiv und Unterstrichen für den Titel, verschiebt die Folie und prüft nach erneutem Öffnen die Eigenschaften. Eine zweite Kopie schaltet Fett und Unterstrichen aus und lässt Kursiv erben. Der erste Dateivergleich zeigte zwei zusätzliche ZIP-Verzeichniseinträge. Der Export erzeugt sie jetzt nicht mehr. python-pptx bestätigt die drei Eigenschaften und die Objektgeometrie. Die Kopien haben jeweils dieselben Einträge wie die Vorlage. Nur der Inhalt der ersten Folien-XML unterscheidet sich. Impress bestätigte die Schriftmerkmale und die Unterstreichung im PDF. Berechnete Felder und gesperrte Formen sind von der Bearbeitung ausgenommen. Freie Textauswahl und vollständige Vorlagenvorschau bleiben offen.

### Suche in Tabellen und direkte Eingabe auf leeren Seiten

Der [Writer-Lauf](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52807278005) und die [Integration](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52807277711) für 6600d1d bestanden. Der Klick auf eine leere Seite im LibreOffice-Labor fokussiert das Eingabefeld sofort. Der Test prüft einen einzelnen Absatz und einen Text mit leerer Zwischenzeile, beide Exporte als ODT und DOCX sowie das bytegenaue Rückgängigmachen. Ein permanenter nativer Cursor bleibt offen.

Calc liest und schreibt INDEX, MATCH und VLOOKUP mit exakter Suche. Die Testdatei kombiniert zwei Spalten und einen Blattnamen mit Apostroph. Die Formeln und die drei Ergebnisse 50, 1 und 30 blieben beim Wechsel von XLSX zu ODS und zurück im Chromium-Test erhalten. UND und ODER überspringen leere Zellen und Text in Bereichen. Ein Bezug mit ausschließlich solchen Zellen liefert einen Wertfehler. Eine unabhängige Prüfung mit openpyxl und odfpy las nach ODS → XLSX → ODS sechs boolesche Ergebnisse. Die Eingabe enthielt eine wiederholte Zeile mit zwei Konstanten sowie zwei Formeln mit UND, NICHT und ODER. Wie bei XLSX werden die Konstanten als WAHR() oder FALSCH() übernommen. LibreOfficeDev 26.8 unter Linux bestätigte die Suchergebnisse in beiden Formaten. Beim Übertragen von logical.ods nach XLSX blieben die verschachtelten Formeln und die sechs Wahrheitswerte erhalten.

### Gleichzeitige lokale Bearbeitung

Die gemeinsame Statusleiste bietet bei einem Konflikt sofort eine unverschlüsselte Projektdatei zum Download an. Reicht der Speicher für die lokale Konfliktkopie nicht, bleiben Konflikt und Speicherwarnung gleichzeitig sichtbar. Ein später eintreffender Fehler überschreibt den Zustand eines neueren Entwurfs nicht.

In der [modulübergreifenden Prüfung](../qa/project-conflict.mjs) erhielten zwei Tabs konkurrierende Projekttitel. Der Download des zweiten Entwurfs ließ sich in allen sechs Modulen als eigenständige Datei wieder öffnen. Nach erneutem Laden waren beide Projekte unter ihren jeweiligen Namen vorhanden.

Chromium begrenzte den Speicher vor dem Öffnen der Datenbank auf 256 KiB. Der Konfliktentwurf mit über 360.000 Zeichen blieb geöffnet. Die Notkopie ließ sich in einem neuen Browserprofil vollständig lesen. Beide Aktionen waren bei 390 Pixel Breite erreichbar. Nach Aufheben des Limits speicherte der zweite Tab seine eigene Konfliktkopie. Der erste Stand blieb unverändert.

Zwei Tabs mit demselben Writer-Projekt meldeten vor der Korrektur beide einen erfolgreichen Speichervorgang. Beim Öffnen fehlte die Änderung des ersten Tabs. Die sechs integrierten Module vergleichen jetzt vor dem Schreiben und Löschen den zuletzt bestätigten Änderungszeitpunkt in derselben IndexedDB-Transaktion. Bei einem Konflikt bleibt der Entwurf offen. „Als Kopie sichern“ erstellt eine unabhängige lokale Fassung ohne Dateiverknüpfung. Das Original kann nach dem Neuladen erneut geöffnet werden, sofern es noch existiert.

`node concurrent.mjs` im Verzeichnis `suite-030` prüft in Chromium beide Writer-Fassungen nach erneutem Öffnen. Beim Löschen in einem anderen Tab bleibt das Original gelöscht. Die japanische Eingabe über die simulierte Eingabemethode blieb in der zweiten Konfliktkopie erhalten. Auch Speicherplatzfehler, Prozessabsturz, Offlinebetrieb und die lokale Rückkehrprobe mit zwölf synthetischen Projekten bestanden. Das Verfahren schützt die lokale Projektdatenbank. Externe Dateien, gleichzeitiger Betrieb mit alten Clients, Größen- und Leistungstests bei großen PDFs sowie echte Eingabemethoden auf Mobilgeräten bleiben gesondert zu prüfen.

### PPTX-Sprechernotizen und Dateiprüfung

Der [Integrationslauf der XLSX-Layoutkopie](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52804324427) bestand. LibreOfficeDev Calc las die geteilten und direkt gespeicherten Zeichenfolgen aus den beiden Layoutkopien und berechnete die Formel der Testdatei neu.

Der PPTX-Dialog erlaubt die Bearbeitung bestehender, nicht gesperrter Notiztexte. Die Testdatei ordnet Folie eins der zweiten Notizdatei zu. Nach der Änderung, dem Folienwechsel und dem Download über Strg+S prüfte Chromium die Zuordnung erneut. python-pptx bestätigte den fetten Textabschnitt, den unveränderten zweiten Absatz und die Folienreihenfolge. Außer der Folienliste und einer Notizdatei waren alle ursprünglichen ZIP-Einträge bytegleich. Die Gegenprobe mit `python3 suite-030/impress_check.py` bestätigte die Zuordnung in ODP und die Abwesenheit der Sprechernotizen in der von Impress erzeugten PDF-Datei. Geprüft wurde lokal unter Linux mit synthetischen Dateien. Neue Notizenseiten, interaktive Felder und die vollständige Notizenansicht sind offen.


### XLSX-Kopie mit Originallayout

Der [Integrationslauf für ODS](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52803506297) bestand in Chromium, Firefox und WebKit. Die anschließende Erweiterung des XLSX-Layoutexports übernimmt Änderungen an bestehenden einfachen Textzellen. Der Browser prüft den Originaleintrag und die Verwendungen derselben Zeichenfolge auf allen Blättern, bevor er ihn ersetzt. Bei mehreren Verweisen bleiben die nicht bearbeiteten Zellen erhalten. Die Kopie enthält weiterhin die übrigen Originaldaten und ist nicht zur Entfernung vertraulicher Informationen geeignet.

Der lokale Test mit XlsxWriter und openpyxl prüft unterschiedliche Änderungen an zwei Verweisen auf denselben Text, einen unveränderten Verweis auf einem anderen Blatt, gefettete Zellen, fixierte Bereiche, Spaltenbreite und XML-Sonderzeichen. Änderungen an gemischt formatierten Textabschnitten werden abgewiesen. Die Kontrolle der übrigen ZIP-Einträge ist bytegenau. Der zweite Test prüft direkt in Zellen gespeicherte Texte mit einer eigenen Formatvorlage.


### ODS-Zelltypen und Formatübernahme

Der ODS-Export schrieb zuvor auch Datums-, Prozent- und Währungswerte als einfache Zahlen. Der Import lehnte Datumszellen ab. Der gemeinsame Calc-Editor liest jetzt Kalendertage und einfache Zahlenformate aus Zell-, Zeilen- und Spaltenstilen. Die Ausgabe verwendet native ODF-Zelltypen und prüft beim Rücklesen auch die Zahlenformate. Die [Dateigrenzen](README.md#dateigrenzen) gelten weiterhin.

- Lokale Chromium-Prüfung mit unabhängiger odfpy-Datei, Spaltenformat mit vier Nachkommastellen, USD, Prozent, dem Übergang von 28. Februar zu 1. März 1900 und dem Schalttag 2024. Die Eingabe von Excel-Tag 60 blieb beim abgelehnten ODS-Export erhalten. 26 Node-Tests bestanden.
- Eine ODS-Datei aus LibreOfficeDev wurde lokal mit Blattname, Formel und vier Zahlenmasken eingelesen. In der Browserprüfung mit XLSX, ODS und erneutem XLSX änderte sich die Euro-Summe nach der Bearbeitung von 8 auf 9. openpyxl bestätigte Formel, Wert und Masken.
- 39 Masken aus AlpineCalc wurden mit odfpy geprüft. LibreOfficeDev 26.8.0.0.alpha0 unter Linux übernahm die vier Datumsmasken sowie Zahlen, Tausendergruppen, Prozent, EUR und USD bei null bis sechs Dezimalstellen. Für die automatisierte Gegenprobe nach dem Browserlauf `python3 suite-030/office_check.py` ausführen. Die Stichproben mit synthetischen Dateien decken keine komplexen Vorlagen oder Microsoft Office ab.


### Gemeinsames Menüband

Bei 390 Pixel Breite hat das Menüband in allen sechs Modulen einen Tabstopp. Links und Rechts bewegen den Fokus, Pos1 und Ende springen zur ersten und letzten Schaltfläche. Enter und Leertaste aktivieren die Auswahl. Die lokalen Chromium-Tests prüfen Überlauf, Fokus nach dem Neuaufbau und die Trennung von Auswahl und Aktivierung. Screenreader, reale Mobilgeräte, Kontrast und die vollständige Tastaturbedienung innerhalb der Werkzeuggruppen bleiben offen.

Die [Writer-Prüfung](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52797998826) und die [Integration](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52797998799) für fee37f1 bestanden. In der zusätzlichen lokalen Prüfung auf Seite drei waren bei 100, 125, 150 und 200 Prozent Zoom die Einfügeposition sowie der XML-Inhalt nach Rückgängig und Wiederholen korrekt. Die frühere Doppelklickprobe hatte drei eng benachbarte Zeilen gemeinsam vermessen. Der Test klickt jetzt gezielt in die erste Zeile und prüft das erste Wort unabhängig in der DOCX-Datei.

### Korrektur der Cursorposition im LibreOffice-Labor

Der bisherige DOCX-Test ließ eine Einfügung hinter der Schlusstabelle zu, obwohl die erste Zeile angeklickt wurde. Die verschärfte Dateiprüfung wies die alte Datei mit Zielabsatz 6 statt 1 zurück. Der Worker setzt die Einfügemarke nun direkt über die LibreOfficeKit-Seitenkoordinaten. Mit Klick, mehrzeiliger Eingabe und simuliertem Touch landete die Änderung lokal jeweils im ersten Wort. LibreOfficeDev bestätigte den eingegebenen Text vor dem Folgeabsatz und der Schlusstabelle. Die 25 Node-Tests bestanden. Wiederholte gleichlautende Wörter, freie Cursorbewegung und echte Touchgeräte bleiben gesondert zu prüfen.

Ein simulierter Ausfall während der Übergabe an den Writer-Worker ließ die offene Eingabe verfügbar. Die neue ZIP-Notfallsicherung enthielt die bytegleiche letzte Arbeitskopie und den separaten Unicode-Entwurf. Der Neustart und eine erneute Bestätigung übernahmen die Änderung einmal. Das deckt keinen vollständigen Prozessabsturz vor dem Download ab.

### Mehrseitige Eingabe

Die [native Prüfung](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52797098820) und die [Web-Integration](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52797098888) für 8d70e01 bestanden. Ein zusätzlicher Test mit demselben Wort auf drei Seiten fand anschließend eine veraltete Auswahl. Die Engine meldete „3“ vom Absatzende statt „Wiederholung“ am Klickpunkt. Die Einfügung wurde deshalb verworfen. Die native Auswahl wird jetzt synchron an der Einfügemarke gesetzt. Der lokale Test bei 75 Prozent Zoom auf Seite drei bestätigte die Eingabe im Zielwort und unveränderte Seiten eins und zwei. Weitere Layouts, Spalten, Schreibrichtungen und Geräte bleiben offen.

### Vorherige Läufe

- [Writer c10e11c](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52793488132) bestand einschließlich Seitensprung, Änderung im letzten Teil und Prüfung von 1.200 Absätzen in ODT und PDF. Lokal bestanden 24 Node-Tests.
- [Calc](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52791638632) und [Slides](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52792382610) bestanden mit den neuen Dateiproben. Die lokalen Gegenproben in LibreOfficeDev unter Linux verwendeten synthetische Dateien. Microsoft Office und reale Anwenderdokumente bleiben offen.
- Ein abgebrochener lokaler Schreibvorgang bleibt als Fehler am jeweiligen Projekt sichtbar. „Erneut speichern“ schreibt den aktuellen Stand. In Chromium mit Notes wurde die Transaktion nach erfolgreicher Einzelanfrage abgebrochen. Der alte Datenbankstand und die neue Eingabe blieben erhalten. Nach Wiederholung und erzwungenem Prozessabsturz waren der bestätigte Stand und die ältere Sicherung als eigene Kopie verfügbar. In Chromium wurde anschließend ein wiederholter Quotenfehler simuliert. Nach erneutem Ändern und Speichern enthielt die über die Startseite geöffnete Kopie den neuesten Entwurf. Reale Speichererschöpfung bleibt offen.

### Frühere Vergleichsläufe

- [Writer 62ce704](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52786559550) bestand die native Bearbeitungsprüfung, unabhängige Dateikontrollen und drei Kaltstarts in 1654, 1532 und 1581 ms. Lokal schaffte die isolierte Testkopie mit denselben Engine-Dateien sechs Erststarts ohne Wiederholung. Der Vergleich mit acht Workern und zusätzlichem Programmstart brauchte bei drei von sechs Starts einen zweiten Versuch und scheiterte beim Neustart vor dem Mehrseitentest. Speicherverbrauch und Betrieb auf echten Mobilgeräten sind offen.
- [Calc 188f5f7](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52786075176) bestand die Integration mit Chromium, Firefox und WebKit unter Linux einschließlich der unabhängigen Prüfung der Dateien. Die Rückkehrprobe erhielt zwölf synthetische Projekte.
- Slides und Draw exportierten lokal in Chromium ein zweitseitiges Foliendokument und eine Zeichnung als PDF. Poppler bestätigte die Textreihenfolge einschließlich Umlauten und Eurozeichen, den Ausschluss der Sprechernotizen, das Seitenformat und die Lage des gezeichneten Rechtecks. Offen bleiben umfangreiche Folien, echte Druckausgaben und Vektorexport.
- Die Freigabe bleibt gesperrt. Weitere Schwerpunkte sind die gemeinsame Bearbeitungsoberfläche, Wiederherstellung bei Speicherfehlern, echte Bürodateien, Gerätetests und der Lizenznachweis.

## Zwölf Voraussetzungen für die Freigabe

| Nr. | Kriterium | Nachweis oder offene Arbeit |
|---|---|---|
| 1 | Vereinbarter Funktionsumfang | Offen laut [Matrix](MATRIX.md), insbesondere native Writer-Eingabe, visuelle Folienbearbeitung und freie Positionierung von Zeichenobjekten |
| 2 | Eine App mit sechs Modulen | Erfüllt im Entwicklungsbuild. Der Haupteditor und das optionale LibreOffice-Labor sind getrennt. |
| 3 | Gestaltung nach AlpineWriter | Gemeinsame Oberfläche vorhanden. Menüband, Tastatur, Kontrast und Touch modulübergreifend abnehmen. |
| 4 | Alle Pflichtprüfungen | Automatisierte Linux-Tests vorhanden. Geräte- und Plattformabnahme sowie umfassende Regressionstests fehlen. |
| 5 | Keine kritischen Fehler | Wiederholte erfolgreiche Kaltstarts. Last, große Dateien und Einsatz unter den Headern des Zielservers offen. |
| 6 | Kein reproduzierbarer Datenverlust | Testprojekte nach Rückkehr, gespeicherte Stände aller sechs Module nach Chromium-Absturz und parallele Writer-Änderungen erhalten. Formatverluste bei Datenkopien und komplexe Dokumente gesondert beurteilen. |
| 7 | Sicherheit | Archivprüfungen und Signaturtests vorhanden. Abhängigkeiten, aktive Inhalte und Verarbeitung fremder Dateien vollständig prüfen. |
| 8 | Lizenzen | [Inventar und offene Nachweise](LICENSE-REVIEW.md) einschließlich eingebetteter Schriftdateien |
| 9 | Wichtigste Dateiformate | Stichproben mit unabhängigen Lesern. LibreOfficeDev mit synthetischen Dateien geprüft. Komplexe Fremddateien und Microsoft Office offen. |
| 10 | Rückkehr | Cachewechsel mit HTTP 503 in beiden Richtungen und Offline-Neustart nach Serverstopp lokal geprüft. [Originalarchiv mit 400 Dateien](../qa/RUECKKEHR-0213.md) gegen die Alpha geprüft. Dauerhafte Sicherung und Probe mit dem endgültigen Release auf getrenntem Pages-Ziel offen. |
| 11 | Release-Build | Ausstehend. Die bisherigen Builds sind Entwicklungsversionen. |
| 12 | Veröffentlichungsdokumentation | Prüfbericht und Roadmap vorhanden. Endgültige Testergebnisse, Prüfsummen und Freigabeentscheidung fehlen. |

## Bestand und Reihenfolge

1. **Stabilität und Daten**. Basis des Experiments ist 49c38c7. Der zu Beginn ausgewertete GitHub-Lauf 52764189584 für Calc und Slides war grün, 52764189709 scheiterte beim Chromium-Test. Keine Logfreigabe für den Einzeljob. Lokale Reproduktion zeigte eine unerfüllbare Statusprüfung nach Drag-and-drop sowie unabhängige sporadische Blockaden beim Start und beim ersten Dokumentzugriff. Erst die Wiederherstellung und mehrfache Kaltstarts stabilisieren. Keine Schreibaktion automatisch wiederholen.
2. **Gemeinsame Oberfläche**. Der experimentelle Zweig wurde vor dem Wartungsstand abgezweigt. Die Suite für 0.3 baut daher auf dem browserbasierten Stand 76bc476 auf. Dieser besteht aus einem aufgeteilten ZIP, nummerierten Anpassungen und einem gemeinsamen IndexedDB-Dokumentmodell. Writer besitzt bereits einen direkt bearbeitbaren DOM-Editor. Calc verwaltet mehrere Blätter und verarbeitet XLSX als Datenkopie. Slides und Notes verwenden dasselbe Seitenmodell. Das separate 12×8-Raster ersetzt diesen Stand nicht. Die optimierten Einzelmodule über kleine, überprüfte Schnittstellen erweitern.
3. **Kernfunktionen**. Writer mit direkter Eingabe, Unicode, Absatzwahl, Undo, Bildern und Tabellen gegen DOCX, ODT und PDF prüfen. LibreOffice nur bei Bedarf und mit geeigneter Isolation laden. Calc mit Blattverwaltung und verifizierten Zellwerten und Formeln. Bei XLSX Formatverluste vor Import ausweisen. Slides mit freier Reihenfolge, Notizen, Präsentation und geprüfter PPTX-Bearbeitung. Vorhandene Bilder, Positionen und Layouts schützen.
4. **Gemeinsame Dienste**. Versionierte Wiederherstellung als Kopie, Originalschutz, lokales Speichern, Fehler bei vollem Speicher, Offline-Neustart und Migration prüfen. PDF inklusive Schwärzung, Signaturen und Formulare separat prüfen. Notes und Draw inklusive Altbeständen prüfen.
5. **Abnahme**. Browser- und Dateitests aller sechs Module, unabhängige Öffnung in Desktop-Office, Geräte, Kontrast, Tastatur, Last, Sicherheit und Lizenzen dokumentieren. P0 und P1 der Matrix abschließen. Physische Geräte bleiben ohne Nachweis offen.
6. **Auslieferung**. Erst nach bestandener Abnahme unveränderliches Artefakt samt Prüfsumme erstellen. Vorversion und Datenexport sichern, Wiederherstellung auf separatem Ursprung testen. Keine Datenbankmigration ohne Rückweg. Erst dann kontrollierte Integration, Pages und Prüfung von Build, Caches, lokalen Altbeständen und allen Modulen. Bei Regression Vorartefakt mit neuem Cache-Schlüssel erneut ausliefern und Bestände kontrollieren.

## Später

0.3.x dient der Kompatibilität zusätzlicher Office-Varianten und Geräte. Für 0.4 sind erweiterte Berechnungen, Diagramme, anspruchsvollere Layouts und Objektbearbeitung vorgesehen. Pivot, Master, Animationen und komplexe Vektorbearbeitung folgen nach stabiler Dateitreue. P2 ist keine zugesagte Unterstützung in 0.3.0.

## Historischer Prüfbericht für 0.3.0-alpha.1

Lokaler Stand bis c830a3a. [Anleitung und Formatgrenzen](README.md). Die Ergebnisse beziehen sich auf Testkopien und synthetische Dateien. Für keine Office-Formatfamilie ist vollständige Kompatibilität nachgewiesen.

1. **Umgesetzt und im angegebenen Umfang geprüft.** Sechs Module in einer Oberfläche, direkter Writer-Tastaturtest mit Absatz, Umlaut und Löschen, Calc mit zwei Blättern, Zelländerung, Rückgängig, Wiederholen und Verschieben, Slides mit Sprechernotizen, Notes mit Suche und Wiederherstellung als Kopie, Draw mit PNG-Ausgabe. PDF-Seitenwerkzeuge geöffnet und bestehende Offline-Schwärzung mit neuer OCR-Ebene separat getestet. Im Test waren Geheimtext, Metadaten, Formulare und Anhänge entfernt.
2. **Offen.** Insbesondere stabiler nativer Writer einschließlich Kaltstart, erweiterte Formeln und Blattbezüge in ODS, größere Tabellen, visuelle Bearbeitung importierter Folien, Objektbearbeitung, vollständige Regressionen der Bestandsmodule, Altbestände, Touch und Barrierefreiheit. Die Matrix enthält weitere offene Punkte.
3. **Eingeschränkt und experimentell.** Das LibreOffice-Labor wird separat gestartet und benötigt COOP und COEP. Die Isolation auf Pages ist ungeklärt. Calc hat 200 Zeilen und 26 Spalten je Blatt. XLSX-Datenkopien verlieren Formatierung. Die Layoutkopie funktioniert nur in der Importsitzung für einfache Zahlen. Die PPTX-Textbearbeitung hat keine Layoutvorschau und keine automatische Wiederherstellung.
4. **Prüfungen.** Der inkrementelle Build aus einer lokal vorbereiteten 0.2.13-Basis bestand qa.mjs, formats.py und offline.mjs. Alle sechs Module bei 390 px ohne horizontalen Seitenüberlauf. 360 Cache-Einträge, kein vorzeitiger WASM-Abruf, Notiz nach Offline-Neustart in IndexedDB. Der vollständige Neuaufbau scheiterte im historischen Drucktest check-print-0167.py nach 60 Sekunden. OpenThesaurus lieferte HTTP 403. Die lokale Basis verwendet den Startwortschatz und hat keine vollständige Prüfung durch check-0177.cjs. Ein separater Drucktest ersetzt den Originaldurchlauf nicht.

   Im Writer-Labor bestanden sieben Sicherheitstests und 18 unabhängige Dateiprüfungen aus getrennten Testläufen. Bearbeitung, portable Sicherung und 150 Absätze liefen in Chromium 138 auf Zwischenständen. Für die portable Sicherung war WASM-Tiering deaktiviert, für den Langtest zusätzlich Lazy Compilation. Der gemeinsame Lauf in Chromium 156 scheiterte beim ersten Dokument trotz Wiederholungsversuch mit Zeitüberschreitung in getDocumentInfo. Das Abbrechen schützt vor endlosem Warten. Die Ursache bleibt offen.
5. **Browser.** Lokale Nachweise nur für Chromium unter Linux, teilweise mit emuliertem schmalem Bildschirm. Keine Abnahme von Firefox, Safari, Edge, physischen Mobilgeräten, macOS oder Windows.
6. **Formate.** DOCX, ODT und PDF im Writer-Labor stichprobenartig. ODS und ODP im separaten Modullabor. XLSX mit openpyxl geprüft, einschließlich SUM, Ergebnis 12 in der Datenkopie sowie Formel, Zahlenformat und unveränderten Diagrammteilen in der Layoutkopie. PPTX mit python-pptx geprüft, einschließlich Positionen, zweiter Folie, Medien und Notizen. PNG mit Pillow geprüft. Desktop-Office, reale Fremddateien und visuelle Vergleiche fehlen.
7. **Sicherheit.** Archivgrenzen und Pfade geprüft. Der integrierte Test lehnt zwei externe Beziehungen, ein Makroteil und einen XML-Dokumenttyp ab. SHA-256 erkennt beschädigte Sicherungen, liefert keinen Herkunftsnachweis. npm audit meldete für die Produktionsabhängigkeiten der Labore keine bekannten Treffer. Ausgelieferte Altbibliotheken, Signaturen, vertrauliche Daten und manipulierte Dateien erfordern eine umfassendere Prüfung.
8. **Lizenzen.** Vorläufig erfasst sind SheetJS (Apache-2.0), JSZip (MIT oder GPL), PptxGenJS (MIT) und der LibreOffice-Konverter (MPL-2.0). Die vollständige Liste aller transitiven Komponenten, Quellen, Schriften, Wörterbücher und Verteilungspflichten einschließlich der WASM-Binärdateien steht aus.
9. **Risiken.** Priorität haben die sporadische Blockade, Datenverlust bei nicht unterstützten Importen, Speichergrenzen, veraltete Berechnungsergebnisse und die Wiederherstellung nach Browserabbruch. Für die nächste Abnahme sind wiederholte Kaltstarts mit Standardparametern und identischem Build, erneutes Öffnen in unabhängigen Office-Programmen und eine Rückkehrprobe mit gesicherten Bestandsdaten erforderlich.
10. **Empfehlung.** Keine Veröffentlichung. Von den zwölf Voraussetzungen ist die Integration der sechs Module nachgewiesen. Das gemeinsame Design ist teilweise umgesetzt. Funktionsumfang, Pflichtprüfungen, Fehlerfreiheit, Datenintegrität, Sicherheit, Lizenzen, Formatabnahme, Rückkehrprobe, Release-Build und endgültige Dokumentation bleiben offen. Keine Änderung an main, kein Tag und kein Pages-Deployment.

## Nachtrag zur Stabilisierung

- **Abgeschlossen.** Für b447abf bestanden die drei GitHub-Läufe [Writer](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52777234367), [Calc und Slides](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52777234403) und [Web-Suite](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52777234516). Auf dem Runner gelang auch der vollständige Entwicklungsbuild. f9046c3 überwacht Worker-Fehler zwischen Befehlen. Die [Writer-Prüfung](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52778071179) mit bytegenauer Rettung der Arbeitskopie und der [Suite-Lauf](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52778071219) bestanden.
- **In Arbeit.** Unter Linux mit Chromium 156 trat die Zeitüberschreitung beim ersten Dokumentzugriff erneut auf. Ohne Fortschrittsmessung gelang das Öffnen zweimal erst mit automatischem Neustart, nach rund 119 bzw. 71 Sekunden. Im zweiten Versuch war auch die Frist für den ersten Start verlängert. Keine dieser Einzelmessungen belegt eine Ursache. Die Standardparameter bleiben unverändert.
- **Importprüfung.** Elf lokale Unit-Tests bestanden. Bei 50 lokal erzeugten Office-Paketen bestand die Archiv- und XML-Prüfung im Browser. Der Test umfasst auch die Rücknahme eines Fehlalarms bei einer ungenutzten Binärdeklaration von SheetJS. Kein Nachweis umfassender Dateitreue. Die aktuellen Grenzen stehen in der [Anleitung](README.md).
- **Nächste Schritte.** Kaltstarts mit identischen Parametern mehrfach messen, die Ladephasen getrennt erfassen und die verifizierten Exportpfade weiter ausbauen. Die zwölf Freigabevoraussetzungen bleiben verbindlich.

[Komponenten und Lizenzprüfung](LICENSE-REVIEW.md)

## Kaltstarts und Calc-Datenaustausch

Der neue Pflichtlauf prüft drei frische Chromium-Profile und wertet jeden automatischen Neustart als Fehlversuch. [Der erste GitHub-Lauf](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52779492404) scheiterte trotz bestandener regulärer Writer-Tests. Der [Folgelauf](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52780174080) erreichte die erste gerenderte Seite nach 2803, 2730 und 2785 ms. Die App war zwischen diesen beiden Messungen unverändert. Die zweite Messung belegt keine allgemeine Stabilität.

Lokal mit Chromium 156 erreichte keiner von drei Versuchen die Seite ohne automatischen Neustart. Nur im zweiten Profil öffnete sich die Datei nach dem Neustart, nach 143743 ms. Der erste Versuch endete im Zeitlimit für die Initialisierung, der dritte in getDocumentInfo. Die getestete Standardkonfiguration bleibt experimentell. Das primäre Writer-Dokumentmodell läuft ohne Start des Labors.

Calc kann ODS in der gemeinsamen Oberfläche als Datenkopie öffnen und speichern. Die Prüfung umfasst XLSX → ODS → XLSX mit zwei Blättern, Zellwerten und SUM sowie eine von odfpy erstellte ODS mit wiederholten Zeilen, Umlauten, führenden Nullen und einem als Text gespeicherten Gleichheitszeichen. Der Import lehnt 201 gefüllte Zeilen ab. Unabhängige Kontrolle mit odfpy und openpyxl bestanden. Für die Abnahme fehlen reale Desktop-Dateien und weitere Formelvarianten.

## PPTX und weitere Kontrollversuche

- Im PPTX-Dialog lassen sich Folien vor- und zurückverschieben. Die Prüfung kontrollierte zwei Folien, eine Textänderung, ein Bild und die Geometrie mit python-pptx. Beim Verschieben änderte sich gegenüber der zuvor bearbeiteten Kopie nur der Inhalt von `ppt/presentation.xml`. Nach Rücknahme waren alle entpackten Bestandteile wieder bytegleich. Komplexe Folienlisten und Abschnitte erlauben keine Änderung der Reihenfolge. Die Abnahme mit echten PowerPoint-Dateien steht aus.
- In einer separaten lokalen Testkopie meldete die Emscripten-Schnittstelle für logische Kerne stets einen Kern. Nur einer von drei Erstversuchen gelang. Die ersten beiden Versuche endeten auch nach dem Wiederanlauf in getDocumentInfo. Dieser Versuch lief teils unter Last durch die parallel ausgeführte Suite-Prüfung. Das Ergebnis rechtfertigt keine Änderung an der ausgelieferten Laufzeit.
- Die Integrationsläufe für [ODS](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52781079175) und [XLSX-Abbruch](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52781283086) bestanden. Der Abbruch meldet keinen vermeintlich erfolgreichen Import mehr.

## Lokale Rückkehrprobe

Der Chromium-Test mit dem Entwicklungsstand 13fc88e und der lokal vorbereiteten 0.2.13-Basis bestand. Nach dem Wechsel zur Alpha blieb die vorher erzeugte Notiz erhalten. Nach Rückkehr zu 0.2.13 und anschließendem Offline-Neustart stimmten IDs und Seiten beider Notizbücher mit dem Stand vor der Rückkehr überein. Das deckt weder alle sechs Dokumentarten noch den produktiven Pages-Ursprung ab. Die vollständige Rückkehrprüfung bleibt offen.

Die anschließende Erweiterung auf alle sechs Module bestand lokal mit der Alpha aus 53a11e5. Pro Version wurden sechs Projekte angelegt, davon fünf mit Bearbeitung und je ein PDF-Projekt im Ausgangszustand. Die sechs Bestandsprojekte blieben beim Wechsel zur Alpha erhalten. Nach Rückkehr und Offline-Neustart stimmten IDs, Modultypen, Titel und Dokumentdaten aller zwölf Projekte überein. Das prüft gespeicherte Daten, keine vollständige visuelle oder funktionale Rückwärtskompatibilität. Komplexe bestehende Projekte, PDF-Anmerkungen, zusätzliche Sicherungsstände, Speicherknappheit und der tatsächliche Pages-Pfad bleiben offen.

## Blattübergreifende Berechnungen

Chromium 156 bestand lokal den Import einer XLSX-Datei mit vier Blättern, das Ändern einer Quelle, die Löschsperre, Umbenennen mit Apostroph, Rückgängig und Wiederholen sowie Download und erneuten Import. openpyxl bestätigte unabhängig die Formeln und gespeicherten Werte 19, 11 und 42 einschließlich der automatischen Umbenennung von History beim Export. Drei Node-Tests prüfen zusätzlich unter anderem Zirkelbezüge, bedingte Auswertung und Textzellen. Die Freigabe für echte Office-Dateien steht aus.

## Export und Wiederherstellung

Der [Integrationslauf 4906621](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52787128230) bestand einschließlich PDF-Export in drei Linux-Browsern und Offline-Export von Slides in Chromium. Der lokale Test bestätigte den Abbruch bei zu langem Folientext und fehlendem Schriftzeichen.

Die manuelle Sicherung meldet Erfolg erst nach Abschluss der IndexedDB-Transaktion. Im lokalen Notes-Test wurde eine zweite Sicherung nach erfolgreicher Schreibanforderung vor Abschluss der Transaktion abgebrochen. Die Anwendung meldete den Fehler und ließ die aktuelle Eingabe stehen. Nach einem Neustart der Oberfläche ließ sich der vorherige Stand als separate Kopie öffnen. Drei zusätzliche Node-Tests decken unter anderem Größenlimits, die Anzahl aufbewahrter Stände, beschädigte Einträge und simulierten Speichermangel ab. Ein Abbruch der gesamten Browseranwendung und ein tatsächlich volles Benutzerprofil bleiben gesondert zu prüfen.

## Lokaler Writer-Durchlauf nach dem Umbau

Der vollständige lokale Chromium-156-Durchlauf für den Kit-Start aus 62ce704 bestand einschließlich der nachgelagerten Prüfung mit verify.py. Geprüft wurden unter anderem die Eingabe mehrerer Absätze, die Navigation im Dokument mit 150 Absätzen, Bildobjekte, Offline-Export nach Initialisierung, Wiederherstellung und portable Sicherungen. Die Browserkonsole meldete auch im erfolgreichen Lauf Warnungen aus der Engine. Die Abnahme auf mobilen Geräten und die vollständige Lizenzprüfung sind offen.

## Abnahme des Zwischenstands 5c7467d

Die GitHub-Prüfungen [Writer](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52787987230) und [Web-Suite](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52787987234) bestanden. Der lokale Rückwechsel auf 0.2.13 bestätigte unveränderte Projektdaten und Sicherungseinträge online und offline. Die Prüfung umfasst zwölf Projekte mit Bearbeitung in fünf Modulen je Stand sowie je einen leeren PDF-Arbeitsbereich. Die zusätzlichen Schrift- und Lizenznachweise sind im [Lizenzbericht](LICENSE-REVIEW.md) beschrieben.

## Absturzprüfung aller sechs Module

Die [Browserprobe](crash-recovery.mjs) verwendet ein temporäres Chromium-Profil. Sie startet den Browser nach jedem erzwungenen Prozessabbruch mit demselben Profil neu. In Notes prüft sie einen Speicherfehler, den erneuten Versuch und eine ältere Kopie. In Writer, Calc und Slides bleibt die bestätigte Eingabe bei einer noch laufenden Zeichenumwandlung erhalten.

In Draw bleibt bei offenem Änderungsdialog die zuletzt übernommene Beschriftung erhalten. Bei PDF dreht die Probe eine Seite, speichert und dreht zurück. Der zweite Schreibauftrag meldet Erfolg, während die IndexedDB-Transaktion durch weitere Lesezugriffe noch offen ist. Der Browser wird in diesem Zeitfenster beendet. Nach dem Neustart müssen die Daten der ersten Drehung, die Seitenansicht und die Miniatur übereinstimmen. In Draw und PDF muss die manuelle Sicherung als eigenständige Kopie wiederherstellbar sein, ohne das aktuelle Projekt zu verändern.

Die Prüfung gilt für die getesteten Daten und diesen Browser. Sie belegt keine Wiederherstellung von unbestätigten Dialogeingaben, bei Ausfall eines Datenträgers oder nach dem Löschen der Browserdaten.

## Abbruch einer Browserinstanz

Zwei lokale Tests mit einem getrennten Chromium-Profil bestanden. Nach erfolgreicher manueller Sicherung in Notes und einer weiteren automatisch gespeicherten Änderung wurde der Browserprozess gezielt zum Absturz gebracht. Beim Neustart blieb die zuletzt gespeicherte Notiz mit derselben Dokument-ID erhalten. Die ältere Sicherung konnte unter einer neuen ID wiederhergestellt werden. Ungespeicherte Eingaben, Stromausfall, Speichermangel im echten Profil und andere Browser sind davon nicht abgedeckt.

## Strukturierte Daten

CSV und TSV übernehmen formelähnliche Eingaben jetzt als Text. Im lokalen Chromium-Test blieben eine Kennung mit führenden Nullen, eine 17-stellige Zahl als Text und ein Feld mit dem Inhalt `=1+2` erhalten. openpyxl bestätigte den Texttyp beim XLSX-Export und den Zahlentyp einer Menge. Der CSV-Export schützt potenziell ausführbare Felder mit einem sichtbaren Apostroph. Die Erkennung des Trennzeichens berücksichtigt auch ein ungeschütztes Semikolon in der Kopfzeile einer sonst kommagetrennten Datei. Mehrdeutige Dialekte und andere Zeichensätze bleiben eine Einschränkung.

Die GitHub-Prüfung [f71e386](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52788807826) bestand einschließlich der Probe mit abgebrochenem Chromium-Prozess. Für [6169c2e](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52788501147) bestand die native Writer-Prüfung einschließlich Kaltstarts. Die nachfolgenden Änderungen betrafen die Web-Suite und die Testabdeckung.

## Zahlenformate in Calc

Der lokale Chromium-Test importierte eine Zelle mit zwei Dezimalstellen, änderte die Genauigkeit und übertrug das Format auf einen Bereich. Einmal Rückgängig stellte die Darstellung beider Zielzellen wieder her. Nach dem Ändern der Formatierung brach der Export mit Originallayout wie vorgesehen ab. Das separat erzeugte XLSX enthielt laut openpyxl die Werte 3 und 5 mit den Masken 0.000 und 0.00%, eine Summenformel mit Euroformat und dem berechneten Wert 8 sowie den 1. Januar 2024. Die Anzeige im Browser nach erneutem Import stimmte. Tests für die Seriennummern 59 bis 61 decken den fiktiven Excel-Schalttag 1900 ab. Der Datumsmodus 1904, individuelle Masken und die Übernahme leerer formatierter Zellen bleiben offen.

## Austausch mit LibreOffice Calc

Der [Integrationslauf für die Zahlenformate](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52791005697) bestand unter Linux in Chromium, Firefox und WebKit. Der lokale ODS-Test mit vier Blättern bestätigte den Import einer Formel mit Apostroph im Blattnamen und einem Bereich von einer absoluten zu einer relativen Adresse. Die Änderung eines Quellwerts von 11 auf 13 erhöhte das Ergebnis von 19 auf 21. odfpy und openpyxl prüften die erzeugten Dateien unabhängig.

LibreOfficeDev 26.8.0.0.alpha0 (2c87e51) öffnete zwei synthetische XLSX-Dateien und schrieb passende Werte und Formeln in ODS. Der Browser las die Blattverweise der so erzeugten ODS-Datei ein. Auch in Gegenrichtung erhielt LibreOffice bei der Konvertierung des AlpineCalc-ODS-Exports zu XLSX alle vier Blattnamen, die drei Formeln und die Werte 19, 11 und 42. Das ist eine Gegenprobe mit einer Entwicklungsversion unter Linux. Die Prüfung mit stabilen Office-Versionen, realen Arbeitsmappen und Microsoft Excel bleibt offen.

## PPTX-Objektpositionen

Der [Integrationslauf für ODS](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52791638632) bestand. In der anschließenden lokalen Slides-Prüfung wurde ein Bild auf 4,25 cm von links und 6 cm von oben gesetzt und proportional auf 150 Prozent skaliert. Chromium prüfte Ziehen, Pfeiltasten, Rücksetzen, Wiederöffnen und Sperren. python-pptx bestätigte Position, Abmessungen und den Erhalt der übrigen Objekte. Bilddateien und unbeteiligte Paketbestandteile blieben bytegleich. Die Ausgaben von LibreOfficeDev Impress 26.8.0.0.alpha0 lagen für die veränderte und die zurückgesetzte Folie innerhalb eines PDF-Punkts der erwarteten Geometrie. Die schematische Ansicht enthält keine Vorschau der Bildpixel oder des Folienmasters. Die Abnahme mit Microsoft PowerPoint und komplexen Präsentationen steht aus.

## Writer-Eingaben und Langdokument

Die GitHub-Prüfungen für [Writer](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52792910836) und [Web-Suite](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52792910850) bestanden für 305613e. Beim Test der offenen Texteingabe blieb die Zielposition trotz Speicherkürzel, Zurücksetzen und Doppelklick erhalten. Für die Wortänderung wurde ein Zoomwechsel vor dem Übernehmen abgefangen. Eingaben mit Tabulatoren bleiben zur Korrektur im Feld. Der Text ist erst nach der Übernahme Bestandteil des Dokuments.

Die getrennte Gegenprobe in LibreOfficeDev Writer 26.8.0.0.alpha0 bestätigte bei zwei DOCX- und zwei ODT-Dateien die Tastatureingabe mit Umlauten, zwei Bilder, 150 nummerierte Absätze und die Schlusstabelle. Der zusätzliche lokale Langtest mit Seitensprung öffnete 50 Seiten, wechselte auf die letzte Seite und ersetzte Text in Absatz 1200. ODT und PDF enthielten alle 1200 Absatzmarken in Reihenfolge sowie den Inhalt der Schlusstabelle. Die Bearbeitung verwendete den Suchadapter, keinen dauerhaften nativen Schreibcursor. Große Dokumente mit komplexen Layouts, Bildern und Kommentaren bleiben offen.

## PDF-Signaturtest und Menüband

Im [Integrationslauf für df04100](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52798716902) wartete der ältere Test auf die Navigation „Menüband“. Der lokal reproduzierte Fehler trat vor dem Klick auf „Sichern“ auf. Die temporäre Testkopie sucht jetzt gezielt nach der Werkzeugleiste „Menüband“. Beide Prüfungen mit synthetischen Testdateien bestanden anschließend lokal einschließlich der separaten OpenSSL-Kontrolle beider Revisionen und der Erkennung einer veränderten PDF-Datei. Der Stand 0.2.13 und seine Testdatei blieben unverändert.

## Fokus am rechten Rand des Menübands

Der [Browserlauf für 7b60964](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52800225036) grenzte das Problem in WebKit auf die Taste Ende in Writer ein. Der richtige Knopf erhielt den Fokus, lag aber außerhalb des sichtbaren Bereichs. Das Menüband berechnet nun den horizontalen Versatz direkt aus der Position der Schaltfläche und dem sichtbaren Rand. Der Test misst die unveränderten Sichtbarkeitsgrenzen nach dem nächsten Bildaufbau. Chromium bestand lokal in allen sechs Modulen. Der lokale WebKit-Download und der Abruf des Playwright-Containers waren mit HTTP 403 gesperrt. WebKit wird in GitHub Actions geprüft.

Der [Folgelauf](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52800857740) meldete bei 390 Pixel Breite trotz 321 Pixel horizontalem Versatz eine rechte Schaltflächenkante bei 446,58 Pixel. Die Writer-Schaltflächen wurden durch die bisherige automatische Anpassung separat auf 85 Prozent skaliert. Sie behalten jetzt ihre normale Größe, während die darunter angeordneten Werkzeuggruppen weiterhin angepasst werden. Die Sichtbarkeitsprüfung bleibt bestehen.

### PPTX und PDF

Slides und die PDF-Konvertierung verwenden denselben PPTX-Generator mit privatem JSZip 3.10.2. Der Browser-Test überträgt den Text eines zweiseitigen PDFs in zwei bearbeitbare Folien. Die unabhängige Dateiprüfung kontrolliert Reihenfolge, Sonderzeichen und das Fehlen von Sprechernotizen. Die Prüfung deckt keine originalgetreue Rekonstruktion beliebiger PDF-Layouts ab.

### Datenschutz beim Tabellenimport

Vor dem Einlesen als Datenkopie weist Calc bei XLSX und ODS darauf hin, dass ausgeblendete Blätter, Spalten und Zeilen sichtbar werden und in gespeicherten oder exportierten Kopien enthalten sein können. Der Hinweis gilt für alle Datenkopien. Er erkennt keine vertraulichen Inhalte und entfernt keine Werte. Neuere Datenkopien behalten einfache Ausblendungen beim Export bei. Bei einer XLSX-Layoutkopie bleiben auch ausgeblendete Informationen des Originals im Paket.

Der Test verwendet eine XLSX-Datei mit einem als `veryHidden` markierten Blatt und eine ODS-Datei mit einem ausgeblendeten Blatt. Beide enthalten zudem eine ausgeblendete Zeile und Spalte. Bei Abbruch prüft der Test den lokalen Projektspeicher. Bei Zustimmung kontrolliert er alle drei zuvor ausgeblendeten Beispielwerte.

### PDF-Text in WebKit

Im GitHub-Lauf 52863893500 scheiterte WebKit bei der Übernahme von PDF-Text in PPTX. In Chromium ließ sich der Fehler bei fehlender asynchroner Iteration über ReadableStream in PDFPageProxy.getTextContent reproduzieren. In diesem Fall liest PDF.js die Textblöcke jetzt über getReader(). Der lokale Test erzeugte danach wieder zwei Folien. Die Einzeltests prüfen die unveränderte native Verarbeitung sowie Ende, Abbruch und Fehler beim alternativen Lesen. Andere PDF.js-Funktionen und reale Safari-Geräte benötigen eigene Nachweise.
