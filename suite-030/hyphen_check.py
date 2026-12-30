"""Verify the bundled browser adaptation using a local npm archive. No extraction."""
from base64 import b64encode
from hashlib import sha256, sha512
from pathlib import Path
import sys
import tarfile

assets = Path(__file__).parent / 'dist/assets'
archive = Path(sys.argv[1])
integrity = 'kvL8xYl5QMTh+LwohVN72ciOxC0OEV79IPdJSTwEXok9y9QHebXGdFgrED4sWfiax/ODx++CAMk3hMy4XPJPOw=='
if b64encode(sha512(archive.read_bytes()).digest()).decode() != integrity:
    raise ValueError('Expected the published hyphen 1.14.1 npm tarball')
with tarfile.open(archive, 'r:gz') as package:
    notice = package.extractfile('package/LICENSE').read()
    if not (assets/'hyphenation-license.txt').read_bytes().startswith(notice):
        raise ValueError('Missing or changed ISC notice')
    parts = []
    for path in ('hyphen.js', 'patterns/de-1996.js', 'patterns/en-us.js'):
        data = package.extractfile('package/'+path).read()
        parts.append(data.replace(b'})(this,', b'})(globalThis,', 1))

parts.append(b"""export const hyphenateDe=globalThis.createHyphenator(globalThis.hyphenationPatternsDe1996);
export const hyphenateEn=globalThis.createHyphenator(globalThis.hyphenationPatternsEnUs);
""")
if b'\n'.join(parts) != (assets/'hyphenation-0164.js').read_bytes():
    raise ValueError('Browser module differs from reviewed adaptation')
print('PASS Hyphen 1.14.1 ISC notice and exact JS reconstruction with German and US English patterns')

# Compare the headers with the original TeX files from the npm gitHead.
combined = (assets/'hyphenation-license.txt').read_bytes()
for tag, lines, digest in [
    ('de-1996',42,'374ad1ce3263f8a2791ec070ef9b516c532dae64456f3fb656e617e8ae53a9d3'),
    ('en-us',16,'f4ffcd96c5cbc886bdad23f95dcae8edc3cd3620eae62f7946eceda97c4e68f8')
]:
    data = (Path(sys.argv[2])/('hyph-'+tag+'.tex')).read_bytes()
    if sha256(data).hexdigest()!=digest or combined.count(b''.join(data.splitlines(keepends=True)[:lines]))!=1:
        raise ValueError('Source or pattern notice mismatch for '+tag)
    print('PASS original pattern notice',tag)
