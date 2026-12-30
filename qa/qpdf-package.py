"""Verify AlpineOffice's qpdf distribution against the pinned npm tarball."""
from base64 import b64encode
from hashlib import sha512
from pathlib import Path
import sys
import tarfile

dist = Path(__file__).resolve().parents[1] / 'suite-030/dist'
tools = dist / 'assets/pdf-tools'
package = Path(sys.argv[1])
integrity = 'f3dJdk7+Tc2Q8hp9NJIAh/jyyYZYfsrP7sKD2Kw4ZY9oH17kEbk+HXDdW1hMcTks/euT8Xk/8HqBQ5BSyqBZNw=='
assert b64encode(sha512(package.read_bytes()).digest()).decode() == integrity, 'unexpected npm tarball'
files = {
    'arshad-shah-qpdf-wasm-license.txt': 'LICENSE',
    'THIRD_PARTY_LICENSES': 'THIRD_PARTY_LICENSES',
    'qpdf/index.js': 'dist/index.js',
    'qpdf/qpdf.js': 'dist/qpdf.js',
    'qpdf/qpdf.wasm': 'dist/qpdf.wasm',
}
worker = (dist / 'sw.js').read_text()
with tarfile.open(package, 'r:gz') as archive:
    for target, source in files.items():
        data = (tools / target).read_bytes()
        assert data == archive.extractfile('package/' + source).read(), target
        assert '"assets/pdf-tools/' + target + '"' in worker, target
notices = (tools / 'THIRD_PARTY_LICENSES').read_text()
for item in ['Independent JPEG Group', 'qpdf 12.2.0', 'zlib 1.3.1', 'libjpeg-turbo 3.1.0', 'Emscripten runtime']:
    assert item in notices, item
print('PASS qpdf-wasm 0.1.0 npm integrity, browser module, runtime, WASM and both notices')
