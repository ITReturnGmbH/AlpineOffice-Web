"""Verify AlpineOffice's PDF.js distribution against the pinned npm tarball."""
from base64 import b64encode
from hashlib import sha512
from pathlib import Path
import sys
import tarfile

suite = Path(__file__).resolve().parents[1] / 'suite-030'
output = suite / 'dist/assets/pdfjs'
package = Path(sys.argv[1])
integrity = 'tlUj+2IDa7G1SbvBNN74UHRLJybZDWYom+k6p5KIZl7huBvsA4APi6mKL+zCxd3tLjN5hOOEE9Tv7VdzO88pfg=='
assert b64encode(sha512(package.read_bytes()).digest()).decode() == integrity, 'unexpected npm tarball'
files = {
    'LICENSE.txt': 'LICENSE',
    'pdf.min.mjs': 'legacy/build/pdf.min.mjs',
    'pdf.worker.min.mjs': 'legacy/build/pdf.worker.min.mjs',
}
with tarfile.open(package, 'r:gz') as archive:
    for member in archive:
        if not member.isfile():
            continue
        name = member.name.removeprefix('package/')
        assert not Path(name).name.upper().startswith('NOTICE'), name
        if name.startswith(('cmaps/', 'iccs/', 'standard_fonts/', 'wasm/')):
            files[name] = name
    actual = {f.relative_to(output).as_posix() for f in output.rglob('*') if f.is_file()}
    assert actual == files.keys(), actual.symmetric_difference(files)
    worker = (suite / 'dist/sw.js').read_text()
    licenses = 0
    for target, source in files.items():
        data = (output / target).read_bytes()
        original = archive.extractfile('package/' + source).read()
        if target == 'pdf.min.mjs':
            # Undo only the declared changes. Compare all remaining bytes.
            suffix = b'\n' + (suite / 'pdf-stream.mjs').read_bytes()
            assert data.endswith(suffix)
            data = data[:-len(suffix)]
            loop = b'for await(const t of alpineTextChunks(e))'
            assert data.count(loop) == 1
            data = data.replace(loop, b'for await(const t of e)')
        assert data == original, target
        if Path(target).name.startswith('LICENSE'):
            licenses += 1
            assert '"assets/pdfjs/' + target + '"' in worker, target
print('PASS PDF.js 5.6.205 npm integrity,', len(files), 'files,', licenses, 'cached licenses, one declared modification')
