"""Generate review evidence from a clean web build and the actual npm installs.

No publication or blanket licence clearance. Use only a development build
directory containing the pinned archived baseline and generated dependencies.
"""
import hashlib
import json
from pathlib import Path
import sys
import tarfile

here = Path(__file__).resolve().parent
repo = here.parent
baseline = Path(sys.argv[1]).resolve()
web = here / 'dist'
items = []


def checksum(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def record(group, package, integrity=None, folder=None, development=False):
    evidence = []
    if folder:
        for path in sorted(folder.iterdir()):
            if path.name.lower().startswith(('license', 'licence', 'copying', 'notice', 'copyright', 'third_party_licenses')) and path.is_file():
                evidence.append(dict(file=path.name, sha256=checksum(path)))
    items.append(dict(group=group, name=package['name'], version=package['version'],
                      license=package.get('license'), integrity=integrity,
                      dev=development, packageNotices=evidence))


for group, root in [('writer',repo/'libreoffice-lab'), ('modules',repo/'office-modules-lab'),
                    ('pdf',here/'pdf-deps'), ('flags',baseline/'flag-local')]:
    lock = json.loads((root/'node_modules/.package-lock.json').read_text())
    for key, entry in sorted(lock['packages'].items()):
        folder = (root/key).resolve()
        if not folder.is_relative_to((root/'node_modules').resolve()):
            raise ValueError(f'Unexpected package directory in {group}')
        package = json.loads((folder/'package.json').read_text())
        if package['version'] != entry['version']:
            raise ValueError(f'Package version mismatch in {group} for {key}')
        record(group, package, entry.get('integrity'), folder, entry.get('dev',False))

folder = baseline/'pdfjs-dependency/package'
record('pdfjs',json.loads((folder/'package.json').read_text()),folder=folder)
archive = baseline/'hyphen-1.14.1.tgz'
with tarfile.open(archive,'r:gz') as source:
    package = json.load(source.extractfile('package/package.json'))
    record('hyphenation',package,'sha256:'+checksum(archive))
    notice = source.extractfile('package/LICENSE').read()
    items[-1]['packageNotices'].append(dict(file='LICENSE',sha256=hashlib.sha256(notice).hexdigest()))

files = [{'file':p.relative_to(web).as_posix(),'bytes':p.stat().st_size,'sha256':checksum(p)}
         for p in sorted(web.rglob('*')) if p.is_file()]
if not {'index.html','sw.js','version.json','writer/wasm/soffice.wasm'}.issubset({f['file'] for f in files}):
    raise ValueError('Missing web build')
notices = [f['file'] for f in files if any(word in f['file'].lower()
           for word in ('license','licence','notice','copyright','copying','-ofl.txt'))]
by_digest = {}
for entry in files:
    if entry['file'] in notices:
        by_digest.setdefault(entry['sha256'], []).append(entry['file'])
for package in items:
    for notice in package['packageNotices']:
        notice['identicalWebFiles'] = by_digest.get(notice['sha256'], [])
missing = sorted({f"{x['name']}@{x['version']}" for x in items if not x['packageNotices']})
report = dict(version=json.loads((web/'version.json').read_text())['version'],
              review='open', packages=items, noStandalonePackageNotice=missing,
              webNotices=notices, webFiles=files)
out = here/'results'
out.mkdir(exist_ok=True)
(out/'inventory.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
print(f"{len(items)} installations, {len(files)} built files, {len(notices)} notice paths, {len(missing)} packages for manual text search")
print('Manual text search:',', '.join(missing))
