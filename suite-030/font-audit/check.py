"""Compare Writer font bytes to the upstream tarballs, without extracting files."""
from pathlib import Path
import hashlib
import json
import re
import subprocess
import sys
import tarfile
import tempfile
import zipfile

root = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(root / 'suite-030'))
from engine_resources import file_ranges

lab = root / 'libreoffice-lab'
data = lab / 'node_modules/@matbee/libreoffice-converter/wasm'
manifest = json.loads((lab / 'engine-sources.json').read_text())
families = {
    'ALEF': ('Alef-', 2),
    'LIBRE_HEBREW': ('DavidLibre-|FrankRuhlHofshi-|MiriamLibre-|Rubik-', 10),
    'LIBERATION': ('Liberation(?:Mono|Sans-|Serif)', 12),
    'LIBERATION_NARROW': ('LiberationSansNarrow-', 4),
    'LINLIBERTINEG': ('LinBiolinum_|LinLibertine_', 10),
}


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def embedded():
    for name in ['soffice.js', 'soffice.data']:
        with (data/name).open('rb') as stream:
            if hashlib.file_digest(stream, 'sha256').hexdigest() != manifest['inputSha256'][name]:
                raise ValueError('Unreviewed Writer engine')
    files = file_ranges((data/'soffice.js').read_text(), (data/'soffice.data').stat().st_size)
    fonts = {}
    with (data/'soffice.data').open('rb') as stream:
        for path, start, end in files:
            if not path.lower().endswith(('.ttf','.otf','.ttc')):
                continue
            stream.seek(start)
            fonts[path] = digest(stream.read(end-start))
    if len(fonts) != 137:
        raise ValueError('Review embedded font count')
    return fonts


def members(path):
    if path.suffix == '.zip':
        with zipfile.ZipFile(path) as archive:
            for entry in archive.infolist():
                if not entry.is_dir():
                    yield entry.filename, digest(archive.read(entry))
    else:
        with tarfile.open(path) as archive:
            for entry in archive:
                if entry.isfile():
                    yield entry.name, digest(archive.extractfile(entry).read())


def fetch(url, path):
    subprocess.run(['curl','-fsSL','--proto','=https','--max-time','60','--retry','2',
                    '--max-filesize','52428800',url,'-o',str(path)],check=True)


def check(key, fonts, listing, folder, local):
    pattern, count = families[key]
    wanted = {name:sha for name,sha in fonts.items() if re.match(pattern,Path(name).name)}
    if len(wanted) != count:
        raise ValueError(f'{key} inventory changed')
    name = re.search(rf'^FONT_{key}_TARBALL := ([\w.\-]+)$', listing, re.M)[1]
    expected = re.search(rf'^FONT_{key}_SHA256SUM := ([a-f0-9]{{64}})$', listing, re.M)[1]
    recorded = json.loads((lab/'core-fonts.json').read_text())
    if recorded['coreBuildId'] != manifest['coreBuildId'] or recorded['listingSha256'] != digest(listing.encode()):
        raise ValueError('Review recorded Core version')
    if recorded['archives'][key] != dict(archive=name, sha256=expected,
                                         embedded={Path(p).name:sha for p,sha in wanted.items()}):
        raise ValueError('Review recorded font set for '+key)
    symbol = recorded['openSymbol']
    checksum = re.search(r'^OPENSYMBOL_SHA256SUM := ([a-f0-9]{64})$', listing, re.M)[1]
    copies = [sha for path,sha in fonts.items() if Path(path).name == symbol['file']]
    if symbol['sha256'] != checksum or copies != [checksum, checksum]:
        raise ValueError('OpenSymbol mismatch')
    path = folder / name
    url = 'https://dev-www.libreoffice.org/src/' + name
    if not local:
        fetch(url, path)
    if digest(path.read_bytes()) != expected:
        raise ValueError('Upstream checksum mismatch '+name)
    contents = dict(members(path))
    matches = {font: [member for member,sha in contents.items() if sha == fingerprint]
               for font,fingerprint in wanted.items()}
    report = dict(core=manifest['coreBuildId'], archive=name, sha256=expected, url=url,
                  files=contents, embedded=wanted, matches=matches)
    Path(key+'.json').write_text(json.dumps(report,indent=2,sort_keys=True)+'\n')
    missing = [font for font,paths in matches.items() if not paths]
    if missing:
        raise ValueError('No byte-identical source for '+', '.join(missing))
    print('PASS', name, count, 'embedded fonts')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as work:
        local = len(sys.argv) == 3
        folder = Path(sys.argv[2]) if local else Path(work)
        listing = folder/'download.lst'
        if not local:
            fetch('https://raw.githubusercontent.com/LibreOffice/core/'+manifest['coreBuildId']+'/download.lst', listing)
        if digest(listing.read_bytes()) != 'ba5e08d1c7f3efe990811cd3b9bf2d592d7d263fab3489e39c14b41e3d9b2ee4':
            raise ValueError('Review Core download.lst')
        check(sys.argv[1], embedded(), listing.read_text(), folder, local)
