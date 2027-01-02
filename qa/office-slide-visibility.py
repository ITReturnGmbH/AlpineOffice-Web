"""Check visibility, note associations and default PDF rendering in desktop Impress."""
from argparse import ArgumentParser
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from zipfile import ZipFile

parser = ArgumentParser(description=__doc__)
parser.add_argument('results', nargs='?', type=Path,
                    default=Path(__file__).resolve().parents[1] / 'suite-030' / 'results')
source = parser.parse_args().results
draw = '{urn:oasis:names:tc:opendocument:xmlns:drawing:1.0}'
presentation = '{urn:oasis:names:tc:opendocument:xmlns:presentation:1.0}'
style = '{urn:oasis:names:tc:opendocument:xmlns:style:1.0}'
titles = ['Anfang', 'Reserve', 'Ende']
visible = ['Alpen & Täler', 'Leer', 'Geschützt', 'Zusatz']
files = {
    'jump-first': (['Übersicht', *visible], [True, False, False, False, False]),
    'jump-last': ([*visible, 'Übersicht'], [False, False, False, False, True]),
    'audience': (['Anfang', 'Ende'], [False, False]),
    'hidden-native': (titles, [False, True, False]),
    'shown': (titles, [False, False, False]),
    'restored-hidden': (titles, [False, True, False]),
    'moved-hidden': (['Reserve neu', 'Anfang', 'Ende'], [True, True, False]),
}


def verify(target, name, order, hidden):
    with ZipFile(target/(name+'.odp')) as archive:
        root = ET.fromstring(archive.read('content.xml'))
    styles = {s.get(style+'name'): s.find(style+'drawing-page-properties')
              for s in root.iter(style+'style') if s.get(style+'family') == 'drawing-page'}
    pages = list(root.iter(draw+'page'))
    for page, title, skip in zip(pages, order, hidden, strict=True):
        props = styles[page.get(draw+'style-name')]
        assert (props.get(presentation+'visibility') == 'hidden') == skip, (name, title)
        contents = [''.join(frame.itertext()) for frame in page if frame.tag.startswith(draw)]
        assert title in contents and 'Geheimer Hinweis' not in ''.join(contents), contents
        notes, = page.findall(presentation+'notes')
        text = ''.join(notes.itertext())
        assert ('Geheimer Hinweis' in text) == title.startswith('Reserve')
        assert ('Private Schlussnotiz' in text) == (title == 'Ende' and name != 'audience')
        assert ('Bestehende Notiz' in text) == (title == 'Übersicht')
        assert ('Unverändert' in text) == (title == 'Geschützt')
    output = subprocess.check_output(['pdftotext', target/(name+'.pdf'), '-']).decode()
    expected = [title for title, skip in zip(order, hidden) if not skip]
    printed = [page.split() for page in output.split('\f') if page.strip()]
    assert printed == [['Reserve', 'Nur', 'intern'] if title == 'Reserve' else title.split()
                       for title in expected], (name, printed)
    print('PASS Impress ODP visibility, notes and PDF pages', name)


with TemporaryDirectory(prefix='slides-visibility-') as name:
    target = Path(name)
    for fmt in ['odp', 'pdf']:
        subprocess.run(['soffice', '-env:UserInstallation='+(target/'profile').as_uri(),
                        '--headless', '--convert-to', fmt, '--outdir', target,
                        *(source/(file+'.pptx') for file in files)], check=True,
                       env=dict(os.environ, XDG_CACHE_HOME=str(target/'cache')), timeout=240)
    for stem, (order, hidden) in files.items():
        verify(target, stem, order, hidden)
