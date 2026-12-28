# AlpineOffice 0.3.0-alpha.1 – LibreOffice lab
This is an isolated technology test, not a released replacement for AlpineWriter 0.2.12. It uses LibreOfficeKit through the MPL-2.0 @matbee/libreoffice-converter 2.7.2 browser worker. No server receives document bytes; the development server only serves application assets. Do not use confidential files until the dependency and macro/external-link behavior have been reviewed.

## Test locally
From this directory: `npm install`, `npm run build`, `npm run serve`. Open the URL printed by the server, start the engine, then load a DOCX/ODT. The first download is large (upstream estimates around 240 MB) and the engine requires cross-origin isolation. Our own experimental Writer-styled shell provides native-rendered pages, exact search/replace in a verified copy using the explicitly limited AlpineOffice XML adapter, restore, and export. It does NOT yet have a live cursor on the page, the complete Writer ribbon, autosave, full format fidelity guarantees, or offline integration. A failed replacement retains the last valid bytes.

## CI and release gate
Only the experimental branch runs the lab workflow. It never deploys to Pages or builds a Windows installer. Regular main remains untouched. CI must verify real WASM loading, native page rendering, DOCX/ODT/PDF output and inspection of actual document content; no mock engine is accepted. A test failure is a blocker, not a success. Licensed dependencies and corresponding source of the actual WASM build (including patches, fonts and other bundled libraries) need a full audit before distribution.

## Architecture / next steps
1. Establish that actual LibreOfficeKit operations work on test fixtures and measure startup time/memory.
2. Build a persistent tile/cursor/selection/input bridge against LibreOfficeKit; map existing AlpineWriter commands and preserve data on save/crash. The current native edit API did not reliably persist edits in independent tests. The interim adapter edits plain text nodes only, rejects matches across mixed-format runs and complex fields, and retains every unrelated package member. Cross-format validation allows at most one terminal newline difference because LibreOffice can add a final empty paragraph after a table. This is not a native editing bridge or a general fidelity guarantee.
3. Validate layout and structured content across diverse documents, iPad/iPhone browsers and physical printing.
4. Choose a deployment host capable of COOP/COEP and large artifacts; stock GitHub Pages serves static files but cannot set arbitrary per-response headers. Test a configurable static hosting or service-worker isolation approach, quota management and offline cache before deployment.
5. Integrate Calc/Slides/Draw only after the Writer gate. Keep AlpinePDF and AlpineNotes intact.

Sources:
- https://github.com/LibreOffice/core/blob/master/static/README.wasm.md
- https://www.libreoffice.org/licenses/
- https://github.com/matbeedotcom/libreoffice-document-converter (MPL-2.0, pinned npm build 2.7.2)
