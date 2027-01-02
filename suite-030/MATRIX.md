# Funktionsmatrix 0.3.0

Erfasst sind die Funktionen des Auftrags. Bezug ist die integrierte Web-App aus dem 0.2.13-Build und die getrennten Labore. Vorhanden bedeutet im Code gefunden, noch ohne vollständige Abnahme. Getestet gilt nur im jeweils angegebenen Umfang. Offen bedeutet fehlender Nachweis, auch bei möglichen Teilimplementierungen. Aufwand und Risiko sind relative Schätzungen (K klein, M mittel, H hoch). P0 sperrt die Freigabe, P1 gehört zum Zielumfang, P2 ist für spätere Versionen geplant. Die Muss-Kriterien im [Plan](STATUS.md) haben Vorrang.

|Bereich|Funktion|Stand|Ziel|Priorität|Aufwand|Risiko|Abhängigkeit und betroffene Daten|
|---|---|---|---|---|---|---|---|
|Suite|Eine gemeinsame Web-App mit sechs Modulen|Alle sechs in Chromium gestartet|0.3.0|P1|M|M|App-Shell, alle Dokumente|
|Suite|Einheitliche Navigation|Vorhanden, Teilumfang|0.3.0|P1|M|M|App-Shell, alle Dokumente|
|Suite|Einheitliches professionelles Design|Vorhanden, Teilumfang|0.3.0|P1|M|M|App-Shell, alle Dokumente|
|Suite|Unterstützung für Maus und Tastatur|Alt+F10, Tab, Umschalt+Tab und Esc aus Werkzeugen und Registern in sechs Modulen geprüft, Teilumfang|0.3.0|P1|M|M|App-Shell, alle Dokumente|
|Suite|Unterstützung für Touchscreens|Vorhanden, Teilumfang|0.3.0|P1|M|M|App-Shell, alle Dokumente|
|Suite|Responsive Benutzeroberfläche|390 px ohne Seitenüberlauf geprüft|0.3.0|P1|M|M|App-Shell, alle Dokumente|
|Suite|Heller und dunkler Darstellungsmodus|Vorhanden, Teilumfang|0.3.0|P1|M|M|App-Shell, alle Dokumente|
|Suite|Möglichst lokale Dokumentbearbeitung|Vorhanden, Teilumfang|0.3.0|P0|H|H|App-Shell, alle Dokumente|
|Suite|Kein verpflichtender Cloud-Dienst|Vorhanden, Teilumfang|0.3.0|P1|M|M|App-Shell, alle Dokumente|
|Suite|Zuverlässige Import- und Exportfunktionen|Vorhanden, Teilumfang|0.3.0|P0|H|H|App-Shell, alle Dokumente|
|Suite|Automatische und manuelle Sicherungen|Konfliktkopie bei knappem Browserspeicher in Writer geprüft. Unabhängiger Download und Wiederimport nach paralleler Umbenennung in allen sechs Modulen geprüft|0.3.0|P0|H|H|App-Shell, alle Dokumente|
|Suite|Wiederherstellung nach Abstürzen|Writer-Labor mit geprüfter Einfügeposition bei zwei gleichlautenden Absätzen in ODT und DOCX. Alle sechs Module und freiwillige Writer-Entwurfssicherung nach Chromium-Prozessabsturz geprüft, Writer mit geprüftem ZIP-Import ins Eingabefeld bei identischer Arbeitskopie, manueller ZIP-Rettung per Strg+S bei laufender Prüfung und lokaler Entwurfssicherung während ungeklärter Cursorbewegung in ODT und DOCX, mit erhaltener Trennstelle nach Worker-Abbruch in ODT und mit bestätigter Übernahme von Einfügetext, Wortersatz und Auswahlersatz über einen automatischen Seitenwechsel in beiden Markierungsrichtungen|0.3.0|P0|H|H|App-Shell, alle Dokumente|
|Suite|Offline-Funktionalität, soweit technisch möglich|Neustart und Notiz geprüft, freiwilliges Writer-Paket mit Offline-Eingabe und ODT in Chromium|0.3.0|P0|H|H|App-Shell, alle Dokumente|
|Suite|Gute Leistung|Vorhanden, Teilumfang|0.3.0|P1|M|M|App-Shell, alle Dokumente|
|Suite|Sicherheit und Datenschutz|Vorhanden, Teilumfang|0.3.0|P0|H|H|App-Shell, alle Dokumente|
|Suite|Barrierearme Bedienung|Vorhanden, Teilumfang|0.3.0|P1|M|M|App-Shell, alle Dokumente|
|Suite|Zuverlässige Verarbeitung größerer Dokumente|Vorhanden, Teilumfang|0.3.0|P1|M|M|App-Shell, alle Dokumente|
|Design|Einheitliches Menüband mit Registerkarten|Rückkehr aus Werkzeugen und Datei mit Esc in sechs Modulen, beschriftete Werkzeuggruppen in allen Startregistern|0.3.0|P1|M|M|Menüband, alle Module|
|Design|Einheitliche Werkzeuggruppen|Calc, Slides, Notes und Draw mit gemeinsamen Gruppen nach Writer-Vorbild. Elf Register bei 320 und 1366 px geprüft, einschließlich Fokus vor der ersten Größenmessung. PDF und Writer behalten ihre vorhandenen Gruppen|0.3.0|P1|M|M|Menüband, alle Module|
|Design|Gleiche Farben|Vorhanden, Teilumfang|0.3.0|P1|M|M|Menüband, alle Module|
|Design|Gleiche Schriftarten|Vorhanden, Teilumfang|0.3.0|P1|M|M|Menüband, alle Module|
|Design|Einheitliche Symbole|Acht gemeinsame Symbole für wiederkehrende Befehle in Calc, Slides, Notes und Draw. Weitere Befehle offen|0.3.0|P1|M|M|Menüband, alle Module|
|Design|Gleiche Schaltflächen|Vorhanden, Teilumfang|0.3.0|P1|M|M|Menüband, alle Module|
|Design|Einheitliche Abstände|Vorhanden, Teilumfang|0.3.0|P1|M|M|Menüband, alle Module|
|Design|Einheitliche Seitenleisten|Vorhanden, Teilumfang|0.3.0|P1|M|M|Menüband, alle Module|
|Design|Einheitliche Dialogfenster|Vorhanden, Teilumfang|0.3.0|P1|M|M|Menüband, alle Module|
|Design|Einheitliche Datei-Menüs|Sicherung, Dokument, Export und Druck in Calc, Slides, Notes und Draw. Writer und PDF mit eigenen Datei-Ansichten|0.3.0|P0|H|H|Menüband, alle Module|
|Design|Einheitliche Speicherfunktionen|Vorhanden, Teilumfang|0.3.0|P1|M|M|Menüband, alle Module|
|Design|Einheitliche Exportfunktionen|Vorhanden, Teilumfang|0.3.0|P0|H|H|Menüband, alle Module|
|Design|Gleiche Navigation zwischen den Modulen|Vorhanden, Teilumfang|0.3.0|P1|M|M|Menüband, alle Module|
|Design|Einheitliche Statusleisten|Vorhanden, Teilumfang|0.3.0|P1|M|M|Menüband, alle Module|
|Design|Einheitliche Zoomsteuerung|Vorhanden, Teilumfang|0.3.0|P1|M|M|Menüband, alle Module|
|Design|Einheitliche Benachrichtigungen|Vorhanden, Teilumfang|0.3.0|P1|M|M|Menüband, alle Module|
|Design|Einheitliche Fehlermeldungen|Vorhanden, Teilumfang|0.3.0|P1|M|M|Menüband, alle Module|
|Design|Einheitliche Einstellungen|Vorhanden, Teilumfang|0.3.0|P1|M|M|Menüband, alle Module|
|Design|Responsives Design|Vorhanden, Teilumfang|0.3.0|P1|M|M|Menüband, alle Module|
|Design|Hell- und Dunkelmodus|Startansichten in Chromium geprüft, weitere Ansichten offen|0.3.0|P1|M|M|Menüband, alle Module|
|Komponenten|Gemeinsame Farbdefinitionen|Vorhanden, Teilumfang|0.3.0|P1|M|M|Gemeinsame Oberfläche|
|Komponenten|Einheitliche Designvariablen|Vorhanden, Teilumfang|0.3.0|P1|M|M|Gemeinsame Oberfläche|
|Komponenten|Wiederverwendbare Schaltflächen|Vorhanden, Teilumfang|0.3.0|P1|M|M|Gemeinsame Oberfläche|
|Komponenten|Wiederverwendbare Werkzeugleisten|Vorhanden, Teilumfang|0.3.0|P1|M|M|Gemeinsame Oberfläche|
|Komponenten|Gemeinsame Dialogkomponenten|Vorhanden, Teilumfang|0.3.0|P1|M|M|Gemeinsame Oberfläche|
|Komponenten|Einheitliche Icons|Vorhanden, Teilumfang|0.3.0|P1|M|M|Gemeinsame Oberfläche|
|Komponenten|Gemeinsame Navigation|Vorhanden, Teilumfang|0.3.0|P1|M|M|Gemeinsame Oberfläche|
|Komponenten|Einheitliche Dateidialoge|Vorhanden, Teilumfang|0.3.0|P0|H|H|Gemeinsame Oberfläche|
|Komponenten|Gemeinsame Statusanzeigen|Vorhanden, Teilumfang|0.3.0|P1|M|M|Gemeinsame Oberfläche|
|Writer|Dauerhaft sichtbaren Textcursor|Native Positionsmeldung nach Bestätigung, dauerhafte Sitzung offen|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Direkte Texteingabe im Dokument|Writer-Labor mit erneuter Eingabe nach Rücknahme am ursprünglichen Klickpunkt, Klick in einen leeren Standardabsatz zwischen gleichen Texten, Weiterschreiben auf Seite zwei und nach dreiseitiger Ersteingabe (DOCX/ODT), vorgemerktem Folgetext, bestätigtem Verwerfen, Erhalt der Auswahl und Entwurfsrettung nach Worker-Ausfall geprüft|0.3.0|P0|H|H|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Cursorbewegung mit Maus|Erste Taste nach Klick auf den Text und beide Enden einer gezogenen Auswahl geprüft, komplexe Umbrüche offen|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Cursorbewegung mit Tastatur|Virtuelle Löschereignisse einschließlich Bildschirmzeilen und nicht abbrechbarer Rücktaste im leeren Feld während der Prüfung stoppen vorgemerkte Schritte und automatische Texteingabe im Labor. Strg+Pos1 und Strg+Ende im Labor über drei Seiten mit 130 Absätzen in ODT und DOCX, mit Umschalt bis 500 UTF-16-Codeeinheiten. Zeichenweise auch mit wartenden Pfeiltasten und zwischen Absätzen mit teilweise fettem Text in DOCX und ODT geprüft. Automatischer Seitenwechsel mit ←, → und Strg+↓ sowie Absatzsprünge und Wortsprünge über automatische Seitenwechsel in DOCX und ODT. Wortweises Löschen ohne Auswahl bleibt auf den Absatz begrenzt|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Textmarkierung|Gesamtauswahl im Labor mit Strg+A oder ⌘A für einfache Dokumenttexte bis 500 UTF-16-Einheiten, auch bei ausstehendem Pfeiltastenschritt mit erneuter Bestätigung vor dem Ersetzen. Im Haupteditor und im Labor per Tastatur geprüft, im Labor auch Auswahl und Ersetzen über einen einfachen Absatzwechsel in DOCX und ODT, auch über den Absatzrand mit Strg+Umschalt+↑ oder ↓, ODT- und DOCX-Markierung auf der Seite, über einen automatischen Seitenumbruch per Tastatur markieren und kopieren, bei genau einem einfachen Absatzwechsel auch formatieren, ausschneiden, löschen und mehrzeilig ersetzen, Mausauswahl in beide Richtungen auch bei wiederholten Wörtern und identischen Absatzpaaren mit bestätigter Position|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Markieren über mehrere Absätze|Haupteditor und einfache benachbarte Standardabsätze im Labor mit Tastatur, Maus in beiden Richtungen auf derselben Seite und mehrzeiligem Ersatz in ODT und DOCX geprüft, freie native Auswahl offen|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Rücktaste|Kombiniertes ä und zwei Emoji am Dokumentende und vor Satzzeichen mit Rücknahme in ODT und DOCX geprüft. Nach geleertem Entwurf bleibt das ODT unverändert. Ein Zeichen links der bestätigten Position im DOCX-Labor und nach Doppeleingabe vor einer abschließenden ODT-Tabelle geprüft, Strg+Rücktaste in ODT|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Entfernen|Kombiniertes ä und zwei Emoji vor Satzzeichen mit Rücknahme in ODT und DOCX geprüft. Nach geleertem Ersatztext bleibt die DOCX-Auswahl erhalten. Ein Zeichen rechts der bestätigten Position in DOCX und im Haupteditor geprüft, Strg+Entf und Auswahl löschen in ODT|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Kopieren|Im Haupteditor und als unformatierter Text aus der ODT-Auswahl mit Strg+C in Chromium geprüft|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Ausschneiden|Haupteditor und Labor mit DOCX und ODT geprüft, im Labor auch über einen einfachen Absatzwechsel am automatischen Seitenumbruch. Verweigerte Zwischenablage erhält die Auswahl. Erneutes Strg+X nach geleertem Ersatztext schützt Auswahl und Zwischenablage|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Einfügen|Haupteditor und Labor mit DOCX und ODT geprüft, im Labor als Text mit Bestätigung|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Rückgängig|Haupteditor und Writer-Labor, Strg+Z mit bestätigter Cursorposition, Schutz geleerter Entwürfe bei abgewiesenen Schritten im Labor sowie Tabellenverlauf und Wiederherstellung rückwärts markierter Zelltexte im Haupteditor geprüft|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Wiederholen|Haupteditor und Writer-Labor, Dokumentverlauf und Textentwurf getrennt geprüft, Wiederholung von Tabellenänderungen mit aktuellen Zellinhalten und Einfügestelle nach Textersatz|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Eingabe von Sonderzeichen|Im Haupteditor Eingabeumwandlung mit Abbruch und Bestätigung geprüft, Chromium-Prozessabsturz während einer weiteren Umwandlung. Im Writer-Labor synthetisch geprüft|0.3.0|P0|H|H|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Eingabe von Umlauten|Im Writer-Labor einschließlich doppeltem Ö am Wortanfang und vorgemerkter Eingabe in ODT und DOCX geprüft|0.3.0|P0|H|H|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Bearbeitung größerer Dokumente|160 Zeilen mit Neuladen im Haupteditor, 1200 Absätze im Writer-Labor, weitere Lasttests offen|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Mehrseitige Dokumente|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Touchscreen-Eingabe|DOCX-Einfügung im Zielwort bei 390 px in Chromium geprüft, echte Geräte offen|0.3.0|P0|H|H|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Zuverlässige Bildschirmtastatur-Unterstützung|IME und synthetisches Löschen von Zeichen, Wörtern und Absatzteilen in beiden Richtungen mit Rücknahme im ODT- und DOCX-Labor in Chromium geprüft, echte Gerätetastaturen offen|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Schriftarten|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Schriftgrößen|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Fett|Eindeutige Suchtreffer, gemischte direkte Attribute, erneute Auswahl und Kombination über zwei Absätze in DOCX und ODT geprüft, Tastaturauswahl über einen automatischen Seitenwechsel, Einzelprobe in DOCX-Tabellenzelle|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Kursiv|Eindeutige Suchtreffer, gemischte direkte Attribute, erneute Auswahl und Kombination über zwei Absätze in DOCX und ODT geprüft, Tastaturauswahl über einen automatischen Seitenwechsel, Einzelprobe in DOCX-Tabellenzelle|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Unterstrichen|Eindeutige Suchtreffer, gemischte direkte Attribute, erneute Auswahl und Kombination über zwei Absätze in DOCX und ODT geprüft, Tastaturauswahl über einen automatischen Seitenwechsel, Einzelprobe in DOCX-Tabellenzelle|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Schriftfarben|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Texthervorhebungen|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Absatzformatierung|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Textausrichtung|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Zeilenabstände|Faktor 1,15 bei importierten Absätzen vor und nach Wiederöffnen sowie in DOCX und ODT geprüft|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Einzüge|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Aufzählungen|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Nummerierungen|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Formatvorlagen|Vorhanden, Teilumfang|Später|P2|H|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Überschriften|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Seitenumbrüche|600 Absatzanfänge über 24 Seiten geprüft. Manueller Seitenanfang in DOCX und ODT mit Navigation, Löschschutz sowie Verbinden und Ersetzen davor geprüft. Weitere Schriften offen|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Kopfzeilen|DOCX → ODT → DOCX mit 0 Twips und getrennter Textfläche geprüft, PDF-Rand für 0, 720 und 815 Twips geprüft|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Fußzeilen|DOCX → ODT → DOCX mit 720 und 815 Twips geprüft, PDF-Rand für 0, 375, 720 und 815 Twips geprüft|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Seitenzahlen|Kopfzeile allein, hinter Text und mit Tabulatoren sowie Fußzeile links, mittig, rechts als dynamisches Feld DOCX → ODT → DOCX geprüft. Abschnittswechsel und kombinierte Felder offen|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Tabellen|Leere Absätze und einzelne Umbrüche in DOCX und ODT getrennt geprüft. Manuelle Umbrüche mit Zeichen- und Absatzformaten im DOCX-Haupteditor geprüft. Einheitliche Zellinnenabstände im Haupteditor und Seitenverteilung mit sechs Tabellen in LibreOffice geprüft|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Tabellenzellen bearbeiten|Text und Breite neben verbundenen Zellen in DOCX → ODT → DOCX mit festen Spaltenbreiten geprüft. Im Haupteditor über DOCX, ODT und PDF geprüft, im Labor Eingabe in verbundenen DOCX- und ODT-Zellen, DOCX-Auswahl über zwei Zeilen und Ablehnung einer simulierten Absatzverschiebung geprüft|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Vertikale Zellausrichtung|Oben, mittig, unten sowie fehlende Angabe im Haupteditor bei DOCX → ODT → DOCX geprüft. Geerbte ODT-Zellvorlage, direktes Überschreiben und automatische Ausrichtung beim Import geprüft. LibreOffice-Positionsvergleich für eine einfache Tabelle|0.3.0|P1|M|M|Tabellendialog, Zellvorlagen und Office-Export|
|Writer|Tabellenzeilen und Spalten|Haupteditor mit Tab und Umschalt+Tab, Einfügen und Verschieben in beide Richtungen, bestätigtem Löschen, bis zu 20 Schritten pro Tabelle und fester Gesamtbreite in DOCX und ODT geprüft. Verbundene Zellen gesperrt|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Bildtitel und Alternativtext|Einzelbild in DOCX und ODT getrennt bearbeiten, speichern und löschen, in LibreOffice konvertiert. Komplexe Zuordnungen offen|0.3.0|P1|M|M|DOM, Bildobjekte und XML|
|Writer|Bilder einfügen|Getestet im Writer-Labor, synthetisch|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Bilder verschieben|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Bilder skalieren|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Bildpositionierung|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Textumbruch um Bilder|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Bildbeschriftungen|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Formen|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Hyperlinks|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Inhaltsverzeichnisse|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Rechtschreibprüfung|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Suchen und Ersetzen|Im Labor Schutz vor Teiltreffern in zusammengesetzten Zeichen in DOCX und ODT, DOCX-Ersetzung nach einem Tabulator mit Absatz-Tabstopps und Titeländerung mit Fuß- und Endnoten geprüft|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Kommentare|DOCX-Punkt und eindeutige Markierung geprüft, bei Mehrdeutigkeit Hinweis ohne Auswahl, ODT-Kommentar nach Warnung ausgelassen|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Änderungsverfolgung|DOCX-Einfügung nach Warnung übernommen und Löschung ausgelassen, Verlauf geht verloren|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Dokumentvergleich|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Druckvorschau|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Seitenlayout|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|Papierformate|Vorhanden, Teilumfang|0.3.0|P1|M|M|DOM, LibreOfficeKit, Text und Objekte|
|Writer|DOCX-Import|Labor und Haupteditor mit Tabelle, Bild und Unicode geprüft, Warnung bei fehlendem Bild, erkannte ausgeblendete Texte nach Bestätigung ausgelassen|0.3.0|P0|H|H|DOM, LibreOfficeKit, Text und Objekte|
|Writer|DOCX-Export|Labor und Haupteditor mit Tabelle, Bild und Unicode geprüft, Warnung bei fehlendem Bild im Haupteditor|0.3.0|P0|H|H|DOM, LibreOfficeKit, Text und Objekte|
|Writer|ODT-Import|Labor und Haupteditor mit Tabelle, Bild und Unicode geprüft, Warnung bei fehlendem Bild, erkannte ausgeblendete Zeichen und Absätze nach Bestätigung ausgelassen|0.3.0|P0|H|H|DOM, LibreOfficeKit, Text und Objekte|
|Writer|ODT-Export|Labor und Haupteditor mit Tabelle, Bild und Unicode geprüft, Warnung bei fehlendem Bild im Haupteditor|0.3.0|P0|H|H|DOM, LibreOfficeKit, Text und Objekte|
|Writer|PDF-Export|Labor und Haupteditor mit Tabelle, Bild und Unicode geprüft, Warnung bei fehlendem Bild im Haupteditor|0.3.0|P0|H|H|DOM, LibreOfficeKit, Text und Objekte|
|Calc|Große bearbeitbare Tabellen|200 × 26 belegte Zellen und Neuladen in Chromium geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Mehrere Tabellenblätter|Zwei Blätter mit XLSX geprüft|0.3.0|P0|H|H|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Tabellenblätter erstellen|Freie Nummer bei Namenskollision und aktives Blatt nach Rückgängig und Wiederholen geprüft|0.3.0|P0|H|H|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Tabellenblätter löschen|Abbruch, Rücknahme, Wiederholung, Bezüge und Schutz des letzten sichtbaren Blatts geprüft|0.3.0|P0|H|H|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Tabellenblätter umbenennen|Doppelte Namen abgewiesen, Apostroph und Bezüge nach XLSX und ODS geprüft|0.3.0|P0|H|H|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Tabellenblätter duplizieren|Eigene und fremde Bezüge, Text, Blattreihenfolge und Ergebnisse nach XLSX und ODS geprüft|0.3.0|P1|M|H|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Tabellenblätter verschieben|Verschieben und Export geprüft|0.3.0|P0|H|H|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Zeilen einfügen|Im Raster mit Formeln, Rückgängig und Datenkopie geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Zeilen löschen|Mit Bestätigung und Schutz direkter Bezüge geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Spalten einfügen|Im Raster mit Formeln, Rückgängig und Datenkopie geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Spalten löschen|Mit Bestätigung und Schutz direkter Bezüge geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Zeilen und Spalten ausblenden|Importierte Ausblendungen beim Export erhalten, verschoben und aufgehoben. Neue Ausblendungen im Raster offen|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Zeilenhöhen ändern|Offen|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Spaltenbreiten ändern|Offen|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Zellbereiche markieren|Umschalt+Klick und Bereichseingabe bis Z200 geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Zellen kopieren|Werte und Formeln zwischen Blättern sowie überlappende Bereiche geprüft, Strg+C als TSV|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Zellen ausschneiden|Innerhalb eines Blatts und zwischen Blättern mit Bestätigung, Bezugsanpassung und Rücknahme geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Zellen einfügen|Tabgetrennte Bereiche mit Bestätigung und Verlauf geprüft, Formatübernahme auch zwischen Blättern|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Rückgängig und Wiederholen|Fortlaufende Eingabe, Zellbereiche und Strukturänderungen geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Suchen und Ersetzen|Blattübergreifende Suche, wörtlicher Textersatz im aktiven Blatt oder in allen Blättern mit Vorschau, Schutz zusammengesetzter Zeichen und gemeinsamer Rücknahme, Formeln und Zahlen ausgenommen|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Formelleiste|Mehrzeilige Eingabe, bestätigte Zeichenumwandlung, Abbruch und Neuladen ohne Fokuswechsel geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Zelladressen|Vorhanden, Teilumfang|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Zellbezüge|Vorhanden, Teilumfang|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Automatische Neuberechnung|Geänderte Zellwerte in 14 Rechenformeln über XLSX, ODS und XLSX-Rückimport geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|SUMME / SUM|Direkte Wahrheitswerte, Zellbezüge, Bereichstexte und Neuberechnung über XLSX und ODS geprüft. Ein-Euro-Grenze in XLSX und ODS geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|MITTELWERTWENN / AVERAGEIF|Textkriterium mit getrennter Zahlenspalte in XLSX und ODS, optionaler Bereich im Rechentest. Ein-Euro-Grenze in XLSX und ODS geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|MITTELWERTWENNS / AVERAGEIFS|Zwei Kriterien und Blattverweis nach Duplizieren und Umbenennen in XLSX und ODS geprüft. Ein-Euro-Grenze in XLSX und ODS geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|MITTELWERT / AVERAGE|Direkte Wahrheitswerte, Zellbezüge, Bereichstexte und Neuberechnung über XLSX und ODS geprüft. Ein-Euro-Grenze in XLSX und ODS geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|MIN|Direkte Wahrheitswerte, Zellbezüge, Bereichstexte und Neuberechnung über XLSX und ODS geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|MAX|Direkte Wahrheitswerte, Zellbezüge, Bereichstexte und Neuberechnung über XLSX und ODS geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|WENN / IF|Textvergleich, leere Ergebnisse und Wechsel von Text zur formatierten Zahl in XLSX und ODS geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|UND / AND|Verschachtelte Vergleiche, leere Zellen und Text in Bereichen geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|ODER / OR|Wahrheitswerte und Formeln in ODS und XLSX, Fehlerweitergabe geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|ZÄHLENWENN / COUNTIF|Numerisches Kriterium in XLSX und ODS geprüft, Platzhalter nur im Rechentest|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|SUMMEWENN / SUMIF|Textkriterium mit getrennter Summenspalte in XLSX und ODS geprüft. Ein-Euro-Grenze in XLSX und ODS geprüft|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|SUMMEWENNS / SUMIFS|Zwei Kriterien und Blattverweis nach Duplizieren und Umbenennen in XLSX und ODS geprüft. Ein-Euro-Grenze in XLSX und ODS geprüft|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|ZÄHLENWENNS / COUNTIFS|Text und Zahl mit Vergleichsoperator in XLSX und ODS geprüft|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|SVERWEIS / VLOOKUP|Exakte Suche mit erstem Treffer, XLSX und ODS|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|WVERWEIS / HLOOKUP|Erster exakter Treffer in der ersten Zeile, Kombination mit VERGLEICH über Blattgrenzen und Neuberechnung in XLSX und ODS geprüft. Näherungssuche offen|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|XVERWEIS / XLOOKUP|Erster und letzter Treffer, Platzhalter und Ersatzwert mit Zeilen und Spalten in XLSX und ODS geprüft. Numerische Näherung in beiden Richtungen geprüft, bei Leerzellen Hinweis vor XLSX- und ODS-Export wegen abweichender Ergebnisse in LibreOfficeDev. Binäre Suche für streng sortierte Zahlenbereiche. Textnäherung und binäre Suche mit doppelten Schlüsseln offen|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|INDEX|Einzelwerte aus Bereichen, XLSX und ODS|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|VERGLEICH / MATCH|Exakte Suche im Vektor, XLSX und ODS|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Datumsfunktionen|DATUM, JAHR, MONAT, TAG, EDATUM, MONATSENDE und WOCHENTAG mit numerischen Werten ab März 1900, Schaltjahr und Wechsel zwischen XLSX und ODS geprüft|0.3.0|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Uhrzeitfunktionen|ZEIT, STUNDE, MINUTE und SEKUNDE mit ganzen Sekunden, Tageswechsel, Zeitstempel und Neuberechnung zwischen XLSX und ODS geprüft|0.3.0|P1|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Textfunktionen|LINKS, RECHTS, TEIL, LÄNGE, GROSS, KLEIN, GLÄTTEN, SÄUBERN, FINDEN, ERSETZEN und WECHSELN mit XLSX und ODS geprüft, weitere Funktionen offen|0.3.0|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Mathematische Funktionen|GANZZAHL, WURZEL, POTENZ, RUNDEN nach Subtraktion sowie AUFRUNDEN und ABRUNDEN auf Zehner und Hundertstel in XLSX und ODS geprüft, weitere Funktionen offen|0.3.0|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Statistische Funktionen|MEDIAN, KGRÖSSTE und KKLEINSTE sowie Varianz und Standardabweichung für Stichprobe und Grundgesamtheit mit XLSX und ODS geprüft, weitere Funktionen offen|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Relative Zellbezüge|Beide Bereichsenden auf einem benannten Blatt beim Kopieren geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Absolute Zellbezüge|Beim Kopieren unverändert, XLSX und ODS geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Gemischte Zellbezüge|Feste Spalte und feste Zeile beim Kopieren in ein anderes Blatt geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Zellbereiche|Rechteckige Bereiche in mehreren Blättern geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Bezüge zwischen Tabellenblättern|XLSX und ODS mit vier Blättern geprüft|0.3.0|P0|H|H|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Automatische Neuberechnung|Geänderte Zellwerte in 14 Rechenformeln über XLSX, ODS und XLSX-Rückimport geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Abhängigkeiten zwischen Formeln|201 Formeln über zwei Blätter in XLSX und ODS nach Eingabeänderung geprüft, INDEX mit VERGLEICH im selben Blatt|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Erkennung von Zirkelbezügen|Kreis über zwei Blätter mit Rücknahme, Wiederholung und Korrektur geprüft. WENNFEHLER verdeckt den Kreis nicht|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Schriftarten|Sechs Optionen, Darstellung abhängig von lokalen Schriften im nativen Projekt, in ODS und XLSX geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Schriftgrößen|Acht Größen von 10 bis 24 pt im nativen Projekt, in ODS und XLSX geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Fett, Kursiv und Unterstrichen|Einzeln und gemeinsam im Bereich im nativen Projekt, in ODS und XLSX geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Schriftfarben|Fünf Farben, Datenkopien in ODS und XLSX geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Zellhintergründe|Fünf Hintergrundfarben, 25 Kontrastpaare geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Rahmen|Alle 15 Kombinationen dünner Kanten im Raster, in der Druckansicht, in ODS und XLSX geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Zahlenformate|40 ODS-Masken im Browser geprüft, leere Zellen bis Z200 einschließlich wiederholter ODS-Zellen mit Zeilen- und Spaltenvorgaben, XLSX mit openpyxl geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Währungen|Euro und USD in ODS geprüft, Euro-Formel über XLSX und ODS|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Prozentwerte|ODS und XLSX mit unskaliertem Zahlenwert geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Datumsformate|Kalendertage, Zeitstempel und reine Uhrzeiten mit ganzen Sekunden in ODS und XLSX inklusive ISO-Masken aus Desktop-Calc, abweichende oder doppelte Datumsbasis beim Import abgewiesen. Umrechnung aus System 1904 und Zeitspannen offen|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Dezimalstellen|0 bis 6 für einfache Zahlenmasken|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Textausrichtung|Links, zentriert und rechts im nativen Projekt, in ODS und XLSX geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Textumbruch|Automatischer Umbruch im Bereich, XLSX und ODS geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Zellen verbinden|Offen|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Bedingte Formatierung|Offen|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Sortieren|Offen|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Filtern|Offen|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Tabellenformatierung|Offen|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Datenvalidierung|Offen|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Dropdown-Listen|Offen|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Doppelte Werte erkennen|Offen|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Datenbereiche verwalten|Markieren, Kopieren und Einfügen, benannte Bereiche offen|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Import strukturierter Daten|UTF-8, mehrzeiliger CSV-Text und Weiterbearbeitung in XLSX und ODS geprüft|0.3.0|P0|H|H|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Diagramme|Eigenständige SVG-Ausgabe und Erhalt im Test der Layoutkopie|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Diagrammbearbeitung|Offen|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Verschiedene Diagrammtypen|Balken und Linie als SVG, Einbettung offen|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Pivot-Tabellen|Offen|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Benannte Bereiche|Offen|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Größere Datenmengen|5.200 Zellen geprüft, größere Raster offen|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Erweiterte Formelauswertung|Offen|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Leistungsfähige Tabellenberechnung|400 bedingte Mittelwerte bei 5.200 Zellen mit Neuberechnung nach XLSX und ODS geprüft. Gemeinsame Wertebereiche nur innerhalb einer Rasteraktualisierung, komplexe Formelketten offen|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|XLSX öffnen|Unicode-Zeichenreferenzen in Einzelzellen und gemeinsamer Zeichenfolgentabelle, zwei Blätter, Formel ohne Ergebnis, Desktop-Calc und Hinweis auf ausgeblendete Daten geprüft. Gemeinsame Formeln nach Bearbeitung geprüft. Mehrdeutige Zellen und Blattziele, Matrixformeln, Datentabellen und Fehlerkonstanten abgewiesen|0.3.0|P0|H|H|Zellmodell, Formeln und Arbeitsmappen|
|Calc|XLSX bearbeiten|Zahlen und einfache Texte, geteilte Zeichenfolgen blattübergreifend geprüft|0.3.0|P0|H|H|Zellmodell, Formeln und Arbeitsmappen|
|Calc|XLSX wieder speichern|Datenkopie mit Schriftgestaltung, ausgeblendeten Zeilen, Spalten und Blättern einschließlich veryHidden, Layoutkopie mit Zahlen und Texten geprüft|0.3.0|P0|H|H|Zellmodell, Formeln und Arbeitsmappen|
|Calc|CSV importieren|Trennzeichen bei gleicher Häufigkeit, Kennungen und Formeltext geprüft|0.3.0|P0|H|H|Zellmodell, Formeln und Arbeitsmappen|
|Calc|CSV exportieren|Aktives Blatt, Textschutz und Abbruch bei ausgeblendeten Daten in Chromium geprüft|0.3.0|P0|H|H|Zellmodell, Formeln und Arbeitsmappen|
|Calc|ODS importieren|Gleicher Blattname an beiden Bereichsenden mit identischer Blattverankerung, gemischten Zellbezügen, Verschieben und Neuberechnung geprüft. Datenkopie mit Schriftgestaltung, Spaltenstilen, Kalendertagen, wiederholten Zeilen und Textwerten einschließlich CDATA. Fehlende Werttypen bei Wertattributen und leere Formelangaben abgewiesen. Warnung vor ausgeblendeten Daten geprüft|0.3.0|P0|H|H|Zellmodell, Formeln und Arbeitsmappen|
|Calc|ODS exportieren|Ausgeblendete Blätter, Zeilen, Spalten, Zelltypen, Schriftgestaltung, Zahlenformate, Exponenten neben E-Spaltenbezügen, Blattverweise und XLSX-Rückimport geprüft|0.3.0|P0|H|H|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Weitere geeignete Tabellenformate unterstützen|Offen|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Mehrere Tabellenblätter|Zwei Blätter mit XLSX geprüft|0.3.0|P0|H|H|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Formeln|Arithmetik, Logik, Suche und Blattbezüge geprüft. Wiederholte Blattnamen und gemischte Bezüge bei Zeilen- und Spaltenänderungen mit XLSX und ODS geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Zellformatierungen|Zahlenformate, Schrift, Farben und Rahmen im Bereich geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Zahlenformate|40 ODS-Masken im Browser geprüft, leere Zellen bis Z200 einschließlich wiederholter ODS-Zellen mit Zeilen- und Spaltenvorgaben, XLSX mit openpyxl geprüft|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Tabellen|Auswahl als eigene XLSX-Tabelle mit Filtern und Werten, Bearbeitung der Tabellenstruktur offen|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Diagramme|Eigenständige SVG-Ausgabe und Erhalt im Test der Layoutkopie|Später|P2|H|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Zellbezüge|Vorhanden, Teilumfang|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Calc|Verknüpfungen|Interne Blattverweise geprüft, externe Verknüpfungen abgelehnt|0.3.0|P1|M|M|Zellmodell, Formeln und Arbeitsmappen|
|Slides|Neue Präsentationen erstellen|Titel, Inhalt und Sprechernotizen mit Zeichenumwandlung und Abbruch geprüft|0.3.0|P1|M|M|Seitenmodell, Folien und Medien|
|Slides|Bestehende Präsentationen öffnen|Vorhanden, natives Projekt|0.3.0|P1|M|M|Seitenmodell, Folien und Medien|
|Slides|Folien hinzufügen|Im nativen Projekt mit PPTX- und PDF-Export geprüft|0.3.0|P1|M|M|Seitenmodell, Folien und Medien|
|Slides|Folien löschen|Wiederherstellung samt Notizen im nativen Projekt geprüft|0.3.0|P1|M|M|Seitenmodell, Folien und Medien|
|Slides|Folien duplizieren|Im nativen Projekt mit Rückgängig geprüft|0.3.0|P1|M|M|Seitenmodell, Folien und Medien|
|Slides|Folien verschieben|Native und importierte Folien mit Rücknahme geprüft|0.3.0|P1|M|M|Seitenmodell, Folien und Medien|
|Slides|Folien sortieren|Natives Projekt und direkte Zielposition im PPTX-Dialog mit Rücknahme, geschützte Abschnitte bleiben gesperrt|Später|P2|H|M|Seitenmodell, Folien und Medien|
|Slides|Texte frei positionieren|Native Textfelder direkt auf der Folie mit Ziehen, Abbruch, Tasten und Rücknahme. PPTX über Ziehen, Tasten, Koordinaten und Ausrichten an einem Bild mit einstellbarem Abstand links, rechts, darüber oder darunter|0.3.0|P2|H|M|Seitenmodell, Folien und Medien|
|Slides|Textfelder|PPTX nach Download bearbeitbar, nativ per Doppelklick, Enter oder F2 bearbeiten und formatiert kopieren. Breite am Griff oder mit Tastatur ändern, Rücknahme und Export nach PPTX und PDF geprüft. Zu lange und mehrzeilige Eingaben bleiben zur Korrektur erhalten. Bis zu zwölf einzeilige Textfelder mit wählbarer Ebenenfolge in Präsentation, HTML, PDF und PPTX, vier Größen und Farben sowie linksbündiger, zentrierter oder rechtsbündiger Ausrichtung|0.3.0|P2|H|M|Seitenmodell, Folien und Medien|
|Slides|Absatzausrichtung|PPTX-Textabsätze links, mittig, rechts, im Blocksatz oder geerbt. Absatzabstand, benachbarte Zeichenformate und Feldschutz geprüft. Keine Ausrichtung für Tabellenzellen oder Notizen|0.3.0|P1|M|M|DrawingML und Verlauf|
|Slides|Schriftformatierung|Vier Schriftschnitte von Liberation Sans und einfache Unterstreichung pro nativem Feld in HTML, PDF und PPTX. Fett, Kursiv, Unterstreichung, Schriftgröße, RGB-Schriftfarbe und Vererbung in importierter PPTX sowie Impress geprüft|0.3.0|P1|M|M|Seitenmodell, Folien und Medien|
|Slides|Bilder einfügen|Ein PNG oder JPEG je nativer Folie, Rücknahme, PDF, PPTX und HTML geprüft|0.3.0|P1|M|M|Seitenmodell, Folien und Medien|
|Slides|Alternativtexte|PNG und JPEG in PPTX bearbeiten, ergänzen und entfernen. Getrennte Beschreibungen bei gemeinsamer Bilddatei, Rücknahme, geschützte Objekte und Impress-Import geprüft|0.3.0|P1|M|M|PPTX-Dialog und Bildmetadaten|
|Slides|Bilder skalieren|Nativ 50, 75 und 100 Prozent, bei freier Platzierung auch per Griff und Tastatur, PPTX mit proportionalem Ziehgriff in der Objektansicht, proportional und nach Breite oder Höhe eines Bezugsobjekts mit Impress geprüft|0.3.0|P1|M|M|Seitenmodell, Folien und Medien|
|Slides|Bilder verschieben|Nativ feste Anordnung oder freie Position mit Maus, Touch-Simulation, Koordinaten und Pfeiltasten, PPTX mit Maus, Tasten, Koordinaten, Folienrändern und Zentrierung an einem Textfeld geprüft|0.3.0|P1|M|M|Seitenmodell, Folien und Medien|
|Slides|Formen|Eine Form je nativer Folie neben Text, drei Typen und vier Farben, PPTX, PDF und HTML geprüft. Nach PPTX-Import getrennte Maße, Größenübernahme von anderen Objekten und RGB-Füllung. Freie Positionierung per Koordinaten, Ziehen und Pfeiltasten im nativen Projekt. Größenänderung am Griff oder mit Tastatur. Im PPTX-Dialog Plus und Minus, Abbruch beim Ziehen mit Escape|0.3.0|P1|M|M|Seitenmodell, Folien und Medien|
|Slides|Tabellen|Zellraster, TSV, gemeinsame Rücknahme, PPTX-Zellen, Präsentation, HTML und PDF geprüft|0.3.0|P1|M|M|Seitenmodell, Folien und Medien|
|Slides|Diagramme|Offen|Später|P2|H|M|Seitenmodell, Folien und Medien|
|Slides|Folienhintergründe|Nativ sechs Farben und Kontrast für alle Folien, PPTX je Folie RGB, Layoutvorgabe, geschützter Verlauf und Rücknahme geprüft|0.3.0|P1|M|M|Seitenmodell, Folien und Medien|
|Slides|Designs|Einfarbige Folien mit automatischem Textkontrast geprüft, Designvorlagen offen|0.3.0|P1|M|M|Seitenmodell, Folien und Medien|
|Slides|Vorlagen|Offen|Später|P2|H|M|Seitenmodell, Folien und Medien|
|Slides|Folienlayouts|Text, Text mit Bild oder Form sowie Tabelle, weitergehende Aufteilung offen|0.3.0|P1|M|M|Seitenmodell, Folien und Medien|
|Slides|Folienmaster|Offen|Später|P2|H|M|Seitenmodell, Folien und Medien|
|Slides|Übergänge|Einfache Effekte, Geschwindigkeit und Weiterschaltung per Zeit oder Klick in bestehenden PPTX bearbeitbar, Browserwiedergabe offen|0.3.0 teilweise|P2|H|M|Seitenmodell, Folien und Medien|
|Slides|Animationen|Zeichenbereiche und zugehörige Texte in importierter PPTX geschützt. Bearbeitung und Wiedergabe offen|Später|P2|H|M|Seitenmodell, Folien und Medien|
|Slides|Präsentationsmodus|Tastaturnavigation überspringt ausgeblendete Folien, Notizen bleiben privat im Vortrag|0.3.0|P1|M|M|Seitenmodell, Folien und Medien|
|Slides|Vollbilddarstellung|Chromium-Vollbild und Fensteransicht bei Ablehnung mit 390 px geprüft|0.3.0|P1|M|M|Seitenmodell, Folien und Medien|
|Slides|Sprecheransicht, soweit sinnvoll|Eigenes Fenster in nativen Projekten, Notizen erst nach Einblenden, nächster sichtbarer Titel und gemeinsame Navigation geprüft. Zwei reale Bildschirme offen|0.3.0|P2|H|M|Seitenmodell, Folien und Medien|
|Slides|PPTX importieren|Separater Dialog für Text, Notizen und Reihenfolge, mehrdeutige Textabschnitte, Folienlisten, widersprüchliche Rückverweise und doppelte Verknüpfungs-IDs bis zur Notizenseite abgelehnt. Impress-Datei mit Bild und Titel erneut geöffnet|0.3.0|P0|H|H|Seitenmodell, Folien und Medien|
|Slides|Ausgeblendete PPTX-Objekte|Direkt ausgeblendete Texte, Gruppen, Bilder und Notizfelder im Dialog übersprungen. Sichtbare Nachbarn bearbeitet und Kopie geprüft. Vererbung aus Master und Layout offen|0.3.0|P1|M|M|PPTX-Dialog und Positionsvorschau|
|Slides|PPTX-Rücknahme und Wiederholen|In derselben Sitzung bis zu 30 Schritte. Acht Schritte mit Text, Notiz, Schrift, Bild, Textfeld, Sichtbarkeit und Reihenfolge im Dateivergleich geprüft|0.3.0|P1|M|M|PPTX-Dialog, XML-Objekte, Download|
|Slides|PPTX bearbeiten|Zeichenumwandlung in Text und Notizen mit Abbruch, Rücknahme und Downloadsperre, mehrzeiliger Text, leere Notizenseiten, erste Notizen ohne Vorlage und vorhandene Vorlagen, Folienfolge, benachbarte Objektebenen, Bildposition und proportionale Skalierung geprüft|0.3.0|P0|H|H|Seitenmodell, Folien und Medien|
|Slides|PPTX exportieren|Vollständige Kopie mit Notizen und ausgeblendeten Folien sowie native Publikumskopie ohne beides in Chromium, python-pptx und Impress geprüft|0.3.0|P0|H|H|Seitenmodell, Folien und Medien|
|Slides|PDF exportieren|Native Textfolien in Chromium und Poppler geprüft, ausgeblendete Folien ausgelassen|0.3.0|P0|H|H|Seitenmodell, Folien und Medien|
|Slides|Weitere geeignete Präsentationsformate|Offen|Später|P2|H|M|Seitenmodell, Folien und Medien|
|PDF|PDF öffnen|Vorhanden, Teilumfang|0.3.0|P1|M|M|PDF.js, Dokumentstruktur und Signaturen|
|PDF|PDF anzeigen|Vorhanden, Teilumfang|0.3.0|P1|M|M|PDF.js, Dokumentstruktur und Signaturen|
|PDF|PDF-Text bearbeiten|Vorhanden, Teilumfang|0.3.0|P1|M|M|PDF.js, Dokumentstruktur und Signaturen|
|PDF|Bilder bearbeiten|Vorhanden, Teilumfang|0.3.0|P1|M|M|PDF.js, Dokumentstruktur und Signaturen|
|PDF|Objekte bearbeiten|Vorhanden, Teilumfang|0.3.0|P1|M|M|PDF.js, Dokumentstruktur und Signaturen|
|PDF|Seiten hinzufügen|Vorhanden, Teilumfang|0.3.0|P1|M|M|PDF.js, Dokumentstruktur und Signaturen|
|PDF|Seiten entfernen|Vorhanden, Teilumfang|0.3.0|P1|M|M|PDF.js, Dokumentstruktur und Signaturen|
|PDF|Seiten verschieben|Vorhanden, Teilumfang|0.3.0|P1|M|M|Zwei Seiten mit Rücknahme, Wiederholung und aktiver Miniatur geprüft|
|PDF|Seiten drehen|Vorhanden, Teilumfang|0.3.0|P1|M|M|90° rechts, neu öffnen, links zurück und Auszug mit Poppler vergleichen|
|PDF|PDFs zusammenführen|Vorhanden, Teilumfang|0.3.0|P1|M|M|PDF.js, Dokumentstruktur und Signaturen|
|PDF|PDFs teilen|Vorhanden, Teilumfang|0.3.0|P1|M|M|PDF.js, Dokumentstruktur und Signaturen|
|PDF|Kommentare|Vorhanden, Teilumfang|0.3.0|P1|M|M|PDF.js, Dokumentstruktur und Signaturen|
|PDF|Markierungen|Vorhanden, Teilumfang|0.3.0|P1|M|M|PDF.js, Dokumentstruktur und Signaturen|
|PDF|Formulare erstellen|Vorhanden, Teilumfang|0.3.0|P1|M|M|PDF.js, Dokumentstruktur und Signaturen|
|PDF|Formulare ausfüllen|Vorhanden, Teilumfang|0.3.0|P1|M|M|PDF.js, Dokumentstruktur und Signaturen|
|PDF|OCR-Texterkennung|Lokale Sprachmodelle und fünf einzelne Wörter im Offline-Worker geprüft, Scanqualität offen|0.3.0|P1|M|M|PDF.js, Dokumentstruktur und Signaturen|
|PDF|PDF-Konvertierung|Vorhanden, Teilumfang|0.3.0|P1|M|M|PDF.js, Dokumentstruktur und Signaturen|
|PDF|PDF/A-Unterstützung|Vorhanden, Teilumfang|0.3.0|P1|M|M|PDF.js, Dokumentstruktur und Signaturen|
|PDF|Digitale Signaturen|Einzel- und Mehrfachsignaturen mit OpenSSL und lokalem Testanker geprüft, externe Vertrauenskette offen|0.3.0|P1|M|M|PDF.js, Dokumentstruktur und Signaturen|
|PDF|Sichere Schwärzung|Bild und OCR mit zwei Masken, Formularfeld, Anhang und Metadaten geprüft, Abnahme offen|0.3.0|P0|H|H|PDF.js, Dokumentstruktur und Signaturen|
|PDF|Export|Vorhanden, Teilumfang|0.3.0|P0|H|H|PDF.js, Dokumentstruktur und Signaturen|
|PDF|Druck|Vorhanden, Teilumfang|0.3.0|P1|M|M|PDF.js, Dokumentstruktur und Signaturen|
|Notes|Notizbücher|Vorhanden, Textseiten|0.3.0|P1|M|M|Seitenmodell, lokale Notizbücher|
|Notes|Einzelne Notizen|Zeichenumwandlung in Titel, Inhalt und Abschnitt, 2.500 Zeilen mit Unicode, Seitenwechsel, Rücknahme, Wiederholen, Neuladen und Export geprüft|0.3.0|P1|M|M|Seitenmodell, lokale Notizbücher|
|Notes|Ordner|Offen|Später|P2|H|M|Seitenmodell, lokale Notizbücher|
|Notes|Kategorien|Offen|Später|P2|H|M|Seitenmodell, lokale Notizbücher|
|Notes|Textformatierung|Markdown für Überschrift, Fett und Kursiv, Vorschau und Verlauf|0.3.0|P1|M|M|Seitenmodell, lokale Notizbücher|
|Notes|Bilder|Ein lokales Bild je Seite, Vorschau, Rücknahme, Markdown-Daten-URL|0.3.0|P1|M|M|Seitenmodell, lokale Notizbücher|
|Notes|Tabellen|Tabulatorauswahl in Markdown umwandeln, Vorschau und Export|0.3.0|P1|M|M|Seitenmodell, lokale Notizbücher|
|Notes|Aufgabenlisten|Markdown für markierte Zeilen, bestehende Zustände und Export geprüft|0.3.0|P2|H|M|Seitenmodell, lokale Notizbücher|
|Notes|Kontrollkästchen|Interaktive Vorschau mit Tastatur, Verlauf und Speicherung im Markdown-Text|0.3.0|P2|H|M|Seitenmodell, lokale Notizbücher|
|Notes|Suchfunktion|Suche im Inhalt geprüft|0.3.0|P1|M|M|Seitenmodell, lokale Notizbücher|
|Notes|Schlagwörter|Offen|Später|P2|H|M|Seitenmodell, lokale Notizbücher|
|Notes|Notizen sortieren|Offen|Später|P2|H|M|Seitenmodell, lokale Notizbücher|
|Notes|Lokale Datenspeicherung|Offline nach Neustart geprüft|0.3.0|P0|H|H|Seitenmodell, lokale Notizbücher|
|Notes|Automatische Sicherungen|Chromium mit Rückkehrprobe geprüft|0.3.0|P0|H|H|Seitenmodell, lokale Notizbücher|
|Notes|Wiederherstellung|Als Kopie geprüft|0.3.0|P0|H|H|Seitenmodell, lokale Notizbücher|
|Notes|Exportmöglichkeiten|Markdown samt formatierter Tabelle geprüft|0.3.0|P0|H|H|Seitenmodell, lokale Notizbücher|
|Notes|Smartphone- und Tablet-Unterstützung|Überschrift, Vorschau und Wiederöffnen bei 390 und 1024 px simuliert, Hardware offen|0.3.0|P1|M|M|Seitenmodell, lokale Notizbücher|
|Draw|Linien|Import und Export im einfachen Draw-SVG-Format geprüft|0.3.0|P1|M|M|SVG, Koordinaten und Formen|
|Draw|Rechtecke|Import und Export im einfachen Draw-SVG-Format geprüft|0.3.0|P1|M|M|SVG, Koordinaten und Formen|
|Draw|Kreise|Import und Export im einfachen Draw-SVG-Format geprüft|0.3.0|P1|M|M|SVG, Koordinaten und Formen|
|Draw|Freie Formen|Offen|Später|P2|H|M|SVG, Koordinaten und Formen|
|Draw|Textobjekte|Einzeilige Beschriftung erstellen, ändern, anordnen und als SVG und PNG ausgeben|0.3.0|P1|M|M|SVG, Koordinaten und Formen|
|Draw|Farben|Import und Export im einfachen Draw-SVG-Format geprüft|0.3.0|P1|M|M|SVG, Koordinaten und Formen|
|Draw|Farbverläufe|Offen|Später|P2|H|M|SVG, Koordinaten und Formen|
|Draw|Füllungen|Fünf Vorgaben für neue Rechtecke und Ellipsen, freie Farbe und Entfernen im Objektdialog|0.3.0|P1|M|M|SVG, Koordinaten und Formen|
|Draw|Linienarten|Durchgezogen, gestrichelt und gepunktet|0.3.0|P1|M|M|SVG, Koordinaten und Formen|
|Draw|Objekte auswählen|Einzelauswahl per Liste oder direkt im Verschiebemodus mit Markierung|0.3.0|P1|M|M|SVG, Koordinaten und Formen|
|Draw|Objekte verschieben|Ziehen, Escape, Pfeiltasten, X und Y, Rücknahme und drei Exportformate geprüft|0.3.0|P2|H|M|SVG, Koordinaten und Formen|
|Draw|Objekte skalieren|Breite und Höhe für Formen und Stiftpfade, Schriftgröße für Text|0.3.0|P2|H|M|SVG, Koordinaten und Formen|
|Draw|Objekte drehen|Offen|Später|P2|H|M|SVG, Koordinaten und Formen|
|Draw|Gruppieren|Offen|Später|P2|H|M|SVG, Koordinaten und Formen|
|Draw|Gruppierung aufheben|Offen|Später|P2|H|M|SVG, Koordinaten und Formen|
|Draw|Ausrichten|Offen|Später|P2|H|M|SVG, Koordinaten und Formen|
|Draw|Verteilen|Offen|Später|P2|H|M|SVG, Koordinaten und Formen|
|Draw|Ebenen|Offen|Später|P2|H|M|SVG, Koordinaten und Formen|
|Draw|Vordergrund und Hintergrund|Reihenfolge im Projekt und SVG geprüft|0.3.0|P1|M|M|SVG, Koordinaten und Formen|
|Draw|Raster|Offen|Später|P2|H|M|SVG, Koordinaten und Formen|
|Draw|Hilfslinien|Vorhanden, SVG nur Export|Später|P2|H|M|SVG, Koordinaten und Formen|
|Draw|Einrasten|Offen|Später|P2|H|M|SVG, Koordinaten und Formen|
|Draw|Rückgängig|Objektbearbeitung, Rechteck und Stapelreihenfolge geprüft|0.3.0|P1|M|M|SVG, Koordinaten und Formen|
|Draw|Wiederholen|Rechteck mit Gestaltung wiederhergestellt|0.3.0|P1|M|M|SVG, Koordinaten und Formen|
|Draw|SVG-Import und -Export|Bearbeitbare eigene SVG-Dateien mit fünf Objekttypen, Verlauf, Offline-Import und erneuter Ausgabe geprüft. Allgemeine SVG-Unterstützung offen|0.3.0|P0|H|H|SVG, Koordinaten und Formen|
|Draw|PNG-Export|1800 × 1200 mit Rechteck geprüft|0.3.0|P0|H|H|SVG, Koordinaten und Formen|
|Draw|PDF-Export|Rasterbild in Chromium und Poppler geprüft|0.3.0|P0|H|H|SVG, Koordinaten und Formen|
|Dateien|Neues Dokument|Writer-Labor erzeugt ODT. Leerer DOCX-Export nach erneutem Öffnen mit ein- und mehrzeiliger Ersteingabe und Rücknahme geprüft. Weitere Vorlagen offen|0.3.0|P1|M|M|Dateidialoge, Originaldateien|
|Dateien|Öffnen|Vorhanden, Teilumfang|0.3.0|P1|M|M|Dateidialoge, Originaldateien|
|Dateien|Speichern|Verknüpfte Writer-Datei aktualisiert, fremde Änderung gleicher Länge und übergroße Fassung erkannt. Betriebssystemdialoge offen|0.3.0|P0|H|H|Dateidialoge, Originaldateien|
|Dateien|Speichern unter|Sechs Module mit Browser-Dateizugriff und Download verglichen, falsche Zielendung abgewiesen. Betriebssystemdialoge offen|0.3.0|P0|H|H|Dateidialoge, Originaldateien|
|Dateien|Importieren|Gemeinsame Grenze für native Projekte geprüft, Writer-Notkopie mit sechs PNGs erneut geöffnet. Weitere große Moduldateien offen|0.3.0|P0|H|H|Dateidialoge, Originaldateien|
|Dateien|Exportieren|Vorhanden, Teilumfang|0.3.0|P0|H|H|Dateidialoge, Originaldateien|
|Dateien|Drucken|Vorhanden, Teilumfang|0.3.0|P1|M|M|Dateidialoge, Originaldateien|
|Dateien|Zuletzt verwendete Dokumente|Vorhanden, Teilumfang|0.3.0|P1|M|M|Dateidialoge, Originaldateien|
|Dateien|Lokale Sicherungen|Vorhanden, Teilumfang|0.3.0|P0|H|H|Dateidialoge, Originaldateien|
|Dateien|Automatische Wiederherstellung|Beschädigte Einträge blockieren bei gleicher Änderungszeit keine neue Sicherung. Erhalt älterer Kopien in Notes und PDF geprüft, Teilumfang|0.3.0|P0|H|H|Dateidialoge, Originaldateien|
|Dateien|Drag-and-drop|Vorhanden, Teilumfang|0.3.0|P1|M|M|Dateidialoge, Originaldateien|
|Dateien|Dateityperkennung|DOCX, DOTX, ODT, XLSX, ODS und PPTX mit Prüfung der Paketangaben, sieben widersprüchliche Dateien abgewiesen. Weitere Formate offen|0.3.0|P0|H|H|Dateidialoge, Originaldateien|
|Dateien|Klare Fehlermeldungen|Vorhanden, Teilumfang|0.3.0|P1|M|M|Dateidialoge, Originaldateien|
|Sicherung|Gleichzeitige Bearbeitung in zwei Tabs|Writer-Konfliktkopien und gelöschtes Original mit japanischer Texteingabe in Chromium geprüft|0.3.0|P0|H|H|Lokale Projektstände, kein Abgleich externer Dateien|
|Sicherung|Manuelle Sicherungen|Notes mit erfolgreichem und abgebrochenem Schreibvorgang, Writer-Labor mit zwei Tabs, abgebrochener Transaktion und getrennter Automatik geprüft|0.3.0|P0|H|H|IndexedDB, lokale Kopien|
|Sicherung|Optionale automatische Sicherungen|Gemeinsamer Schalter, manuelle Sicherung bei ausgeschalteter Automatik, Wiederholung und Konfliktschutz in zwei Writer-Labortabs geprüft|0.3.0|P0|H|H|IndexedDB, lokale Kopien|
|Sicherung|Wiederherstellung nach Browserabsturz|Draw mit offener Beschriftung, PDF während einer noch offenen Schreibtransaktion, Slides mit bestätigtem Titel, Calc mit bestätigten Eingaben aus Raster und Formelleiste, Notes und beide Writer-Editoren in Chromium geprüft, Haupteditor mit manuellem Sicherungsstand als Kopie, Labor mit freiwilliger Sicherung des bestätigten Texts auch bei sofortiger Folgeeingabe, Abbruch der Zeichenumwandlung bei Fokusverlust, ZIP, Einfügetext, Wortersatz und Auswahlersatz samt Folgeeingabe während einer offenen Engine-Anfrage nach Neustart, über zwei Seiten auch mit umgekehrter Markierung in DOCX und ODT|0.3.0|P0|H|H|IndexedDB, lokale Kopien|
|Sicherung|Wiederherstellung nach Neuladen|Notes als Kopie und beide Writer-Editoren nach abgebrochenem Schreibvorgang und erfolgreicher Wiederholung in Chromium geprüft|0.3.0|P0|H|H|IndexedDB, lokale Kopien|
|Sicherung|Portable Sicherungsdateien|JSON für alle sechs Module sowie ALPINEWB1 und Altdaten im Labor geprüft|0.3.0|P0|H|H|IndexedDB, lokale Kopien|
|Sicherung|Integritätskontrollen|CRC-32 für lokale Stände, SHA-256 für Gesamtsicherung und Writer-Labor, keine Signatur|0.3.0|P0|H|H|IndexedDB, lokale Kopien|
|Sicherung|Schutz vor beschädigten Backups|Beschädigte Gesamtsicherung abgewiesen, bei Speicherfehler und Schlüsselkonflikt alle Kopien verworfen, lokale Einträge übersprungen, Writer-Dateien geprüft|0.3.0|P0|H|H|IndexedDB, lokale Kopien|
|Sicherung|Kein unbeabsichtigtes Überschreiben des Originals|Sechs Dokumente als Kopien wiederhergestellt, Konflikt bei verknüpfter Writer-Datei nach Neuladen geprüft, physische Datenträger offen|0.3.0|P0|H|H|IndexedDB, lokale Kopien|
|Sicherung|Hinweise auf Browser-Speichergrenzen|Notes mit simuliertem Fehler, Writer mit 256 KiB Chromium-Limit, Projektkopie und erneutem Speichern geprüft|0.3.0|P0|H|H|IndexedDB, lokale Kopien|
|Stabilität|Gelegentliche Startprobleme der LibreOffice-WASM-Engine|Kaltstarts, gedrosselte Datenübertragung über 45 Sekunden, Abbruch bei Stillstand und Neustart geprüft. Reale Geräte und Zielserver offen|0.3.0|P0|H|H|Worker, alle Bearbeitungsschritte|
|Stabilität|Probleme beim Öffnen größerer Dokumente|600 Absätze mit Tabellen im Haupteditor, zusätzlich DOCX mit 19 MB Bilddaten in beiden Writer-Editoren geprüft. Mobilgeräte offen|0.3.0|P0|H|H|Worker, alle Bearbeitungsschritte|
|Stabilität|Fehler bei langen Textdokumenten|1200 Absätze, letzte Seite, ODT und PDF in Chromium geprüft|0.3.0|P0|H|H|Worker, alle Bearbeitungsschritte|
|Stabilität|Unzuverlässige native Texteingabe|Unicode, Absatzwechsel und Entwurfsrettung bei laufender japanischer Eingabe in Chromium geprüft, Geräte offen|0.3.0|P0|H|H|Worker, alle Bearbeitungsschritte|
|Stabilität|Einschränkungen beim Textcursor|Position nach Übernahme und Rücknahme geprüft, dauerhafte native Sitzung fehlt|0.3.0|P0|H|H|Worker, alle Bearbeitungsschritte|
|Stabilität|Fehler bei komplexen Formatierungen|Einzelne Bild- und Textstile geprüft, komplexe Layouts offen|0.3.0|P0|H|H|Worker, alle Bearbeitungsschritte|
|Stabilität|Probleme beim Export|Abbruch und Reparatur bei defektem Bild in Writer geprüft (PDF, DOCX, DOTX, ODT, HTML), komplexe Inhalte offen|0.3.0|P0|H|H|Worker, alle Bearbeitungsschritte|
|Stabilität|Probleme bei der Wiederherstellung|Gesamtsicherung, Installationsabbruch in beiden Richtungen und Rückkehr mit zwölf Projekten nach Offline-Neustart geprüft, reale Daten offen|0.3.0|P0|H|H|Worker, alle Bearbeitungsschritte|
|Stabilität|Fehlgeschlagene GitHub-Actions-Tests|Syntaxfehler behoben, gemeinsame Integration 9123d85 und f958e2e bestanden, Langzeitprüfung offen|0.3.0|P0|H|H|Worker, alle Bearbeitungsschritte|
|Stabilität|Instabile Browser-Tests|Desktop-Linux mit drei Engines wiederholt geprüft, Langzeitstabilität offen|0.3.0|P0|H|H|Worker, alle Bearbeitungsschritte|
|Leistung|Ladezeiten|Trennmuster, PDF und ZIP verzögert geladen, Startressourcen lokal gemessen, Pages offen|0.3.0|P1|M|M|Cache, Speicher und Browser|
|Leistung|Startzeit der LibreOffice-Engine|Drei Kaltstarts in CI geprüft, reale Geräte offen|0.3.0|P1|M|M|Cache, Speicher und Browser|
|Leistung|Speicherverbrauch|JS-Heap der Web-Module erfasst, Prozessspitzen und Engine offen|0.3.0|P1|M|M|Cache, Speicher und Browser|
|Leistung|Verarbeitung größerer Dokumente|Writer-Labor mit 1.200 Absätzen über 50 Seiten geprüft, weitere Module offen|0.3.0|P1|M|M|Cache, Speicher und Browser|
|Leistung|Seitenrendering|Writer-Seite 50 und Zoom bei 75 Prozent geprüft, Lastmessung offen|0.3.0|P1|M|M|Cache, Speicher und Browser|
|Leistung|Tabellenberechnung|Zweistufige Abhängigkeit in 5.200 Zellen und separat 201 verknüpfte Formeln geprüft. Laufzeit großer verzweigter Ketten offen|0.3.0|P1|M|M|Cache, Speicher und Browser|
|Leistung|Folienbearbeitung|Zehn Textfolien dreimal erstellt und gespeichert, große Medien offen|0.3.0|P1|M|M|Cache, Speicher und Browser|
|Leistung|Touchbedienung|Alle Module bei 390 und 1024 px mit simuliertem Touch geprüft, Hardware offen|0.3.0|P1|M|M|Cache, Speicher und Browser|
|Leistung|Offline-Betrieb|Writer-Haupteditor, PDF, Notes, Folien-PDF und fünf OCR-Sprachen offline geprüft, optionale Engine nach getrennter Installation in Chromium offline geprüft|0.3.0|P0|H|H|Cache, Speicher und Browser|
|Sicherheit|Verwendete Open-Source-Lizenzen|Paketinventar, PDF-Worker und sieben Writer-Laufzeithinweise geprüft, vollständige WASM-Zuordnung und Altbestand offen|0.3.0|P0|H|H|Dateiparser, Datenschutz und Distribution|
|Sicherheit|Lizenzbedingungen der LibreOffice-Komponenten|137 Schriften mit prüfbarem Hinweisverzeichnis zugeordnet, Quellenpflichten offen|0.3.0|P0|H|H|Dateiparser, Datenschutz und Distribution|
|Sicherheit|Erforderliche Lizenztexte|Offline-Hinweise für Fontkit, Signaturen, OCR und Silbentrennung geprüft, Gesamtprüfung offen|0.3.0|P0|H|H|Dateiparser, Datenschutz und Distribution|
|Sicherheit|Abhängigkeiten|Drei Lockfiles geprüft, vorgefertigte Bündel offen|0.3.0|P0|H|H|Dateiparser, Datenschutz und Distribution|
|Sicherheit|Bekannte Sicherheitsprobleme|npm audit ohne Treffer in drei Paketständen, weitere Komponenten offen|0.3.0|P0|H|H|Dateiparser, Datenschutz und Distribution|
|Sicherheit|Verarbeitung fremder Office-Dateien|Formatprüfungen mit synthetischen Beispielen, reale Fremddateien offen|0.3.0|P0|H|H|Dateiparser, Datenschutz und Distribution|
|Sicherheit|ZIP-Archive|Verzeichnis, Pfade, 2.000 Einträge und CRC geprüft, weitere Varianten offen|0.3.0|P0|H|H|Dateiparser, Datenschutz und Distribution|
|Sicherheit|Komprimierte Dateiinhalte|Grenzen vor und bei der Dekomprimierung getestet, große Fremddateien offen|0.3.0|P0|H|H|Dateiparser, Datenschutz und Distribution|
|Sicherheit|Makros|Erkannte Makrodateien beim Import abgewiesen, Varianten offen|0.3.0|P0|H|H|Dateiparser, Datenschutz und Distribution|
|Sicherheit|Aktive Dokumentinhalte|Tests für Office-Beziehungen, eingebettete Pakete, ODF-Objekte, schwebende Rahmen, PPTX-Klick- und Mausaktionen, altChunk, Datenquellen und DTD, Gesamtprüfung offen|0.3.0|P0|H|H|Dateiparser, Datenschutz und Distribution|
|Sicherheit|Externe Links|Externe Office-Beziehungen abgewiesen, interne PPTX-Foliensprünge nach Textänderung erhalten, weitere Importe offen|0.3.0|P0|H|H|Dateiparser, Datenschutz und Distribution|
|Sicherheit|Externe Ressourcen|Offline-Tests und Importfilter vorhanden, Gesamtprüfung offen|0.3.0|P0|H|H|Dateiparser, Datenschutz und Distribution|
|Sicherheit|HTML-Injection|Text und Bildbeschreibung in HTML geprüft, weitere Kontexte offen|0.3.0|P0|H|H|Dateiparser, Datenschutz und Distribution|
|Sicherheit|Script-Injection|Skripte per CSP in Writer- und Slides-HTML gesperrt, Import und App offen|0.3.0|P0|H|H|Dateiparser, Datenschutz und Distribution|
|Sicherheit|Schutz lokaler Nutzerdaten|Konfliktkopie, Wiederherstellung und Rückkehr geprüft, Geräteabnahme offen|0.3.0|P0|H|H|Dateiparser, Datenschutz und Distribution|
|Sicherheit|Browser-Berechtigungen|Sechs Modulstarts ohne Freigaben, ausgewählte APIs in Chromium überwacht, weitere Abläufe offen|0.3.0|P0|H|H|Dateiparser, Datenschutz und Distribution|
|Sicherheit|Sicherheitsheader|Chromium lokal mit Serverheadern und per Service Worker im Writer-Labor geprüft, Pages offen|0.3.0|P0|H|H|Dateiparser, Datenschutz und Distribution|
|Sicherheit|Zugriff auf lokale Dateien|Eine bewusste DOCX-Auswahl, separater Download, Original bytegleich, direkte Dateihandles offen|0.3.0|P0|H|H|Dateiparser, Datenschutz und Distribution|
|Geräte|Windows mit Chrome oder Edge|Reale Abnahme offen|0.3.0|P0|H|H|Reale Hardware, Eingabe und Layout|
|Geräte|macOS mit Safari oder Chrome|Reale Abnahme offen|0.3.0|P0|H|H|Reale Hardware, Eingabe und Layout|
|Geräte|Linux mit einem aktuellen Browser|Chromium, Firefox und WebKit automatisiert, reale Abnahme offen|0.3.0|P0|H|H|Reale Hardware, Eingabe und Layout|
|Geräte|Android mit Chrome|Reale Abnahme offen|0.3.0|P0|H|H|Reale Hardware, Eingabe und Layout|
|Geräte|iPhone mit Safari|Reale Abnahme offen|0.3.0|P0|H|H|Reale Hardware, Eingabe und Layout|
|Geräte|iPad mit Safari|Reale Abnahme offen|0.3.0|P0|H|H|Reale Hardware, Eingabe und Layout|
|QA|Unit-Tests|Teilprüfung, siehe Statusbericht|0.3.0|P0|H|H|CI und Testdateien|
|QA|Integrationstests|Teilprüfung, siehe Statusbericht|0.3.0|P0|H|H|CI und Testdateien|
|QA|Browser-Tests|Teilprüfung, siehe Statusbericht|0.3.0|P0|H|H|CI und Testdateien|
|QA|Import-/Export-Tests|Teilprüfung, siehe Statusbericht|0.3.0|P0|H|H|CI und Testdateien|
|QA|Dateikompatibilitätstests|Teilprüfung, siehe Statusbericht|0.3.0|P0|H|H|CI und Testdateien|
|QA|Tests zum Erhalt von Dokumentinhalten|Teilprüfung, siehe Statusbericht|0.3.0|P0|H|H|CI und Testdateien|
|QA|Sicherheitsprüfungen|Teilprüfung, siehe Statusbericht|0.3.0|P0|H|H|CI und Testdateien|
|QA|Performance-Tests|Drei Writer-Kaltstarts und große Textprobe, reale Last offen|0.3.0|P0|H|H|CI und Testdateien|
|QA|Responsive-Design-Tests|Teilprüfung, siehe Statusbericht|0.3.0|P0|H|H|CI und Testdateien|
|QA|Offline-Tests|Teilprüfung, siehe Statusbericht|0.3.0|P0|H|H|CI und Testdateien|
|QA|Wiederherstellungstests|Teilprüfung, siehe Statusbericht|0.3.0|P0|H|H|CI und Testdateien|
|QA|Barrierefreiheitstests|14 Startansichten mit axe-core sowie Menüband per Tastatur geprüft, manuelle Abnahme offen|0.3.0|P0|H|H|CI und Testdateien|
