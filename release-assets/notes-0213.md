# AlpineOffice Web 0.2.13 – Stable browser maintenance release

Release date: 2026-12-30. Published as a web application through the company's GitHub Pages after CI succeeds. No Windows installer.

## Included
- Rebuilds the stable 0.2.12 six-module Web App with the 0.2.13 version marker, updated release notes and fresh service-worker cache namespace.
- Preserves Writer, Calc, Slides, PDF, Notes and Draw and their established editing and import/export paths.
- Retains offline/PWA functionality and local document storage; update checks are re-tested against a synthetic future 0.2.14.
- Existing PDF/A and file handler validation still runs before publication.

## Explicitly not included
- Experimental LibreOfficeKit WASM Writer editor (cursor, mixed selection and roundtrip not release-ready).
- Experimental new Calc and Slides browser labs; no advertised XLSX/PPTX improvements.
- Windows installer and desktop-specific distribution.

## Release gate
The Pages workflow first rebuilds and runs the previous 0.2.12 suite and PDF/A tests, then applies this controlled 0.2.13 patch. Independent release checks and a native Chromium browser regression must succeed before the deployment job executes. On a failure, production remains at the previously deployed version.
