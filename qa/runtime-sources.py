"""Optional upstream comparison. Read public source texts and checksum-pinned archives without executing them."""
import hashlib
import io
import re
import tarfile
import json
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]
lab = root / 'libreoffice-lab'
writer = root / 'suite-030/dist/writer'
manifest = json.loads((lab / 'engine-sources.json').read_bytes())
product = (writer / 'ENGINE-NOTICE.txt').read_bytes()
archives = [
    ('EXPAT', 'https://github.com/libexpat/libexpat/releases/download/R_2_7_1/', 'COPYING'),
    ('HARFBUZZ', 'https://github.com/harfbuzz/harfbuzz/releases/download/8.5.0/', 'COPYING'),
    ('ZLIB', 'https://github.com/madler/zlib/releases/download/v1.3.1/', 'LICENSE'),
    ('OPENSSL', 'https://github.com/openssl/openssl/releases/download/openssl-3.0.16/', 'LICENSE.txt'),
]
sources = [
    ('freetype/freetype', '42608f77f20749dd6ddc9e0536788eaad70ea4b5',
     ['LICENSE.TXT', 'docs/FTL.TXT', 'docs/GPLv2.TXT']),
    ('GNOME/libxml2', 'eb0a2f2b91566384f378d870ffcd69c0a24162cc', ['Copyright', 'dict.c', 'list.c']),
    ('libsdl-org/libtiff', '9dff73bebc5661f2dace6f16e14cf9e857172f4e', ['LICENSE.md']),
    ('NoMercy-CI-Mirrors/cairo', 'b43e7c6f3cf7855e16170a06d3a9c7234c60ca94',
     ['COPYING', 'COPYING-LGPL-2.1', 'COPYING-MPL-1.1']),
    ('libjpeg-turbo/libjpeg-turbo', '8ecba3647edb6dd940463fedf38ca33a8e2a73d1', ['LICENSE.md', 'README.ijg']),
    ('pnggroup/libpng', '872555f4ba910252783af1507f9e7fe1653be252', ['LICENSE']),
    ('unicode-org/cldr', '1e28c0fbb43b719b43127432f0a86323578789a4', ['unicode-license.txt']),
    ('unicode-org/icu', '2d029329c82c7792b985024b2bdab5fc7278fbc8', ['LICENSE']),
    ('emscripten-core/emscripten', '1092ec30a3fb1d46b1782ff1b4db5094d3d06ae5',
     ['LICENSE', 'AUTHORS', 'system/lib/libc/musl/COPYRIGHT']),
    ('LibreOffice/core', 'd1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1', ['download.lst']),
]


def git_blob(data):
    return hashlib.sha1(f'blob {len(data)}\0'.encode() + data).hexdigest()


def verify(archive, name, link, raw, **metadata):
    entry = 'licenses/runtime/' + name
    digest = hashlib.sha256(raw).hexdigest()
    if name == 'download.lst':
        if digest != manifest['coreDownloadsSha256']:
            raise ValueError('Review Core dependency list')
    else:
        expected = dict(source=link, gitBlob=git_blob(raw), sha256=digest, **metadata)
        if manifest['runtimeNotices'][name] != expected:
            raise ValueError('Source mismatch for ' + name)
        if raw not in product or link.encode() not in product:
            raise ValueError('Incomplete product notice for ' + name)
    if (lab / entry).read_bytes() != raw or archive.read(entry) != raw:
        raise ValueError('Unexpected contents for ' + entry)
    print('PASS', name, digest)


with ZipFile(writer / 'converter-sources.zip') as archive:
    for repo, revision, paths in sources:
        for path in paths:
            url = f'https://raw.githubusercontent.com/{repo}/{revision}/{path}'
            with urlopen(url, timeout=30) as response:
                raw = response.read(100001)
            if not raw or len(raw) > 100000:
                raise ValueError('Unexpected size for ' + url)
            link = f'https://github.com/{repo}/blob/{revision}/{path}'
            metadata = {}
            if path == 'download.lst':
                if revision != manifest['coreBuildId']:
                    raise ValueError('Review Core revision')
                name = path
            else:
                leaf = Path(path).name.removesuffix('.txt').removesuffix('.TXT')
                name = repo.split('/')[1] + '-' + leaf + '.txt'
                if path in ('dict.c', 'list.c'):
                    metadata['sourceBlob'] = git_blob(raw)
                    raw = raw[:raw.index(b' */\n')+4]
                    link += '#L1-L' + str(len(raw.splitlines()))
            verify(archive, name, link, raw, **metadata)

    listing = archive.read('licenses/runtime/download.lst').decode()
    inputs = dict(re.findall(r'^(\w+) := (\S+)$', listing, re.M))
    for key, base, filename in archives:
        tarball = inputs[key + '_TARBALL']
        url = base + tarball
        with urlopen(url, timeout=60) as response:
            data = response.read(30_000_001)
        if len(data) > 30_000_000 or hashlib.sha256(data).hexdigest() != inputs[key + '_SHA256SUM']:
            raise ValueError('Review source archive ' + tarball)
        member = tarball.split('.tar.')[0] + '/' + filename
        with tarfile.open(fileobj=io.BytesIO(data)) as package:
            entry = package.getmember(member)
            if not entry.isfile() or not 0 < entry.size <= 100000:
                raise ValueError('Unexpected notice member ' + member)
            raw = package.extractfile(entry).read()
        name = key.lower() + '-' + filename.removesuffix('.txt') + '.txt'
        verify(archive, name, url + '#' + member, raw)
