# Lizenz- und Komponentenprüfung für 0.3.0

**Status offen.** Der Entwicklungsbuild erzeugt mit `inventory.py` eine maschinenlesbare Bestandsaufnahme in `results/inventory.json`. GitHub Actions bewahrt sie 14 Tage als `alpineoffice-development-inventory` auf. Zum Wiederholen mit vorbereitetem Build `python3 suite-030/inventory.py /workspace/alpine-current` aufrufen. Der Pfad muss die ausgepackte Basis, alle bei deren Bau installierten Pakete und das Hyphen-Archiv enthalten. Für die Schlussprüfung ist ein sauberer vollständiger Neuaufbau erforderlich.

## Umfang und Aussagekraft

Der lokale Probelauf erfasste 89 Installationen einschließlich Mehrfachinstallationen, Entwicklungswerkzeugen und den beiden Laboren. Er listete 472 Dateien im Build mit relativen Pfaden, Größen und SHA-256 sowie 92 mögliche Lizenz- oder Hinweisdateien. Paketversionen werden mit dem installierten npm-Verzeichnis abgeglichen. Die Liste der Pakete enthält auch Werkzeuge, die nicht an Browser ausgeliefert werden. Umgekehrt fehlen im npm-Bestand Abhängigkeiten aus alten vorgefertigten Bündeln und Teile innerhalb von WASM-Binärdateien. Die Ausgabe ist keine vollständige Stückliste der ausgelieferten Software.

`identicalWebFiles` weist bytegleiche Hinweistexte nach. Leere Listen erfordern eine inhaltliche Zuordnung, etwa bei kombinierten Lizenzdateien. Für zwölf Paketversionen fehlt im Probelauf eine separate Datei mit erkanntem Namen im Paketstamm. Das allein sagt nichts über eine mögliche Pflichtverletzung aus.

| Komponente im Probelauf | Lizenz laut Paket | Befund und weitere Prüfung |
|---|---|---|
| LibreOffice-Konverter 2.7.2 | MPL-2.0 | Kein eigenständiger Lizenztext im Paketstamm. Für die genaue WASM-Fassung, die lokale Worker-Anpassung und alle eingebundenen Komponenten den zugehörigen Quellstand, Bezugsweg, Lizenztexte und Änderungshinweise vor Auslieferung nachweisen. |
| JSZip 3.10.1 und 3.10.2 | MIT oder GPL-3.0-or-later | Bytegleicher Text in `licenses/jszip-LICENSE.markdown`. Unterschiedliche Abhängigkeitsstände der Labore und PDF-Werkzeuge beachten. |
| PDF.js 5.6.205, Tesseract.js 5.1.1 | Apache-2.0 | Bytegleiche Lizenztexte. Sprachdateien separat gegen die Modellquellen geprüft. Abschließende NOTICE-Prüfung offen. |
| PptxGenJS 3.12.0, flag-icons 7.3.2 | MIT | Bytegleiche Texte im Build. Weitere Inhalte der Bündel getrennt prüfen. |
| qpdf-WASM-Wrapper 0.1.0 | MIT | Lizenz und THIRD_PARTY_LICENSES bytegleich. Die enthaltenen Bibliotheken einzeln zuordnen. |
| @pdf-lib/fontkit 1.1.1 | MIT | Bündel reproduziert und enthaltene Hinweise ergänzt. Weitere eingebettete Komponenten und Schriften einzeln prüfen. |
| node-forge 1.7.0 | BSD-3-Clause oder GPL-2.0 | Bytegleiche Lizenzdatei. Gewählte Lizenz und Pflichten dokumentieren. |
| Hyphen 1.14.1 | ISC | ISC-Text und Browsermodul geprüft. Hinweise für beide Trennmuster ergänzt. |

## Silbentrennung im Writer

Das [npm-Archiv Hyphen 1.14.1](https://registry.npmjs.org/hyphen/-/hyphen-1.14.1.tgz) enthält den ISC-Text und die beiden fertigen JavaScript-Muster. Der bisherige kombinierte Hinweis enthielt die ISC-Lizenz und einen CTAN-Verweis. Die Texte der Muster fehlten. Im Entwicklungsbuild enthält `assets/hyphenation-license.txt` zusätzlich die unveränderten Kopfzeilen mit den Urheber- und Lizenzangaben aus den TeX-Quellen des [zugehörigen Commits](https://github.com/ytiurin/hyphen/tree/dab57f490d7dfdd459fcaae538ab3e006c44ba8b/tex).

- `hyph-de-1996.tex` vom 28. Februar 2024 enthält den MIT-Text und die Namen der Urheber der deutschen Trennmuster.
- `hyph-en-us.tex` vom 30. Mai 2005 erlaubt die Weitergabe auch mit Änderungen unter Beibehaltung der Hinweise von Gerard D.C. Kuiken.

Für die Prüfung das npm-Archiv und beide TeX-Dateien aus dem verlinkten Commit lokal speichern. Nach dem Build `python3 suite-030/hyphen_check.py /pfad/hyphen-1.14.1.tgz /pfad/tex` ausführen. Die Prüfung kontrolliert die Paketintegrität, die beiden Quellprüfsummen und die gelieferten Hinweise. Sie reproduziert `hyphenation-0164.js` aus drei npm-Dateien durch Anpassung der globalen Bindung an `globalThis` und zwei ES-Modulexporte. Der unabhängige Vergleich liest die Gewichtungen aus den JavaScript-Tabellen und den TeX-Dateien. Alle 36.709 deutschen und 4.938 US-englischen Muster sowie alle 14 US-englischen Ausnahmen stimmen überein. Ein zusätzliches Muster und eine zusätzliche Ausnahme wurden in getrennten Gegenproben erkannt. Der Build prüft die Dateihashes und aktualisiert den Cache bei einer Änderung der Hinweise.

## Vor der Freigabe

1. Im endgültigen Build die vollständige Herkunft der Altbestandteile und der tatsächlich ausgelieferten Module belegen. Dazu gehören auch SheetJS, Wörterbücher, Übersetzungen, Vorlagen, Bilder, Schriften und OCR-Daten.
2. Pakettexte und Urheberhinweise abgleichen. Für jede Lizenz die zutreffenden Pflichten erfüllen, Quellen bereitstellen und die bereitgestellten Links aus einem unabhängigen Browser prüfen.
3. Verbleibende Funde ohne erkannten Text zuordnen. Darunter sind im Probelauf auch isarray, tr46, https, undici-types und das plattformspezifische esbuild-Paket. Die Verwendung im Browser separat nachweisen.
4. Die Versions- und Sicherheitsprüfung einschließlich der älteren Binärdateien getrennt dokumentieren. Abschließende Belege und Prüfsummen langfristig zusammen mit dem freigegebenen Artefakt sichern.

## PDF-Schriftbibliothek

Der Entwicklungsbuild reproduziert `assets/pdf-tools/fontkit-0200.js` aus dem archivierten Einstieg und den gesperrten npm-Paketen mit esbuild. Nach Angleichung der von esbuild erzeugten Verzeichnispfade stimmen die Inhalte überein. Das unveränderte Archivmodul hat die SHA-256-Prüfsumme `e6d1edb87355542518357553f78beda8916c5c65cce231c144a635870991ef28`. Ein zusätzlicher Kommentar in einer separaten Testkopie stoppte den Build.

Die [Paketfassung 1.1.1](https://registry.npmjs.org/@pdf-lib/fontkit/-/fontkit-1.1.1.tgz) benennt Andrew Dillon und Devon Govett und gibt MIT an. Die Metadaten enthalten keine eigene Copyright-Zeile. Der Build übernimmt die Namensangaben und den MIT-Erlaubnistext aus der mitgelieferten pako-Lizenz. Aus `dist/fontkit.es.js` übernimmt er auch die beim Bündeln entfernten Hinweise von Niklas von Hertzen, Joyent und Google. Die sechs gleichlautenden Google-Hinweise werden einmal ausgegeben. Der vollständige Apache-2.0-Text stammt aus der lokalen Tesseract-Installation. Die Datei enthält zusätzlich die pako-Lizenz und den zlib-Hinweis.

`node offline.mjs` prüft den Zugriff auf `assets/pdf-tools/fontkit-notices.txt` ohne Netzwerk. Das reproduzierte npm-Modul ist selbst ein Bündel. Die Zuordnung weiterer Bestandteile ohne eingebettete Lizenzkommentare und mögliche zusätzliche NOTICE-Pflichten sind offen.

## Lizenztexte für die PDF-Signaturmodule

Der Build ermittelt aus den esbuild-Ausgabedaten aller vier Worker, welche Pakete Code beitragen. Die aktuelle Liste enthält 13 Pakete. Für jedes Paket nennt `assets/pdf-tools/signature-notices.txt` Version, Lizenzangabe, verwendende Worker und die mitgelieferten Hinweistexte. Ein fehlender Lizenztext im Paketstamm stoppt diesen Build. Der zusätzliche Zlib-Hinweis stammt aus `pako/lib/zlib/README`. Die Datei enthält auch CopyrightNotice.txt von tslib. Für ieee754 1.2.1 liegt der vollständige BSD-3-Clause-Text zusätzlich bytegleich als `assets/pdf-tools/ieee754-license.txt` vor.

Das lokale Inventar erfasst 458 Dateien und 91 Hinweispfade. Offline konnte Chromium beide ergänzten Dateien lesen. Die vier Worker waren nach der Ergänzung bytegleich. Die Prüfung deckt diese vier JavaScript-Bündel ab. In vorgefertigte Abhängigkeiten integrierte fremde Komponenten und weitere Module brauchen eine eigene Prüfung.

## Aktualisierung der PDF-Werkzeuge

Für den historischen lokalen PDF-Abhängigkeitsbaum meldete npm vier hoch eingestufte Pakete. Die direkten Hinweise betrafen node-forge 1.3.3 und image-size 1.2.1, die abhängigen Pakete waren @signpdf/signer-p12 und pptxgenjs. Der Befund gilt für diesen installierten Baum, nicht automatisch für jede Browserfunktion.

Der Web-Build verwendet jetzt `pdf-deps/package-lock.json`. node-forge 1.7.0 wird für alle vier Signatur-Worker verwendet. Der Build kontrolliert die aufgelösten Modulpfade. Die Node-Abhängigkeit image-size wird auf 2.4.0 gesetzt. Der Web-Build kombiniert die separate Browserdatei von PptxGenJS mit JSZip 3.10.2. Die geänderte Node-API ist für einen zukünftigen serverseitigen Einsatz nicht geprüft. Das Browserbündel und seine eingebetteten Komponenten benötigen weiterhin eine eigenständige Prüfung.

Nach frischem npm ci meldete npm audit für diesen gesperrten Paketstand keine bekannten Treffer. Dies ist eine Momentaufnahme. Die fortlaufende CI-Prüfung schlägt ab Schweregrad high fehl. Die Lizenz- und Sicherheitsabnahme der gesamten Suite steht aus.

## Nachweis für die Writer-Engine

Die [npm-Metadaten zu 2.7.2](https://registry.npmjs.org/@matbee%2flibreoffice-converter/2.7.2) nennen als gitHead [b72a3d5](https://github.com/matbeedotcom/libreoffice-document-converter/tree/b72a3d584bc28c5111afafcf25def7a24fb5fcb0). Die Integritätsangabe des Pakets stimmt mit dem Lockfile überein. Vor den lokalen Änderungen wurden die beiden JavaScript-Dateien gegen die Git-Blob-IDs und die beiden Binärdateien gegen die SHA-256-Angaben der LFS-Zeiger in diesem Commit geprüft. Der Build gleicht künftig die vier Eingangsdaten mit [engine-sources.json](../libreoffice-lab/engine-sources.json) ab.

Der Writer-Build liefert den MPL-2.0-Text nach Entfernen eines abschließenden Leerzeichens in Zeile 38 aus dem Debian-Verzeichnis `/usr/share/common-licenses/MPL-2.0` mit ursprünglichem SHA-256 `fab3dd6bdab226f1c08630b1dd917e11fcb4ec5e1e020e2c16f83a0a13863e85` aus. Die lokalen Änderungen an Worker und Startlogik sind als `engine-changes.mjs.txt` enthalten. Die Quelldateien des Konverters sind im Hinweis verlinkt.

Das [Buildskript des Herstellers](https://github.com/matbeedotcom/libreoffice-document-converter/blob/b72a3d584bc28c5111afafcf25def7a24fb5fcb0/build/build-wasm.sh) verwendet standardmäßig den Zweig libreoffice-24-8 und Emscripten 3.1.74. Beides lässt sich überschreiben. Aus den Standardwerten ist der tatsächliche Core-Commit der Binärdateien nicht ableitbar. Vollständigkeit des korrespondierenden Quellcodes einschließlich Patches, verwendeter Schriftarten und weiterer Drittkomponenten bleibt vor Veröffentlichung zu klären.

### Quellarchiv für Browser und Worker

Der Build entnimmt den beiden npm-Quellkarten `browser.js.map` und `browser.worker.global.js.map` zwölf unterschiedliche TypeScript-Dateien. Ihre Git-Blob-IDs stimmten jeweils mit dem [Quellbaum des npm-Commits](https://api.github.com/repos/matbeedotcom/libreoffice-document-converter/git/trees/b72a3d584bc28c5111afafcf25def7a24fb5fcb0?recursive=1) überein. Das Manifest enthält für zukünftige Builds die SHA-256-Werte der unveränderten Inhalte. Ein Test mit verändertem Prüfwert bestätigt den Abbruch.

Das Writer-Labor bietet `converter-sources.zip` über einen Download im Seitenfuß an. Darin liegen die zwölf Originaldateien, die beiden lokalen Buildskripte mit den Änderungen an der Engine, das Quellenmanifest und der MPL-Text. Die unabhängige ZIP-Prüfung in `engine_inventory.py` kontrolliert Inhalt und Prüfsummen. Vor der Ergänzung der Laufzeithinweise ergaben zwei Builds in unterschiedlichen Zeitzonen dasselbe ZIP mit SHA-256 `c09ba64bd0a475bce306255b62dea37f2067e05bed13bf051a2ffeea102e9633`. Das Archiv deckt die beiden Quellkarten ab. Der Nachweis für die vollständige WASM-Übersetzung und ihre Abhängigkeiten bleibt offen.

### Herstellerpatch und Schnittstellen

Unter `upstream/build/` enthält das ZIP zusätzlich das Dockerfile, die Compose-Datei, das Buildskript, `autogen.input` und den Patch `wasm-build-fixes.patch`. Ihre vollständigen Git-Blob-IDs stimmen mit dem oben verlinkten Quellbaum überein. Alle fünf Dateien werden beim Build mit SHA-256 geprüft. Patch und WASM-Datei wurden zuletzt im selben [Herstellercommit](https://github.com/matbeedotcom/libreoffice-document-converter/commit/6fffed534edc4e306585c8227959ba07f0e20416) geändert.

Mit `python3 qa/engine-patch.py /pfad/zum/core` lässt sich der Abgleich auf einem unveränderten Checkout der unten genannten Build-ID wiederholen. Die Prüfung kopiert nur die benötigten Dateien in ein temporäres Verzeichnis. Alle 29 Ausgangsdateien und 34 Ergebnisse einschließlich fünf neuer Dateien passen zu den neunstelligen Git-Blob-Präfixen des Patches. Das separat mitgelieferte `autogen.input` ist bytegleich mit dem Patch-Ergebnis. Die Herstellerskripte wurden dabei nicht ausgeführt.

`engine_inventory.py` liest die Funktionsnamen aus dem kompilierten WASM-Modul ohne Instanziierung aus. Alle 56 im Patch aufgeführten Funktionen mit Präfix `lok_` sind exportiert. Das mitgelieferte JavaScript stellt 52 davon über `createExportWrapper` bereit. Für `lok_abortOperation`, `lok_setOperationTimeout`, `lok_getOperationState` und `lok_resetAbort` fehlen diese Aufrufe bereits im npm-Original. Der Abgleich belegt weder eine funktionsfähige Abbruchsteuerung noch die tatsächlich verwendeten Compileroptionen. Das Herstellerskript kann bei einem Patchfehler mit einer Warnung fortfahren.

### Laufzeitkomponenten der Writer-Engine

Der Fußbereich von Writer verlinkt unter „Quellen und Lizenzhinweise“ den durchsuchbaren Text `ENGINE-NOTICE.txt`. Er enthält die Hinweise für JPEG und FreeType sowie 74 [Lizenz- und Herkunftstexte](../libreoffice-lab/licenses/runtime/) mit Herkunftslinks. Dieselben Dateien und die [Abhängigkeitsliste von Core](https://github.com/LibreOffice/core/blob/d1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1/download.lst) sind in `converter-sources.zip` enthalten. 18 Dateien wurden vollständig mit Git-Versionen verglichen. Zwei weitere Texte sind die unveränderten Kommentarblöcke aus den Git-Versionen von `dict.c` und `list.c`. 54 Dateien stammen aus Archiven mit den von Core vorgegebenen SHA-256-Werten. Das [Manifest](../libreoffice-lab/engine-sources.json) hält für alle 74 Texte SHA-256 und bei den beiden Auszügen auch die Git-Blob-ID der vollständigen Quelldatei fest. Die Git-Blob-ID von `download.lst` ist `b8220406b0aceda26b1db3d4571d5014332e202d`.

| Referenz | Befund in soffice.wasm und zugehörigen Quellen | Beiliegende Originaldateien |
|---|---|---|
| [libjpeg-turbo 2.1.5.1](https://github.com/libjpeg-turbo/libjpeg-turbo/tree/8ecba3647edb6dd940463fedf38ca33a8e2a73d1) | Vollständige Versionsmeldung mit Build 20230315 und passender Archivname in Core | LICENSE.md und README.ijg |
| [libpng 1.6.47](https://github.com/pnggroup/libpng/tree/872555f4ba910252783af1507f9e7fe1653be252) | Fehlermeldung der Bibliothek und separate Versionszeichenfolge passend zum Archivnamen | LICENSE |
| [ICU 74.2](https://github.com/unicode-org/icu/tree/2d029329c82c7792b985024b2bdab5fc7278fbc8) | Eingebettete Ressourcen unter icudt74l belegen die Hauptversion. Core nennt 74.2 für Quell- und Datenarchiv. | LICENSE einschließlich Unicode License V3 |
| [Emscripten 3.1.74](https://github.com/emscripten-core/emscripten/tree/1092ec30a3fb1d46b1782ff1b4db5094d3d06ae5) | Separate Versionszeichenfolge und Vorgabe im Herstellerskript | LICENSE, AUTHORS und system/lib/libc/musl/COPYRIGHT |
| [Cairo 1.17.6](https://github.com/NoMercy-CI-Mirrors/cairo/tree/b43e7c6f3cf7855e16170a06d3a9c7234c60ca94) | `cairo_surface_destroy` und gesonderte Versionszeichenfolge. Spiegel des Snapshot-Tags, kein Abgleich mit dem Originalarchiv. | COPYING, COPYING-LGPL-2.1, COPYING-MPL-1.1 |
| [OpenSSL 3.0.16](https://github.com/openssl/openssl/releases/tag/openssl-3.0.16) | `OPENSSL_init_crypto` und gesonderte Versionszeichenfolge. Quellarchiv stimmt mit Core überein. | LICENSE.txt |
| [FreeType 2.13.3](https://github.com/freetype/freetype/tree/42608f77f20749dd6ddc9e0536788eaad70ea4b5) | `FREETYPE_PROPERTIES` und Fehlermeldung. Referenzjahr 2024 laut [freetype.h](https://github.com/freetype/freetype/blob/42608f77f20749dd6ddc9e0536788eaad70ea4b5/include/freetype/freetype.h). | LICENSE.TXT, docs/FTL.TXT und docs/GPLv2.TXT |
| [Expat 2.7.1](https://github.com/libexpat/libexpat/releases/tag/R_2_7_1) | `EXPAT_ENTITY_DEBUG` und `EXPAT_ENTROPY_DEBUG`. Archiv stimmt mit Core überein. | COPYING |
| [HarfBuzz 8.5.0](https://github.com/harfbuzz/harfbuzz/releases/tag/8.5.0) | `hb_object_destroy` und `hb_object_reference`. Archiv stimmt mit Core überein. | COPYING |
| [libxml2 2.13.8](https://github.com/GNOME/libxml2/tree/eb0a2f2b91566384f378d870ffcd69c0a24162cc) | Zwei libxml2-Fehlermeldungen. Die Datei Copyright verweist auf gesonderte Hinweise. | Copyright und die Kopfkommentare aus dict.c und list.c |
| [libtiff 4.7.0](https://github.com/libsdl-org/libtiff/tree/9dff73bebc5661f2dace6f16e14cf9e857172f4e) | Zwei Namen für Speichergrenzen der Bibliothek. Spiegel des Release-Tags, kein Abgleich mit dem Originalarchiv. | LICENSE.md |
| [zlib 1.3.1](https://github.com/madler/zlib/releases/tag/v1.3.1) | Drei typische Dekompressionsmeldungen. Auch andere Implementierungen können diese Texte enthalten. Archiv stimmt mit Core überein. | LICENSE |
| [Pixman 0.42.2](https://deb.debian.org/debian/pool/main/p/pixman/pixman_0.42.2.orig.tar.gz) | `_pixman_implementation_create` und `PIXMAN_DISABLE` | COPYING |
| [libwebp 1.5.0](https://deb.debian.org/debian/pool/main/libw/libwebp/libwebp_1.5.0.orig.tar.gz) | Meldungen zu WebPGetInfo und WebPPictureInit im aufrufenden Programm. Das belegt die Schnittstelle, die Version bleibt offen. | COPYING, PATENTS, AUTHORS |
| [Little CMS 2.16](https://github.com/mm2/Little-CMS/releases/download/lcms2.16/lcms2-2.16.tar.gz) | `_cmsWriteXYZNumber` und `_cmsReadXYZNumber` | LICENSE |
| [Graphite2 1.3.14](https://github.com/silnrsi/graphite/releases/download/1.3.14/graphite2-minimal-1.3.14.tgz) | Typnamen für CachedCmap und DirectCmap. Das Minimalarchiv enthält die Lizenzwahl und den LGPL-Text. | COPYING, LICENSE |
| [librevenge 0.0.5](https://deb.debian.org/debian/pool/main/libr/librevenge/librevenge_0.0.5.orig.tar.bz2) | Typnamen RVNGInputStream und RVNGTextInterface | AUTHORS, COPYING.LGPL, COPYING.MPL |
| [libodfgen 0.1.8](https://deb.debian.org/debian/pool/main/libo/libodfgen/libodfgen_0.1.8.orig.tar.xz) | Pfadfragment `libodfgen/` und Typname DummyDeleter | AUTHORS, COPYING.LGPL, COPYING.MPL |
| [libmwaw 0.3.22](https://deb.debian.org/debian/pool/main/libm/libmwaw/libmwaw_0.3.22.orig.tar.xz) | Typnamen FileException und ParseException im Namensraum libmwaw | COPYING.LGPL, COPYING.MPL |
| [libwps 0.4.14](https://deb.debian.org/debian/pool/main/libw/libwps/libwps_0.4.14.orig.tar.xz) | Diagnose in XYWrite.cpp und Zellmuster in LotusSpreadsheet.cpp | COPYING.LGPL, COPYING.MPL |
| [Hunspell 1.7.2](https://deb.debian.org/debian/pool/main/h/hunspell/hunspell_1.7.2+really1.7.2.orig.tar.gz) | Formatfehler in hunzip.hxx und COMPOUNDMORESUFFIXES in affixmgr.cxx | AUTHORS, license.hunspell, license.myspell, COPYING, COPYING.LESSER, COPYING.MPL |
| [MyThes 1.2.5](https://deb.debian.org/debian/pool/main/m/mythes/mythes_1.2.5.orig.tar.xz) | Fehlertexte für Index und Dateiöffnung in mythes.cxx | AUTHORS, COPYING |
| [Hyphen 2.8.8](https://deb.debian.org/debian/pool/main/h/hyphen/hyphen_2.8.8.orig.tar.gz) | COMPOUNDRIGHTHYPHENMIN und COMPOUNDLEFTHYPHENMIN in hyphen.c | AUTHORS, COPYING, COPYING.LGPL, COPYING.MPL |
| [Raptor 2.0.15](https://deb.debian.org/debian/pool/main/r/raptor2/raptor2_2.0.15.orig.tar.gz) | URI- und Namespace-Meldungen in raptor_uri.c und raptor_sax2.c | AUTHORS, NOTICE, LICENSE.txt, LICENSE-2.0.txt, COPYING, COPYING.LIB |
| [Rasqal 0.9.33](https://deb.debian.org/debian/pool/main/r/rasqal/rasqal_0.9.33.orig.tar.gz) | Fehler bei URI und Literal in rasqal_general.c und sparql_lexer.c | AUTHORS, NOTICE, LICENSE.txt, LICENSE-2.0.txt, COPYING, COPYING.LIB |
| [Redland 1.0.17](https://deb.debian.org/debian/pool/main/r/redland/redland_1.0.17.orig.tar.gz) | Speicherbeschreibung und Raptor-Fehler in rdf_model_storage.c und rdf_raptor.c | AUTHORS, NOTICE, LICENSE.txt, LICENSE-2.0.txt, COPYING, COPYING.LIB |
| [libxslt 1.1.43](https://github.com/GNOME/libxslt/tree/71be7a32637760d769b193d95e0c745ecb86b679) | SAXON-Kompatibilität und Speicherfehler in functions.c und transform.c | AUTHORS, Copyright einschließlich libexslt |

Für Raptor, Rasqal und Redland prüft der Quellenvergleich die drei Archive gegen die SHA-256-Werte von Core und jeweils zwei Zeichenfolgen aus dem WASM-Modul. Die Lizenzalternativen liegen bei. Ihre Auswahl bleibt offen. Bei libxslt verweigerte der GNOME-Archivserver den Abruf mit HTTP 403. Die Prüfung verwendet die Git-Revision zu v1.1.43 und vergleicht beide Texte sowie die Git-Blob-IDs der zwei Quelldateien mit den Zeichenfolgen. Ein Abgleich des libxslt-Archivs mit der Core-Prüfsumme steht aus.

Für libwps, Hunspell, MyThes und Hyphen prüft das lokale Inventar acht vollständige Zeichenfolgen im festgelegten WASM-Modul. Der [Quellenvergleich](../qa/runtime-sources.py) findet jeweils beide Zeichenfolgen als Literale in den angegebenen Quelltexten der anhand von Core geprüften Archive. Alle 14 Hinweistexte sind unverändert enthalten. Die Übereinstimmung belegt weder die exakte Version der kompilierten Bibliothek noch die Auswahl einer Lizenzalternative. Wörterbücher, Thesaurusdaten und Trennmuster brauchen eigene Nachweise. Das gilt auch für die von Hyphen erwähnten TeX-Tabellen.

Für die sieben Einträge von Pixman bis libmwaw stimmen die SHA-256-Werte der heruntergeladenen Quellarchive mit `download.lst` überein. Alle 15 Texte wurden unverändert aus diesen Archiven übernommen. Die Versionsangaben beziehen sich auf die Quellen. Die 14 in der WASM-Datei gefundenen Zeichenfolgen belegen keine exakten Binärversionen. Die ursprüngliche Cairo-Archivadresse lieferte HTTP 403, daher bleibt der Git-Spiegel als Quelle ausgewiesen.

Für FreeType, Expat, HarfBuzz, libxml2, libtiff und zlib stammt die Versionsangabe aus `download.lst`. Für die Versionszuordnung der kompilierten Bibliotheken fehlen eindeutige Belege. Bei Cairo und FreeType sind beide Lizenzalternativen zur Prüfung enthalten. Die Lizenzwahl, mögliche weitere Urheberhinweise einzelner Dateien und die Bereitstellung der jeweiligen Quellen bleiben vor einer Veröffentlichung zu klären. Der Vergleich mit den öffentlichen Quellen ist in der [Paketprüfung](../qa/PAKETPRUEFUNG-030.md#writer-laufzeithinweise) beschrieben.


`python3 suite-030/engine_inventory.py` prüft die Binärdatei, die genannten Zeichenfolgen, die Dateien im Quellarchiv und die Texte im Produkt. Der Bericht in `results/engine-inventory.json` enthält die Befunde und bleibt auf `review: open`. Die Versionszeichenfolgen sind Indizien. Insbesondere belegen sie keine exakte Compilerkonfiguration, keine vollständige Liste eingebundener Bibliotheken und keine bytegleiche Reproduktion. Die Prüfung aller bedingten Komponenten des LibreOffice-Katalogs bleibt offen.

## Eingebettete LibreOffice-Daten

Die [Bereichsprüfung](engine_resources.py) liest die Dateiliste ohne Ausführung des JavaScript-Codes. Sie berücksichtigt die wissenschaftliche Schreibweise `14924e3` an der Grenze zwischen `tabcolordialog.ui` und `textimportcsv.ui`. Die frühere Suche erfasste nur 1.903 Einträge, kürzte das Ende des ersten Dialogs und übersprang den zweiten. Die Schriftdateien und die Engine selbst waren davon unberührt. Die neue Prüfung erwartet lückenlose Bereiche ab Byte 0 bis zur deklarierten und tatsächlichen Dateigröße. Sie prüft auch den JavaScript-Startcode nach Rücknahme der dokumentierten Thread-Anpassung im Speicher und den unveränderten Thread-Worker gegen die Prüfsummen der Originaldateien.

Nach dem Web-Build schreibt `python3 suite-030/engine_inventory.py` Pfad, Größe, Startposition, SHA-256 und Git-Blob-ID aller 1.904 Einträge aus 99.735.918 Bytes nach `suite-030/results/engine-inventory.json`. GitHub Actions archiviert den Bericht. Bei einer Übereinstimmung nennt `corePath` einen Pfad mit gleichem Inhalt. Mehrere Pfade können identischen Inhalt haben. Der Abgleich belegt keine eindeutige Herkunft oder Nutzung im Programm.

| Bereich | Ergebnis |
|---|---|
| Direkte Treffer in Core | 1.677 Dateien entsprechen 1.358 unterschiedlichen [Git-Blobs](core-resources.txt), darunter beide Beispieldokumente, 1.055 UI-Dateien und sieben Bilder. |
| Schriftdateien | 137 Dateien werden gesondert gegen Archive und Prüfsummen geprüft. |
| Identische Archivdateien | 41 Schriftkonfigurationen von Fontconfig und 14 XML-Dateien von liblangtag. |
| Aus Vorlagen reproduziert | Zwei Schriftkonfigurationen stimmen nach Einsetzen von Pfaden bzw. Zusammensetzen zweier Core-Fragmente bytegenau überein. |
| Aus Build-Regeln erzeugt | Sieben Start- und Versionsdateien sowie zwei Formattabellen stimmen bytegenau mit den Ausgaben der isolierten Regeln überein. |
| ZIP-Dateien | Zwei Pakete lassen sich unter Verwendung der beobachteten Metadaten bytegenau zusammensetzen. |
| Dienstregister | Zwei RDB-Dateien aus Core mit den beobachteten Bibliotheksnamen und der Reihenfolge des Pakets bytegenau reproduziert. |
| Typregister | Drei RDB-Dateien aus Core mit neuerem SDK erzeugt. Unterschiede ausschließlich in der Versionsangabe des Werkzeugs. |
| Konfiguration | Alle 17 XCD-Dateien aus Core mit den beobachteten Produktangaben bytegenau reproduziert. |
| Innerhalb von `images_colibre.zip` | 4.526 Einträge entsprechen dem jeweiligen Pfad unter `icon-themes/colibre/`. Die 2.308 Verweise in `links.txt` stimmen nach Sortierung mit der Vorlage überein. Diese 4.527 Einträge werden separat gezählt. |

Zum unabhängigen Nachprüfen nach der Inventarerstellung `python3 qa/core-resources.py` aus dem Repository-Stamm ausführen. Die [Probe](../qa/core-resources.py) liest öffentliche Git-Metadaten der festgelegten Build-ID. Für fehlende Pfade in der gekürzten GitHub-Antwort fragt sie die betroffenen Teilbäume einzeln ab. Sie überträgt keine Dokumente. Die Zuordnung ersetzt weder die Prüfung von Lizenzbedingungen und Markenrechten noch den vollständigen Nachweis der WASM-Buildkette.

### Erzeugte Dateien im Datenpaket

Nach `npm ci --prefix libreoffice-lab --ignore-scripts` vergleicht `python3 qa/generated-resources.py` aus dem Repository-Stamm die erzeugten Dateien direkt mit dem installierten Konverter. Das Skript prüft zuerst die SHA-256-Summen von `soffice.js` und `soffice.data`. Die [Probe](../qa/generated-resources.py) lädt 24 [durch SHA-256 festgelegte Eingaben](../qa/generated-inputs.sha256) des angegebenen Core-Commits. Mit `--core /pfad/zum/core` liest sie stattdessen einen lokalen Quellbaum. Erst nach Prüfung aller Dateien führt sie die nachstehenden Make- und Perl-Regeln im temporären Verzeichnis aus. Getestet unter Linux mit GNU Make, Perl und Python 3. Mit `--core /pfad/zum/core --verify-tree` liest die Probe die Blob-IDs aus dem Git-Baum der festgelegten Revision. Alternativ prüft `python3 qa/core-resources.py` die Einträge eines vorhandenen Inventars über die GitHub-API.

- Die sieben Dateien unter `program/` entstehen aus `instsetoo_native/CustomTarget_setup.mk`. Die Probe setzt die beobachteten Verzeichnis- und Produktwerte und ersetzt die beiden Git-Abfragen durch die Build-ID. Alle sieben Ergebnisse stimmen mit dem Datenpaket überein. Das belegt keine vollständige Buildkonfiguration.
- Das Skript `preset-definitions-to-shape-types.pl` erzeugt aus den beiden XML-Vorlagen für Formen und Text die identischen Dateien `oox-drawingml-adj-names` und `vml-shape-types`.
- Die AutoText-Datei enthält einen leeren Eintrag für den Medientyp und zwei unveränderte XML-Dateien. Für Colibre liest die Probe die Quellverweise wie `pack_images.py` und schreibt sie nach Schlüssel sortiert. Beide ZIP-Vergleiche übernehmen Zeitstempel. Colibre verwendet außerdem die vorhandene Reihenfolge und die gegen Git-Blob-IDs geprüften Bilddaten. Ein unabhängiger Neubau beider Archive allein aus den Quellen bleibt offen.
- Das Inventar prüft die Wurzelelemente von 17 XML-Registrierungen und die Zahl der Komponenten in beiden Dienstregistern (11 und 117). Die drei binären Typregister tragen die Kennung von `LibreOffice 24.8.8.0 unoidl-write`. Die separate Probe vergleicht die Namen mit den zugehörigen Build-Regeln. Diese 22 Dateien stehen im Inventar auf `structure-only`. Für alle 22 Register gibt es zusätzlich die nachstehenden Einzelvergleiche.

Das Inventarfeld `generated` beschreibt die Build-Regel und das Vergleichsverfahren. Der [Register-Workflow](../.github/workflows/service-registers-030.yml) führt zusätzlich den Git-Vergleich für 1.677 Dateien und 4.526 Colibre-Symbole sowie den Bytevergleich für elf erzeugte Dateien aus. [Lauf für 3ec96a0](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/53190910286) hat diese Prüfungen und die gesonderten Registervergleiche bestanden.

### Dienstregister der Writer-Engine

Der [separate Workflow](../.github/workflows/service-registers-030.yml) vergleicht beide Register mit dem gesperrten npm-Paket. Die Datei `soffice.data` im lokalen Web-Build b78d8e5 hat dieselbe SHA-256-Summe wie das Paket (`8f4e98aa67e108e161cecc7906d7ac0dd3941ef9347f999c3b9dbc049f165020`).

| Pfad unter `/instdir/program/` | Komponenten | Bytes | SHA-256 |
|---|---:|---:|---|
| `services.rdb` | 11 | 8.724 | `d6273b6e4fa701074109a8d7df9074832c92543a5b8089735cc8ea82fe878bcb` |
| `services/services.rdb` | 117 | 162.780 | `12bf0c885103e208d48f493bab5cc857df7c33d28762c2dd3bb751e8a2818e09` |

Nach `npm ci --prefix libreoffice-lab --ignore-scripts --no-audit --no-fund` im Repository-Stamm mit Python und lxml `python3 qa/service-registers.py` ausführen. Für einen Offline-Abgleich mit einem lokalen Quellbaum `--core /pfad/zum/core` ergänzen. Die [Eingabeliste](../qa/service-inputs.sha256) enthält 128 Komponentenbeschreibungen, sieben Listen optionaler Implementierungen, drei XSLT-Dateien und zwei Make-Regeln aus [Core d1c9e0e](https://github.com/LibreOffice/core/tree/d1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1). Die [Prüfung](../qa/service-registers.py) kontrolliert alle 140 Prüfsummen vor der ersten Transformation. Sie bildet die Make-Regeln in Python nach und nutzt die Original-XSLT-Dateien. Die Auswahl enthält 44 optionale Implementierungen und lässt 33 aus. Gegenüber der vollständigen i18npool-Liste passt die englische Variante. Die VCL-Auswahl entspricht der Headless-Liste.

Die Bibliotheksnamen und die Reihenfolge der Komponenten wurden aus dem vorhandenen Paket abgelesen und in der Eingabeliste festgehalten. Der Vergleich belegt die Reproduktion mit dieser Auswahl. Er klärt weder die tatsächlichen Compileroptionen noch den vollständigen Quellstand des WASM-Moduls oder die Erfüllung aller Lizenzpflichten.

### UNO-Typregister

Die [SDK-Probe](../qa/type-registers.py) benötigt die drei Verzeichnisse `udkapi`, `offapi` und `oovbaapi` aus demselben [Core-Stand](https://github.com/LibreOffice/core/tree/d1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1), das gesperrte npm-Paket und ein vertrauenswürdiges lokales SDK mit `unoidl-write`. Nach der Paketinstallation im Repository-Stamm ausführen.

```bash
python3 qa/type-registers.py /pfad/zum/core --tool /pfad/zum/sdk/bin/unoidl-write
```

Der lokale Abgleich mit den Git-Blob-IDs der drei Teilbäume bestätigte 5.444 IDL-Dateien. Die Probe prüft je Teilbaum die SHA-256-Summe der sortierten Prüfliste aller IDL-Dateien und der jeweiligen Make-Datei. Sie liest daraus die ausgewählten Namen ohne den Emscripten-Debugblock. Wie in [UnoApiTarget.mk](https://github.com/LibreOffice/core/blob/d1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1/solenv/gbuild/UnoApiTarget.mk#L29-L36) verwendet jeder Folgeschritt die neu erzeugten Abhängigkeiten.

| Eingaben | IDL-Dateien | Ausgewählte Namen | Ausgabe unter `program/` | Bytes |
|---|---:|---:|---|---:|
| udkapi | 418 | 416 | `types.rdb` | 57.713 |
| offapi | 3.965 | 3.951 | `types/offapi.rdb` | 689.605 |
| oovbaapi | 1.061 | 1.061 | `types/oovbaapi.rdb` | 355.439 |

Lokal unterscheiden sich sechs von 1.102.757 Bytes. In jeder Datei betreffen sie die nullbasierten Positionen 44 und 48 im [Erzeugervermerk](https://github.com/LibreOffice/core/blob/d1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1/unoidl/source/unoidl-write.cxx#L902-L910). Das Paket nennt 24.8.8.0, das Vergleichswerkzeug 26.8.0.0. Der [GitHub-Test mit dem Ubuntu-SDK](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/53154505522) bestand ebenfalls. Die Probe akzeptiert neben bytegleichen Ergebnissen nur den vollständigen Vermerk 26.8.0.0 oder 24.2.7.2 (Positionen 46, 48 und 50) bei sonst identischen Bytes. Sie ändert keine Register. Der bytegleiche Neubau mit der ursprünglichen Werkzeugversion bleibt offen.

Die [Negativtests](../qa/test_registry_inputs.py) laufen im Dienstregister-Workflow. Sie prüfen veränderte Versionsfelder, Nutzdaten, Dateilängen und vertauschte Dienste. Die Anwendung selbst benötigt kein installiertes SDK.

### XCD-Sprachkonfiguration

Die [XCD-Probe](../qa/xcd-registers.py) verwendet [15 geprüfte Eingaben](../qa/xcd-inputs.sha256) des angegebenen Core-Commits. Die Aufteilung und Reihenfolge stammen aus [CustomTarget_registry.mk](https://github.com/LibreOffice/core/blob/d1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1/postprocess/CustomTarget_registry.mk). Die Probe setzt die Parameter in Python und wendet die drei originalen XSLT-Transformationen für Schema, Modulauswahl und Zusammenstellung an. Die Register werden erst nach dem Erzeugen mit `soffice.data` verglichen. Nach derselben Vorbereitung wie beim Dienstregistervergleich `python3 qa/xcd-registers.py` ausführen. Für lokale Quellen wird auch hier `--core /pfad/zum/core` unterstützt.

| Datei | Eingaben | Bytes |
|---|---|---:|
| Langpack-en-US.xcd | Gebietsschema en-US in der Langpack-Vorlage | 481 |
| ctlseqcheck.xcd | Leeres Register entsprechend der Zielliste ohne Eingabedateien oder Abhängigkeiten | 180 |
| ctl.xcd | Modul ctl aus Common | 474 |
| cjk.xcd | Modul cjk aus Common und Writer | 1.136 |
| lingucomponent.xcd | Silbentrennung, Rechtschreib- und Grammatikprüfung sowie Thesaurus | 2.112 |

Alle fünf Dateien stimmen bytegenau überein. Das belegt die Konfiguration. Die Verfügbarkeit konkreter Wörterbücher und die Funktion der Sprachdienste sind gesondert zu prüfen.

### Vollständiger XCD-Vergleich

Nach der Paketinstallation mit lxml und dem oben genannten Core-Stand im Repository-Stamm ausführen.

```sh
python3 qa/test_office_xcd.py /pfad/zum/core
python3 qa/xcd-registers.py --full --core /pfad/zum/core
```

Der [GitHub-Lauf für 5e1a68d](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/53154157539) bestätigte den lokalen Vergleich aller 17 Dateien mit insgesamt 2.835.586 Bytes. Zu den fünf Sprachdateien kommen die Register für Base, Calc, Draw, Impress, Math und Writer, die Grafik-, PDF- und XSLT-Filter, das Hauptregister und die beiden en-US-Ressourcen in `res/`.

Die [zusätzliche Probe](../qa/office_xcd.py) prüft 668 Eingaben anhand einer gemeinsamen SHA-256-Prüfsumme der Dateiliste mit Einzelprüfsummen. Sie verarbeitet die geprüften Dateien in einem temporären Verzeichnis. Der PDF-Import benötigt dabei die lokale `component-update.dtd`. Die [Negativtests](../qa/test_office_xcd.py) decken ein verändertes Zusammenführungsprogramm, eine veränderte DTD und eine zusätzliche XCU-Datei ab.

Für `main.xcd` übernimmt die Probe die im Paket beobachteten Produktangaben `LibreOfficeDev 24.8.8.0.0+`, Anbieter `ubuntu`, Startadresse `https://www.libreoffice.org/` und den wörtlichen Wert `undefined` für die Datenschutzadresse. Der Vergleich belegt die reproduzierten Register. Welche Optionen der ursprüngliche Build tatsächlich verwendete und wie das WASM-Modul erzeugt wurde, bleibt offen.

### Schriftkonfiguration und Sprachdaten

Nach dem Inventarlauf vergleicht `python3 qa/config-resources.py` aus dem Repository-Stamm die eingebetteten Dateien mit den Quellarchiven [Fontconfig 2.15.0](https://deb.debian.org/debian/pool/main/f/fontconfig/fontconfig_2.15.0.orig.tar.xz) und [liblangtag 0.6.7](https://deb.debian.org/debian/pool/main/libl/liblangtag/liblangtag_0.6.7.orig.tar.bz2). Beide SHA-256-Werte entsprechen der geprüften Core-Datei `download.lst`. Die [Probe](../qa/config-resources.py) liest die Archive im Speicher. Sie vergleicht die 55 Dateien im Bericht mit `archiveMember` sowie die zwei mit `derivedFrom` markierten Dateien. In `fonts.conf.in` setzt sie vier Pfadeinstellungen ein. Für `fc_local.conf` verbindet sie die Fragmente aus `extras/source/truetype/symbol` und `external/more_fonts` mit einer XML-Hülle. Das reproduziert die konkreten Daten ohne Annahme eines bestimmten Compileraufrufs.

Der Core-Katalog nennt für Fontconfig nur Keith Packard mit dem Jahr 2002. Writer liefert zusätzlich die vollständige Datei COPYING von Fontconfig sowie README und COPYING von liblangtag aus. Letztere beschreiben die Lizenzwahl der Bibliothek. Aus den Datenübereinstimmungen lässt sich die Version des gelinkten Bibliothekscodes nicht ableiten.

Die elf Dateien in `common/bcp47` und die zwei in `common/supplemental` stimmen mit [CLDR 41](https://github.com/unicode-org/cldr/tree/1e28c0fbb43b719b43127432f0a86323578789a4/common) überein. Das lokale Inventar prüft die Pfade und SHA-256-Werte. Die Online-Probe vergleicht die Git-Objekte der Dateien und des [Unicode-Lizenztexts](https://github.com/unicode-org/cldr/blob/1e28c0fbb43b719b43127432f0a86323578789a4/unicode-license.txt) mit diesem Commit. Writer enthält den Originaltext im Lizenzhinweis und im Quellarchiv. Für das getrennte IANA-Sprachregister steht die Prüfung der Nutzungsbedingungen aus.

Die interne Datei `/instdir/program/versionrc` in `soffice.data` nennt die Build-ID [d1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1](https://github.com/LibreOffice/core/commit/d1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1). Der Commit existiert im offiziellen Core-Repository. Das ist ein belastbarerer Hinweis als die Standardwerte des Buildskripts. Die Build-ID allein belegt weder die exakte Herkunft der ausführbaren WASM-Datei noch alle nachträglichen Patches.

Der Build enthält [NOTICE und den vollständigen Lizenzkatalog dieses Commits](https://github.com/LibreOffice/core/tree/d1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1/readlicense_oo/license) bytegleich als Textdateien. Der Katalog enthält auch bedingt eingesetzte Komponenten. Seine Aufnahme ersetzt die Zuordnung zu den tatsächlich verwendeten Dateien nicht. Der MPL-Text wurde zusätzlich mit COPYING.MPL desselben Commits verglichen und stimmt bis auf Leerraum überein.

Die zusätzliche CI-Prüfung mit FontTools 4.61.1 protokolliert in `results/engine-inventory.json` für alle 137 eingebetteten Schriftdateien Pfad, SHA-256, Familie, Copyright, Lizenztext und Lizenz-URL, soweit vorhanden. 25 Dateien haben keinen Eintrag für Name-ID 13, davon 24 auch keinen für Name-ID 14. Betroffen sind Alef, David CLM, DejaVu Math TeX Gyre, Frank Ruehl CLM, Frank Ruhl Hofshi, Miriam CLM, Miriam Mono CLM, Nachlieli CLM und OpenSymbol. Der Katalog enthält Hinweise zu Alef, Culmus, DejaVu und Libre Hebrew. Die konkreten Versionen und Bedingungen je Datei bleiben zu prüfen. Fehlende Metadaten allein erlauben keine Aussage über das Nutzungsrecht.

Der lokale Build enthielt vor der Erweiterung der Schriftnachweise 421 Dateien mit 64 Hinweispfaden. Von 88 Paketinstallationen benötigen weiterhin zwölf Paketversionen eine gesonderte Zuordnung außerhalb des Paketstamms.

## Abgleich der eingebetteten Schriftdateien

Die Prüfsummen von 20 der 22 Archive stimmen mit [download.lst im festgestellten Core-Stand](https://github.com/LibreOffice/core/blob/d1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1/download.lst) überein. Der LibreOffice-Server antwortete mit HTTP 403. Die [Quellenliste](../libreoffice-lab/font-sources.json) nennt die verwendeten Downloads samt Archivnamen, enthaltenen Pfaden und SHA-256. Die Originalhinweise liegen unter [licenses](../libreoffice-lab/licenses/) und im Writer-Build.

| Archiv | Bytegleiche Schriftdateien | Befund |
|---|---:|---|
| Culmus 0.133 | 18 | David CLM, Frank Ruehl CLM, Miriam CLM, Miriam Mono CLM und Nachlieli CLM. Der LibreOffice-Katalog nennt für David 2002–2010. Das Paket nennt wie die Schrift 2002–2018. LICENSE, LICENSE-BITSTREAM und GNU-GPL liegen unverändert bei. |
| DejaVu 2.37 | 22 | Einschließlich DejaVu Math TeX Gyre. Der Originaltext LICENSE liegt unverändert bei. |
| Caladea 20130214 | 4 | Das Archiv enthält ausschließlich Schriftdateien. Die eingebetteten Lizenzangaben und der LibreOffice-Katalog nennen Apache 2.0. |
| Carlito 20130920 | 4 | LICENSE mit dem reservierten Namen Carlito und SIL Open Font License 1.1. |
| Noto, 14 Archive | 32 | Sans, Serif und die geprüften Schriften für Arabisch, Armenisch, Georgisch, Hebräisch, Laotisch und Lisu. OFL.txt je Archiv bytegleich übernommen. |
| Amiri 1.001 | 5 | Vier Schriftschnitte und Amiri Quran. OFL.txt liegt unverändert bei. |
| Reem Kufi 1.7 | 2 | Der archivierte OFL-Text nennt „Josefin Sans“ als reservierten Namen. Zuordnung vor Freigabe prüfen. |
| Gentium Basic 1.102 | 8 | Gentium Basic und Gentium Book Basic aus dem Debian-Quellarchiv. |
| Scheherazade 2.100 | 2 | Beide TTF-Dateien aus dem Debian-Quellarchiv, einschließlich des dazugehörigen unveränderten OFL-Texts. |

Diese erste Gruppe umfasst 97 der 137 eingebetteten Dateien. Für Gentium und Scheherazade war der Abruf der SIL-Archive mit HTTP 403 gesperrt. Die verwendeten Debian-Archive sind anders gepackt als die in download.lst genannten ZIP-Dateien. Die Übereinstimmung gilt für die einzelnen Schriftdateien. Die Archive Noto Sans Arabic und Noto Sans Lisu nennen den Lizenzpfad `../OFL.txt`. Die Prüfung liest diese Einträge direkt als Bytes aus der ZIP-Datei, ohne sie ins Dateisystem zu entpacken.

### Weitere 38 Archivtreffer und zwei OpenSymbol-Kopien

Die [separate GitHub-Prüfung](https://github.com/ITReturnGmbH/AlpineOffice-Web/actions/runs/52823124245) verglich fünf Archive von dev-www.libreoffice.org mit den SHA-256-Werten aus download.lst des festgestellten Core-Commits. Alle fünf Schritte bestanden. Jeder Schritt erfordert für jede erwartete Datei einen bytegleichen Archivinhalt. Das [ergänzende Verzeichnis](../libreoffice-lab/core-fonts.json) dokumentiert die Namen im Build und ihre Prüfsummen. Es enthält keine vermuteten Pfade im Quellarchiv. Der Download des JSON-Artefakts aus der Cloud-Umgebung wurde mit HTTP 403 abgelehnt.

| Archiv | Treffer | Schriftfamilien |
|---|---:|---|
| alef-1.001.tar.gz | 2 | Alef |
| libre-hebrew-1.0.tar.gz | 10 | David Libre, Frank Ruhl Hofshi, Miriam Libre, Rubik |
| liberation-fonts-ttf-2.1.5.tar.gz | 12 | Liberation Mono, Sans und Serif |
| liberation-narrow-fonts-ttf-1.07.6.tar.gz | 4 | Liberation Sans Narrow |
| LinLibertineG 20120116 | 10 | Linux Biolinum G und Libertine G |

Die beiden identischen OpenSymbol-Dateien stimmen mit dem Eintrag `OPENSYMBOL_SHA256SUM` aus download.lst überein. Das [Quellverzeichnis](https://github.com/LibreOffice/core/tree/d1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1/extras/source/truetype/symbol) enthält Version 102.12 und die FontForge-Anleitung. Ein reproduzierbarer Neubau ist offen.

Damit sind alle 137 eingebetteten Dateien einschließlich der 25 ohne eigenen Lizenztext in Name-ID 13 zugeordnet. **Keine Lizenzfreigabe.** Die Hinweistexte der fünf zusätzlichen Archive, die konkreten Weitergabebedingungen und die Bereitstellung der erforderlichen Quellen einschließlich Culmus bleiben zu prüfen.

### Direkt zugängliche Angaben der Schriftdateien

Das Labor verlinkt [Embedded-fonts.txt](../libreoffice-lab/licenses/Embedded-fonts.txt) im Fußbereich. Die Datei enthält für alle 137 eingebetteten Dateien den Pfad, SHA-256-Wert, die Herkunft und die aus der Namenstabelle gelesenen Hinweise. Gleiche Angaben einer Quelle sind zusammengefasst. Für alle 137 Dateien wurde ein Copyright-Eintrag gefunden. Bei 25 Dateien fehlt die Lizenzangabe in Name-ID 13, bei 24 die URL in Name-ID 14. Der Index markiert diese Fälle. Das unveränderte LibreOffice-Lizenzverzeichnis bleibt daneben erreichbar.

`python3 suite-030/engine_inventory.py` liest die Schriften aus der festgelegten Engine und vergleicht den ausgelieferten Index bytegenau mit den erwarteten Angaben. Für eine geprüfte Aktualisierung erzeugt `--write-notices` zunächst die Quelldatei neu. Anschließend beide Web-Builds erneuern und ohne Schalter prüfen. Der Browser-Test ruft den verlinkten Index auf und zählt sämtliche Dateiprüfsummen vor dem Laden der Engine. Die Prüfung deckt keine zusätzlichen Texte aus nicht eingebetteten Archivbestandteilen und keine Pflicht zur Quellcodebereitstellung ab.

### Wiederholung

`python3 suite-030/font-audit/check.py ALEF` lädt nach `npm ci --prefix libreoffice-lab --ignore-scripts` die festgelegte Liste und das Archiv. Die weiteren Schlüssel sind `LIBRE_HEBREW`, `LIBERATION`, `LIBERATION_NARROW` und `LINLIBERTINEG`. Für die lokale Variante ein Verzeichnis mit download.lst und dem unveränderten Archiv als zweites Argument angeben. Der Vergleich schreibt je Schlüssel eine JSON-Datei ins aktuelle Arbeitsverzeichnis. Die GitHub-Prüfung bewahrt die Berichte 14 Tage auf.

Für den unabhängigen Vergleich alle Downloads unter den Dateinamen aus dem Feld `archive` im selben Verzeichnis ablegen. Nach dem Build und `python3 suite-030/engine_inventory.py` vergleicht `python3 suite-030/font_check.py VERZEICHNIS` die Archivdateien, 97 Schriften und 23 Hinweistexte. Die CI prüft die gespeicherten Prüfsummen ohne erneuten Download. Der lokale Entwicklungsbuild enthält nach dieser Ergänzung 451 Dateien und 86 Hinweispfade.


## Sprachdateien für die Texterkennung

Die fünf Pakete `@tesseract.js-data` in Version 1.0.0 nennen MIT in ihren npm-Metadaten. Für die verwendeten Sprachdaten nennen sowohl [naptha/tessdata](https://github.com/naptha/tessdata/tree/806cd9adc8c6e8abc11c782db1818c990576bebc) als auch [tessdata_best](https://github.com/tesseract-ocr/tessdata_best/tree/e9f15884bc503cf905c8a1dbbc9cb14458152628) Apache 2.0. Die Web-App enthält beide unveränderten Lizenztexte und den [Nachweis der Umwandlung](ocr/OCR-NOTICE.json) mit SHA-256 für jede Verarbeitungsstufe. In beiden geprüften Repository-Wurzelverzeichnissen war keine eigene NOTICE-Datei verzeichnet. Weitere Komponenten der OCR-Engine sind separat zu prüfen.

Für Deutsch, Englisch, Polnisch, Rumänisch und Ukrainisch stimmen die Gzip-Dateien des Builds bytegenau mit dem jeweiligen npm-Paket und dem Verzeichnis `4.0.0_best_int` des Distributors überein. Die Umwandlung der fünf unkomprimierten Ausgangsdateien aus tessdata_best mit `combine_tessdata -c` in Version 5.5.0 reproduzierte alle entpackten Sprachmodelle bytegenau. Die lokale Prüfung lehnte in einem Testverzeichnis eine gekürzte Datei und ein zusätzliches Modell ab.

Für die Wiederholung im gebauten Entwicklungszweig die fünf Originaldateien `deu.traineddata`, `eng.traineddata`, `pol.traineddata`, `ron.traineddata` und `ukr.traineddata` aus dem verlinkten Commit in einem Verzeichnis bereitstellen. `python3 suite-030/ocr_check.py VERZEICHNIS` arbeitet mit temporären Kopien und vergleicht auch die mitgelieferten Hinweise. Der reguläre Build prüft ohne zusätzliche Downloads Modellbestand, npm-Kopien, Prüfsummen und Lizenztexte. Das lokale Inventar zählt anschließend 454 Dateien und 89 Hinweispfade.

## PPTX-Export und Office-Bibliotheken

Das vorgefertigte Browserpaket aus PptxGenJS 3.12.0 enthielt JSZip 3.5.0, obwohl die Sperrdatei für die npm-Abhängigkeit 3.10.2 auswies. Ein Audit der Sperrdatei allein erfasst diese eingebettete Kopie nicht. Der Build kombiniert nun die separate PptxGenJS-Datei mit der gesperrten JSZip-Version 3.10.2 in einem privaten Gültigkeitsbereich. Dadurch sinkt die Größe von 477 529 auf 384 356 Byte. Die MIT-Lizenztexte für beide Bibliotheken und der Apache-2.0-Text für SheetJS sind im Offline-Cache.

Nach dem Build vergleicht `python3 qa/office-bundles.py` aus dem Repository-Stamm beide MIT-Texte mit den npm-Paketen. Der Vergleich der separaten JSZip- und SheetJS-Module einschließlich Lizenzdateien reicht bis zum archivierten Webpaket 0.1.17. Eine unabhängige Reproduktion dieser beiden Module aus den ursprünglichen Quellen steht aus.

## PDF.js und WebKit

Der Build ergänzt in `assets/pdfjs/pdf.min.mjs` einen gekennzeichneten lokalen Leseweg aus [pdf-stream.mjs](pdf-stream.mjs). Der ursprüngliche Apache-2.0-Hinweis und die Lizenzdatei bleiben erhalten. Bei einem Wechsel der PDF.js-Quelldatei stoppt der Build, bis der Bedarf erneut geprüft wurde. Die Änderung betrifft die Textübernahme im Hauptmodul. Das Worker-Modul bleibt unverändert.
