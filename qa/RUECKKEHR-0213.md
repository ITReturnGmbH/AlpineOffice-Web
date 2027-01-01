# Rückkehr zur Webversion 0.2.13

**Vorbereitung für den Entwicklungszweig. Keine Produktionsfreigabe.** Die Probe verwendet ausschließlich Testprojekte. Sie veröffentlicht keine Dateien und ändert weder `main` noch die produktive Website.

## Herkunft und Frist

Der [erfolgreiche Pages-Lauf 52759831276](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52759831276) baute `verified-web-0213` aus `76bc47658249049c8fe44fb45228d02b95c17968`. Die [damalige Zusammenstellung](https://github.com/ITReturnGmbH/AlpineOffice-Web/blob/76bc47658249049c8fe44fb45228d02b95c17968/.github/workflows/pages.yml#L339-L350) verwendete dieses Webverzeichnis für Pages. Das ursprüngliche ZIP hat die Artefakt-ID `18245251182`.

Nach drei erfolgreichen Proben hat [Lauf 53142455522](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/53142455522) das unveränderte ZIP nochmals in einem [Actions-Archiv](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/53142455522/artifacts/18403071286) gesichert. **Die Aufbewahrung endet laut GitHub am 1. April 2027 um 13:04 UTC.** Das Löschen des Laufs kann die Frist verkürzen. Vor Ablauf die geprüfte Kopie in ein dauerhaftes, zugriffsgeschütztes Release-Archiv übernehmen und die Entnahme erneut testen. Bei fehlendem Archiv oder abweichender Prüfsumme ist der Rückweg offen und die Veröffentlichung gesperrt.

## Entpackten Stand erkennen

Der [Dateivergleich](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/53144320921) erfasst im Original 400 Dateien. Die SHA-256-Summe der Dateiliste ist `766fdacdf85246e75f349efd2feeaf451faa1b73cd9b66e5cf1c3578ac52b0fe`. Jede Zeile enthält die kleingeschriebene SHA-256-Summe einer Datei, zwei Leerzeichen, den relativen Pfad mit Schrägstrichen und einen Zeilenumbruch (LF). Die Liste ist nach Pfad in Unicode-Reihenfolge sortiert und UTF-8-kodiert. Dateizeiten und ZIP-Kompression beeinflussen diesen Wert nicht.

**Der Neubau ist kein Ersatz für das Original.** Im selben Lauf stimmten 395 von 400 Dateien überein. Unter `assets/pdf-tools/` wichen die Signatur-Worker 0191 und 0197 sowie die Prüf-Worker 0192 und 0197 ab. Der Entwicklungsbuild verwendet gesondert festgeschriebene PDF-Abhängigkeiten. Auch `assets/thesaurus-de.txt` wich ab. Das [historische Buildskript](../release-assets/apply-0145.py) bezieht einen veränderlichen OpenThesaurus-Export und fällt bei Downloadfehlern auf einen kleinen lokalen Wortschatz zurück. Im Cloud-Arbeitsverzeichnis fehlen nach HTTP 403 Wörterbuchdatei und zugehörige Lizenzdatei. Diese lokale Basis enthält 398 Dateien und wird vom Prüfer abgewiesen.

Im [Kontrolllauf](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/53144587311) bestanden die Negativtests, die Prüfung des Originals und drei Rückkehrproben. Der [Prüfer](compare-0213.py) akzeptiert als erstes Argument ausschließlich den entpackten Originalstand. Ein optionales zweites Verzeichnis dient zur Diagnose von Abweichungen. Die Prüfsumme kann auch nach Ablauf der Aufbewahrung eine vorhandene Kopie bestätigen. Sie kann verlorene Dateien nicht wiederherstellen.

## Archiv prüfen und lokal proben

Der [Workflow](../.github/workflows/rollback-0213.yml) benötigt Lesezugriff auf Repository und Actions. Er prüft beide ZIP-Dateien vor dem Entpacken, baut die Entwicklungsversion separat und verlangt drei erfolgreiche Durchläufe. In [Lauf 53142725370](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/53142725370) gelang dies direkt aus der Sicherung. Der Abruf vom Cloud-Rechner ohne entsprechenden Actions-Zugriff ergab HTTP 403.

Für einen lokalen Test mit eingerichtetem GitHub-CLI-Lesezugriff und vorhandenem [Entwicklungsbuild](../suite-030/README.md#start) aus dem Repository-Stamm ausführen. Die Befehle verwenden ein neues Arbeitsverzeichnis. Nur das innere Webverzeichnis enthält die frühere Anwendung.

```bash
set -euo pipefail
work=$(mktemp -d)
(
  cd "$work"
  gh api repos/ITReturnGmbH/AlpineOffice-Web/actions/artifacts/18403071286/zip > rollback.zip
  echo '5398654b230639a8d85ac7509647252a289fdbe6faec9b3ea6d342c0f16d4b09  rollback.zip' | sha256sum --check
  unzip -p rollback.zip verified-web-0213.zip > verified-web-0213.zip
  echo 'b6fe7aabc0fe64eef6aa670231af0fffd00042e5873500dd3beedb42b1406241  verified-web-0213.zip' | sha256sum --check
  unzip -q verified-web-0213.zip -d web
)
python3 qa/compare-0213.py "$work/web"
node suite-030/rollback.mjs "$work/web"
```

Der [Browser-Test](../suite-030/rollback.mjs) erwartet derzeit die Alpha. Für die endgültige Abnahme die erwartete Kandidatenversion an den finalen Build anpassen und genau dessen Dateien prüfen. Die Probe auf dem lokalen Unterpfad `/AlpineOffice-Web/` ohne COOP und COEP ersetzt die Prüfung des echten Pages-Ziels nicht.

## Abbruch und Wiederanlauf

- Bei fehlenden Ressourcen, inkonsistentem Cache oder abweichenden Projekten die Auslieferung stoppen. Die zuletzt funktionierende Installation erhalten. Keine Website-Daten löschen, keine Datenbank zurücksetzen und keine offenen Entwürfe durch Neuladen verwerfen.
- Vor einer freigegebenen Rückkehr die betroffenen Nutzer ihre Änderungen lokal sichern lassen. Offene Eingaben im Writer-Labor zusätzlich als Entwurf sichern. Der Server hat keinen Zugriff auf die ausschließlich im Browser gespeicherten Projekte.
- Die geprüfte Webversion auf einem getrennten Ziel mit gleichem Unterpfad erproben. Service-Worker-Registrierung, Cache und Versionsanzeige prüfen. Bei abgewiesener Installation müssen der alte Controller und der vollständige Cache verfügbar bleiben. Ein abgewiesener Worker allein belegt noch keine abgeschlossene Bereinigung.
- Eine tatsächliche Rückkehr im freigegebenen Release-Verfahren über die Pages-Infrastruktur durchführen. Den bisherigen Ursprung und Unterpfad beibehalten, damit die lokalen Daten erreichbar bleiben. Den Übergang sowohl mit bestehendem Profil als auch mit einem frischen Profil prüfen. Änderungen am Service Worker oder Cache-Schlüssel erfordern eine neue Prüfsumme und eine erneute Probe.
- Den erfolgreichen Wiederanlauf erst melden, wenn Startseite und Versionsdatei übereinstimmen, alle sechs Module öffnen, die Projekte und Wiederherstellungspunkte vorhanden sind und ein Offline-Neustart gelingt. Bei einer Wiederherstellung aus einer Sicherung die neuen Kopien vor der Weiterarbeit mit den Originalen vergleichen.

**Grenzen der Rückwärtskompatibilität.** 0.2.13 kann neue Eigenschaften speichern, ohne sie darzustellen. Ausgeblendete Folien können bei Vorführung, Druck und HTML-Export sichtbar werden. Komplexe Formeln, neue Formate und echte Bestandsdateien gesondert prüfen. Der Test umfasst den Hauptcache. Das optionale Writer-Labor hat einen eigenen Cache.
