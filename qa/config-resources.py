"""Compare Writer configuration and language resources to pinned public sources."""
import hashlib
import io
import json
from pathlib import Path
import re
import tarfile
from urllib.request import urlopen
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]
suite = root/'suite-030'
writer = suite/'dist/writer'
report = json.loads((suite/'results/engine-inventory.json').read_bytes())
manifest = json.loads((writer/'engine-sources.json').read_bytes())
notices = (writer/'ENGINE-NOTICE.txt').read_bytes()
archives = {
    'FONTCONFIG': ('f/fontconfig/fontconfig_2.15.0.orig.tar.xz', ['COPYING']),
    'LIBLANGTAG': ('libl/liblangtag/liblangtag_0.6.7.orig.tar.bz2', ['COPYING', 'README']),
}
snippets = {
    'extras/source/truetype/symbol/fc_local.snippet': '5b29e1d587446a2757470a649e98fd4b90c8a579',
    'external/more_fonts/fc_local.snippet': 'cb49929b0a4abb36ce2561736a8f5f4dcb08b127',
}


def fetch(url, limit):
    with urlopen(url, timeout=60) as response:
        raw = response.read(limit+1)
    if not raw or len(raw)>limit:
        raise ValueError('Unexpected size for '+url)
    return raw


def check(condition, name):
    if not condition:
        raise ValueError('Review '+name)


commit = 'd1c9e0e4e1ddeb24fe8f93e56860b3765043f8b1'
check(report['coreBuildId']==manifest['coreBuildId']==commit, 'Core revision')
sources = {}
with ZipFile(writer/'converter-sources.zip') as archive:
    listing = archive.read('licenses/runtime/download.lst')
    check(hashlib.sha256(listing).hexdigest()=='ba5e08d1c7f3efe990811cd3b9bf2d592d7d263fab3489e39c14b41e3d9b2ee4', 'Core download.lst')
    inputs = dict(re.findall(r'^(\w+) := (\S+)$', listing.decode(), re.M))
    for key, (path, names) in archives.items():
        url = 'https://deb.debian.org/debian/pool/main/'+path
        data = fetch(url, 2_000_000)
        check(hashlib.sha256(data).hexdigest()==inputs[key+'_SHA256SUM'], key)
        prefix = inputs[key+'_TARBALL'].split('.tar.')[0]+'/'
        with tarfile.open(fileobj=io.BytesIO(data)) as package:
            for entry in package:
                if entry.isfile() and entry.name.startswith(prefix) and (
                        entry.name[len(prefix):] in names or entry.name.endswith(('.conf','.xml','fonts.conf.in'))):
                    check(entry.name not in sources, entry.name)
                    sources[entry.name] = package.extractfile(entry).read()
        for name in names:
            file = key.lower()+'-'+name+'.txt'
            source = prefix+name
            check(archive.read('licenses/runtime/'+file)==sources[source] and sources[source] in notices and
                  manifest['runtimeNotices'][file]['source']==url+'#'+source, file)
        print('PASS archive and notices', key)

for path, blob in snippets.items():
    raw = fetch('https://raw.githubusercontent.com/LibreOffice/core/'+commit+'/'+path, 2048)
    check(hashlib.sha1(f'blob {len(raw)}\0'.encode()+raw).hexdigest()==blob, path)
    sources[path] = raw

# Compare the actual bytes, including whitespace. The substitutions describe
# this particular output and do not imply a known compiler configuration.
counts = {'fontconfig': 0, 'liblangtag': 0, 'derived': 0}
with (writer/'wasm/soffice.data').open('rb') as stream:
    for row in report['resources']:
        if 'archiveMember' in row:
            member = row['archiveMember']
            expected = sources[member]
            counts[member.split('-')[0]] += 1
        elif 'derivedFrom' in row:
            parts = row['derivedFrom']
            counts['derived'] += 1
            if parts==list(snippets):
                expected = (b'<?xml version="1.0"?>\n<!DOCTYPE fontconfig SYSTEM "/etc/fonts/conf.d/fonts.dtd">\n'
                            b'<fontconfig>\n'+b''.join(sources[p] for p in parts)+b'</fontconfig>\n')
            else:
                check(parts==['fontconfig-2.15.0/fonts.conf.in'], row['path'])
                expected = sources[parts[0]]
                for key, value in [(b'FC_DEFAULT_FONTS', b'\t<dir>/usr/share/fonts</dir>'),
                                   (b'FC_FONTPATH', b'<dir>/instdir/share/fonts</dir>'),
                                   (b'CONFIGDIR', b'conf.d'), (b'FC_CACHEDIR', b'/instdir/share/fontconfig/cache')]:
                    expected = expected.replace(b'@'+key+b'@', value)
        else:
            continue
        stream.seek(row['start'])
        check(stream.read(row['size'])==expected, row['path'])
check(counts=={'fontconfig': 41, 'liblangtag': 14, 'derived': 2}, 'source counts')
print('PASS embedded resources', counts)


def children(revision):
    url = 'https://api.github.com/repos/unicode-org/cldr/git/trees/'+revision
    result = json.loads(fetch(url, 2_000_000))
    check(not result['truncated'], url)
    return {entry['path']: entry['sha'] for entry in result['tree']}


def git_blob(data):
    return hashlib.sha1(f'blob {len(data)}\0'.encode()+data).hexdigest()


revision = '1e28c0fbb43b719b43127432f0a86323578789a4'
cldr = manifest['cldr']
check(cldr['commit']==revision and cldr['release']==41, 'CLDR release')
tree = children(revision)
with ZipFile(writer/'converter-sources.zip') as archive:
    license_text = archive.read('licenses/runtime/cldr-unicode-license.txt')
    check(git_blob(license_text)==tree['unicode-license.txt'] and license_text in notices, 'CLDR licence')
common = children(tree['common'])
verified = {}
for directory, count in [('bcp47', 11), ('supplemental', 2)]:
    blobs = children(common[directory])
    prefix = 'liblangtag-0.6.7/data/'
    members = [r['archiveMember'] for r in report['resources']
               if r.get('archiveMember', '').startswith(prefix+'common/'+directory+'/')]
    check(len(members)==count, directory)
    for member in members:
        raw = sources[member]
        check(git_blob(raw)==blobs[Path(member).name], member)
        verified[member.removeprefix(prefix)] = hashlib.sha256(raw).hexdigest()
check(len(verified)==13 and verified==cldr['files'], 'CLDR file inventory')
print('PASS CLDR 41 licence and 13 embedded data files')
