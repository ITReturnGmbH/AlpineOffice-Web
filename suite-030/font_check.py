"""Reproduce the font comparisons from local upstream archives, without extraction."""
import hashlib
import json
from pathlib import Path
import sys
import tarfile
import zipfile

root = Path(__file__).resolve().parent
engine = root / 'dist' / 'writer'
fonts = json.loads((root / 'results/engine-inventory.json').read_text())['fonts']
sources = json.loads((engine / 'font-sources.json').read_text())
for source in sources:
    path = Path(sys.argv[1]) / source['archive']
    with path.open('rb') as stream:
        if hashlib.file_digest(stream, 'sha256').hexdigest() != source['sha256']:
            raise ValueError(f'Unexpected upstream archive {path}')
    names = {**source['fonts'], **source['notices']}
    if path.suffix == '.zip':
        with zipfile.ZipFile(path) as archive:
            files = {name: archive.read(name) for name in names}
    else:
        with tarfile.open(path) as archive:
            files = {name: archive.extractfile(name).read() for name in names}
    for name, digest in names.items():
        if hashlib.sha256(files[name]).hexdigest() != digest:
            raise ValueError(name)
    for name in source['fonts']:
        if not any(f['sha256'] == names[name] for f in fonts):
            raise ValueError(f'No embedded font matching {name}')
    for name in source['notices']:
        if files[name] != (engine / (source['name']+'-'+Path(name).name.removesuffix('.txt')+'.txt')).read_bytes():
            raise ValueError(f'Notice differs from archive: {name}')
    print('PASS', path.name, len(source['fonts']), 'fonts and', len(source['notices']), 'notices')
