# Prüfbericht AlpineOffice Web 0.3.0-alpha.1

**Empfehlung für den Stand a47694d – Veröffentlichung gesperrt.** Nur die Integration der sechs Web-Module ist als vollständiges Freigabekriterium nachgewiesen. Die [zwölf Einzelentscheidungen](../suite-030/STATUS.md#zwölf-voraussetzungen-für-die-freigabe) und die [Funktionsmatrix](../suite-030/MATRIX.md) bleiben maßgeblich. Dieser Zwischenbericht gilt für die Entwicklung auf `experimental/libreoffice-030`. Er enthält keine Freigabe und keine Prüfsumme eines Release-Builds.

## 1. Umgesetzt und im angegebenen Umfang geprüft

| Modul | Nachweis | Einschränkung |
|---|---|---|
| Writer | Direkte Eingabe, Tabellenzelle und Absatz, 600 Absätze mit Bildern und Tabellen, letzte Änderung in DOCX, ODT und 22 PDF-Seiten | Komplexe Seitenlayouts und mehrdeutige Einfügepositionen |
| Calc | 5.200 Zellen, Blattbezüge, Zahlen- und Schriftformate, Umbruch und Diagrammexport. Ausgewählte Werte als XLSX-Tabelle mit Filtern | Einfache Datenkopie und eingeschränkte Layoutkopie haben unterschiedliche Grenzen |
| Slides | Folien, Notizen, Bild und Tabelle mit sechs Zellen in PPTX. Präsentation und Ausgaben ohne sichtbare Notizen in PDF und HTML | Pro Folie ein Bild oder eine Tabelle. Freie Layoutbearbeitung fehlt |
| PDF | Lokale Texterkennung in fünf Sprachen, Schwärzungsprobe, Signaturprüfung einschließlich mehrerer Revisionen | Synthetische Fälle decken nicht jede PDF-Struktur ab |
| Notes | Markdown, Tabelle, Verlauf, Wiederherstellung und Offline-Speichern | Bilder und native Eingabe sehr großer Textmengen offen |
| Draw | Formen, Füllungen und Stift, Auswahl per Liste, Vorder- und Hintergrund mit Rücknahme. Prüfung von SVG, PNG und PDF | Textobjekte und freie Manipulation bestehender Formen offen |

## 2. Offener Funktionsumfang

Neben den genannten Grenzen bleiben die Teilumfänge der Matrix zu prüfen. Nächste Schwerpunkte sind die [native Writer-Abnahme](../libreoffice-lab/ROADMAP-0.3.0.md), größere und fremde Office-Dateien sowie Tastatur- und Touchbedienung. Automatische Prüfungen einzelner Funktionen schließen keine ganze Kategorie ab.

## 3. Experimentelle Funktionen

Das optionale Writer-Labor benötigt eine isolierte Browserumgebung und beim ersten Laden eine Verbindung. Es prüft Änderungen vor der Übernahme. Die Wortlöschung reicht innerhalb eines Absatzes bis zum nächsten Sprungziel. Sie kann Leerzeichen und Satzzeichen einschließen. Ein dauerhaft frei beweglicher nativer Cursor mit beliebiger Auswahl bleibt offen. Der Haupteditor ist getrennt nutzbar.

## 4. Testergebnisse

- [Integration für eef316f](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52842871196) nach Behebung der verzögerten Höhenmessung in Firefox, mit allen sechs Modulen.
- [LibreOfficeKit für eef316f](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52842870915) mit Kaltstarts und Bearbeitung des letzten Absatzes im langen Dokument.
- Lokal für a47694d bestanden 67 Node-Tests. Chromium erzeugte die neuen Tabellenbeispiele. Unabhängige Leser prüften die Downloads. [Messwerte und Grenzen](WEB-030.md) sind getrennt nach Teststand dokumentiert.

## 5. Browser und Geräte

Automatisiert geprüft werden ausgewählte Abläufe unter Linux mit Chromium, Firefox und WebKit. Die native Engine wurde in Chromium geprüft. Die Ergebnisse für WebKit allein belegen keine Freigabe für Safari. Reale Geräte mit Android, iOS und iPadOS, Bildschirmtastaturen, Stift und assistive Technik bleiben offen.

## 6. Dateiformate

Die [Testanleitung](../suite-030/README.md) beschreibt unterstützte Teilmengen und Warnungen. Word- und OpenDocument-Dokumente, CSV, XLSX, ODS, PPTX, PDF, HTML, Markdown, SVG und PNG wurden an Beispielen geprüft. LibreOfficeDev konvertierte die neue XLSX-Tabelle mit Filterbereich zu ODS und die PPTX-Tabelle mit allen sechs Zellen zu ODP. Der ODP-Test belegt die Konvertierung in Impress. AlpineSlides bietet damit keinen eigenen ODP-Export. Die Gegenprüfung in Microsoft Office steht aus.

## 7. Sicherheit und Datenschutz

Archivgrenzen, abgelehnte externe Referenzen, inaktive HTML-Inhalte und synthetische Schwärzungen sind Teil der Tests. Vor Freigabe die ausgelieferten Fremdbibliotheken und aktiven Dokumentinhalte abschließend prüfen. Gesamtsicherungen und Notfall-ZIP können vertraulichen Klartext enthalten. Die Nutzer müssen die Dateien geschützt aufbewahren. Automatische Wiederherstellung bleibt lokal.

## 8. Lizenzen

Die [Komponentenprüfung](../suite-030/LICENSE-REVIEW.md) weist Eingabedateien, Hinweise und Teile des Quellstands nach. Die zwölf TypeScript-Dateien und lokalen Worker-Änderungen sind als ZIP abrufbar. Die Herkunft der vollständigen WASM-Übersetzung und Verpflichtungen für eingebettete Komponenten und Schriften sind noch nicht abschließend geklärt.

## 9. Risiken und Rückkehr

Vor einem Wechsel den letzten produktiven Stand `76bc476` samt Cache und Datensicherung auf separatem Ziel prüfen. Die lokale Probe arbeitet mit zwölf synthetischen Projekten. Alte Versionen können zusätzliche Eigenschaften speichern, ohne sie darzustellen. Keine produktiven Daten für den Test verwenden. Die Header auf dem Zielserver konnten aus der Cloud nicht verifiziert werden.

## 10. Entscheidung und Roadmap

Kein Versionswechsel, kein Tag und keine Pages-Auslieferung. Nach den offenen Prüfungen einen unveränderlichen Release-Build erzeugen, dessen Prüfsummen dokumentieren und alle Pflichtprüfungen einschließlich Rückkehr mit genau diesem Artefakt wiederholen. Die [Roadmap](../suite-030/STATUS.md#später) ordnet weitere Office-Varianten und Geräte 0.3.x zu. Erweiterte Berechnungen, Diagramme und Layoutbearbeitung sind für 0.4 vorgesehen.
