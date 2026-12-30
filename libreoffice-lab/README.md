# AlpineOffice 0.3.0-alpha – LibreOffice lab

Experimental technology branch, not a released replacement for AlpineWriter 0.2.12. Uses LibreOfficeKit through the MPL-2.0 @matbee/libreoffice-converter 2.7.2 browser worker. Document bytes remain in the browser in the tested workflow. No Windows installer, deployment or changes to main. Do not use confidential files until the dependency, macros, resources and external-link behavior have been audited.

## Test locally
From this directory: `npm ci`, `npm run build`, `npm run serve`. Open the URL printed by the server, start the engine, then load a DOCX/ODT or create a blank ODT. The first download is large (upstream estimate around 240 MB) and requires cross-origin isolation.

The experimental AlpineOffice shell uses actual native-rendered pages. A double-click on a uniquely identifiable word opens an inline editing control; the engine selects the word again at the saved page coordinates and applies the replacement natively. The native search tool selects a unique short literal by cursor movement (first 3,000 characters only); unsupported selections are rejected. The separate exact XML adapter remains explicitly identified and preserves unrelated package members. Native operations are not treated as successful until the resulting document bytes have been independently parsed and checked against the expected text and basic object counts. This is not a general layout-fidelity guarantee.

Supported experimental features include native new ODT, verified multi-paragraph insertion at document end (2–15 lines per operation), single-line paragraph append, exact literal replacement, direct word replacement, DOCX direct bold/italic/underline toggles (plain uniform runs), native page navigation, zoom, clipboard text, DOCX/ODT/PDF export, original restore, and bounded undo/redo. Local backup is opt-in and limited to one manual slot in IndexedDB; a separate opt-in automatic local recovery slot now saves successful document changes and can be restored or deleted. Both are subject to browser storage quotas and eviction; exported files remain essential. Native PNG/JPEG insertion is limited to the end of the document and does not implement graphic dragging/resizing. The automated image roundtrip currently verifies PNG; JPEG is accepted by the bridge but has not yet been independently verified. The full-page persistent keyboard cursor, mixed-format selection and layout features are not yet implemented. Warm offline use differs from offline cold start: the current hosting/cache strategy does not guarantee cold startup offline.

## CI / release gate
The experimental workflow on this branch builds the pinned WASM assets, runs real Chromium browser actions, generates synthetic documents and independently inspects actual DOCX/ODT/PDF content. The last full code regression (commit 44f64ab75a3f8d915bf7c1ef34c9e697916fdcb6, [run 52273308174](https://github.com/mariostelzhamer7-code/AlpineOffice-Web/actions/runs/52273308174)) completed successfully with 34 PASS checkpoints: 24 browser checks and 10 independent artifact checks, including native edits, actual DOCX run formatting, a 150-paragraph PDF, actual embedded PNG, invalid import retention, clipboard, mobile/tablet/desktop widths, dark palette, warm offline PDF and exact backup restoration. These are synthetic browser tests, not real device or production-wide tests. Failures are release blockers. No workflow deploys a release or builds an installer. A local extension to the upstream minified worker is defined in `build.mjs`, with a fail-closed accessor check; this is a temporary pinned integration technique, not a maintainable full LibreOfficeKit fork. The modified MPL-covered worker, full corresponding source, fonts/licenses and bundled dependencies need audit and compliant distribution before release.

## Remaining work
- Persistent native document/cursor/selection/tile editing bridge: continuous typing, ranges, formatting toolbar integration, tables, graphics, mixed runs, complex sections, comments, tracked changes, and full Writer command coverage.
- Test diverse fonts and documents, large/complex inputs, genuine Word/LibreOffice interoperability, real iPhone/iPad browsers and physical printing.
- Dedicated deployment hosting with COOP/COEP and large artifacts; safe offline startup/cache/quota controls and release security review.
- Preserve the existing AlpineOffice design and modules; integrate Calc/Slides/Draw after the Writer gate, keep AlpinePDF and AlpineNotes intact.

Sources:
- https://github.com/LibreOffice/core/blob/master/static/README.wasm.md
- https://www.libreoffice.org/licenses/
- https://github.com/matbeedotcom/libreoffice-document-converter (MPL-2.0, pinned npm build 2.7.2)
