"""Optional upstream comparison. Downloads only public text from pinned commits."""
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]
lab = root / 'libreoffice-lab'
writer = root / 'suite-030/dist/writer'
manifest = json.loads((lab / 'engine-sources.json').read_bytes())
product = (writer / 'ENGINE-NOTICE.txt').read_bytes()
sources = [
    ('libjpeg-turbo/libjpeg-turbo', '8ecba3647edb6dd940463fedf38ca33a8e2a73d1', ['LICENSE.md', 'README.ijg']),
    ('pnggroup/libpng', '872555f4ba910252783af1507f9e7fe1653be252', ['LICENSE']),
    ('unicode-org/cldr', '1e28c0fbb43b719b43127432f0a86323578789a4', ['unicode-license.txt']),
    ('unicode-org/icu', '2d029329c82c7792b985024b2bdab5fc7278fbc8', ['LICENSE']),
    ('emscripten-core/emscripten', '1092ec30a3fb1d46b1782ff1b4db5094d3d06ae5',
     ['LICENSE', 'AUTHORS', 'system/lib/libc/musl/COPYRIGHT']),
    ('LibreOffice/core', 'd1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1', ['download.lst']),
]
with ZipFile(writer / 'converter-sources.zip') as archive:
    for repo, revision, paths in sources:
        for path in paths:
            url = f'https://raw.githubusercontent.com/{repo}/{revision}/{path}'
            with urlopen(url, timeout=30) as response:
                raw = response.read(100001)
            if not raw or len(raw) > 100000:
                raise ValueError('Unexpected size for ' + url)
            digest = hashlib.sha256(raw).hexdigest()
            if path == 'download.lst':
                name = path
                if revision != manifest['coreBuildId'] or digest != manifest['coreDownloadsSha256']:
                    raise ValueError('Review Core revision and dependency list')
            else:
                name = repo.split('/')[1] + '-' + Path(path).name.removesuffix('.txt') + '.txt'
                blob = hashlib.sha1(f'blob {len(raw)}\0'.encode() + raw).hexdigest()
                link = f'https://github.com/{repo}/blob/{revision}/{path}'
                if manifest['runtimeNotices'][name] != dict(source=link, gitBlob=blob, sha256=digest):
                    raise ValueError('Source mismatch for ' + name)
                if raw not in product or link.encode() not in product:
                    raise ValueError('Incomplete product notice for ' + name)
            entry = 'licenses/runtime/' + name
            if (lab / entry).read_bytes() != raw or archive.read(entry) != raw:
                raise ValueError('Unexpected contents for ' + entry)
            print('PASS', name, digest)
