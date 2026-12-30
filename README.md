# AlpineOffice Web

Öffentliche Web-App von AlpineOffice.

## Entwicklungszweig 0.3.0

[Interner Web-Build und Tests](suite-030/README.md) · [Stand und Freigabeprüfung](suite-030/STATUS.md) · [Funktionsmatrix](suite-030/MATRIX.md)

### Prüfstand e3e474f

Der [Integrationslauf](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52784083905) bestand unter Linux mit Chromium, Firefox und WebKit. Geprüft wurden sechs Module und synthetische Dateiexporte. In Chromium bestanden zusätzlich der Offline-Neustart, die Signaturtests mit unabhängiger CMS-Prüfung sowie die Rückkehrprobe für zwölf lokale Projekte. Für diese Probe wurde die Vergleichsversion mit der aktualisierten PDF-Werkzeugkette neu gebaut. Das [Komponentenverzeichnis](suite-030/LICENSE-REVIEW.md) beschreibt den Prüfungsumfang und die offenen Lizenzfragen.

Der separate LibreOffice-Start ist weiterhin instabil. Der [Chromium-Kaltstarttest auf GitHub](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52780174080) gelang bei drei Erstversuchen. Im lokalen Vergleich benötigten alle drei Versuche mindestens einen Neustart und nur ein Dokument öffnete sich anschließend. Das Labor ist für die Freigabe weiterhin gesperrt. Die nächsten Prüfungen betreffen wiederholte Starts, die Abgrenzung der Blockaden bei Initialisierung und Dokumentzugriff, Altdateien aus Desktop-Office, physische Geräte und die vollständige Rückkehrprobe.
