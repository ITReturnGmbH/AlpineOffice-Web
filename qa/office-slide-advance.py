"""Check the Slides timing fixtures through desktop Impress, including conversion limits."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree
from zipfile import ZipFile

fixtures = Path(__file__).resolve().parents[1] / 'suite-030' / 'results'
names = ['effects', 'advance-speed', 'advance-move', 'advance-click']
draw = '{urn:oasis:names:tc:opendocument:xmlns:drawing:1.0}'
style = '{urn:oasis:names:tc:opendocument:xmlns:style:1.0}'
presentation = '{urn:oasis:names:tc:opendocument:xmlns:presentation:1.0}'
smil = '{urn:oasis:names:tc:opendocument:xmlns:smil-compatible:1.0}'


def inspect(path):
    with ZipFile(path) as archive:
        doc = ElementTree.fromstring(archive.read('content.xml'))
    styles = {s.get(style+'name'): s.find(style+'drawing-page-properties')
              for s in doc.iter(style+'style') if s.get(style+'family') == 'drawing-page'}
    pages = list(doc.iter(draw+'page'))
    assert len(pages) == 8
    results = {}
    for page in pages[:2]:
        title = next(t for t in ('Übersicht', 'Alpen & Täler') if t in ''.join(page.itertext()))
        props = styles[page.get(draw+'style-name')]
        duration = props.get(presentation+'duration')
        effect = page.find('.//{*}transitionFilter')
        results[title] = (duration, None if effect is None else effect.get(smil+'dur'))
    print(path.stem, results)
    return results


with TemporaryDirectory(prefix='slides-advance-') as name:
    root = Path(name)
    subprocess.run(['soffice', '-env:UserInstallation=' + (root / 'profile').as_uri(),
                    '--headless', '--convert-to', 'odp', '--outdir', root,
                    *(fixtures / (item + '.pptx') for item in names)],
                   env={**os.environ, 'XDG_CACHE_HOME': str(root / 'cache')},
                   check=True, timeout=240)
    before, speed, moved, click = (inspect(root / (item + '.odp')) for item in names)
    assert before['Übersicht'][0] == speed['Übersicht'][0]
    assert speed['Übersicht'][1] == moved['Übersicht'][1] == '1s'
    assert moved['Übersicht'][0] == 'PT5S'
    assert click['Übersicht'][0] is None
    print('PASS Impress reads the edited automatic advance and restores manual advance')
    if speed['Übersicht'][0] != 'PT4.5S':
        print('LIMIT imported 4.5 s delay becomes', speed['Übersicht'][0], 'also on the original')
    if moved['Alpen & Täler'][0] != 'PT10S':
        print('LIMIT automatic advance with optional click becomes', moved['Alpen & Täler'][0])
