"""Trace the Office libraries in a built development tree to local inputs."""
from base64 import b64decode
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

repo = Path(__file__).resolve().parents[1]
dist = repo / 'suite-030/dist'
modules = repo / 'suite-030/pdf-deps/node_modules'
parts = [(repo / f'office-v0117-{i}.txt').read_bytes() for i in range(3)]
archive = b64decode(b''.join(b''.join(parts).split()), validate=True)

# Compare specific entries only. Never unpack the baseline over the build.
with ZipFile(BytesIO(archive)) as baseline:
    for name, marker in [
        ('assets/jszip.min-Brn995oq.js', b'.version=`3.10.2`'),
        ('assets/xlsx-CxqyHnLP.js', b'.version=`0.20.3`'),
        ('licenses/jszip-LICENSE.markdown', b'Stuart Knightley'),
        ('licenses/xlsx-LICENSE', b'SheetJS LLC'),
    ]:
        data = (dist / name).read_bytes()
        assert marker in data and data == baseline.read('dist/' + name), name
        print('PASS archive match', sha256(data).hexdigest(), name)

for source, target in [('jszip/LICENSE.markdown', 'licenses/jszip-LICENSE.markdown'),
                       ('pptxgenjs/LICENSE', 'assets/pdf-tools/pptxgenjs-license.txt')]:
    assert (modules / source).read_bytes() == (dist / target).read_bytes(), target
    print('PASS package license', target)

old = (modules / 'pptxgenjs/dist/pptxgen.bundle.js').read_bytes()
new = (dist / 'assets/pdf-tools/pptxgen.bundle.js').read_bytes()
assert b'.version="3.5.0"' in old
assert b'.version="3.5.0"' not in new and b'.version="3.10.2"' in new
assert b'globalThis.PptxGenJS=' in new
print('PASS PPTX browser package', sha256(new).hexdigest(), len(new), 'bytes')
