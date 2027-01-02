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
    ('EXPAT', 'https://github.com/libexpat/libexpat/releases/download/R_2_7_1/expat-2.7.1.tar.xz',
     'expat-2.7.1', ['COPYING']),
    ('HARFBUZZ', 'https://github.com/harfbuzz/harfbuzz/releases/download/8.5.0/harfbuzz-8.5.0.tar.xz',
     'harfbuzz-8.5.0', ['COPYING']),
    ('ZLIB', 'https://github.com/madler/zlib/releases/download/v1.3.1/zlib-1.3.1.tar.xz',
     'zlib-1.3.1', ['LICENSE']),
    ('OPENSSL', 'https://github.com/openssl/openssl/releases/download/openssl-3.0.16/openssl-3.0.16.tar.gz',
     'openssl-3.0.16', ['LICENSE.txt']),
    ('PIXMAN', 'https://deb.debian.org/debian/pool/main/p/pixman/pixman_0.42.2.orig.tar.gz',
     'pixman-0.42.2', ['COPYING']),
    ('LIBWEBP', 'https://deb.debian.org/debian/pool/main/libw/libwebp/libwebp_1.5.0.orig.tar.gz',
     'libwebp-1.5.0', ['COPYING', 'PATENTS', 'AUTHORS']),
    ('LCMS2', 'https://github.com/mm2/Little-CMS/releases/download/lcms2.16/lcms2-2.16.tar.gz',
     'lcms2-2.16', ['LICENSE']),
    ('GRAPHITE', 'https://github.com/silnrsi/graphite/releases/download/1.3.14/graphite2-minimal-1.3.14.tgz',
     'graphite2-1.3.14', ['COPYING', 'LICENSE']),
    ('REVENGE', 'https://deb.debian.org/debian/pool/main/libr/librevenge/librevenge_0.0.5.orig.tar.bz2',
     'librevenge-0.0.5', ['AUTHORS', 'COPYING.LGPL', 'COPYING.MPL']),
    ('ODFGEN', 'https://deb.debian.org/debian/pool/main/libo/libodfgen/libodfgen_0.1.8.orig.tar.xz',
     'libodfgen-0.1.8', ['AUTHORS', 'COPYING.LGPL', 'COPYING.MPL']),
    ('MWAW', 'https://deb.debian.org/debian/pool/main/libm/libmwaw/libmwaw_0.3.22.orig.tar.xz',
     'libmwaw-0.3.22', ['COPYING.LGPL', 'COPYING.MPL']),
    ('WPS', 'https://deb.debian.org/debian/pool/main/libw/libwps/libwps_0.4.14.orig.tar.xz',
     'libwps-0.4.14', ['COPYING.LGPL', 'COPYING.MPL']),
    ('HUNSPELL', 'https://deb.debian.org/debian/pool/main/h/hunspell/hunspell_1.7.2+really1.7.2.orig.tar.gz',
     'hunspell-1.7.2', ['AUTHORS', 'license.hunspell', 'license.myspell', 'COPYING', 'COPYING.LESSER', 'COPYING.MPL']),
    ('MYTHES', 'https://deb.debian.org/debian/pool/main/m/mythes/mythes_1.2.5.orig.tar.xz',
     'mythes-1.2.5', ['AUTHORS', 'COPYING']),
    ('HYPHEN', 'https://deb.debian.org/debian/pool/main/h/hyphen/hyphen_2.8.8.orig.tar.gz',
     'hyphen-2.8.8', ['AUTHORS', 'COPYING', 'COPYING.LGPL', 'COPYING.MPL']),
    ('RAPTOR', 'https://deb.debian.org/debian/pool/main/r/raptor2/raptor2_2.0.15.orig.tar.gz',
     'raptor2-2.0.15', ['AUTHORS', 'NOTICE', 'LICENSE.txt', 'LICENSE-2.0.txt', 'COPYING', 'COPYING.LIB']),
    ('RASQAL', 'https://deb.debian.org/debian/pool/main/r/rasqal/rasqal_0.9.33.orig.tar.gz',
     'rasqal-0.9.33', ['AUTHORS', 'NOTICE', 'LICENSE.txt', 'LICENSE-2.0.txt', 'COPYING', 'COPYING.LIB']),
    ('REDLAND', 'https://deb.debian.org/debian/pool/main/r/redland/redland_1.0.17.orig.tar.gz',
     'redland-1.0.17', ['AUTHORS', 'NOTICE', 'LICENSE.txt', 'LICENSE-2.0.txt', 'COPYING', 'COPYING.LIB']),
]
xslt_revision = '71be7a32637760d769b193d95e0c745ecb86b679'
sources = [
    ('GNOME/libxslt', xslt_revision, ['AUTHORS', 'Copyright']),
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

    # engine_inventory.py checks both NUL-delimited strings against the
    # pinned binary. Match their literal spellings in the source tarballs.
    inventory = json.loads((root / 'suite-030/results/engine-inventory.json').read_bytes())
    if inventory['runtimeNotices'] != manifest['runtimeNotices']:
        raise ValueError('Rebuild the engine inventory before comparing sources')
    xslt_files = [('libxslt/functions.c', '72a58dc4d6592508defea41cfa7db542991ac758'),
                  ('libxslt/transform.c', '54ef821b5016fdcd16ef9a9b5010bf3fde9639ed')]
    for (path, blob), value in zip(xslt_files, inventory['wasmMarkers']['libxslt'], strict=True):
        url = f'https://raw.githubusercontent.com/GNOME/libxslt/{xslt_revision}/{path}'
        with urlopen(url, timeout=30) as response:
            data = response.read(2_000_001)
        literal = '"' + value.replace('\n', '\\n') + '"'
        if len(data) > 2_000_000 or git_blob(data) != blob or literal.encode() not in data:
            raise ValueError('Review WASM marker in ' + path)
    print('PASS two source literals also found in WASM for libxslt')
    evidence = {
        'WPS': ('libwps', ['src/lib/XYWrite.cpp', 'src/lib/LotusSpreadsheet.cpp']),
        'HUNSPELL': ('Hunspell', ['src/hunspell/hunzip.hxx', 'src/hunspell/affixmgr.cxx']),
        'MYTHES': ('MyThes', ['mythes.cxx', 'mythes.cxx']),
        'HYPHEN': ('Hyphen', ['hyphen.c', 'hyphen.c']),
        'RAPTOR': ('Raptor', ['src/raptor_uri.c', 'src/raptor_sax2.c']),
        'RASQAL': ('Rasqal', ['src/rasqal_general.c', 'src/sparql_lexer.c']),
        'REDLAND': ('Redland', ['src/rdf_model_storage.c', 'src/rdf_raptor.c']),
    }
    listing = archive.read('licenses/runtime/download.lst').decode()
    inputs = dict(re.findall(r'^(\w+) := (\S+)$', listing, re.M))
    for key, url, folder, files in archives:
        with urlopen(url, timeout=60) as response:
            data = response.read(30_000_001)
        if len(data) > 30_000_000 or hashlib.sha256(data).hexdigest() != inputs[key + '_SHA256SUM']:
            raise ValueError('Review source archive ' + url)
        with tarfile.open(fileobj=io.BytesIO(data)) as package:
            if key in evidence:
                component, paths = evidence[key]
                values = inventory['wasmMarkers'][component]
                for path, value in zip(paths, values, strict=True):
                    source = package.getmember(folder + '/' + path)
                    if not source.isfile() or not 0 < source.size <= 2_000_000:
                        raise ValueError('Unexpected source member ' + source.name)
                    literal = '"' + value.replace('\n', '\\n') + '"'
                    if literal.encode() not in package.extractfile(source).read():
                        raise ValueError('Review WASM marker in ' + source.name)
                print('PASS two source literals also found in WASM for', component)
            for filename in files:
                member = folder + '/' + filename
                entry = package.getmember(member)
                if not entry.isfile() or not 0 < entry.size <= 100000:
                    raise ValueError('Unexpected notice member ' + member)
                raw = package.extractfile(entry).read()
                name = folder.split('-')[0] + '-' + filename.removesuffix('.txt') + '.txt'
                verify(archive, name, url + '#' + member, raw)
